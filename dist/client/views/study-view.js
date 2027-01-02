/**
 * study-view.ts — 学习类视图族（cycle-13 T-025 从 client.ts 拆出）
 * 仪表盘 / 刷题 / 错题本 / 图形推理 / 深度题库。
 * cycle-13 对话窗口瘦身：会话练题控件已整体删除，
 * 练题流程收敛到左栏「考公学习」面板（对话窗口回归纯对话）。
 */
// ── 补丁：练习卷计时（每卷限时 + 暂停 + 超时未答题判 0 分计入 /check）──
// · draw() 开卷时 setPaperTotal 同步开表：SRS 卷 60s/题、随机/专项卷 55s/题（向上取整）。
// · 「⏸ 暂停」在未揭示当前题判分时才可用（已判分=该题已定格，不能靠暂停偷时间）。
// · 归零时逐题 POST /check {answer:''} 把未答题判 0（错题进错题本，mastery 口径计入），
//   然后展示「⏰ 时间到」结算卡。手动交卷按实际剩余题数同样补判。
const KG_PRACTICE_LIMITS = {
    'SRS 智能（错题回炉）': 60,
    '随机 / 专项 / 题型卷': 55,
};
export function kgPaperLimitSec(n, mode) {
    const per = mode === 'srs' ? KG_PRACTICE_LIMITS['SRS 智能（错题回炉）'] : KG_PRACTICE_LIMITS['随机 / 专项 / 题型卷'];
    return n * per;
}
export function kgFormatClock(sec) {
    const t = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
export async function kgSubmitBlank(api, q) {
    if (!q)
        return null;
    try {
        const r = await api('/check', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question: q, answer: '' }),
        });
        return (r && !r.error) ? r : null;
    }
    catch {
        return null;
    }
}
import { React, entries, Stat, Bar, Card, RichText, AnalysisRichText, KV_TAG, KV_BTN, SourceBadge, KgLoad, KgErr, KgChips, KgEmpty, kgOptionsOf, kgTypeLabel, kgIsMultiType, kgIsMultiQuestion, kgToggleLetters } from '../ui-kit.js';
// cycle-25：题目七段渲染接入统一组件域 question-kit（组装器 + QwZoomHost 图片放大宿主）
import { QwZoomHost, QwPaperMode } from '../question/question-kit.js';
/* ════════════ cycle-15 专项刷题记忆（/api/memory · 按工作区命名空间隔离）════════════
   三端同步契约：manifest 声明 /api/memory → server/srs.js memoryApi 实现 → 本视图族消费。
   语义：进入专项视图时读「上次练到 xx 的 xx 题」，翻题/换题时静默回写；
   恢复 = 一键把该视图恢复到上次的模块 + 原题对象（题目整对象入记忆，保证「跳回原题」）。 */
/** 相对时间文案（确定性：同输入同输出；无效/未来时间戳回退为空 → 横幅自动隐藏该段） */
function kgMemAgo(ts) {
    const t = Number(ts);
    if (!isFinite(t) || t <= 0)
        return '';
    const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60)
        return '刚刚';
    if (s < 3600)
        return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400)
        return Math.floor(s / 3600) + ' 小时前';
    return Math.floor(s / 86400) + ' 天前';
}
/** 记忆钩子：GET /api/memory 载入指定 kind + save() 静默 POST 回写。
 *  字段全部可选降级：端点未就绪/网络失败一律 loaded=true + data=null（不阻塞视图）；
 *  save 永不抛错（学习路径不因记忆失败中断）。hook 数恒定：useState×2 + useEffect×1 + useCallback×1。 */
function useKgMem(api, kind) {
    const [data, setData] = React.useState(null);
    const [loaded, setLoaded] = React.useState(false);
    React.useEffect(() => {
        let dead = false;
        setLoaded(false);
        try {
            Promise.resolve(api('/memory')).then((d) => {
                if (dead)
                    return;
                const m = d && d.memory && d.memory[kind];
                setData(m && typeof m === 'object' ? m : null);
                setLoaded(true);
            }).catch(() => { if (!dead)
                setLoaded(true); });
        }
        catch {
            if (!dead)
                setLoaded(true);
        }
        return () => { dead = true; };
    }, [api, kind]);
    const save = React.useCallback((patch) => {
        try {
            Promise.resolve(api('/memory', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind, data: patch }),
            })).catch(() => { });
        }
        catch { /* 记忆失败静默 */ }
    }, [api, kind]);
    return { data, loaded, save };
}
function KgMemBanner(props) {
    const d = props && props.data;
    if (!d)
        return null;
    return (React.createElement("div", { style: {
            display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
            marginBottom: 12, padding: '9px 13px', borderRadius: 12,
            background: 'linear-gradient(135deg,rgba(99,102,241,.10),rgba(139,92,246,.08))',
            border: '1px solid rgba(99,102,241,.28)',
        } },
        React.createElement("span", { style: { fontSize: 12.5, fontWeight: 700, color: '#4f46e5' } }, '💾 ' + String(props.text || '上次练到这里')),
        d.at ? React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, kgMemAgo(d.at)) : null,
        React.createElement("button", { style: { marginLeft: 'auto', border: 0, cursor: 'pointer', fontFamily: 'inherit', padding: '6px 14px', borderRadius: 9, fontSize: 12, fontWeight: 700, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' }, onClick: props.onResume }, '▶ 继续上次'),
        React.createElement("button", { style: { border: '1px solid rgba(148,163,184,.4)', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', padding: '6px 12px', borderRadius: 9, fontSize: 12, color: 'var(--text-muted)' }, onClick: props.onDismiss }, '从头开始')));
}
export function NativeDashboardView({ api, onGo }) {
    const [payload, setPayload] = React.useState(null);
    const [err, setErr] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    React.useEffect(() => {
        let cancelled = false;
        setLoading(true);
        (async () => {
            try {
                const [st, stats, papers, eh, xh] = await Promise.all([
                    api('/status'), api('/stats'),
                    api('/papers?_=1').catch(() => ({ total: 0, subjects: [] })),
                    api('/essay/history').catch(() => ({ total: 0, avgRatio: 0 })),
                    api('/paper/exam/history').catch(() => ({ total: 0, avgRate: 0 })),
                ]);
                const subj = (papers && papers.subjects) || [];
                const extra = {
                    paperTotal: (papers && papers.total) || 0,
                    essayPapers: (subj.find((x) => x.subject === '申论') || {}).count || 0,
                    xingcePapers: (subj.find((x) => x.subject === '行测') || {}).count || 0,
                    essayCount: (eh && eh.total) || 0, avgEssay: (eh && eh.avgRatio) || 0,
                    examCount: (xh && xh.total) || 0, avgExam: (xh && xh.avgRate) || 0,
                };
                if (!cancelled) {
                    setPayload({ st, stats, extra });
                    setErr(null);
                }
            }
            catch (e) {
                if (!cancelled)
                    setErr(String((e && e.message) || e));
            }
            finally {
                if (!cancelled)
                    setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [api]);
    if (loading)
        return React.createElement(KgLoad, { flex: true });
    if (err || !payload)
        return React.createElement(KgErr, { msg: err || '无数据', label: "\u4EEA\u8868\u76D8\u52A0\u8F7D\u5931\u8D25" });
    const { st, stats, extra } = payload;
    const rate = stats.rate;
    const rc = rate >= 80 ? '#10b981' : rate >= 60 ? '#6366f1' : rate >= 40 ? '#f59e0b' : '#ef4444';
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12, marginBottom: 14 } },
            React.createElement(Stat, { v: `${st.repos.ready}/${st.repos.total}`, l: "\u8D44\u6E90\u4ED3\u5E93", color: "#6366f1" }),
            React.createElement(Stat, { v: stats.answered, l: "\u7D2F\u8BA1\u7B54\u9898", color: "#10b981" }),
            React.createElement(Stat, { v: rate + '%', l: "\u603B\u4F53\u6B63\u786E\u7387", color: rc }),
            React.createElement("button", { className: "kg-navbtn", onClick: () => onGo && onGo('plan'), title: "\u67E5\u770B 30 \u5929\u8BA1\u5212", style: { padding: 0, border: 0, background: 'none' } },
                React.createElement(Stat, { v: 'D' + (stats.day || 1), l: "\u8BA1\u5212\u8FDB\u5EA6\u65E5 \u2197", color: "#f59e0b" })),
            stats.streak > 1 ? React.createElement(Stat, { v: '🔥×' + stats.streak, l: "\u8FDE\u7EED\u5B66\u4E60", color: "#ef4444" }) : null),
        React.createElement(Card, { title: "\uD83C\uDFAF \u6A21\u5757\u638C\u63E1\u5EA6\uFF08\u6B63\u786E\u7387\u00D7\u7F6E\u4FE1\uFF09" },
            entries(stats.mastery || {}).sort((a, b) => a[1].mastery - b[1].mastery).map(([m, s]) => React.createElement("div", { key: m, style: { marginBottom: 10 } },
                React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, marginBottom: 4 } },
                    React.createElement("span", null, m),
                    React.createElement("span", { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                        React.createElement("span", { style: { color: 'var(--text-muted)' } }, `${s.answered}题 · ${s.rate}% · 掌握${s.mastery}`),
                        React.createElement("button", { className: "kg-navbtn", onClick: () => onGo && onGo('practice', { module: m }), style: { fontSize: 10.5, padding: '2px 8px' } }, '去练 ›'))),
                React.createElement(Bar, { pct: s.mastery, color: s.mastery >= 80 ? 'linear-gradient(135deg,#10b981,#34d399)' : s.mastery < 50 ? 'linear-gradient(135deg,#f59e0b,#fbbf24)' : undefined }))),
            !Object.keys(stats.mastery || {}).length && React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } },
                '暂无数据 — ',
                onGo
                    ? React.createElement("button", { className: "kg-navbtn", onClick: () => onGo('practice'), style: { fontSize: 11, padding: '3px 10px' } }, "\u53BB\u300C\u270F\uFE0F \u5237\u9898\u300D\u5F00\u7EC3 \u203A")
                    : '去「✏️ 刷题」开练')),
        extra ? React.createElement(Card, { title: "\uD83D\uDCDA \u8D44\u6E90\u603B\u89C8" },
            React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 10 } },
                React.createElement(Stat, { v: extra.paperTotal || 0, l: "\u771F\u9898\u5377\u603B\u6570", color: "#6366f1" }),
                React.createElement(Stat, { v: extra.essayPapers || 0, l: "\u7533\u8BBA\u5957\u5377", color: "#8b5cf6" }),
                React.createElement(Stat, { v: extra.xingcePapers || 0, l: "\u884C\u6D4B\u5957\u5377", color: "#0ea5e9" }),
                React.createElement(Stat, { v: (extra.essayCount || 0), l: "\u7533\u8BBA\u5DF2\u7EC3", color: "#10b981" }),
                React.createElement(Stat, { v: (extra.avgEssay || 0) + '%', l: "\u7533\u8BBA\u5747\u5206\u7387", color: "#f59e0b" }),
                React.createElement(Stat, { v: (extra.examCount || 0), l: "\u6A21\u8003\u573A\u6B21", color: "#ef4444" }),
                React.createElement(Stat, { v: (extra.avgExam || 0) + '%', l: "\u6A21\u8003\u5747\u5206\u7387", color: "#14b8a6" }),
                React.createElement(Stat, { v: (stats.wrong && stats.wrong.open) || 0, l: "\u5F85\u6D88\u706D\u9519\u9898", color: "#dc2626" }))) : null));
}
// kg-PLAN-05：解析 '政治理论:6,常识判断:6,...' 配额串（保留给定顺序 = 固定做题顺序）
function kgParseMix(mixStr) {
    const out = [];
    for (const part of String(mixStr || '').split(',')) {
        const [m, n] = part.split(':');
        const mod = String(m || '').trim();
        const cnt = parseInt(n, 10);
        if (mod && Number.isFinite(cnt) && cnt > 0)
            out.push({ module: mod, count: Math.min(200, cnt) });
    }
    return out;
}

function hasSessionResume(m) {
    const s = m && m.session;
    return !!(s && Array.isArray(s.ids) && s.ids.length > 1 && !s.done);
}
function resumeBannerText(m) {
    const s = m && m.session;
    if (s && Array.isArray(s.ids) && s.ids.length > 0 && !s.done) {
        const n = s.ids.length;
        const answered = Object.keys(s.answers || {}).length;
        const cur = Math.min(n, (Number(s.pos) || 0) + 1);
        return '上次练习「' + (s.module || m.module || '未记录模块') + '」共 ' + n + ' 题 · 已答 ' + answered + ' 题 · 做到第 ' + cur + ' 题';
    }
    return '上次练到「' + ((m && m.module) || '未记录模块') + '」· ' + String((m && m.question && m.question.stem) || '').slice(0, 26) + '…';
}

