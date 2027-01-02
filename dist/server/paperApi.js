/**
 * server/paperApi.ts — 真题卷 / 专题 / 申论评改 域（v1.6 · v9 统一数据层）
 *
 * 端点：
 *   GET  /api/papers?subject=&exam=&year=&province=&q=  试卷列表（含聚合维度；
 *              cycle-13 新增 province 过滤：省考卷=省级目录名、国考卷=「全国」；
 *              响应含 provinces facet：[{ name, total, minYear, maxYear, subjects }]）
 *   GET  /api/paper?id=<paperId>               单卷详情（材料+题目+参考答案）
 *   GET  /api/topics                           专题（科目级 + 申论题型）
 *   POST /api/essay/grade  {questionId|question, answer}  申论离线评分
 *   GET  /api/essay/list?type=                 申论题目列表（跨卷聚合，供专题练习）
 *
 * ── v9 改造（消除外源直读）──
 *   旧实现：`isPoolFresh() ∧ paper 表有数据` 才读池，否则**回落 md 逐卷扫盘**。
 *   v9：唯一读路径 = 统一池（paper / paper_material / question 卷级列）；
 *   域未就绪时经 dataGate 按需摄入 gwy-zhenti 后重读，仍不可用则返回结构化未就绪。
 *   md 只在适配层（ingestGwyZhentiSource）被读取——运行期零 md IO（I-DB-1）。
 *
 *   ⚠️ 图片端点 `/api/paper-img` 仍按 rel_path 从素材目录取流：
 *   「媒体按内容寻址引用、不复制进库」是既定架构决策（L3 不做 BLOB），
 *   它是媒体取流而非题目事实直读，与 I-DB-1 不冲突。
 */
import { gradeEssay, gradeEssayArticle } from '../adapters/paperData.js';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve, extname, dirname, sep } from 'node:path';
import { poolListPapers, poolLoadPaper } from './poolPaper.js';
import { poolBuildTopicTree, poolEssayList, buildTopicsFromPool } from './poolTopics.js';
import { ensureDomain } from './dataGate.js';
// v1.0.6：整卷/申论落流水（做完的题从此有痕迹，供抽题去重）
import { poolDb, putStudyEvent, enqueueUserWrite, recentDoneIds } from '../adapters/poolDb.js';
import { imageMime } from '../shared/media.js';
/** T-022：Object.entries 在动态对象上会退化为 unknown，统一走此辅助保持 any 语义 */
const entries = (o) => Object.entries(o || {});
const PAPER_REPO = 'gwy-zhenti';
/**
 * 图片服务：把试卷内相对引用 assets-xxx/hash.png 映射到磁盘真实文件。
 * 关键：paperId 形如「国考/2008/行测-统考」= 目录路径 + 文件名（无 .md），
 * 图片与 md 同级，故基准目录是 dirname(paperId)，不是 paperId 自身。
 * 安全：resolve 后必须仍在 gwy-zhenti 内（防路径穿越）；只服务白名单扩展名。
 */
function servePaperImage(repoRoot, paperId, relPath, res) {
    const root = resolve(repoRoot, PAPER_REPO);
    const paperDir = resolve(root, dirname(paperId));
    const rootPrefix = root + sep;
    const inRoot = (p) => p === root || p.startsWith(rootPrefix);
    let target = resolve(paperDir, relPath);
    if (!existsSync(target) && /^(?:\.\.[\\/])+/.test(relPath)) {
        // 源 md 中 ../../../图片/... 实际相对 gwy-zhenti 仓库根（剥掉前导 ../ 后重定位）
        const alt = resolve(root, relPath.replace(/^(?:\.\.[\\/])+/, ''));
        if (inRoot(alt) && existsSync(alt))
            target = alt;
    }
    if (!inRoot(target)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
    }
    const ext = extname(target).toLowerCase();
    const mime = imageMime(ext);
    if (!mime) {
        res.writeHead(415);
        res.end('unsupported');
        return;
    }
    let stat;
    try {
        stat = existsSync(target) ? statSync(target) : null;
    }
    catch {
        stat = null;
    }
    if (!stat || !stat.isFile()) {
        res.writeHead(404);
        res.end('not found');
        return;
    }
    // 头一旦发出，后续任何异常都不能再 writeHead（会二次写头破坏响应）
    try {
        res.writeHead(200, { 'Content-Type': mime, 'Content-Length': stat.size, 'Cache-Control': 'public, max-age=86400' });
    }
    catch {
        try {
            res.destroy();
        }
        catch { }
        return;
    }
    const stream = createReadStream(target);
    stream.on('error', () => { try {
        res.destroy();
    }
    catch { } });
    stream.pipe(res);
}
/**
 * 把题目/材料里的 markdown 图片引用改写成可访问 URL。
 * `![](assets-229/x.png)` → `![](<mount>/api/paper-img?id=<paperId>&p=assets-229/x.png)`
 */
