/**
 * server/poolPaper.ts — 真题卷统一读层（cycle-60 R8 换源）
 *
 * ── 定位 ──
 *   `/api/papers|paper|topics|essay/*|paper/exam/*` 长期直读 gwy-zhenti md（buildPaperIndex/
 *   loadPaper）。cycle-60 R6/R7 已把 1683 卷的卷级元数据、材料、题卷级字段入池
 *   （paper / paper_material / question 新列）。本层从池重建同形对象，供 paperApi 在
 *   新鲜度门通过时切源；旧库仍回落 md（避免未 rebuild 的库读到空数据）。
 *
 * ── 口径纪律 ──
 *   · shape 与 listPapers/loadPaper **逐字段对齐**（paperApi 与客户端零改动）；
 *   · 卷级标量以 paper 表为准（索引口径，含 province/relPath），nature 已合并入库；
 *   · questionCount 用 parsed_question_count（详情口径），question_count 供 facet；
 *   · 申论答案在 reference（correctAnswer 恒 null），消费方双源兜底（CLAUDE C30）。
 */
import { poolDb, ensurePoolDbOpen } from '../adapters/poolDb.js';
import { USER_DATA_ROOT } from './dataRoot.js';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parsePaperText } from '../adapters/paperParse.js';
/**
 * cycle-60 R9：方法论参考从 knowledge 表读（替代 getMethodRef 的 md 直读）。
 * 摄入时 skill 文档以 kn_id='skill:<filename>' 入 knowledge（body 上限 64KB，比 20KB 文件读更全）。
 * @param fileName METHOD_MAP 解析出的文件名（如 xingce.md）
 */