export function NativePracticeView({ api, onGoWrongbook, initialModule = '', initialSrs, initialKadian = '', initialCategory = '', initialQuestionId = '', initialMix = '', initialMixLabel = '', initialReviewDate = '', initialReviewTarget = 0, initialReviewMix = '' }) {
    const [reviewDate, setReviewDate] = React.useState(String(initialReviewDate || ''));
    const reviewRef = React.useRef(String(initialReviewDate || ''));
    const pureReviewRef = React.useRef(false);
    reviewRef.current = reviewDate;
    // Preset (already-done) positions in a target-sized paper: revealed read-only and locked.
    const [presetSet, setPresetSet] = React.useState(() => new Set());
    const presetRef = React.useRef(new Set());
    presetRef.current = presetSet;
    const MODULES = ['判断推理', '言语理解与表达', '数量关系', '资料分析', '常识判断', '政治理论'];
    /**
     * cycle-66（用户要求「改为每次固定几道答题卷」）：一轮练习 = 固定 N 题的一张卷。
     * SRS 回炉与随机抽题**同一口径**（都抽 N 题），差别只在「怎么选这 N 题」。
     * N=10：一次坐下能做完，又不至于每题都要回模块页重开。
     */
    const PAPER_SIZE = 10;
    const mixSpec = kgParseMix(initialMix);
    const [mixActive, setMixActive] = React.useState(mixSpec.length > 0);
    const [module, setModule] = React.useState(mixSpec.length > 0 ? (initialMixLabel || '混合卷') : (initialModule || ''));
    // Hidden seller unlock-code generator: click the "选择练习模块" title 10 times within 4s to open
    const [kgGenOpen, setKgGenOpen] = React.useState(false);
    const [kgGenMid, setKgGenMid] = React.useState('');
    const [kgGenOut, setKgGenOut] = React.useState('');
    const [kgGenBusy, setKgGenBusy] = React.useState(false);
    const [kgGenErr, setKgGenErr] = React.useState('');
    const [kgGenTip, setKgGenTip] = React.useState('');
    const [kgGenSelfMid, setKgGenSelfMid] = React.useState('');
    const kgGenClicksRef = React.useRef({ n: 0, t: 0 });
    const kgGenTimerRef = React.useRef(null);
    React.useEffect(() => () => { if (kgGenTimerRef.current) clearTimeout(kgGenTimerRef.current); }, []);
    const kgGenClose = () => { if (kgGenTimerRef.current) { clearTimeout(kgGenTimerRef.current); kgGenTimerRef.current = null; } setKgGenOpen(false); };
    const kgGenScheduleHide = (ms) => {
        if (kgGenTimerRef.current) clearTimeout(kgGenTimerRef.current);
        kgGenTimerRef.current = setTimeout(() => { setKgGenOpen(false); kgGenTimerRef.current = null; }, ms);
    };
    const kgGenOnTitleClick = () => {
        const now = Date.now();
        const st = kgGenClicksRef.current;
        if (now - st.t > 4000) st.n = 0;
        st.t = now;
        st.n += 1;
        if (st.n >= 10) {
            st.n = 0;
            // Only open on the seller's machine (backend confirms seller private key presence)
            api('/license/status').then(st2 => {
                if (!st2 || !st2.sellerSignerEnabled) return;
                if (st2.machineId) { setKgGenSelfMid(st2.machineId); setKgGenMid(prev => prev || st2.machineId); }
                if (kgGenTimerRef.current) { clearTimeout(kgGenTimerRef.current); kgGenTimerRef.current = null; }
                setKgGenOut(''); setKgGenErr(''); setKgGenTip('');
                setKgGenOpen(true);
            }).catch(() => {});
        }
    };
    const kgGenCopy = (txt) => {
        try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {}); } catch {}
    };
    const kgGenRun = async () => {
        if (kgGenBusy) return;
        const mid = String(kgGenMid || '').trim().toLowerCase();
        setKgGenErr(''); setKgGenTip('');
        if (!/^[0-9a-f]{40}$/.test(mid)) { setKgGenErr('机器码应为 40 位十六进制字符（可清空后粘贴买家的机器码）'); return; }
        setKgGenBusy(true);
        try {
            const r = await api('/license/gen-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ machineId: mid }) });
            if (r && r.ok && r.code) {
                setKgGenOut(r.code);
                kgGenCopy(r.code);
                setKgGenTip('✅ 已生成并复制到剪贴板，3 秒后自动隐藏');
                kgGenScheduleHide(3000);
            } else {
                setKgGenErr((r && r.error) || '生成失败：本机未配置签发私钥（仅卖家本机可用）');
            }
        } catch (e) {
            setKgGenErr('生成异常：' + (e && e.message || e));
        } finally { setKgGenBusy(false); }
    };
    // cycle-49：initialSrs 显式传入时以其为准（undefined → 保留默认 true）。
    // 修复 wrongbook 传 {srs:1} 但此处恒 true 的死参——用户切随机后从错题本跳回，
    // 现在能强制回到 SRS 回炉态。
    const [srs, setSrs] = React.useState(initialSrs === undefined ? true : !!initialSrs);
    // cycle-15：专项刷题记忆（上次练到 xx 的 xx 题；hook 数恒定，R9）
    const { data: memData, loaded: memLoaded, save: memSave } = useKgMem(api, 'practice');
    const [memOff, setMemOff] = React.useState(false);
    const remember = React.useCallback((question, mod) => { if (question)
        memSave({ module: mod || module || '', question }); }, [memSave, module]);
    // ── 本卷状态（答题卡修复）：整卷题单固定不收缩；已答/判分/草稿都按「位置号（1-based）」记，
    //    翻题只移动 pos，不再 slice 队列 —— 答题卡才能看到全卷与真实已答进度。
    const [paper, setPaper] = React.useState([]);
    const paperRef = React.useRef([]); // 与 paper 同源，供计时器/超时补判闭包读取最新值
    const [pos, setPos] = React.useState(0);
    const [answers, setAnswers] = React.useState({}); // 位置号 → 已提交答案字母（'' = 超时未答按 0 分）
    React.useEffect(() => { answersRef.current = answers; }, [answers]);
    const [results, setResults] = React.useState({}); // 位置号 → /check 判分结果
    const resultsRef = React.useRef({});
    const [drafts, setDrafts] = React.useState({}); // 位置号 → 未提交的选项草稿
    const [flags, setFlags] = React.useState(() => new Set()); // 位置号 → 答题卡标记
    React.useEffect(() => { resultsRef.current = results; }, [results]);
    const [busy, setBusy] = React.useState(false);
    const q = paper[pos] || null;
    const posNo = pos + 1;
    const sel = answers[posNo] != null ? answers[posNo] : (drafts[posNo] || null);
    const result = results[posNo] || null;
    // Publish current practice question context so the floating AI tutor can reference it automatically.
    React.useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        if (!q || !module || mixActive && !paper.length) {
            window.__kgCurrentQuestion = null;
            try { window.dispatchEvent(new CustomEvent('kg-context-change')); } catch {}
            return undefined;
        }
        const opts = kgOptionsOf(q.options);
        const ctxData = {
            stem: String(q.stem || ''),
            options: opts && typeof opts === 'object' ? Object.keys(opts).sort().map((k) => k + '. ' + String(opts[k] || '')) : [],
            answer: String(result ? (result.correctAnswer || result.answer || q.correctAnswer || q.answer || '') : (q.correctAnswer || q.answer || '')),
            userAnswer: String(sel || ''),
            analysis: String(q.analysis || ''),
            material: String(q.groupMaterial || q.material || ''),
            module: String(q.module || module || ''),
            index: posNo,
        };
        window.__kgCurrentQuestion = ctxData;
        try { window.dispatchEvent(new CustomEvent('kg-context-change')); } catch {}
        return undefined;
    }, [q, posNo, result, sel, module]);
    // 本次统计从已提交答案/判分结果派生：重答不重复计数，超时补判的未答题计入已答但不计对
    const timedResults = Object.entries(results).map(([k, v]) => [Number(k), v]).filter(([k, r]) => r && !r.overtime && !r.timedOutBlank && !presetRef.current.has(k)).map(([, r]) => r);
    const stat = { done: Object.keys(answers).filter((k) => answers[k] != null).length, right: Object.values(results).filter((r) => r && r.isCorrect && !r.overtime && !r.timeout).length, timedDone: timedResults.length, timedRight: timedResults.filter((r) => r.isCorrect).length };
    const loadPaper = (list, timer, reviewList) => {
        const pureRev = reviewList === true || Array.isArray(reviewList);
        const pset = new Set(!pureRev && reviewList && Array.isArray(reviewList.preset) ? reviewList.preset : []);
        presetRef.current = pset;
        setPresetSet(pset);
        const inReview = pureRev || pset.size > 0;
        pureReviewRef.current = pureRev;
        sessionActiveRef.current = true;
        const arr = Array.isArray(list) ? list : [];
        paperRef.current = arr;
        resultsRef.current = {};
        setPaper(arr);
        setPos(0);
        setAnswers({});
        setResults({});
        setDrafts({});
        setFlags(new Set());
        setPaperTotal(arr.length);
        setLimitSec(timer && timer.limitSec ? timer.limitSec : 0);
        setLeftSec(timer && timer.leftSec != null ? timer.leftSec : 0);
        setPaused(false);
        setTimeUp(false);
        timeUpRef.current = false;
        setOverdueMsg(null);
        drainingRef.current = false;
        setDraining(false);
        setSubmitErr('');
    };
    /** cycle-66：本卷固定题数（抽题时确定；答完即交卷，不自动续抽） */
    const [paperTotal, setPaperTotal] = React.useState(0);
    // ── 补丁：卷计时（限时 + 暂停 + 超时判 0）──
    const [leftSec, setLeftSec] = React.useState(0);
    const [limitSec, setLimitSec] = React.useState(0);
    const [paused, setPaused] = React.useState(false);
    const [timeUp, setTimeUp] = React.useState(false);
    const timeUpRef = React.useRef(false);
    const answersRef = React.useRef({});
    const [overdueMsg, setOverdueMsg] = React.useState(null);
    const [draining, setDraining] = React.useState(false);
    const drainingRef = React.useRef(false);
    const [submitErr, setSubmitErr] = React.useState('');
    // 开表旗标：openPaper 置位。补判 effect 只认它——挡住「setQ 已 commit 而 openPaper 尚未 commit」
    // 的瞬态（left=0 且 q=true），避免开卷瞬间误触发超时补判。
    const openPaper = (n, mode) => {
        const lim = kgPaperLimitSec(n, mode);
        setLimitSec(lim);
        setLeftSec(lim);
        setPaused(false);
        setTimeUp(false);
        setOverdueMsg(null);
    };
    // 计时器（考试中=有卷、未暂停、当前题未判分揭示、不在补判流程）
    React.useEffect(() => {
        if (!q || paused || draining || timeUp || !limitSec || results[posNo] || presetRef.current.has(posNo))
            return;
        const t = setInterval(() => {
            setLeftSec((v) => (v <= 1 ? 0 : v - 1));
        }, 1000);
        return () => clearInterval(t);
    }, [q, posNo, paused, draining, timeUp, limitSec, results]);
    React.useEffect(() => {
        if (leftSec === 0 && limitSec > 0 && q && !paused && !timeUp)
            drainRemaining();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [leftSec, timeUp]);
    // 归零补判：显式事件驱动（interval tick v<=1 时调用），不靠 leftSec==0 的 effect 监听——
    // React 会把 openPaper 的 setLimitSec/setLeftSec 拆成两次 commit（limit 先到、left 后到），
    // 瞬态 left=0 会误触发超时补判（离线测试抓到的真 bug）。
    const drainRemaining = async () => {
        if (timeUpRef.current || drainingRef.current)
            return;
        drainingRef.current = true;
        setLeftSec(0);
        setPaused(false);
        setDraining(true);
        setTimeUp(true);
        timeUpRef.current = true;
        const list = paperRef.current.slice();
        const settledResults = { ...resultsRef.current };
        const settledAnswers = { ...answersRef.current };
        let okCount = 0;
        const targets = [];
        for (let i = 0; i < list.length; i++) {
            const no = i + 1;
            if (!settledResults[no]) targets.push([no, list[i]]);
        }
        const settledList = await Promise.all(targets.map(async ([no, item]) => {
            try {
                const r = await api('/check', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ question: item, answer: '', timeout: true }),
                });
                if (r && !r.error) return [no, { ...r, myAnswer: '', timeout: true, timedOutBlank: true, analysis: r.analysis || item.analysis }];
            } catch { }
            return null;
        }));
        for (const entry of settledList) {
            if (!entry) continue;
            settledAnswers[entry[0]] = '';
            settledResults[entry[0]] = entry[1];
            okCount++;
        }
        setAnswers({ ...settledAnswers });
        setResults({ ...settledResults });
        resultsRef.current = { ...settledResults };
        drainingRef.current = false;
        setDraining(false);
        setOverdueMsg({ total: list.length, blank: okCount });
        setTimeout(() => { try { writeSnapRef.current && writeSnapRef.current(true); } catch { } }, 60);
    };
    const jumpTo = (i) => {
        const arr = paperRef.current;
        if (!arr.length)
            return;
        const next = Math.max(0, Math.min(arr.length - 1, i));
        if (next === pos)
            return;
        setPos(next);
    };
    // 「下一题 →」：优先跳到本题之后第一道未判分的题；都在后方则顺序前进
    const takeNext = () => {
        const arr = paperRef.current;
        const resNow = resultsRef.current || {};
        let next = pos + 1;
        while (next < arr.length && resNow[next + 1])
            next++;
        if (next >= arr.length) {
            const firstOpen = arr.findIndex((_, i) => !resNow[i + 1]);
            if (firstOpen < 0)
                return;
            next = firstOpen;
        }
        jumpTo(next);
    };
    const draw = React.useCallback(async (mod, useSrs, cat) => {
        /**
         * cycle-66：`draw` 现在语义 = **开一张新卷**（固定 N 题）。
         * 原实现开头有「队列还有题 → takeNext() 复用」，那会让「再来一张」变成「下一题」，
         * 用户永远开不了新卷。卷内前进由 `takeNext` 单独负责（见「下一题 →」按钮）。
         */
        // cycle-46（用户确认项②·抽题器收敛）：practice 切到**纯池端点** /api/pool/questions
        //（分层配额 L0 材料组/L1 带图/L2 五维/L3 普通——确定性保障），替代旧 /api/questions
        //（池优先+目录回落双轨）。形状实测：池对象是旧对象超集且同形字段全兼容，
        // SRS 回炉语义由前端 useSrs 走 /api/questions?sort=srs 保留（池端点无错题本语义）。
        //
        // cycle-66（用户要求「改为每次固定几道答题卷」）：抽题即**一张固定 N 题的答题卷**，
        // SRS 与随机抽题同一口径（都走下面同一个 count）。答完这张卷的最后一题 → 提示交卷/再抽一张，
        // 不再「答完一题自动续抽」——那样用户永远不知道这一轮有多少题、什么时候算结束。
        // N 取 10：一次坐下能做完，又不至于每题都要重新点「开始」。
        //
        // cycle-67（用户报「点细分题型没跳到刷题页」）：新增 `cat` 参数——按**题型**刷题。
        // 专题-行测频道的细分题型（片段阅读/法律常识/逻辑判断…）现在直接落到本视图，
        // 带 category 抽一张该题型的卷（而不是把用户丢进「统一题库」的检索页）。
        const modQ = (mod && mod !== '全部模块') ? encodeURIComponent(mod) : '';
        const catQ = cat ? '&category=' + encodeURIComponent(cat) : '';
        const url = useSrs
            ? '/questions?module=' + (modQ || 'all') + '&count=' + PAPER_SIZE + '&sort=srs'
            : '/pool/questions?module=' + (modQ || 'all') + '&count=' + PAPER_SIZE + catQ;
        setDrawBusy(true);
        setEmptyMsg('');
        setFallbackNotice('');
        setActiveKadian('');
        try {
            const data = await api(url);
            if (data && data.error) {
                loadPaper([]);
                setPaperTotal(0);
                setEmptyMsg('抽题失败：' + String(data.error));
                return;
            }
            let list = data.questions || [];
            if (useSrs && list.length < PAPER_SIZE) {
                // Top up a short SRS batch with pool questions so a practice paper is always PAPER_SIZE items
                const have = new Set(list.map((q) => String(q.id || q.canonicalId || q.qid || q.stem)));
                try {
                    const r2 = await api('/pool/questions?module=' + (modQ || 'all') + '&count=' + (PAPER_SIZE + 10) + catQ);
                    const extra = ((r2 && r2.questions) || []).filter((q) => !have.has(String(q.id || q.canonicalId || q.qid || q.stem)));
                    list = list.concat(extra.slice(0, PAPER_SIZE - list.length));
                    if (list.length < PAPER_SIZE && list.length > 0) setFallbackNotice('错题回炉题不足，已从题库补足至 ' + list.length + ' 题');
                } catch (e2) { /* keep partial list */ }
            }
            if (!list.length) {
                if (useSrs) {
                    const r2 = await api('/pool/questions?module=' + (modQ || 'all') + '&count=' + PAPER_SIZE + catQ);
                    const l2 = (r2 && r2.questions) || [];
                    if (l2.length) {
                        setFallbackNotice('该模块暂无到期错题，已自动回落为随机抽题（共 ' + l2.length + ' 题）');
                        setSrs(false);
                        loadPaper(l2);
                        openPaper(l2.length, 'random');
                        
                        return;
                    }
                }
                loadPaper([]);
                setPaperTotal(0);
                setEmptyMsg(useSrs
                    ? '当前范围暂无待回炉错题，随机池也暂无可用题目，可换模块试试。'
                    : (cat ? '题型「' + cat + '」暂无可用题目' : '该模块暂无可用题目'));
                return;
            }
            // 整卷保留：答题卡分母/已答态/跳转都以完整卷为准（不再 slice 收缩）
            loadPaper(list);
            openPaper(list.length, useSrs ? 'srs' : 'random');
            
        }
        catch (e) {
            loadPaper([]);
            setPaperTotal(0);
            setEmptyMsg('抽题异常：' + String((e && e.message) || e));
        }
        finally {
            setDrawBusy(false);
        }
    }, [api, remember]);
    // kg-PLAN-05：按计划卡配额从题库抽混合卷（不走错题回炉 /questions?sort=srs）。
    // 每模块独立请求 /pool/questions?module=..&count=n（池端点上限 50），不足时补抽一次带图/无图池，
    // 按 mix 给定模块顺序拼接（政治→常识→资料→判断→言语→数量）。
    const drawMix = React.useCallback(async (spec, label) => {
        setDrawBusy(true);
        setEmptyMsg('');
        setFallbackNotice('');
        setActiveKadian('');
        setSrs(false);
        try {
            const merged = [];
            const seen = new Set();
            const short = [];
            for (const item of spec) {
                const want = item.count;
                // Pool endpoint caps count at 50 per request: batch requests + dedupe by id until want is filled.
                let got = [];
                const localSeen = new Set();
                for (let round = 0; round < 8 && got.length < want; round++) {
                    const need = Math.min(50, Math.max(want - got.length, 20));
                    const doneDays = round === 0 ? 30 : 0;
                    let list = [];
                    try {
                        const r = await api('/pool/questions?module=' + encodeURIComponent(item.module) + '&count=' + need + '&doneDays=' + doneDays);
                        list = (r && r.questions) || [];
                    } catch (e2) { list = []; }
                    if (!list.length) break;
                    let added = 0;
                    for (const q of list) {
                        const k = String(q.id || q.canonicalId || q.qid || q.stem);
                        if (seen.has(k) || localSeen.has(k)) continue;
                        localSeen.add(k);
                        got.push(q);
                        added++;
                        if (got.length >= want) break;
                    }
                    if (added === 0 && round >= 1) break;
                }
                got = got.filter((q) => {
                    const k = String(q.id || q.canonicalId || q.qid || q.stem);
                    if (seen.has(k)) return false;
                    seen.add(k);
                    return true;
                }).slice(0, want).map((q) => Object.assign({}, q, { module: q.module || item.module, fromWrongBook: false }));
                if (got.length < want) short.push(item.module + ' 差 ' + (want - got.length) + ' 题');
                merged.push(...got);
            }
            if (!merged.length) {
                loadPaper([]);
                setPaperTotal(0);
                setEmptyMsg('题库暂无可用题目，请稍后重试');
                return;
            }
            setMixActive(true);
            loadPaper(merged, { limitSec: kgPaperLimitSec(merged.length, 'random'), leftSec: kgPaperLimitSec(merged.length, 'random') });
            if (short.length) setFallbackNotice('部分模块题量不足：' + short.join('、') + '（本题卷共 ' + merged.length + ' 题）');
            
        } catch (e) {
            loadPaper([]);
            setPaperTotal(0);
            setEmptyMsg('混合卷抽题异常：' + String((e && e.message) || e));
        } finally {
            setDrawBusy(false);
        }
    }, [api, remember]);
    const drawKadian = React.useCallback(async (kad) => {
        if (!kad) return;
        setDrawBusy(true);
        setDrawErrClear();
        try {
            const d = await api('/pool/by-kadian?kadian=' + encodeURIComponent(kad) + '&count=' + PAPER_SIZE);
            const list = (d && d.questions) || [];
            if (list.length) {
                setActiveKadian(kad);
                setSubmitErr('');
                loadPaper(list, { limitSec: kgPaperLimitSec(list.length, 'random'), leftSec: kgPaperLimitSec(list.length, 'random') });
                
            } else {
                setSubmitErr('考点「' + kad + '」暂无更多可抽题目');
            }
        } catch (e) { setSubmitErr('考点抽题失败：' + String((e && e.message) || e)); }
        finally { setDrawBusy(false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, remember]);
    const setDrawErrClear = () => { setSubmitErr(''); setEmptyMsg(''); };
    const mixSpecRef = React.useRef(mixSpec);
    const redrawCurrent = () => (mixActive && mixSpecRef.current.length) ? drawMix(mixSpecRef.current, initialMixLabel) : activeKadian ? drawKadian(activeKadian) : draw(module, srs);
    // ── 整卷做题进度快照：同时存 localStorage（本机重启浏览器可续）与 /memory（跨标签/关页可续）──
    const SNAP_KEY = 'kg-practice-paper-v2';
    const kvGet = (k) => { try { return window.localStorage ? window.localStorage.getItem(k) : null; } catch { return null; } };
    const kvSet = (k, v) => { try { if (window.localStorage) window.localStorage.setItem(k, v); } catch { } };
    const kvDel = (k) => { try { if (window.localStorage) window.localStorage.removeItem(k); } catch { } };
    const snapCheckedRef = React.useRef(false);
    const [bootReady, setBootReady] = React.useState(false);
    const restoredRef = React.useRef(false);
    const flushPendingRef = React.useRef(false);
    const restoredMixRef = React.useRef(null);
    const restoredMixLabelRef = React.useRef(null);
    const sessionActiveRef = React.useRef(false);
    const snapLastSaveRef = React.useRef(0);
    const [resumeTip, setResumeTip] = React.useState('');
    const buildSnap = React.useCallback(() => {
        const list = paperRef.current || [];
        if (!list.length) return null;
        const compactQ = list.map((item) => ({
            id: item.id, module: item.module, type: item.type, difficulty: item.difficulty,
            stem: item.stem, material: item.material || '', options: item.options,
            answer: item.answer || item.correctAnswer || '', correctAnswer: item.correctAnswer || item.answer || '',
            analysis: item.analysis || '',
        }));
        const res = resultsRef.current || {};
        const lv = liveRef.current || {};
        const mixVal = restoredMixRef.current != null ? restoredMixRef.current : (initialMix || '');
        const mixLabelVal = restoredMixLabelRef.current != null ? restoredMixLabelRef.current : (initialMixLabel || '');
        return {
            v: 2, ids: list.map((item) => item.id), qs: compactQ,
            pos: lv.pos || 0, answers: lv.answers || {}, results: res, leftSec: lv.leftSec || 0, limitSec: lv.limitSec || 0, srs: !!lv.srs,
            module: lv.module || module, mix: mixVal, mixLabel: mixLabelVal,
            flags: Array.from(lv.flags || []),
            timeUp: !!lv.timeUp, done: list.length > 0 && list.every((_, i) => !!res[i + 1]),
            reviewDate: pureReviewRef.current ? '' : (reviewRef.current || ''), preset: Array.from(presetRef.current || []),
            at: new Date().toISOString(),
        };
    }, [module, initialMix, initialMixLabel]);
    const liveRef = React.useRef({ pos, answers, results, leftSec, limitSec, srs, module, flags, timeUp });
    liveRef.current = { pos, answers, results, leftSec, limitSec, srs, module, flags, timeUp };
    const writeSnap = React.useCallback((forceRemote) => {
        if (pureReviewRef.current) return;
        if (!sessionActiveRef.current) return;
        const snap = buildSnap();
        if (!snap) return;
        kvSet(SNAP_KEY, JSON.stringify(snap));
        const now = Date.now();
        if (forceRemote || now - snapLastSaveRef.current > 2500) {
            snapLastSaveRef.current = now;
            try {
                Promise.resolve(api('/memory', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ kind: 'practice', data: { session: snap, module: snap.module, question: (paperRef.current || [])[pos] || null } }),
                })).catch(() => { });
            } catch { }
        }
    }, [api, buildSnap]);
    // Restore snapshot: hydrate full paper by ids from pool (original order), fallback to local question payload
    const restoreSnap = React.useCallback(async (snap) => {
        if (!snap || !Array.isArray(snap.ids) || !snap.ids.length) return false;
        if (snap.done || (snap.timeUp && snap.done)) { kvDel(SNAP_KEY); return false; }
        const qs = Array.isArray(snap.qs) ? snap.qs : [];
        const fbById = {};
        qs.forEach((item) => { if (item && item.id != null) fbById[String(item.id)] = item; });
        let remote = [];
        try {
            const r = await api('/pool/questions-by-ids?ids=' + encodeURIComponent(snap.ids.join(',')));
            if (r && Array.isArray(r.questions)) remote = r.questions;
        } catch { }
        const rById = {};
        remote.forEach((item) => { if (item && item.id != null) rById[String(item.id)] = item; });
        const list = snap.ids.map((id) => rById[String(id)] || fbById[String(id)]).filter(Boolean);
        if (!list.length) return false;
        sessionActiveRef.current = true;
        restoredRef.current = true;
        restoredMixRef.current = snap.mix != null ? snap.mix : null;
        restoredMixLabelRef.current = snap.mixLabel != null ? snap.mixLabel : null;
        const lim = Number(snap.limitSec) > 0 ? Number(snap.limitSec) : kgPaperLimitSec(list.length, snap.srs ? 'srs' : 'random');
        const savedLeft = snap.timeUp ? 0 : (Number.isFinite(Number(snap.leftSec)) ? Math.max(1, Number(snap.leftSec)) : lim);
        openPaper(list.length, snap.srs ? 'srs' : 'random');
        loadPaper(list, { limitSec: lim, leftSec: savedLeft });
        setLimitSec(lim);
        setLeftSec(savedLeft);
        setPaperTotal(list.length);
        setSrs(!!snap.srs);
        setModule(snap.module || '混合卷');
        const a = {}, r = {};
        Object.keys(snap.answers || {}).forEach((k) => { a[k] = snap.answers[k]; });
        Object.keys(snap.results || {}).forEach((k) => { r[k] = snap.results[k]; });
        Object.keys(r).forEach((k) => { if (a[k] === undefined) a[k] = (r[k] && r[k].myAnswer) != null ? String(r[k].myAnswer) : ''; });
        setAnswers(a);
        setResults(r);
        resultsRef.current = r;
        setFlags(new Set(snap.flags || []));
        const pset = new Set(Array.isArray(snap.preset) ? snap.preset.map(Number).filter(Boolean) : []);
        presetRef.current = pset;
        setPresetSet(pset);
        pureReviewRef.current = false;
        setReviewDate(snap.reviewDate || '');
        reviewRef.current = snap.reviewDate || '';
        const p0 = Math.max(0, Math.min(list.length - 1, Number(snap.pos) || 0));
        setPos(p0);
        setTimeUp(!!snap.timeUp);
        timeUpRef.current = !!snap.timeUp;
        snapLastSaveRef.current = 0;
        flushPendingRef.current = true;
        setResumeTip('restored');
        return true;
    }, [api]);
    const writeSnapRef = React.useRef(writeSnap);
    React.useEffect(() => { writeSnapRef.current = writeSnap; }, [writeSnap]);
    // Persist snapshot on answer/result/position changes and every 5s while paper active
    React.useEffect(() => {
        if (!paper.length || !sessionActiveRef.current || pureReviewRef.current) return;
        if (flushPendingRef.current) {
            flushPendingRef.current = false;
            writeSnap(true);
            return;
        }
        writeSnap(false);
    }, [paper, answers, results, pos, timeUp, writeSnap]);
    React.useEffect(() => {
        const t = setInterval(() => {
            if (!paper.length || !sessionActiveRef.current || pureReviewRef.current) return;
            writeSnap(false);
        }, 5000);
        return () => clearInterval(t);
    }, [paper, writeSnap]);
    // Clear saved session snapshot when all questions are graded (paper finished)
    React.useEffect(() => {
        if (pureReviewRef.current || !paper.length || !sessionActiveRef.current || pureReviewRef.current) return;
        const done = paper.every((_, i) => !!(resultsRef.current || {})[i + 1]);
        if (done) {
            sessionActiveRef.current = false;
            kvDel(SNAP_KEY);
            try { Promise.resolve(api('/memory', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'practice', data: { session: null, module: module || '', doneAt: new Date().toISOString() } }) })).catch(() => { }); } catch { }
        }
    }, [results, paper, api, module]);
    // Manual "start fresh" helpers mark session active so future answers are snapshotted
    const markSessionStart = () => { sessionActiveRef.current = true; setResumeTip(''); };
    const mixBootRef = React.useRef(false);
    React.useEffect(() => {
        if ((reviewDate && !restoredRef.current) || mixBootRef.current || !mixSpec.length || !bootReady || restoredRef.current)
            return;
        mixBootRef.current = true;
        drawMix(mixSpec, initialMixLabel);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [bootReady]);
    const [drawBusy, setDrawBusy] = React.useState(false);
    const [emptyMsg, setEmptyMsg] = React.useState('');
    const [fallbackNotice, setFallbackNotice] = React.useState('');
    const [activeKadian, setActiveKadian] = React.useState('');
    // v1.7.1：从专题入口带 initialModule 进来时自动抽题（无需再点模块）
    const bootRef = React.useRef(false);
    React.useEffect(() => {
        if ((reviewDate && !restoredRef.current) || mixSpec.length || bootRef.current || !bootReady || restoredRef.current || (!initialModule && !initialSrs) || initialKadian || initialQuestionId || initialCategory)
            return;
        bootRef.current = true;
        const bootMod = initialModule || '全部模块';
        setModule(bootMod);
        draw(bootMod, initialSrs === undefined ? true : !!initialSrs);
    }, [initialModule, initialSrs, initialKadian, initialQuestionId, draw, bootReady]);
    /**
     * cycle-67（用户报「点细分题型没跳到刷题页」）：`initialCategory` 深链——
     * 专题-行测频道的细分题型（片段阅读/法律常识/逻辑判断…）点进来**直接开一张该题型的卷**。
     *
     * 与 initialModule 的差异：模块是「六大模块之一」（判断推理），题型是更细的
     * category（片段阅读属于「言语理解与表达」模块）。两者可同时给出——此时
     * module 用于卷头展示、category 用于精确抽题。
     */
    const bootCatRef = React.useRef(false);
    React.useEffect(() => {
        const cat0 = String(initialCategory || '').trim();
        if (bootCatRef.current || !cat0 || !bootReady || restoredRef.current)
            return;
        bootCatRef.current = true;
        /**
         * ⚠️ 必须同时置 `module`：模块选择页的判据是 `if (!module)`（见下方渲染分支），
         * 只设 category 而 module 仍为空 → 页面停在「选择练习模块」，
         * 用户点题型后看到的是模块列表（**这正是用户报「没跳转到刷题页面」的直接原因**）。
         * 题型归属模块的映射与后端池口径一致（片段阅读/逻辑填空→言语，图形推理→判断分析…）。
         */
        const CAT_MODULE = {
            图形推理: '判断推理', 逻辑判断: '判断推理', 定义判断: '判断推理', 类比推理: '判断推理',
            逻辑填空: '言语理解与表达', 片段阅读: '言语理解与表达', 语句表达: '言语理解与表达',
            数学运算: '数量关系', 资料分析: '资料分析',
            常识判断: '常识判断', 人文常识: '常识判断', 科技常识: '常识判断',
            法律常识: '常识判断', 政治常识: '常识判断', 思维策略: '数量关系',
        };
        const m0 = initialModule || CAT_MODULE[cat0] || '判断推理';
        setModule(m0);
        // 有 category 时用「随机」而非 SRS（题型精练语义，不掺错题回炉的到期队列）
        draw(m0, false, cat0);
    }, [initialCategory, initialModule, draw, bootReady]);
    /**
     * cycle-63：`initialKadian` 深链——「🗄 统一题库 → 练此知识点」直接跳到刷题页并按考点抽题。
     *
     * 背景：这条深链原指向已删除的「深度题库」分区（其视图带 initialKadian 能力）。
     * 分区删除后深链不能失效 → 能力下沉到 practice：挂载即调 /api/pool/by-kadian 取一题。
     * 与 practice 常规抽题的区别：按 kadian 精确命中（不是模块加权），且不排队（单题精练）。
     */
    const kadBootRef = React.useRef(false);
    React.useEffect(() => {
        if (kadBootRef.current || !initialKadian)
            return;
        kadBootRef.current = true;
        let cancelled = false;
        (async () => {
            try {
                const d = await api('/pool/by-kadian?kadian=' + encodeURIComponent(initialKadian) + '&count=' + PAPER_SIZE);
                if (cancelled)
                    return;
                const list = d.questions || [];
                const dq = list[0] || null;
                if (dq) {
                    const mm = dq.module || '判断推理';
                    setModule(mm);
                    setActiveKadian(initialKadian);
                    loadPaper(list, { limitSec: kgPaperLimitSec(list.length, 'random'), leftSec: kgPaperLimitSec(list.length, 'random') });
                    
                }
                else {
                    setSubmitErr('未找到考点「' + initialKadian + '」的题目');
                }
            }
            catch {
                if (!cancelled)
                    setSubmitErr('考点题目加载失败，请重试或从模块选择开始');
            }
        })();
        return () => { cancelled = true; };
    }, [api, initialKadian, remember]);
    // Deep link: practice a single question by canonicalId (from pool detail / search).
    const qidBootRef = React.useRef(false);
    React.useEffect(() => {
        const qid0 = String(initialQuestionId || '').trim();
        if (qidBootRef.current || !qid0)
            return;
        qidBootRef.current = true;
        (async () => {
            try {
                const d = await api('/pool/question?id=' + encodeURIComponent(qid0));
                if (!d || d.error || !d.stem) {
                    setModule('判断推理');
                    setEmptyMsg('未找到该题（' + qid0 + '）：' + String((d && d.error) || '不存在或已下架'));
                    loadPaper([]);
                    return;
                }
                const norm = Object.assign({}, d, { correctAnswer: d.correctAnswer || d.answer });
                setModule(d.module || '判断推理');
                loadPaper([norm], { limitSec: kgPaperLimitSec(1, 'practice'), leftSec: kgPaperLimitSec(1, 'practice') });
            }
            catch (e) {
                setModule('判断推理');
                setEmptyMsg('题目加载失败：' + String((e && e.message) || e));
            }
        })();
    }, [api, initialQuestionId]);
    const bootRestoreRef = React.useRef(false);
    React.useEffect(() => {
        if (bootRestoreRef.current) return;
        bootRestoreRef.current = true;
        const isExplicitDeepLink = !!(initialReviewDate || initialQuestionId || initialCategory || initialKadian);
        (async () => {
            let restored = false;
            if (initialReviewDate) {
                await loadReviewDate(initialReviewDate);
                setBootReady(true);
                return;
            }
            if (!isExplicitDeepLink) {
                // Read local snapshot first, fall back to server memory session (e.g. new tab)
                let localSnap = null;
                try { const raw = kvGet(SNAP_KEY); if (raw) localSnap = JSON.parse(raw); } catch { }
                const fits = (s) => {
                    if (!s || !Array.isArray(s.ids) || !s.ids.length || s.done) return false;
                    if (!initialReviewDate && !initialMix && !initialModule && !initialCategory && !initialKadian && s.reviewDate) return true;
                    if (initialModule && s.module !== initialModule && !(initialModule === '混合卷' && s.mix)) return false;
                    if (mixSpec.length && s.mix && s.mix !== initialMix) return false;
                    if (mixSpec.length && !s.mix) return false;
                    return true;
                };
                let target = fits(localSnap) ? localSnap : null;
                if (!target) {
                    try {
                        const m = await api('/memory');
                        const srvSnap = m && m.memory && m.memory.practice && m.memory.practice.session;
                        if (fits(srvSnap)) target = srvSnap;
                    } catch { }
                }
                if (target) restored = await restoreSnap(target);
            }
            setBootReady(true);
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Fetch extra fresh questions to top up a review day to its planned size (no overlap with done/new ids)
    const drawTopUpQuestions = async (count, excludeIds, mixStr, doneList) => {
        if (count <= 0) return [];
        const seen = new Set((excludeIds || []).map((x) => String(x)));
        (doneList || []).forEach((it) => seen.add(String(it.id)));
        const gotAll = [];
        const addList = (arr, fallbackModule) => {
            for (const q of arr || []) {
                const k = String(q.id || q.canonicalId || q.qid || q.stem);
                if (seen.has(k)) continue;
                seen.add(k);
                gotAll.push(Object.assign({}, q, { module: q.module || fallbackModule || q.module, fromWrongBook: false }));
                if (gotAll.length >= count) return true;
            }
            return gotAll.length >= count;
        };
        const spec = kgParseMix(mixStr);
        // Allocate needed top-up proportionally to mix weights (or evenly across KG_FIXED_ORDER when no mix)
        const alloc = [];
        if (spec.length) {
            const tot = spec.reduce((a, x) => a + x.count, 0) || 1;
            let assigned = 0;
            spec.forEach((x, i) => {
                const n = i === spec.length - 1 ? (count - assigned) : Math.floor(count * x.count / tot + 1e-6);
                assigned += n;
                if (n > 0) alloc.push({ module: x.module, count: n });
            });
        } else {
            alloc.push({ module: '', count });
        }
        for (const a of alloc) {
            const curForMod = gotAll.filter((q) => (a.module ? q.module === a.module : true)).length;
            let need = a.module ? Math.max(0, a.count - curForMod) : (count - gotAll.length);
            for (let round = 0; round < 6 && need > 0 && gotAll.length < count; round++) {
                const reqN = Math.min(50, Math.max(need + 5, 15));
                let list = [];
                try {
                    const modQ = a.module ? ('&module=' + encodeURIComponent(a.module)) : '';
                    // doneDays=0 here because we already exclude doneIds explicitly and want to top up exactly to target
                    const r = await api('/pool/questions?count=' + reqN + modQ + '&doneDays=0');
                    list = (r && r.questions) || [];
                } catch { list = []; }
                if (!list.length) break;
                const before = gotAll.length;
                addList(list, a.module);
                need = a.module ? (count - gotAll.length) : (count - gotAll.length);
                if (gotAll.length - before === 0 && round >= 1) break;
            }
        }
        return gotAll.slice(0, count);
    };
    const loadReviewDate = async (dateStr, opt) => {
        setDrawBusy(true);
        setEmptyMsg('');
        setFallbackNotice('');
        try {
            const r = await api('/pool/done-by-date?date=' + encodeURIComponent(dateStr));
            const list = (r && Array.isArray(r.questions)) ? r.questions : [];
            const records = (r && Array.isArray(r.records)) ? r.records : [];
            const optObj = (opt && typeof opt === 'object') ? opt : { target: Number(opt) || 0, mix: (typeof opt === 'number' ? '' : (opt && opt.mix) || '') };
            let target = Math.max(0, Math.round(Number(optObj.target != null ? optObj.target : initialReviewTarget) || 0));
            let mixStr = optObj.mix || initialReviewMix || '';
            if (!target) {
                // Fallback: fetch plan daily budget for that date's cycle rhythm
                try {
                    const cp = await api('/plan/cycle');
                    const days = (cp && cp.plan && Array.isArray(cp.plan.weekDays)) ? cp.plan.weekDays : [];
                    const wd = days.find((d) => d.date === dateStr);
                    if (wd && Number(wd.warmBudget) > 0) {
                        target = Number(wd.warmBudget);
                        mixStr = mixStr || wd.warmMix || '';
                    } else if (wd && wd.go === 'essay') {
                        target = 0;
                    } else {
                        target = Math.max(list.length, Math.round(Number(cp && cp.spec && (cp.spec.weekdayBudget != null ? cp.spec.weekdayBudget : Math.round((Number(cp.spec.dailyBudget) || 50) * 7 / 5))) || 70));
                    }
                } catch { target = list.length; }
            }
            if (list.length && (target <= list.length)) {
                // Plan target is already met (or smaller): show full review of all done questions in read-only mode
                pureReviewRef.current = true;
                setPresetSet(new Set());
                presetRef.current = new Set();
                const a = {};
                const rs = {};
                list.forEach((it, i) => {
                    const rec = records[i] || {};
                    a[i + 1] = String(rec.userAnswer || '');
                    rs[i + 1] = { isCorrect: !!rec.isCorrect, correctAnswer: String(rec.correctAnswer || it.correctAnswer || ''), analysis: it.analysis || '', review: true, myAnswer: String(rec.userAnswer || '') };
                });
                loadPaper(list, { limitSec: 0, leftSec: 0 }, true);
                setReviewDate(dateStr);
                reviewRef.current = dateStr;
                setModule('历史回看 ' + dateStr);
                setAnswers(a);
                setResults(rs);
                resultsRef.current = rs;
                setResumeTip('');
                sessionActiveRef.current = false;
                return;
            }
            if (!list.length && !target) {
                setReviewDate('');
                reviewRef.current = '';
                pureReviewRef.current = false;
                setEmptyMsg(dateStr + ' 暂无做题记录，已为你抽一套新题');
                setModule('全部模块');
                loadPaper([]);
                draw('全部模块', true);
                return;
            }
            // Target-sized paper: preset done questions (read-only, original answers) + fresh top-up questions
            const presetCount = Math.min(list.length, target);
            const presetQs = list.slice(0, presetCount);
            const excludeIds = list.map((it) => String(it.id));
            const topCount = Math.max(0, target - presetCount);
            const extra = topCount > 0 ? await drawTopUpQuestions(topCount, excludeIds, mixStr, presetQs) : [];
            const merged = presetQs.concat(extra);
            const a = {};
            const rs = {};
            const presetPos = [];
            presetQs.forEach((it, i) => {
                const no = i + 1;
                const rec = records[i] || {};
                const ua = String(rec.userAnswer || '');
                presetPos.push(no);
                a[no] = ua;
                rs[no] = { isCorrect: !!rec.isCorrect, correctAnswer: String(rec.correctAnswer || it.correctAnswer || ''), analysis: it.analysis || '', review: true, preset: true, myAnswer: ua };
            });
            const lim = extra.length ? kgPaperLimitSec(extra.length, 'random') : 0;
            loadPaper(merged, { limitSec: lim, leftSec: lim }, { preset: presetPos });
            pureReviewRef.current = extra.length === 0;
            setReviewDate(dateStr);
            reviewRef.current = dateStr;
            setModule('计划练习 ' + dateStr);
            setMixActive(!!extra.length);
            restoredMixRef.current = mixStr || null;
            restoredMixLabelRef.current = dateStr + ' 计划练习';
            setPaperTotal(target);
            setLimitSec(lim);
            setLeftSec(lim);
            setAnswers(a);
            setResults(rs);
            resultsRef.current = rs;
            setPos(presetQs.length < merged.length ? presetQs.length : 0);
            restoredRef.current = true;
            sessionActiveRef.current = true;
            setResumeTip('');
            setFallbackNotice('已按当天计划生成 ' + target + ' 题：前 ' + presetCount + ' 题为当天已做过的原题（保留答案与解析、锁定不可改），后 ' + extra.length + ' 题为补齐的新题（正常限时计分）。');
        } catch (e) {
            setEmptyMsg('读取当天题目失败：' + String(e && e.message || e));
        } finally {
            setDrawBusy(false);
        }
    };
    // Leave review mode and draw a fresh paper (explicit user choice)
    const startFreshPractice = () => {
        setReviewDate('');
        reviewRef.current = '';
        pureReviewRef.current = false;
        setPresetSet(new Set());
        presetRef.current = new Set();
        restoredRef.current = false;
        setModule('');
        setMixActive(false);
        setEmptyMsg('');
        loadPaper([]);
        draw('全部模块', srs);
    };
    const submit = async () => {
        if (!q || isPresetCurrent || (!sel && !timeUp) || busy || draining)
            return;
        if (timeUpRef.current && !sel && result && !result.timedOutBlank)
            return;
        const no = posNo;
        const rawAns = retryPos[posNo] ? (drafts[posNo] || '') : (sel || '');
        const ans = String(rawAns).split('').sort().join('');
        setBusy(true);
        setSubmitErr('');
        try {
            const r = await api('/check', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question: q, answer: ans, overtime: !!timeUp }),
            });
            if (!r || r.error) {
                setSubmitErr('判分失败：' + String((r && r.error) || '服务无响应，请重试'));
                return;
            }
            const rr = timeUpRef.current ? { ...r, overtime: true, timedOutBlank: false, isOvertimePractice: true } : r;
            if (timeUpRef.current) setRetryPos((m) => ({ ...m, [no]: false }));
            if (!timeUpRef.current) setAnswers((m) => ({ ...m, [no]: ans }));
            setResults((m) => ({ ...m, [no]: { ...rr, myAnswer: ans } }));
            resultsRef.current = { ...resultsRef.current, [no]: rr };
        }
        catch (e) {
            setSubmitErr('判分异常（选项已保留，可重新提交）：' + String((e && e.message) || e));
        }
        finally {
            setBusy(false);
        }
    };
    // 重答本题：清掉本题的判分/答案，回到可作答态（不重复计数）
    const redoCurrent = () => {
        const no = posNo;
        if (presetRef.current.has(no)) return;
        setAnswers((m) => { const n = { ...m }; delete n[no]; return n; });
        setResults((m) => { const n = { ...m }; delete n[no]; return n; });
        const rn = { ...resultsRef.current }; delete rn[no]; resultsRef.current = rn;
        setDrafts((m) => { const n = { ...m }; delete n[no]; return n; });
    };
    // Practice retry after timeout: clears only local display state so user can re-answer; submission uses overtime:true (no double progress/wrong-book)
    const [retryPos, setRetryPos] = React.useState({});
    const startRetryOvertimeAt = (no) => { setRetryPos((m) => ({ ...m, [no]: true })); setDrafts((m) => { const n = { ...m }; delete n[no]; return n; }); };
    const startRetryOvertime = () => {
        setRetryPos((m) => ({ ...m, [posNo]: true }));
        setDrafts((m) => { const n = { ...m }; delete n[posNo]; return n; });
    };
    // 模块选择面板
    if (!module) {
        return (React.createElement("div", null,
        resumeTip && !reviewDate ? React.createElement("div", { "data-kg-resume-tip": "1", style: { margin: '0 0 10px', padding: '8px 12px', borderRadius: 10, background: '#ecfdf5', color: '#047857', fontSize: 12.5, fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
                React.createElement("span", null, '✅ 已恢复上次练习进度：共 ' + paper.length + ' 题，已答 ' + Object.keys(answers || {}).filter((k) => answers[k] != null).length + ' 题'),
                React.createElement("button", { style: { border: 0, background: 'transparent', cursor: 'pointer', color: '#047857' }, onClick: () => setResumeTip('') }, '×')) : null,
            (!initialModule && memLoaded && memData && !memOff && (hasSessionResume(memData) || memData.question))
                ? React.createElement(KgMemBanner, { key: 'kgmem-practice', data: memData, text: resumeBannerText(memData), onResume: async () => {
                        const sess = memData.session;
                        if (sess && Array.isArray(sess.ids) && sess.ids.length && !sess.done) {
                            const ok = await restoreSnap(sess);
                            if (ok) return;
                        }
                        const mq = memData.question;
                        if (!mq) return;
                        setModule(memData.module || '判断推理');
                        openPaper(1, srs ? 'srs' : 'random');
                        loadPaper([mq], { limitSec: kgPaperLimitSec(1, srs ? 'srs' : 'random'), leftSec: kgPaperLimitSec(1, srs ? 'srs' : 'random') });
                    }, onDismiss: () => setMemOff(true) })
                : null,
            React.createElement(Card, { title: React.createElement("span", { onClick: kgGenOnTitleClick, style: { cursor: 'default', userSelect: 'none', display: 'inline-block' }, "data-kg-practice-title": "1" }, '✏️ 选择练习模块') },
                kgGenOpen ? React.createElement("div", { style: { marginBottom: 14, padding: 14, borderRadius: 12, border: '1.5px solid #6366f1', background: '#f5f3ff' }, "data-kg-gen-panel": "1" },
                    React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
                        React.createElement("div", { style: { fontWeight: 800, fontSize: 14, color: '#3730a3' } }, '🔑 专属解锁码生成器（卖家本机）'),
                        React.createElement("button", { style: { ...KV_BTN, background: '#e0e7ff', border: 'none', cursor: 'pointer' }, onClick: kgGenClose, "data-kg-gen-hide": "1" }, '隐藏')
                    ),
                    React.createElement("div", { style: { fontSize: 12, color: '#64748b', marginTop: 6 } }, '粘贴买家机器码生成该机专属解锁码；不填默认使用本机机器码。'),
                    React.createElement("div", { style: { display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' } },
                        React.createElement("input", { value: kgGenMid, onChange: (e) => setKgGenMid(e.target.value), placeholder: '40 位机器码', style: { flex: 1, minWidth: 280, fontFamily: 'monospace', fontSize: 12, padding: '7px 9px', borderRadius: 6, border: '1px solid #a5b4fc' } }),
                        kgGenSelfMid ? React.createElement("button", { style: KV_BTN, onClick: () => setKgGenMid(kgGenSelfMid) }, '填入本机') : null,
                        React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 }, disabled: kgGenBusy, onClick: kgGenRun }, kgGenBusy ? '生成中…' : '生成解锁码')
                    ),
                    kgGenErr ? React.createElement("div", { style: { color: '#dc2626', fontSize: 12, marginTop: 8 } }, kgGenErr) : null,
                    kgGenOut ? React.createElement("div", { style: { marginTop: 8 } },
                        React.createElement("textarea", { readOnly: true, value: kgGenOut, rows: 2, onFocus: (e) => e.target.select(), style: { width: '100%', boxSizing: 'border-box', fontFamily: 'monospace', fontSize: 11, borderRadius: 6, border: '1px solid #a5b4fc', padding: 6 } }),
                        kgGenTip ? React.createElement("div", { style: { fontSize: 12, color: '#059669', marginTop: 4 } }, kgGenTip) : null
                    ) : null
                ) : null,
                React.createElement("div", { style: { display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' } },
                    React.createElement("button", { style: { ...KV_BTN, ...(srs ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setSrs(true) }, '🧠 SRS 智能（错题回炉优先）'),
                    React.createElement("button", { style: { ...KV_BTN, ...(!srs ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setSrs(false) }, '🎲 随机抽题'),
                    React.createElement("button", { style: KV_BTN, disabled: drawBusy, onClick: () => { setModule('全部模块'); draw('全部模块', true); } }, '🔁 全部错题混合回炉')),
                React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 } }, MODULES.map(m2 => React.createElement("div", { key: m2, style: { border: '1.5px solid rgba(148,163,184,.25)', borderRadius: 12, padding: 14, cursor: 'pointer', textAlign: 'center' }, onClick: () => { setModule(m2); loadPaper([]); draw(m2, srs); } },
                    React.createElement("div", { style: { fontWeight: 800, fontSize: 13.5 } }, m2),
                    React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', marginTop: 4 } }, '点击开始'))))),
            stat.done > 0 ? React.createElement(Card, { title: "\u672C\u6B21\u7EC3\u4E60" },
                React.createElement("div", { style: { fontSize: 13 } }, '已答 ' + stat.done + ' 题 · 正确 ' + stat.right + ' 题 · 正确率 ' + Math.round(stat.right / stat.done * 100) + '%')) : null));
    }
    // 题目为空
    if (!q) {
        return (React.createElement("div", null,
            React.createElement("div", { style: { display: "flex", gap: 8, marginBottom: 12 } },
                React.createElement("button", { style: KV_BTN, onClick: () => { setEmptyMsg(""); loadPaper([]); } }, "← 换模块")),
            React.createElement(KgEmpty, { text: emptyMsg || (drawBusy ? "正在抽题…" : "该模块暂无题目，可换「随机抽题」或换模块"), pad: 30 }),
            !drawBusy ? React.createElement("div", { style: { display: "flex", gap: 8, justifyContent: "center", marginTop: 4 } },
                React.createElement("button", { style: KV_BTN, onClick: () => draw(module, false) }, "🎲 改随机抽题"),
                React.createElement("button", { style: KV_BTN, onClick: () => draw(module, true) }, "🧠 重试 SRS 抽题")) : null));
    }
    const answered = !!result;
    const correct = answered && result.isCorrect;
    // cycle-21（issue #1 用户旅程）：上游数据形态限制——2728 道图形推理题的选项
    // 在数据源里就是纯字母 A/B/C/D（选项图未随上游收录）。选项为纯字母时：
    // · 题干带图 或 题型是图形推理 → 选项图缺失提示（图形推理选项必然是图，不依赖 stem 占位）
    // · 旧错题回炉（图片修复前入库，stem 已被旧解析剥图）→ 历史数据提示
    // cycle-22：选项占位计数——含 kgimg:// 的选项不算「纯字母」（选项配图已恢复，不再误报降级提示）
    const optsVals = entries(kgOptionsOf(q.options)).map(([L, t]) => String(t || '').trim());
    const optImgCount = optsVals.filter(v => v.includes('kgimg://')).length;
    const lettersOnly = optsVals.length >= 4 && optsVals.every(v => /^[A-D]$/.test(v));
    const stemHasImg = String(q.stem || '').includes('kgimg://');
    const isTuxingType = /图形推理/.test(String(q.type || '')) && lettersOnly;
    const legacyNoImg = !stemHasImg && /上图|如图|统计图|所示/.test(String(q.stem || ''));
    // kg-UI-10：多选题判定（题型标记 multi / 正确答案多字母）→ 多选可作答
    const qIsMulti = kgIsMultiQuestion(q);
    const kgSubmitHint = qIsMulti ? '本题为多选题——可选择多个选项（需选出全部正确项）' : '请选择一个选项后提交';
    // 全卷是否已全部判分（含超时未答补判）→ 结果卡给「本卷已答完 · 再来一张」
    const allDone = paper.length > 0 && paper.every((_, i) => results[i + 1]);
    const nextOpen = paper.findIndex((_, i) => i !== pos && !results[i + 1]);
    const hasNext = pos < paper.length - 1 || nextOpen >= 0;
    // 选项正下方的作答区（afterOptions 槽）：提交按钮 / 未选提示 / 判分结果卡 + 翻题按钮
    // 与选项同属题目卡内部，不再把「提交判分」「下一题」散落在卡片外面的页面底部。
    const isTimedOutBlank = !!(result && result.timedOutBlank && !retryPos[posNo]);
    const retryingOvertime = !!(timeUp && retryPos[posNo] && !result?.isOvertimePractice);
    const isPresetCurrent = presetSet.has(posNo);
    const answerActions = isPresetCurrent
        ? React.createElement("div", { "data-kg-preset-card": "1", style: { marginTop: 12, paddingTop: 12, borderTop: '1px dashed rgba(148,163,184,.35)' } },
            React.createElement("div", { style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10, fontSize: 12.5 } },
                answered ? React.createElement("span", { style: { fontWeight: 700, color: result.isCorrect ? '#10b981' : '#ef4444' } }, result.isCorrect ? '✅ 当天已做过 · 答对' : '❌ 当天已做过 · 答错') : React.createElement("span", { style: { fontWeight: 700, color: '#64748b' } }, '当天未提交答案'),
                React.createElement("span", { style: { color: result && result.isCorrect ? '#10b981' : (sel ? '#ef4444' : '#64748b'), fontWeight: 700 } }, '当天作答 ' + (sel ? String(sel).split('').join('、') : '未作答')),
                React.createElement("span", { style: { color: '#10b981', fontWeight: 700 } }, '正确答案 ' + String((result && result.correctAnswer) || q.correctAnswer || q.answer || ''))),
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                React.createElement("button", { style: KV_BTN, disabled: pos <= 0, onClick: () => jumpTo(pos - 1) }, '← 上一题'),
                pos < paper.length - 1
                    ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 18px' }, onClick: () => jumpTo(pos + 1) }, '下一题 →')
                    : (() => { const firstOpen = paper.findIndex((_, i) => !results[i + 1] || presetSet.has(i + 1)); const nextNew = paper.findIndex((it, i) => i !== pos && !presetSet.has(i + 1) && !results[i + 1]); return nextNew >= 0 ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 18px' }, "data-kg-go-next-new": "1", onClick: () => jumpTo(nextNew) }, '去答待完成的新题 →') : React.createElement("span", { style: { fontSize: 12, color: '#059669', fontWeight: 700 } }, allDone ? '当天计划已全部完成 🎉' : ''); })(),
                React.createElement("button", { style: KV_BTN, onClick: startFreshPractice }, '🎲 再练一套新题')))
        : retryingOvertime
        ? React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' } },
            React.createElement("button", { className: "kg-navbtn on", disabled: busy || !(drafts[posNo] || ''), style: { padding: '9px ' + '22px', borderRadius: 10 }, onClick: submit }, busy ? '判分中…' : '✅ 提交判分'),
            React.createElement("button", { style: KV_BTN, onClick: () => setRetryPos((m) => ({ ...m, [posNo]: false })) }, '取消练手'),
            !(drafts[posNo] || '') ? React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, '练手模式：只判对错看解析，不重复计入成绩和错题本') : null,
            submitErr ? React.createElement("span", { style: { fontSize: 11.5, color: '#dc2626' } }, submitErr) : null)
        : isTimedOutBlank
        ? React.createElement("div", { "data-kg-timeout-blank-card": "1", style: { marginTop: 12, paddingTop: 12, borderTop: '1px dashed rgba(148,163,184,.35)' } },
            React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 } },
                React.createElement("span", { style: { fontSize: 14, fontWeight: 800, color: '#d97706' } }, '⏰ 超时未答（已判错）'),
                React.createElement("span", { style: { ...KV_TAG, background: 'rgba(239,68,68,.12)', color: '#dc2626' } }, '📕 已计入错题本')),
            React.createElement("div", { style: { display: 'flex', gap: 14, marginBottom: 10, fontSize: 12.5, flexWrap: 'wrap' } },
                React.createElement("span", { style: { color: '#64748b', fontWeight: 700 } }, '你的答案 未作答'),
                React.createElement("span", { style: { color: '#10b981', fontWeight: 700 } }, '正确答案 ' + (result.correctAnswer || result.answer || q.correctAnswer))),
            !q.analysis ? React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } }, '该题无解析') : null,
            React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' } },
                React.createElement("button", { style: KV_BTN, disabled: pos <= 0, onClick: () => jumpTo(pos - 1) }, '← 上一题'),
                hasNext
                    ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 18px' }, onClick: () => takeNext() }, '下一题 →')
                    : null,
                React.createElement("button", { "data-kg-retry-overtime": "1", style: KV_BTN, onClick: startRetryOvertime }, '✏️ 重做本题练手'),
                onGoWrongbook ? React.createElement("button", { style: KV_BTN, onClick: onGoWrongbook }, '去错题本') : null))
        : !answered
        ? React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' } },
            React.createElement("button", { className: "kg-navbtn on", disabled: busy || draining || paused, style: { padding: '9px 22px', borderRadius: 10 }, onClick: submit }, busy || draining ? '判分中…' : '✅ 提交判分'),
            !sel ? React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, kgSubmitHint) : null,
            submitErr ? React.createElement("span", { style: { fontSize: 11.5, color: '#dc2626' } }, submitErr) : null)
        : React.createElement("div", { style: { marginTop: 12, paddingTop: 12, borderTop: '1px dashed rgba(148,163,184,.35)' } },
            React.createElement(Card, { title: correct ? '✅ 回答正确' : '❌ 回答错误' },
                React.createElement("div", { style: { display: 'flex', gap: 10, marginBottom: 10, fontSize: 12.5, flexWrap: 'wrap' } },
                    React.createElement("span", { style: { color: correct ? '#10b981' : '#ef4444', fontWeight: 700 } }, '你的答案 ' + (String((result && result.myAnswer != null) ? result.myAnswer : (sel || '')) === '' ? '未作答' : String((result && result.myAnswer != null) ? result.myAnswer : (sel || '')).split('').join('、'))),
                    React.createElement("span", { style: { color: '#10b981', fontWeight: 700 } }, '正确答案 ' + (result.correctAnswer || result.answer || q.correctAnswer)),
                    result.overtime ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.16)', color: '#b45309' } }, '⏰ 练手作答 · 不计入成绩') : null,
                    result.wrongEvent ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.12)', color: '#6366f1' } }, result.wrongEvent.type === 'mastered' ? '🎉 错题已掌握' : result.wrongEvent.type === 'promoted' ? '⬆ 升箱至 ' + result.wrongEvent.box : '📕 已入错题本') : null),
                !q.analysis ? React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } }, '该题无解析') : null,
                React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' } },
                    React.createElement("button", { style: KV_BTN, disabled: pos <= 0, onClick: () => jumpTo(pos - 1) }, '← 上一题'),
                    hasNext && !allDone
                        ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 18px' }, onClick: () => takeNext() }, '下一题 →')
                        : React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, padding: '8px 18px' }, onClick: () => redrawCurrent() }, '✅ 本卷已答完 · 再来一张'),
                    !timeUp ? React.createElement("button", { style: KV_BTN, onClick: redoCurrent }, '重答本题') : null,
                    onGoWrongbook ? React.createElement("button", { style: KV_BTN, onClick: onGoWrongbook }, '去错题本') : null),
                allDone && !timeUp ? React.createElement("div", { style: { marginTop: 10, padding: '8px 12px', background: 'rgba(16,185,129,.1)', borderRadius: 8, fontSize: 12, color: '#059669' } }, '🎉 本卷（' + paperTotal + ' 题）已全部做完' + (stat.done > stat.right ? '，错题已入错题本' : '')) : null));
    // kg-UI-09：题目区不再被 780px 限宽压窄（用户报「显示面积太窄」）
    return (React.createElement("div", { style: { maxWidth: 1180 } },
            reviewDate ? React.createElement("div", { "data-kg-review-banner": (pureReviewRef.current ? '1' : 'plan'), "data-kg-review-mode": (pureReviewRef.current ? 'readonly' : 'plan'), style: { margin: "0 0 10px", padding: "10px 14px", borderRadius: 10, background: "rgba(99,102,241,.08)", border: "1px solid rgba(99,102,241,.22)", color: "#4338ca", fontSize: 12.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 } },
            React.createElement("span", null, pureReviewRef.current ? ('📖 正在回看 ' + reviewDate + ' 做过的 ' + paper.length + ' 道题（答案与解析已展开，不会重复计入进度）') : ('📋 ' + reviewDate + ' 计划整卷 ' + paper.length + ' 题：已做原题已预填 ' + presetSet.size + ' 题，剩余新题正常作答计分（已完成 ' + Object.keys(results).length + '/' + paper.length + '）')),
            React.createElement("button", { style: KV_BTN, onClick: startFreshPractice }, '🎲 再练一套新题')) : null,
        resumeTip && !reviewDate ? React.createElement("div", { "data-kg-resume-tip": "1", style: { margin: "0 0 10px", padding: "8px 12px", borderRadius: 10, background: "#ecfdf5", color: "#047857", fontSize: 12.5, fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center" } },
                React.createElement("span", null, "✅ 已恢复上次练习进度：共 " + paper.length + " 题，已答 " + Object.keys(answers || {}).filter((k) => answers[k] != null).length + " 题"),
                React.createElement("button", { style: { border: 0, background: "transparent", cursor: "pointer", color: "#047857" }, onClick: () => setResumeTip("") }, "×")) : null,
        React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' } },
            React.createElement("button", { style: KV_BTN, onClick: () => { if (reviewRef.current) { setReviewDate(''); reviewRef.current = ''; pureReviewRef.current = false; setPresetSet(new Set()); presetRef.current = new Set(); sessionActiveRef.current = false; } setMixActive(false); setModule(''); } }, '← 模块'),
            React.createElement("span", { style: KV_TAG }, q.module || module),
            q.type ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(139,92,246,.12)', color: '#8b5cf6' } }, (kgIsMultiType(q.type) ? '☑️ ' : '🔘 ') + kgTypeLabel(q.type)) : null,
            qIsMulti ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.14)', color: '#b45309' } }, '多选题 · 可多选 · 需选全') : null,
            q.fromWrongBook ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(239,68,68,.12)', color: '#ef4444' } }, '📕 错题回炉·箱' + q.box) : null,
            activeKadian ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.14)', color: '#4f46e5' } }, '🎯 考点：' + activeKadian) : null,
            reviewDate ? React.createElement("span", { "data-kg-review-badge": reviewDate, style: { ...KV_TAG, background: 'rgba(245,158,11,.16)', color: '#b45309', fontWeight: 700 } }, pureReviewRef.current ? ('📅 ' + reviewDate + ' 原题回看 · 不计时') : ('📋 ' + reviewDate + ' 计划 ' + paper.length + ' 题 · 已预填 ' + presetSet.size)) : null,
            (mixActive && mixSpec.length && !reviewDate) ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.14)', color: '#047857' } }, '🔥 ' + (initialMixLabel || '混合卷') + ' ' + mixSpec.map((x) => x.module.slice(0, 2) + x.count).join('/') + '（题库抽题）') : null,
            React.createElement("span", { style: { marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-muted)' } }, reviewDate && !pureReviewRef.current ? ('已答 ' + Object.keys(results).length + '/' + paper.length + ' 题') : ('本次限时 ' + stat.timedDone + ' 题 · 对 ' + stat.timedRight)),
            React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, '第 ' + posNo + '/' + (paperTotal || paper.length) + ' 题')),
        fallbackNotice ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', background: 'rgba(245,158,11,.08)', border: '1px solid rgba(245,158,11,.25)', borderRadius: 9, padding: '6px 10px', marginBottom: 8 } }, 'ℹ ' + fallbackNotice) : null,
        React.createElement("div", { style: { position: 'relative' } },
            React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, {
                mode: "practice",
                questions: paper.map((x, i) => ({
                    no: i + 1, score: x.score, type: x.type, module: x.module || module,
                    source: x.source, exam: x.exam, year: x.year, region: x.region, paperFile: x.paperFile,
                    stem: x.stem, options: x.options, answer: x.correctAnswer || x.answer, correctAnswer: x.correctAnswer, requirement: x.requirement, analysis: x.analysis,
                    groupMaterial: x.groupMaterial || '',
                    groupMaterialNo: x.groupMaterialNo || 0,
                    // cycle-43（评审修复 issue #5 后果③）：透传五维标注——API 已供 dims、
                    // 共享卡 QwQuestionCard 已消费 q.dims，但本处组装练习卡时漏传 → 五维块不渲染。
                    dims: x.dims,
                })),
                current: pos, onJump: (i) => jumpTo(i),
                // 答题卡数据源：answers 按位置号记录已提交答案（含超时未答的空串），flags 记录标记
                answers: answers, flags: flags, onToggleFlag: (no) => setFlags((prev) => { const n = new Set(prev); if (n.has(no)) n.delete(no); else n.add(no); return n; }),
                paperMeta: { subject: q.module || module }, selected: (retryingOvertime ? (drafts[posNo] || '') : sel), right: (result && !retryingOvertime) ? (result.correctAnswer || result.answer || q.correctAnswer) : undefined, revealed: (reviewDate || isPresetCurrent) ? true : (retryingOvertime ? false : !!result), disabled: (reviewDate || isPresetCurrent) ? true : (retryingOvertime ? false : (!!result || paused)),
                onSelect: (L) => { if (retryingOvertime || (!result && !paused))
                    setDrafts((prev) => ({ ...prev, [posNo]: qIsMulti ? kgToggleLetters(prev[posNo] || '', L) : L })); },
                afterOptions: answerActions }) }),
            paused && !allDone && !timeUp ? React.createElement("div", { style: { position: 'absolute', inset: 0, background: 'rgba(15,23,42,.88)', borderRadius: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: '#fff', zIndex: 20 } },
                React.createElement("div", { style: { fontSize: 22, fontWeight: 800 } }, '⏸ 计时已暂停'),
                React.createElement("div", { style: { fontSize: 12.5, color: '#cbd5e1' } }, '题干与选项已遮挡，点击「继续」恢复作答'),
                React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 22px' }, onClick: () => setPaused(false) }, '▶ 继续答题')) : null),
        legacyNoImg && !lettersOnly
            ? React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', background: 'rgba(148,163,184,.08)', border: '1px dashed rgba(148,163,184,.3)', borderRadius: 9, padding: '7px 10px', marginTop: 8 } }, 'ℹ 该题引用了图表但题干未携带配图（修复前入库的历史错题，或原文即文字题）——可到「📚 真题卷」查看原卷完整配图。')
            : null,

        timeUp && !allDone ? React.createElement("div", { "data-kg-timeout-banner": "1", style: { margin: '12px 0 4px', padding: '12px 16px', borderRadius: 12, background: 'rgba(245,158,11,.08)', border: '1px solid rgba(245,158,11,.35)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' } },
            React.createElement("div", { style: { fontSize: 12.5, color: '#92400e', lineHeight: 1.7 } },
                React.createElement("div", { style: { fontWeight: 800, fontSize: 13.5 } }, '⏰ 限时时间到 · 限时成绩：答对 ' + stat.timedRight + ' / ' + stat.timedDone + ' 题'),
                React.createElement("div", null, draining ? '正在结算未完成的题目并计入错题本…' : '未做完的题已判错并计入错题本。你可以点击「重做本题练手」继续练习（练手不计分、不重复入错题本）。')),
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                React.createElement("button", { "data-kg-continue-after-timeout": "1", style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 }, onClick: () => { const idx = paper.findIndex((_, i) => results[i + 1] && results[i + 1].timedOutBlank); if (idx >= 0) { jumpTo(idx); startRetryOvertimeAt(idx + 1); } } }, '✏️ 开始练手未做题'),
                React.createElement("button", { style: KV_BTN, onClick: () => redrawCurrent() }, '再来一张新卷'))) : null,
        timeUp && allDone ? React.createElement("div", { "data-kg-timeout-banner": "done", style: { margin: '12px 0 4px', padding: '10px 14px', borderRadius: 12, background: 'rgba(16,185,129,.08)', border: '1px solid rgba(16,185,129,.3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5, color: '#065f46' } },
            React.createElement("span", null, '⏰ 限时成绩：答对 ' + stat.timedRight + ' / ' + stat.timedDone + ' 题 · 超时未答的题已计入错题本'),
            Object.values(results).some((r) => r && r.timedOutBlank) ? React.createElement("button", { style: KV_BTN, onClick: () => { const idx = paper.findIndex((_, i) => results[i + 1] && results[i + 1].timedOutBlank); if (idx >= 0) { jumpTo(idx); startRetryOvertimeAt(idx + 1); } } }, '✏️ 练手超时未做题') : null) : null,
        // Fixed bottom timer bar: stays visible regardless of scroll position
        (limitSec > 0 && !(pureReviewRef.current)) ? React.createElement("div", { "data-kg-timer-bar": "sticky", style: { position: 'sticky', left: 0, width: '100%', boxSizing: 'border-box', marginTop: 12, bottom: 8, zIndex: 9980, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 16px', background: 'var(--surface-card,#fff)', border: '1px solid rgba(99,102,241,.25)', borderRadius: 12, boxShadow: '0 4px 18px rgba(15,23,42,.12)' } },
            React.createElement("span", { style: { fontFamily: 'monospace', fontSize: 14, fontWeight: 800, color: timeUp ? '#b45309' : leftSec <= 60 ? '#ef4444' : 'var(--text-primary,#0f172a)' } }, timeUp ? '⏰ 限时已结束' : '⏱ ' + kgFormatClock(leftSec) + ' / ' + kgFormatClock(limitSec)),
            !allDone && !timeUp ? React.createElement("button", { style: KV_BTN, disabled: draining, onClick: () => setPaused((p) => !p) }, paused ? '▶ 继续' : '⏸ 暂停') : null,
            React.createElement("span", { style: { fontSize: 11, color: 'var(--text-faint)' } }, timeUp ? '限时成绩已锁定（对 ' + stat.timedRight + '/' + stat.timedDone + '）· 超时未答已入错题本' : '限时 ' + Math.round(limitSec / 60) + ' 分钟（' + (srs ? 'SRS 卷 60s/题' : '55s/题') + '）· 超时未答判错入错题本'),
            React.createElement("span", { style: { marginLeft: 'auto', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)' } }, timeUp ? ('限时答完 ' + stat.timedDone + ' 题 · 限时对 ' + stat.timedRight + ' 题') : ('已答 ' + stat.done + '/' + paperTotal + ' 题 · 对 ' + stat.right))) : null,
    ));

}
function KgHistoryImport({ api }) {
    const [kw, setHikw] = React.useState('');
    const [results, setHiResults] = React.useState(null); // 搜索结果
    const [picks, setHiPicks] = React.useState({}); // sig → {question, result}
    const [srcNote, setHiSrc] = React.useState(''); // 书名/页码（可选）
    const [happenedAt, setHiDate] = React.useState(''); // 原始作答日期（可选）
    const [msg, setHiMsg] = React.useState(null); // {ok, text}
    const [batches, setHiBatches] = React.useState(null);
    const [busy, setHiBusy] = React.useState(false);
    const loadBatches = React.useCallback(() => {
        api('/history/batches').then((d) => setHiBatches(d)).catch(() => setHiBatches(null));
    }, [api]);
    React.useEffect(() => { loadBatches(); }, [loadBatches]);
    const doSearch = async () => {
        if (!kw.trim())
            return;
        setHiBusy(true);
        try {
            const d = await api('/history/search?q=' + encodeURIComponent(kw.trim()) + '&limit=12');
            setHiResults(d && d.list ? d : { list: [] });
            setHiPicks({});
        }
        catch (e) {
            setHiMsg({ ok: false, text: '搜索失败: ' + ((e && e.message) || e) });
        }
        finally {
            setHiBusy(false);
        }
    };
    const pick = (item, result) => {
        setHiPicks((p) => {
            const next = Object.assign({}, p);
            if (result === 'none')
                delete next[item.contentSig];
            else
                next[item.contentSig] = { question: item, result, contentSig: item.contentSig };
            return next;
        });
    };
    const submit = async () => {
        const list = Object.values(picks);
        if (!list.length) {
            setHiMsg({ ok: false, text: '先在候选里标记对/错' });
            return;
        }
        setHiBusy(true);
        try {
            const entries = list.map((x) => ({
                contentSig: x.contentSig, question: x.question, result: x.result,
                source: srcNote.trim() || null, happenedAt: happenedAt || null,
            }));
            const r = await api('/history/entries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entries, source: srcNote.trim() || null }) });
            if (r && r.error) {
                setHiMsg({ ok: false, text: r.error });
            }
            else {
                setHiMsg({ ok: true, text: '已补录 ' + r.accepted + ' 题（批次 ' + String(r.batchId || '').slice(0, 12) + '）'
                        + (r.conflicts && r.conflicts.length ? ' · 冲突跳过 ' + r.conflicts.length + ' 题' : '')
                        + (r.rejected && r.rejected.length ? ' · 无效 ' + r.rejected.length + ' 题' : '')
                        + ' · 错题已进错题本（历史练习不计入今日新刷）' });
                setHiPicks({});
                setHiResults(null);
                setHikw('');
                setHiSrc('');
                setHiDate('');
                loadBatches();
            }
        }
        catch (e) {
            setHiMsg({ ok: false, text: '补录失败: ' + ((e && e.message) || e) });
        }
        finally {
            setHiBusy(false);
        }
    };
    const undoBatch = async (id) => {
        setHiBusy(true);
        try {
            const r = await api('/history/undo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ batchId: id }) });
            setHiMsg(r && r.error ? { ok: false, text: r.error } : { ok: true, text: '已撤销批次：移除 ' + (r.removedHistory || 0) + ' 条历史 + ' + (r.removedWrong || 0) + ' 条错题' });
            loadBatches();
        }
        catch (e) {
            setHiMsg({ ok: false, text: '撤销失败: ' + ((e && e.message) || e) });
        }
        finally {
            setHiBusy(false);
        }
    };
    const pickList = Object.values(picks);
    return (React.createElement(Card, { title: "\uD83D\uDCE5 \u7EB8\u8D28\u5237\u9898\u8865\u5F55\uFF08\u628A\u7EB8\u4E0A\u7684\u5BF9\u9519\u8BB0\u8FDB\u7CFB\u7EDF\uFF09" },
        React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 } }, '① 输入题干关键词搜现有题库 → ② 核对候选（题干/选项/来源）→ ③ 标记 已做对/已做错/结果未知 → ④ 保存（错题自动进错题本，同批次可撤销）。原始日期未知可留空。'),
        React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } },
            React.createElement("input", { value: kw, onChange: (e) => setHikw(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter')
                    doSearch(); }, placeholder: "\u9898\u5E72\u5173\u952E\u8BCD\uFF0C\u5982\u300C\u6797\u4EA7\u54C1\u51FA\u53E3\u300D\u300C\u6A21\u6001\u547D\u9898\u300D", style: { flex: '1 1 260px', padding: '7px 11px', borderRadius: 9, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 12, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }),
            React.createElement("button", { style: { ...KV_BTN, padding: '7px 14px' }, onClick: doSearch, disabled: busy }, busy ? '…' : '🔍 搜索候选')),
        results ? React.createElement("div", { style: { marginBottom: 8 } }, results.list && results.list.length
            ? results.list.map((it) => {
                const picked = picks[it.contentSig];
                const stemPlain = String(it.stem || '').slice(0, 110);
                return (React.createElement("div", { key: it.contentSig, style: { border: '1.5px solid ' + (picked ? '#6366f1' : 'rgba(148,163,184,.25)'), borderRadius: 10, padding: '9px 11px', marginBottom: 6, background: picked ? 'rgba(99,102,241,.05)' : 'transparent' } },
                    React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 } },
                        React.createElement("span", { style: KV_TAG }, it.module || ''),
                        it.matchSource ? React.createElement("span", { style: { ...KV_TAG, fontSize: 9.5 } }, it.matchSource === 'naoku' ? '深度题库' : '真题库') : null,
                        it.year ? React.createElement("span", { style: { ...KV_TAG, fontSize: 9.5 } }, String(it.year)) : null,
                        picked ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.12)', color: '#4338ca', fontSize: 9.5 } }, '已标记: ' + (picked.result === 'right' ? '做对' : picked.result === 'wrong' ? '做错' : '结果未知')) : null),
                    React.createElement("div", { style: { fontSize: 12, lineHeight: 1.6 } }, stemPlain + (String(it.stem || '').length > 110 ? '…' : '')),
                    React.createElement("div", { style: { display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' } },
                        React.createElement("button", { style: { ...KV_BTN, fontSize: 10.5, ...(picked && picked.result === 'right' ? { background: 'rgba(16,185,129,.14)', color: '#059669', borderColor: '#10b981' } : {}) }, onClick: () => pick(it, 'right') }, '✓ 已做对'),
                        React.createElement("button", { style: { ...KV_BTN, fontSize: 10.5, ...(picked && picked.result === 'wrong' ? { background: 'rgba(239,68,68,.14)', color: '#dc2626', borderColor: '#ef4444' } : {}) }, onClick: () => pick(it, 'wrong') }, '✗ 已做错'),
                        React.createElement("button", { style: { ...KV_BTN, fontSize: 10.5, ...(picked && picked.result === 'unknown' ? { background: 'rgba(245,158,11,.14)', color: '#b45309', borderColor: '#f59e0b' } : {}) }, onClick: () => pick(it, 'unknown') }, '? 结果未知'))));
            })
            : React.createElement("div", { style: { fontSize: 12, color: 'var(--text-faint)', padding: '10px 0' } }, '未找到含该关键词的题目——换个更短的关键词试试')) : null,
        pickList.length ? React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(99,102,241,.06)', border: '1px solid rgba(99,102,241,.18)' } },
            React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700, color: '#4338ca' } }, '待补录 ' + pickList.length + ' 题'),
            React.createElement("input", { value: srcNote, onChange: (e) => setHiSrc(e.target.value), placeholder: "\u7EB8\u8D28\u6765\u6E90\uFF08\u4E66\u540D\u00B7\u9875\u7801\uFF0C\u53EF\u9009\uFF09", style: { flex: '1 1 180px', padding: '5px 9px', borderRadius: 8, border: '1px solid rgba(148,163,184,.3)', fontSize: 11, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }),
            React.createElement("input", { value: happenedAt, onChange: (e) => setHiDate(e.target.value), placeholder: "\u539F\u59CB\u4F5C\u7B54\u65E5\u671F YYYY-MM-DD\uFF08\u53EF\u9009\uFF09", style: { flex: '1 1 180px', padding: '5px 9px', borderRadius: 8, border: '1px solid rgba(148,163,184,.3)', fontSize: 11, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }),
            React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700, padding: '6px 14px' }, onClick: submit, disabled: busy }, busy ? '保存中…' : '💾 保存补录')) : null,
        msg ? React.createElement("div", { style: { fontSize: 11.5, marginTop: 8, color: msg.ok ? '#059669' : '#dc2626' } }, (msg.ok ? '✓ ' : '⚠ ') + msg.text) : null,
        batches && batches.importedTotal > 0
            ? React.createElement("div", { style: { marginTop: 10, borderTop: '1px dashed rgba(148,163,184,.2)', paddingTop: 8 } },
                React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 } }, '累计补录 ' + batches.importedTotal + ' 题 · 近 ' + (batches.batches || []).length + ' 批（可撤销窗口 30 批）'),
                (batches.batches || []).slice(0, 5).map((b) => React.createElement("div", { key: b.batchId, style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 10.5, color: 'var(--text-muted)', padding: '2px 0' } },
                    React.createElement("span", { style: { fontFamily: 'monospace' } }, String(b.batchId).slice(0, 14)),
                    React.createElement("span", null, b.count + ' 题'),
                    b.source ? React.createElement("span", null, '· ' + String(b.source).slice(0, 24)) : null,
                    React.createElement("button", { style: { ...KV_BTN, fontSize: 9.5, marginLeft: 'auto', color: '#dc2626', borderColor: 'rgba(239,68,68,.4)' }, onClick: () => undoBatch(b.batchId), disabled: busy }, '↩ 撤销此批'))))
            : null));
}
/**
 * NativeWrongbookView — 错题本工作台（cycle-33 issue#3 完善重写）
 * 新增：① 模块/状态筛选条 ② 「SRS 回炉」跳刷题（srs=1 直达回炉抽题）
 *       ③ 内嵌纸质补录卡（KgHistoryImport 复用——用户收「错题已进错题本」提示后
 *          回错题本能直接再补录，不再要去深度题库页找入口）④ 条目展开全文。
 * 保留：统计双卡 / SRS 箱位 / 出处标签 / mastered 灰化（cycle-21 形态不变）。
 */