function rewriteImages(text, paperId, mountPath) {
    if (!text)
        return text;
    const toUrl = (alt, src) => {
        if (/^https?:\/\//i.test(src) || src.startsWith(mountPath + '/'))
            return src.startsWith('![') ? src : `![${alt}](${src})`;
        return `![${alt}](${mountPath}/api/paper-img?id=${encodeURIComponent(paperId)}&p=${encodeURIComponent(src)})`;
    };
    return String(text)
        .replace(/<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi, (_f, src) => /^https?:\/\//i.test(src) ? _f : toUrl('', src))
        .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (full, alt, src) => {
            if (/^https?:\/\//i.test(src) || src.startsWith(mountPath + '/'))
                return full;
            return toUrl(alt, src);
        });
}
/** 选项里的配图（如图形推理/图片选项）同样改写为可访问 URL */
function rewriteOptionImages(options, paperId, mountPath) {
    if (!options || typeof options !== 'object')
        return options || {};
    const out = {};
    for (const [k, v] of Object.entries(options))
        out[k] = typeof v === 'string' ? rewriteImages(v, paperId, mountPath) : v;
    return out;
}
/**
 * v9：唯一读路径 = 统一池。
 * @param dataCtx { repoRoot, dataDir } —— 供 dataGate 按需摄入（不再用于读 md）
 *
 * 兼容性硬约束（STORAGE-LAYER §8）：响应字段零删改。`sourceTier` 恒为 'pool'，
 * 未就绪时额外给 `ready:false / fallback:true / hint`（旧客户端读 fallback 走降级渲染）。
 */
export function makePaperApi({ repoRoot, store, mountPath = '/dsh-kg', dataCtx }) {
    const { loadProgress, saveProgress } = store;
    /**
     * v1.0.6 流水租户键：口径与 /api/check 的写入一致（store.wsKey(wsRaw)）。
     * 独立成一行是为了让「写流水」与「读去重」两处永远同源（R20 跨租户污染防线）。
     */
    const wsOf = (wsRaw) => (typeof store.wsKey === 'function' ? store.wsKey(wsRaw) : '');
    /**
     * 单卷读取（唯一路径：池）。
     * kg-UI-20：透传 repoRoot —— poolLoadPaper 要按 rel_path 回读源卷 md 的 overview 表
     * 解析卷内模块分段（题库 module 列对真题卷只有「行测/申论」，不敷答题卡分组之用）。
     */
    const loadPaperSafe = (id) => poolLoadPaper(id, repoRoot);
    /** 确保 paper 域就绪（按需摄入 gwy-zhenti）；返回未就绪信息（undefined = 就绪） */
    async function ensurePaper() {
        const ctx = dataCtx || { repoRoot, dataDir: '' };
        const r = await ensureDomain('paper', ctx);
        if (r.ready)
            return undefined;
        return {
            ingesting: !!r.ingesting,
            hint: r.hint || '真题卷数据尚未入库——请到「📦 题库管理」安装 gwy-zhenti 后在「🗄️ 统一题库」重建',
        };
    }
    /** 未就绪响应（统一形状：ready/fallback/ingesting/hint） */
    const notReady = (g, extra = {}) => ({
        ...extra, ready: false, fallback: true,
        ingesting: !!(g && g.ingesting),
        hint: (g && g.hint) || '真题卷数据尚未入库',
    });
    /** 图片端点（二进制，由 HTTP 层在 JSON 链路之前分流调用） */
    function serveImage(params, res) {
        // URLSearchParams 对已编码的 %2F 不二次解码，这里显式解码一次（try 保护幂等）
        const dec = (v) => { try {
            return decodeURIComponent(v || '');
        }
        catch {
            return v || '';
        } };
        const id = dec(params.get('id'));
        const p = dec(params.get('p'));
        if (!id || !p) {
            try {
                res.writeHead(400);
                res.end('bad request');
            }
            catch { }
            ;
            return;
        }
        servePaperImage(repoRoot, id, p, res);
    }
    async function handlePaperApi(path, params, post, method, wsRaw) {
        // 试卷列表（cycle-13：新增 province 省份过滤；响应透出 provinces facet 与 subjects 并列）
        if (path === '/api/papers' && method === 'GET') {
            const filters = {
                subject: params.get('subject') || undefined,
                exam: params.get('exam') || undefined,
                year: params.get('year') || undefined,
                province: params.get('province') || undefined,
                q: params.get('q') || undefined,
            };
            let out = poolListPapers(filters);
            if (!out.total) {
                const g = await ensurePaper();
                out = poolListPapers(filters);
                if (!out.total)
                    return notReady(g, out);
            }
            return out;
        }
        // 单卷详情
        if (path === '/api/paper' && method === 'GET') {
            const id = params.get('id') || '';
            if (!id)
                return { error: '缺少 id 参数' };
            let paper = loadPaperSafe(id);
            if (paper.error) {
                const g = await ensurePaper();
                paper = loadPaperSafe(id);
                if (paper.error)
                    return notReady(g, paper);
            }
            // 图片引用改写为可直接访问的 URL（T-018）
            for (const m of paper.materials || [])
                m.text = rewriteImages(m.text, id, mountPath);
            for (const q of paper.questions || []) {
                q.stem = rewriteImages(q.stem, id, mountPath);
                q.options = rewriteOptionImages(q.options, id, mountPath);
                q.reference = rewriteImages(q.reference, id, mountPath);
                // cycle-26 D-1：行测题组共享材料（资料分析 `## 材料 N` 形态）同样改写图片引用
                if (q.groupMaterial)
                    q.groupMaterial = rewriteImages(q.groupMaterial, id, mountPath);
            }
            return paper;
        }
        // 专题（v1.7.1：行测/申论分频道 + 每专题带练习入口）
        if (path === '/api/topics' && method === 'GET') {
            let tree = poolBuildTopicTree();
            if (!(tree.channels || []).length) {
                const g = await ensurePaper();
                tree = poolBuildTopicTree();
                if (!(tree.channels || []).length)
                    return notReady(g, tree);
            }
            return { ...tree, subjects: buildTopicsFromPool() }; // 兼容旧字段 topics/subjects
        }
        // 申论题目聚合列表（按题型筛选，供专题练习）
        if (path === '/api/essay/list' && method === 'GET') {
            const wantType = params.get('type') || '';
            const region = params.get('region') || '';
            const paperType = params.get('paperType') || '';
            const limit = Math.min(200, parseInt(params.get('limit') || '20'));
            const offset = Math.max(0, parseInt(params.get('offset') || '0') || 0);
            // v1.0.6 申论去重：写过的不再推（申论无对错，故 onlyCorrect=false）
            let doneEssay = new Set();
            try {
                doneEssay = recentDoneIds(poolDb(), wsOf(wsRaw), 90, false);
            }
            catch { /* 去重不可用 → 不退重（旧行为），不阻断列表 */ }
            let out = poolEssayList(wantType, limit, doneEssay, offset, { region, paperType });
            if (!out.total) {
                const g = await ensurePaper();
                out = poolEssayList(wantType, limit, doneEssay, offset, { region, paperType });
                if (!out.total)
                    return notReady(g, out);
            }
            return out;
        }
        // 申论离线评分
        if (path === '/api/essay/grade' && method === 'POST') {
            let question = post.question;
            // 也支持只传 paperId + no 由服务端取题（防客户端伪造参考答案）
            if (!question && post.paperId) {
                const paper = loadPaperSafe(post.paperId);
                if (paper.error)
                    return notReady(await ensurePaper(), paper);
                question = (paper.questions || []).find((q) => q.no === +post.no);
                if (!question)
                    return { error: `该卷第 ${post.no} 题不存在（共 ${(paper.questions || []).length} 题）` };
            }
            if (!question)
                return { error: '缺少题目（question 或 paperId+no）' };
            const answer = String(post.answer || '');
            if (!answer.trim())
                return { error: '作答内容为空' };
            const result = gradeEssay(question, answer);
            // 落进度：essayRecords（供趋势与历史）
            const progress = loadProgress(wsRaw);
            progress.essayRecords = progress.essayRecords || [];
            progress.essayRecords.push({
                ts: Date.now(),
                paperId: post.paperId || null,
                no: post.no || null,
                chars: result.chars,
                score: result.score,
                max: result.max,
                ratio: result.max ? +(result.score / result.max).toFixed(3) : 0,
            });
            if (progress.essayRecords.length > 200)
                progress.essayRecords = progress.essayRecords.slice(-200);
            saveProgress(wsRaw, progress);
            // v1.0.6：申论也落 study_event（此前只写 essayRecords，练习抽题侧完全看不到
            // 「这道申论写过了」→ 同一题被反复推）。isCorrect 传 null = 申论无对错，
            // 由 recentDoneIds(..., onlyCorrect=false) 捞取。
            try {
                const ev = {
                    ws: wsOf(wsRaw), qid: String((question && question.qid) || ''),
                    canonicalId: String((question && question.canonicalId) || ''),
                    module: '申论', kadian: '', action: 'essay',
                    userAnswer: answer.slice(0, 2000), correctAnswer: '',
                    isCorrect: null, box: null, consecutive: null, durationMs: null,
                };
                enqueueUserWrite(() => { try {
                    putStudyEvent(poolDb(), ev);
                }
                catch { /* 流水丢失不影响判分 */ } });
            }
            catch { /* 入队失败静默 */ }
            return { ...result, progress: { essays: progress.essayRecords.length } };
        }
        // 申论历史
        if (path === '/api/essay/history' && method === 'GET') {
            const p = loadProgress(wsRaw);
            const recs = (p.essayRecords || []).slice(-50).reverse();
            const avg = recs.length ? +(recs.reduce((s, r) => s + (r.ratio || 0), 0) / recs.length * 100).toFixed(1) : 0;
            return { total: (p.essayRecords || []).length, recent: recs, avgRatio: avg };
        }
        // T-017 大作文专项评估（字数分档 + 结构 + 论证）
        if (path === '/api/essay/article' && method === 'POST') {
            let question = post.question;
            if (!question && post.paperId) {
                const paper = loadPaperSafe(post.paperId);
                if (paper.error)
                    return notReady(await ensurePaper(), paper);
                question = (paper.questions || []).find((q) => q.no === +post.no);
            }
            const answer = String(post.answer || '');
            if (!answer.trim())
                return { error: '作答内容为空' };
            const result = gradeEssayArticle(answer, (question && question.requirement) || post.requirement || '');
            const progress = loadProgress(wsRaw);
            progress.essayRecords = progress.essayRecords || [];
            progress.essayRecords.push({
                ts: Date.now(), paperId: post.paperId || null, no: post.no || null,
                chars: result.chars, score: result.score, max: result.max,
                ratio: result.max ? +(result.score / result.max).toFixed(3) : 0, mode: 'article',
            });
            if (progress.essayRecords.length > 200)
                progress.essayRecords = progress.essayRecords.slice(-200);
            saveProgress(wsRaw, progress);
            // v1.0.6：大作文同样落流水（action 区分 essay_article，便于区分「小题」与「大作文」）
            try {
                const ev = {
                    ws: wsOf(wsRaw), qid: String((question && question.qid) || ''),
                    canonicalId: String((question && question.canonicalId) || ''),
                    module: '申论', kadian: '', action: 'essay_article',
                    userAnswer: answer.slice(0, 2000), correctAnswer: '',
                    isCorrect: null, box: null, consecutive: null, durationMs: null,
                };
                enqueueUserWrite(() => { try {
                    putStudyEvent(poolDb(), ev);
                }
                catch { /* 流水丢失不影响判分 */ } });
            }
            catch { /* 入队失败静默 */ }
            return { ...result, progress: { essays: progress.essayRecords.length } };
        }
        // ── T-016 整卷模考 ──
        // 开始模考：返回整卷题目（剥离参考答案，防作弊）+ 计时预算
        if (path === '/api/paper/exam/start' && method === 'GET') {
            const id = params.get('id') || '';
            let paper = loadPaperSafe(id);
            if (paper.error) {
                const g = await ensurePaper();
                paper = loadPaperSafe(id);
                if (paper.error)
                    return notReady(g, paper);
            }
            const qs = (paper.questions || []).map((q) => ({
                no: q.no, stem: rewriteImages(q.stem, id, mountPath), score: q.score,
                options: rewriteOptionImages(q.options, id, mountPath),
                // cycle-27：题型 + 题组材料随题下发——组材料不是答案（资料分析多题共享），
                // 剥离它会让材料区消失（实测 130 题 0 题带材料）；answer/analysis 仍绝不下发
                type: q.type || '',
                // kg-UI-20：模块归属随题下发（答题卡按模块分区、题卡标模块都用它）
                module: q.module || '',
                moduleSegment: q.moduleSegment || '',
                groupMaterial: q.groupMaterial ? rewriteImages(q.groupMaterial, id, mountPath) : '',
                groupMaterialNo: q.groupMaterialNo || 0,
                // 答案与解析绝不下发（防作弊）：交卷时服务端自行比对后回传
            }));
            const totalScore = qs.reduce((s, q) => s + (q.score || 0), 0) || qs.length;
            return {
                id, exam: paper.exam, year: paper.year, subject: paper.subject, paperType: paper.paperType,
                questionCount: qs.length, totalScore,
                // 行测默认 120 分钟；申论 150 分钟（真实考场时长）
                durationSec: paper.subject === '申论' ? 9000 : 7200,
                // kg-UI-20：卷内模块分段（题号区间），客户端据此分区并标模块名
                segments: paper.segments || [],
                questions: qs,
                startedAt: new Date().toISOString(),
            };
        }
        // 交卷：按模块统计得分（行测按题型，申论按题目）
        if (path === '/api/paper/exam/submit' && method === 'POST') {
            const id = post.id || '';
            const answers = post.answers || {}; // { no: 'A' }
            const elapsedSec = Math.max(0, parseInt(post.elapsedSec || '0'));
            let paper = loadPaperSafe(id);
            if (paper.error) {
                const g = await ensurePaper();
                paper = loadPaperSafe(id);
                if (paper.error)
                    return notReady(g, paper);
            }
            const byType = {};
            let correct = 0, answered = 0, scored = 0, totalScore = 0;
            const detail = [];
            /**
             * v1.0.6：整卷交卷逐题落 study_event（用户报「做过的题以后还会做到吗」）。
             *
             * 此前整卷只写 examRecords（一次整卷一条摘要），**不写 history / study_event /
             * wrongBook** → 整卷做过的 135 道题在练习抽题侧完全没痕迹，必然被重复抽到。
             * 现在改成逐题入队（异步队列，不阻塞交卷；单卷 135 条量级可接受）。
             * 语义：答对 → 进 30 天去重集；答错/未答 → isCorrect=false → 不进（交回错题回炉）。
             */
            const examWs = wsOf(wsRaw);
            for (const q of paper.questions || []) {
                const mine = String(answers[q.no] || '').toUpperCase().trim();
                const right = String(q.correctAnswer || '').toUpperCase().trim();
                // kg-UI-15：多选判分改为字母集合比较（顺序无关）——客户端多选题可能按 B→A 顺序点选，
                // 原来的 mine === right 会把 'BA' 判成错。单选用集合比较结果相同，不影响既有成绩。
                const letterSet = (s) => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z]/g, '').split('').filter((c, i, a) => a.indexOf(c) === i).sort().join('');
                const isCorrect = !!right && (mine === right || (letterSet(mine).length > 1 && letterSet(mine) === letterSet(right)));
                // kg-UI-20：模块分段可用时按六大模块统计（用户看不懂「综合/片段阅读/定义判断」），
                // 未分段（无 overview 表的卷/申论卷）退回原「题型」口径，绝不臆造。
                const segName = String(q.moduleSegment || '');
                const type = segName || q.type || (paper.subject === '申论' ? '申论' : '未分类');
                totalScore += q.score || 0;
                if (mine)
                    answered++;
                if (isCorrect) {
                    correct++;
                    scored += q.score || 0;
                }
                const bt = (byType[type] = byType[type] || { total: 0, correct: 0, answered: 0, score: 0 });
                bt.total++;
                if (mine)
                    bt.answered++;
                if (isCorrect) {
                    bt.correct++;
                    bt.score += q.score || 0;
                }
                detail.push({ no: q.no, type, moduleSegment: segName, mine: mine || null, right: right || null, isCorrect, score: q.score || 0 });
                // 未作答的题不算「做过」——写流水会让它们逃过后续练习（用户其实没练）
                if (mine) {
                    try {
                        const ev = {
                            ws: examWs, qid: String(q.qid || ''), canonicalId: String(q.canonicalId || ''),
                            module: String(q.moduleSegment || q.module || ''), kadian: '', action: 'exam',
                            userAnswer: mine, correctAnswer: right, isCorrect,
                            box: null, consecutive: null, durationMs: null,
                        };
                        enqueueUserWrite(() => { try {
                            putStudyEvent(poolDb(), ev);
                        }
                        catch { /* 流水丢失不影响判分 */ } });
                    }
                    catch { /* 入队失败静默 */ }
                }
            }
            const acc = answered ? Math.round(correct / answered * 100) : 0;
            const modules = entries(byType).map(([t, v]) => ({
                type: t, total: v.total, answered: v.answered, correct: v.correct,
                rate: v.answered ? Math.round(v.correct / v.answered * 100) : 0, score: v.score,
            })).sort((a, b) => a.rate - b.rate);
            // 落进度：模考记录（供趋势）
            const progress = loadProgress(wsRaw);
            progress.examRecords = progress.examRecords || [];
            progress.examRecords.push({
                ts: Date.now(), paperId: id, subject: paper.subject, year: paper.year,
                answered, correct, rate: acc, scored, totalScore, elapsedSec,
            });
            if (progress.examRecords.length > 100)
                progress.examRecords = progress.examRecords.slice(-100);
            saveProgress(wsRaw, progress);
            return {
                id, subject: paper.subject, year: paper.year,
                answered, correct, rate: acc, scored, totalScore,
                elapsedSec, durationSec: paper.subject === '申论' ? 9000 : 7200,
                modules, detail,
            };
        }
        // 模考历史
        if (path === '/api/paper/exam/history' && method === 'GET') {
            const p = loadProgress(wsRaw);
            const recs = (p.examRecords || []).slice(-20).reverse();
            const avg = recs.length ? Math.round(recs.reduce((s, r) => s + (r.rate || 0), 0) / recs.length) : 0;
            return { total: (p.examRecords || []).length, recent: recs, avgRate: avg };
        }
        return undefined;
    }
    return { handle: handlePaperApi, serveImage };
}