export function poolGetMethodRef(topic, fileName) {
    const db = (poolDb() || ensurePoolDbOpen(USER_DATA_ROOT));
    if (!db || !fileName)
        return null;
    try {
        const knId = 'skill:' + String(fileName).replace(/\.md$/, '');
        const row = db.prepare('SELECT body, title, path FROM knowledge WHERE kn_id = ?').get(knId);
        if (!row)
            return null;
        return { topic, file: fileName, content: String(row.body || ''), title: row.title || '', path: row.path || '', sourceTier: 'pool' };
    }
    catch {
        return null;
    }
}
/** 卷列表（与 listPapers 同 shape：{papers,total,...}） */
export function poolListPapers(filters = {}) {
    const db = (poolDb() || ensurePoolDbOpen(USER_DATA_ROOT));
    if (!db)
        return { papers: [], total: 0, subjects: [], provinces: [] };
    const where = [];
    const args = [];
    if (filters.subject) {
        where.push('subject = ?');
        args.push(filters.subject);
    }
    if (filters.exam) {
        where.push('exam = ?');
        args.push(filters.exam);
    }
    if (filters.year) {
        where.push('year = ?');
        args.push(Number(filters.year));
    }
    if (filters.province) {
        where.push('province = ?');
        args.push(filters.province);
    }
    if (filters.q) {
        where.push('(paper_id LIKE ? OR subject LIKE ?)');
        args.push('%' + filters.q + '%', '%' + filters.q + '%');
    }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    let papers = [];
    try {
        papers = db.prepare(`SELECT paper_id id, exam, region, province, year, subject, paper_type paperType,
      COALESCE(NULLIF(parsed_question_count, 0), question_count) questionCount, parsed_question_count parsedQuestionCount, image_count imageCount,
      verified, source, nature, rel_path relPath
      FROM paper ${w} ORDER BY year DESC, paper_id LIMIT 2000`).all(...args);
    }
    catch {
        papers = [];
    }
    // facet 从 paper 表派生（与 aggregateIndex 同口径，码点排序确定性）
    const bySubject = new Map();
    const byProvince = new Map();
    for (const p of papers) {
        const s = bySubject.get(p.subject) || { subject: p.subject, count: 0, questionTotal: 0, years: new Set(), exams: new Set() };
        s.count++;
        s.questionTotal += p.questionCount || 0;
        if (p.year)
            s.years.add(Number(p.year));
        if (p.exam)
            s.exams.add(p.exam);
        bySubject.set(p.subject, s);
        const pv = p.province || '未知';
        const pr = byProvince.get(pv) || { name: pv, total: 0, ys: [], subjCnt: {} };
        pr.total++;
        if (p.year)
            pr.ys.push(Number(p.year));
        pr.subjCnt[p.subject] = (pr.subjCnt[p.subject] || 0) + 1;
        byProvince.set(pv, pr);
    }
    const subjects = [...bySubject.values()].map(s => ({
        subject: s.subject, count: s.count, questionTotal: s.questionTotal,
        years: [...s.years].sort((a, b) => b - a), exams: [...s.exams],
    })).sort((a, b) => b.count - a.count);
    const provinces = [...byProvince.values()].map(pr => ({
        name: pr.name, total: pr.total,
        minYear: pr.ys.length ? Math.min(...pr.ys) : null,
        maxYear: pr.ys.length ? Math.max(...pr.ys) : null,
        subjects: pr.subjCnt,
    })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    // verified 转布尔（loadPaper/listPapers 口径）；sourceTier 让白盒一眼看出数据来自池
    const out = papers.map(p => ({ ...p, verified: !!p.verified, sourceTier: 'pool' }));
    return { papers: out, total: out.length, subjects, provinces, sourceTier: 'pool' };
}
/**
 * 单卷详情（与 loadPaper 同 shape：{id,exam,region,province,year,subject,...,materials,questions,segments}）
 *
 * 修复（G2 审查实证）：此前用 `WHERE question.paper_id = ?` 读题，但 question.canonical_id 全局唯一，
 * 跨卷同题合并后 paper_id/q_no/group_material/material_mid 只属于「首个摄入它的 owner 卷」——
 * 全库 519/1669 套卷因此丢题（合计少 32,467 题，如浙江2024B 标称120题只出15题，材料串成浙江A的）。
 *
 * 现改为：卷内完整题目以源卷 md 经 parsePaperText 权威解析为准（题数与 question_source 全库 0 偏差，
 * 自带本卷材料、选项、答案解析、组材料归属与 overview 模块分段）；题的身份 canonicalId/qid 按
 * question_source(source_id='gwy-zhenti', paper=卷id, seq=题号) 逐题补齐，保证交卷写流水与去重准确。
 * md 文件缺失时兜底走 question_source JOIN question（按 seq 排序）。
 */
const PAPER_CACHE = new Map();
const PAPER_CACHE_MAX = 12;
const PAPER_CACHE_TTL = 5 * 60 * 1000;

function readPaperFromSourceMd(repoRoot, paperId, relPath) {
    if (!repoRoot)
        return null;
    const root = resolve(repoRoot, 'gwy-zhenti');
    const candidates = [];
    if (relPath)
        candidates.push(resolve(root, String(relPath)));
    candidates.push(resolve(root, String(paperId) + '.md'));
    for (const abs of candidates) {
        if (!abs.startsWith(root) || !existsSync(abs))
            continue;
        try {
            const st = statSync(abs);
            const key = abs + ':' + st.mtimeMs + ':' + st.size;
            const hit = PAPER_CACHE.get(key);
            if (hit && Date.now() - hit.ts < PAPER_CACHE_TTL)
                return hit.parsed;
            const raw = readFileSync(abs, 'utf8');
            const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
            const meta = {};
            if (fm) {
                for (const line of fm[1].split(/\r?\n/)) {
                    const kv = line.match(/^([^:]+):\s*"?([^"\n]*?)"?\s*$/);
                    if (kv)
                        meta[kv[1].trim()] = kv[2];
                }
            }
            const parsed = parsePaperText(raw, meta);
            if (parsed.questions.length) {
                PAPER_CACHE.set(key, { ts: Date.now(), parsed });
                if (PAPER_CACHE.size > PAPER_CACHE_MAX) {
                    const oldest = PAPER_CACHE.keys().next().value;
                    PAPER_CACHE.delete(oldest);
                }
                return parsed;
            }
        }
        catch {
            // 尝试下一个候选路径
        }
    }
    return null;
}

function parseDbOptions(raw) {
    let options = {};
    try {
        if (typeof raw === 'string' && raw) {
            const j = JSON.parse(raw);
            if (Array.isArray(j)) {
                for (const o of j)
                    if (o && o.key) {
                        const t = o.text != null ? String(o.text).trim() : '';
                        const l = o.label != null ? String(o.label).trim() : '';
                        const h = o.html != null ? String(o.html).trim() : '';
                        options[o.key] = (h && (h.indexOf('kgimg') >= 0 || h.indexOf('![') >= 0 || (!t && !l))) ? h : (t || l || h);
                    }
            }
            else if (j && typeof j === 'object') {
                options = j;
            }
        }
    }
    catch {
        options = {};
    }
    return options;
}