export function NativeWrongbookView({ api, onGoPractice }) {
    const [wb, setWb] = React.useState(null);
    const [err, setErr] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    const [modFilter, setModFilter] = React.useState('');
    const [stateFilter, setStateFilter] = React.useState('all');
    const [expanded, setExpanded] = React.useState({}); // sig → 展开全文
    const [importOpen, setImportOpen] = React.useState(false);
    React.useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api('/wrong')
            .then((d) => { if (!cancelled) {
            setWb(d);
            setErr(null);
        } })
            .catch((e) => { if (!cancelled)
            setErr(String((e && e.message) || e)); })
            .finally(() => { if (!cancelled)
            setLoading(false); });
        return () => { cancelled = true; };
    }, [api]);
    if (loading)
        return React.createElement(KgLoad, { flex: true });
    if (err || !wb)
        return React.createElement(KgErr, { msg: err || '无数据', label: "\u9519\u9898\u672C\u52A0\u8F7D\u5931\u8D25" });
    const { wrong, summary } = wb;
    const tagStyle = { background: '#eef2ff', color: '#4338ca', padding: '2px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600 };
    // cycle-33 筛选：模块 chips（来源=条目里出现过的模块，确定性）+ 状态三态
    const modulesAll = Array.from(new Set((wrong || []).map((w) => String(w.module || '未知')))).sort();
    const filtered = (wrong || []).filter((w) => {
        if (modFilter && String(w.module || '未知') !== modFilter)
            return false;
        if (stateFilter === 'open' && w.mastered)
            return false;
        if (stateFilter === 'mastered' && !w.mastered)
            return false;
        return true;
    });
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12, marginBottom: 14 } },
            React.createElement(Stat, { v: (summary && summary.open) || 0, l: "\uD83D\uDD25 \u5F85\u6D88\u706D", color: "#ef4444" }),
            React.createElement(Stat, { v: (summary && summary.mastered) || 0, l: "\u2705 \u5DF2\u638C\u63E1", color: "#10b981" })),
        React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' } },
            onGoPractice ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 }, onClick: () => onGoPractice({ srs: 1 }), "data-kg-wb-srs": "1", title: "\u8DF3\u5230\u5237\u9898\u9875\u7684 SRS \u667A\u80FD\u56DE\u7089\uFF08\u672A\u638C\u63E1\u9519\u9898\u6700\u4E45\u672A\u590D\u4E60\u4F18\u5148\uFF09" }, '🔁 SRS 回炉复习') : null,
            React.createElement("button", { style: { ...KV_BTN, ...(importOpen ? { background: 'rgba(99,102,241,.12)', borderColor: 'rgba(99,102,241,.5)', color: '#4f46e5', fontWeight: 700 } : {}) }, onClick: () => setImportOpen((v) => !v), "data-kg-wb-import": "1" }, importOpen ? '▲ 收起纸质补录' : '📥 纸质刷题补录'),
            React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, (filtered || []).length + ' / ' + (wrong || []).length + ' 条')),
        importOpen ? React.createElement("div", { style: { marginBottom: 14 } },
            React.createElement(KgHistoryImport, { api: api })) : null,
        React.createElement(KgChips, { items: [
                { key: '', text: '全部模块', active: modFilter === '' },
                ...modulesAll.map((m) => ({ key: m, text: m, active: modFilter === m })),
            ], onPick: k => setModFilter(k) }),
        React.createElement(KgChips, { items: [['all', '全部'], ['open', '🔥 待消灭'], ['mastered', '✅ 已掌握']]
                .map(([k, label]) => ({ key: String(k), text: String(label), active: stateFilter === String(k),
                style: stateFilter === String(k) ? { background: 'linear-gradient(135deg,#f59e0b,#f97316)', color: '#fff', border: 0 } : {} })), onPick: k => setStateFilter(k) }),
        !(filtered || []).length && React.createElement("div", { style: { textAlign: 'center', padding: 40, color: 'var(--text-muted)' } }, !(wrong || []).length ? '🎉 错题本空空如也 — 保持！' : '当前筛选无条目 — 试试放宽模块/状态筛选'),
        (filtered || []).map((w) => React.createElement("div", { key: w.sig, style: { border: '1.5px solid rgba(148,163,184,.3)', borderRadius: 12, padding: '13px 15px', marginBottom: 9, background: 'var(--surface-card,#fff)', opacity: w.mastered ? .6 : 1 } },
            React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' } },
                React.createElement("span", { style: tagStyle }, w.module),
                React.createElement("span", { style: tagStyle }, '错' + w.wrongCount + '次'),
                (w.source || w.exam) ? React.createElement("span", { style: { ...tagStyle, background: 'rgba(99,102,241,.1)', color: '#4338ca' } }, '📌 ' + ([w.exam || w.paperFile, w.year].filter(Boolean).join(' · ') || w.module)) : null,
                w.fromImport ? React.createElement("span", { style: { ...tagStyle, background: 'rgba(16,185,129,.12)', color: '#059669' } }, '📥 纸质补录') : null,
                React.createElement("span", { title: 'SRS 箱位 ' + w.box + '/5', style: { display: 'inline-flex', gap: 3 } }, Array.from({ length: 5 }, (_, i) => React.createElement("i", { key: i, style: { width: 7, height: 7, borderRadius: '50%', background: i < w.box ? (w.mastered ? '#10b981' : '#6366f1') : 'rgba(148,163,184,.3)' } }))),
                w.mastered ? React.createElement("span", { style: { color: '#10b981', fontSize: 11, fontWeight: 700 } }, '已掌握') : null),
            React.createElement("div", { style: { fontSize: 12.5, lineHeight: 1.65, maxHeight: expanded[w.sig] ? 'none' : 66, overflow: 'hidden', cursor: 'pointer' }, onClick: () => setExpanded((m) => ({ ...m, [w.sig]: !m[w.sig] })), title: expanded[w.sig] ? '点击收起' : '点击展开全文' },
                React.createElement(RichText, { text: w.stem })),
            expanded[w.sig] ? React.createElement("div", { style: { marginTop: 10, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,.3)', fontSize: 12.5 } },
                (() => {
                    const opts = kgOptionsOf(w.options || {});
                    const ks = Object.keys(opts);
                    return ks.length ? React.createElement("div", { style: { marginBottom: 8 } }, ks.map((k) => React.createElement("div", { key: k, style: { padding: '3px 0' } }, React.createElement("b", null, k + '. '), React.createElement(RichText, { text: opts[k] })))) : null;
                })(),
                w.correctAnswer ? React.createElement("div", { style: { color: '#059669', fontWeight: 700, marginBottom: 6 } }, '正确答案：' + String(w.correctAnswer).split('').join('、')) : null,
                w.analysis ? React.createElement(AnalysisRichText, { text: w.analysis, fontSize: 12.5 }) : null,
                React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' } },
                    onGoPractice && w.module ? React.createElement("button", { style: KV_BTN, onClick: () => onGoPractice({ module: w.module }) }, '✏️ 练此模块') : null,
                    w.canonicalId && onGoPractice ? React.createElement("button", { style: KV_BTN, onClick: () => onGoPractice({ questionId: w.canonicalId }) }, '🎯 重答本题') : null,
                    React.createElement("button", { style: { ...KV_BTN, color: '#b91c1c', borderColor: 'rgba(239,68,68,.35)' }, onClick: async (ev) => {
                        ev.stopPropagation();
                        const r = await api('/wrong/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sig: w.sig }) });
                        if (r && r.removed) {
                            setWb((prev) => prev ? Object.assign({}, prev, { wrong: (prev.wrong || []).filter((x) => x.sig !== w.sig) }) : prev);
                        }
                    } }, '🗑 移出错题本'))) : null,
            !expanded[w.sig] && String(w.stem || '').length > 90
                ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 3, cursor: 'pointer' }, onClick: () => setExpanded((m) => ({ ...m, [w.sig]: true })) }, '… 展开全文')
                : null))));
}
export function NativeTuxingView({ api }) {
    const [cats, setCats] = React.useState(null);
    const [cat, setCat] = React.useState('');
    const [list, setList] = React.useState(null);
    const [idx, setIdx] = React.useState(0);
    const [sel, setSel] = React.useState('');
    const [revealed, setRevealed] = React.useState(false);
    const [stat, setStat] = React.useState({ done: 0, right: 0 });
    const [busy, setBusy] = React.useState(false);
    const [pageOffset, setPageOffset] = React.useState(0);
    const [txErr, setTxErr] = React.useState('');
    const [doneIds, setDoneIds] = React.useState(() => new Set());
    const TX_PAGE = 20;
    // cycle-15：图形推理记忆（规律类型 + 题号 + idx；hook 数恒定，R9）
    const { data: memData, loaded: memLoaded, save: memSave } = useKgMem(api, 'tuxing');
    const [memOff, setMemOff] = React.useState(false);
    React.useEffect(() => {
        api('/tuxing/cats').then((d) => setCats(d)).catch(() => setCats({ ready: false, cats: [] }));
    }, [api]);
    const load = React.useCallback(async (c, resumeIdx, offset, resetStat) => {
        setBusy(true);
        setTxErr('');
        const off = Math.max(0, Number(offset) || 0);
        try {
            const d = await api('/tuxing/list?limit=' + TX_PAGE + '&offset=' + off + (c ? '&cat=' + encodeURIComponent(c) : ''));
            if (d && d.error) {
                setTxErr('加载失败：' + String(d.error));
                setList({ total: 0, questions: [] });
                return;
            }
            if (!d || !(d.questions || []).length) {
                // If requesting past the end, wrap to the first page of this category.
                if (off > 0) {
                    await load(c, 0, 0, false);
                    return;
                }
                setTxErr('该分类暂无图推题目');
            }
            setList(d || { total: 0, questions: [] });
            setPageOffset(off);
            const len = ((d && d.questions) || []).length;
            const ri = Number(resumeIdx) > 0 ? Math.min(Math.floor(Number(resumeIdx)), Math.max(0, len - 1)) : 0;
            setIdx(ri);
            setSel('');
            setRevealed(false);
            if (resetStat) setStat({ done: 0, right: 0 });
        }
        catch (e) {
            setTxErr('加载异常：' + String((e && e.message) || e));
            setList({ total: 0, questions: [] });
        }
        finally {
            setBusy(false);
        }
    }, [api]);
    // cycle-15：翻题即记忆（写「上次练到 xx 类 · 第 N 题」；save 稳定引用，不引发循环）
    React.useEffect(() => {
        const cur = list && list.questions ? list.questions[idx] : null;
        if (cur)
            memSave({ cat, catName: cur.catName || '', no: cur.no || 0, idx });
    }, [idx, list, cat, memSave]);
    let q = list && list.questions ? list.questions[idx] : null;
    if (list && !q) q = { catName: '', no: 0, imgUrl: '', ans: '', exp: '', acc: '', trap: '' };
    if (!cats)
        return React.createElement(KgLoad, { label: "\u52A0\u8F7D\u56FE\u5F62\u63A8\u7406\u9898\u5E93\u2026" });
    if (!cats.ready) {
        return (React.createElement(Card, { title: "\uD83D\uDD37 \u56FE\u5F62\u63A8\u7406\u4E13\u9879" },
            React.createElement("div", { style: { fontSize: 13, color: '#f59e0b' } }, '⚠️ gk-tuxing 数据不可用（assets/data.js 缺失）'),
            React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)', marginTop: 8 } }, '回落方案：用「🗄 统一题库」按规律检索，或「✏️ 行测刷题」。')));
    }
    // ── 分类选择页 ──
    if (!list) {
        return (React.createElement("div", null,
            (memLoaded && memData && memData.cat !== undefined && !memOff)
                ? React.createElement(KgMemBanner, { key: 'kgmem-tuxing', data: memData, text: '上次练到「' + (memData.catName || memData.cat || '未记录规律') + '」' + (memData.no ? ' · 第 ' + memData.no + ' 题' : ''), onResume: () => { const g = Number(memData.gidx != null ? memData.gidx : memData.idx) || 0; const off = Math.floor(g / TX_PAGE) * TX_PAGE; setCat(memData.cat || ''); load(memData.cat || '', g % TX_PAGE, off, false); }, onDismiss: () => setMemOff(true) })
                : null,
            React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10, marginBottom: 14 } },
                React.createElement(Stat, { v: cats.total, l: "\u56FE\u5F62\u63A8\u7406\u771F\u9898", color: "#6366f1" }),
                React.createElement(Stat, { v: cats.cats.length, l: "\u89C4\u5F8B\u7C7B\u578B", color: "#8b5cf6" }),
                React.createElement(Stat, { v: "13 \u7C7B", l: "\u6309\u89C4\u5F8B\u5206\u7C7B", color: "#10b981" })),
            React.createElement(Card, { title: "\uD83D\uDD37 \u9009\u62E9\u89C4\u5F8B\u7C7B\u578B\uFF08\u6309\u9898\u91CF\u6392\u5E8F\uFF09" },
                React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 } },
                    React.createElement("button", { style: { ...KV_BTN, ...(cat === '' ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => { setCat(''); load('', 0, 0, true); } }, '全部 ' + cats.total)),
                React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 } }, cats.cats.map((c) => React.createElement("div", { key: c.cat, style: { border: '1.5px solid rgba(148,163,184,.25)', borderRadius: 12, padding: 14, cursor: 'pointer', textAlign: 'center' }, onClick: () => { setCat(c.cat); load(c.cat, 0, 0, true); } },
                    React.createElement("div", { style: { fontWeight: 800, fontSize: 14 } }, c.name),
                    React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', marginTop: 4 } }, c.count + ' 题')))),
                React.createElement("div", { style: { fontSize: 11, color: 'var(--text-faint)' } }, busy ? '加载中…' : '点击规律类型开始专项练习'))));
    }
    // ── 答题页 ──
    const total = list.total || 0;
    const pct = stat.done ? Math.round(stat.right / stat.done * 100) : 0;
    const safeQ = q || { catName: (cats.cats.find((x) => x.cat === cat) || {}).name || cat || '图形推理', no: 0 };
    const gIdx = pageOffset + idx + 1;
    const header = (React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' } },
        React.createElement("button", { style: KV_BTN, onClick: () => { setList(null); setSel(''); setRevealed(false); setTxErr(''); } }, '← 换规律'),
        React.createElement("span", { style: KV_TAG }, safeQ.catName || '图形推理'),
        safeQ.src ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(139,92,246,.12)', color: '#8b5cf6' } }, safeQ.src) : null,
        React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, '第 ' + gIdx + ' / ' + total + ' 题'),
        busy ? React.createElement("span", { style: { fontSize: 11.5, color: '#6366f1' } }, '加载中…') : null,
        React.createElement("span", { style: { marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-muted)' } }, '已练 ' + stat.done + ' 题 · 对 ' + stat.right + (stat.done ? ' · ' + pct + '%' : ''))));

    // 选项（图片题：选项文字在题干图内，这里只给 A/B/C/D 按钮）
    const optRows = ['A', 'B', 'C', 'D'].map((L) => {
        const isRight = revealed && L === q.ans;
        const isWrong = revealed && L === sel && L !== q.ans;
        const chosen = !revealed && L === sel;
        const border = isRight ? '#10b981' : isWrong ? '#ef4444' : chosen ? '#6366f1' : 'rgba(148,163,184,.3)';
        const bg = isRight ? 'rgba(16,185,129,.09)' : isWrong ? 'rgba(239,68,68,.08)' : chosen ? 'rgba(99,102,241,.08)' : 'transparent';
        const badge = isRight ? '#10b981' : isWrong ? '#ef4444' : chosen ? '#6366f1' : 'rgba(148,163,184,.15)';
        return (React.createElement("div", { key: L, style: { width: 54, height: 54, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid ' + border, background: bg, borderRadius: 12, cursor: revealed ? 'default' : 'pointer', fontWeight: 800, fontSize: 18, color: isRight || isWrong || chosen ? '#fff' : 'inherit' }, onClick: () => { if (!revealed)
                setSel(L); } },
            React.createElement("span", { style: { background: badge, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, color: isRight || isWrong || chosen ? '#fff' : 'inherit' } }, L)));
    });
    // 解析区（答案 + 思路 + 分析 + 陷阱）
    const dims = [];
    if (revealed) {
        dims.push(React.createElement("div", { key: "ans", style: { marginBottom: 10, padding: 12, background: q.ans === sel ? 'rgba(16,185,129,.08)' : 'rgba(239,68,68,.06)', borderRadius: 10 } },
            React.createElement("div", { style: { fontWeight: 700, fontSize: 13, marginBottom: 4, color: q.ans === sel ? '#10b981' : '#ef4444' } }, q.ans === sel ? '✅ 回答正确' : '❌ 回答错误（你选 ' + (sel || '—') + '）'),
            React.createElement("div", { style: { fontSize: 12.5 } }, '正确答案：' + q.ans + (q.fmt ? ' · ' + q.fmt : ''))));
        if (q.exp)
            dims.push(React.createElement("div", { key: "exp", style: { marginBottom: 10, padding: 12, background: 'rgba(14,165,233,.06)', borderRadius: 10, borderLeft: '3px solid #0ea5e9' } },
                React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: '#0ea5e9' } }, '🧠 解题思路（本站原创）'),
                React.createElement(RichText, { text: q.exp })));
        if (q.acc)
            dims.push(React.createElement("div", { key: "acc", style: { marginBottom: 10, padding: 12, background: 'rgba(139,92,246,.06)', borderRadius: 10, borderLeft: '3px solid #8b5cf6' } },
                React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: '#8b5cf6' } }, '🔍 图形分析'),
                React.createElement(RichText, { text: q.acc })));
        if (q.trap)
            dims.push(React.createElement("div", { key: "trap", style: { padding: 12, background: 'rgba(245,158,11,.08)', borderRadius: 10, borderLeft: '3px solid #f59e0b' } },
                React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: '#f59e0b' } }, '⚠️ 易错陷阱'),
                React.createElement(RichText, { text: q.trap })));
    }