export function poolLoadPaper(paperId, repoRoot) {
    const db = (poolDb() || ensurePoolDbOpen(USER_DATA_ROOT));
    if (!db)
        return { error: '统一池未就绪' };
    let meta;
    try {
        meta = db.prepare(`SELECT paper_id id, exam, region, province, year, subject, paper_type paperType,
      question_count questionCount, parsed_question_count parsedQuestionCount, image_count imageCount,
      verified, source, nature, rel_path relPath
      FROM paper WHERE paper_id = ?`).get(paperId);
    }
    catch {
        meta = null;
    }
    if (!meta)
        return { error: `试卷不存在: ${paperId}` };

    // 题号 → canonicalId/qid（本卷真实出处，避免 owner 卷串号）
    const idByNo = new Map();
    try {
        for (const r of db.prepare(`SELECT qs.seq seq, qs.canonical_id canonicalId, q.qid qid
       FROM question_source qs JOIN question q ON q.canonical_id = qs.canonical_id
       WHERE qs.source_id = 'gwy-zhenti' AND qs.paper = ?`).all(paperId)) {
            idByNo.set(Number(r.seq), { canonicalId: String(r.canonicalId || ''), qid: String(r.qid || '') });
        }
    }
    catch { /* 无出处表时保持空 */ }

    const parsed = readPaperFromSourceMd(repoRoot, paperId, meta.relPath);
    let materials = [];
    let questions = [];
    let segments = [];

    if (parsed && parsed.questions.length) {
        materials = parsed.materials || [];
        segments = parsed.segments || [];
        questions = parsed.questions.map(q => {
            const ids = idByNo.get(q.no) || { canonicalId: '', qid: '' };
            return {
                canonicalId: ids.canonicalId || (paperId + '#' + q.no), qid: ids.qid,
                module: String(q.module || ''),
                no: q.no, stem: String(q.stem || ''), type: String(q.type || ''), options: q.options || {},
                correctAnswer: q.correctAnswer == null ? '' : String(q.correctAnswer),
                score: q.score == null ? null : Number(q.score),
                requirement: String(q.requirement || ''), relatedMaterials: String(q.relatedMaterials || ''),
                reference: String(q.reference || ''), analysis: String(q.analysis || ''),
                groupMaterial: String(q.groupMaterial || ''), groupMaterialNo: Number(q.groupMaterialNo || 0),
                moduleSegment: String(q.moduleSegment || ''),
            };
        });
    }
    else {
        // md 不可读时的兜底：按卷内出处表 question_source 关联（绝不按 question.paper_id，会漏跨卷题）
        let rows = [];
        try {
            rows = db.prepare(`SELECT qs.seq seq, q.canonical_id, q.qid, q.module,
         q.stem, q.options, q.answer correct_answer, q.analysis, q.score,
         q.requirement, q.reference, q.related_materials relatedMaterials, q.group_material groupMaterial, q.qtype
         FROM question_source qs JOIN question q ON q.canonical_id = qs.canonical_id
         WHERE qs.source_id = 'gwy-zhenti' AND qs.paper = ? ORDER BY qs.seq`).all(paperId);
        }
        catch { rows = []; }
        if (!rows.length) {
            try {
                rows = db.prepare(`SELECT q_no seq, canonical_id, qid, module, stem, options, answer correct_answer, analysis, score,
           requirement, reference, related_materials relatedMaterials, group_material groupMaterial, qtype
           FROM question WHERE paper_id=? ORDER BY q_no`).all(paperId);
            }
            catch { rows = []; }
        }
        try {
            materials = db.prepare(`SELECT no, title, body text FROM paper_material WHERE paper_id=? AND kind='s' ORDER BY no`).all(paperId);
        }
        catch { materials = []; }
        questions = rows.map(r => ({
            canonicalId: String(r.canonical_id || ''), qid: String(r.qid || ''),
            module: String(r.module || ''),
            no: Number(r.seq || 0), stem: String(r.stem || ''), type: String(r.qtype || ''), options: parseDbOptions(r.options),
            correctAnswer: String(r.correct_answer || ''),
            score: r.score == null ? null : Number(r.score),
            requirement: String(r.requirement || ''), relatedMaterials: String(r.relatedMaterials || ''),
            reference: String(r.reference || ''), analysis: String(r.analysis || ''),
            groupMaterial: String(r.groupMaterial || ''), groupMaterialNo: 0, moduleSegment: '',
        }));
    }

    return {
        id: paperId, exam: String(meta.exam || ''), region: String(meta.region || ''), province: String(meta.province || ''),
        year: meta.year == null ? null : Number(meta.year), subject: String(meta.subject || ''),
        paperType: String(meta.paperType || ''), nature: String(meta.nature || ''), source: String(meta.source || ''),
        verified: !!meta.verified, questionCount: questions.length || Number(meta.questionCount || 0),
        imageCount: Number(meta.imageCount || 0), materials, questions,
        segments,
        sourceTier: 'pool',
    };
}