const prevBtn = React.createElement("button", { style: KV_BTN, disabled: pageOffset + idx <= 0 || busy, onClick: () => {
                if (idx > 0) { setIdx(idx - 1); setSel(''); setRevealed(false); }
                else load(cat, TX_PAGE - 1, Math.max(0, pageOffset - TX_PAGE), false);
            } }, '← 上一题');
    const nextBtn = React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 20px' }, disabled: busy || !q.imgUrl, onClick: () => {
                if (idx < (list.questions.length - 1)) { setIdx(idx + 1); setSel(''); setRevealed(false); }
                else { load(cat, 0, pageOffset + TX_PAGE, false); }
            } }, (idx < (list.questions.length - 1)) ? '下一题 →' : (pageOffset + TX_PAGE < total ? '下一组 →' : '本类已到底 · 回到第一组 →'));
    const actionRow = revealed
        ? React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' } },
            prevBtn, nextBtn,
            React.createElement("button", { style: KV_BTN, onClick: () => { setSel(''); setRevealed(false); } }, '重做本题'))
        : React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 14, alignItems: 'center', flexWrap: 'wrap' } },
            prevBtn, nextBtn,
            React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, sel ? '' : '先选一个答案，也可直接翻题'));
    return (React.createElement("div", null,
        header,
        txErr ? React.createElement("div", { style: { marginBottom: 12, padding: '9px 12px', borderRadius: 9, background: 'rgba(239,68,68,.08)', color: '#dc2626', fontSize: 12 } }, txErr) : null,
        React.createElement(Card, { title: '第 ' + q.no + ' 题 · ' + q.catName },
            React.createElement(SourceBadge, { ...{ source: q.source || 'gk-tuxing', exam: q.src, paperFile: q.src ? String(q.src).replace(/\.md$/, '') : null } }),
            React.createElement("img", { src: q.imgUrl, alt: "\u56FE\u5F62\u63A8\u7406\u9898", style: { maxWidth: '100%', maxHeight: 340, display: 'block', margin: '6px 0 14px', borderRadius: 10, border: '1px solid rgba(148,163,184,.25)', background: '#fff' } }),
            React.createElement("div", { style: { display: 'flex', gap: 10, marginBottom: 6 } }, optRows),
            !revealed && sel ? React.createElement("button", { style: { ...KV_BTN, marginTop: 10, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 20px' }, disabled: doneIds.has(q.no) && false, onClick: () => {
                if (revealed) return;
                setRevealed(true);
                if (!doneIds.has(q.imgUrl || q.no)) {
                    setDoneIds((prev) => new Set(prev).add(q.imgUrl || q.no));
                    setStat((st2) => ({ done: st2.done + 1, right: st2.right + (sel === q.ans ? 1 : 0) }));
                }
            } }, '提交并看思路') : actionRow),
        dims.length ? React.createElement("div", { style: { marginTop: 14 } }, dims) : null));
}
