/**
 * papers-view.ts — 真题卷族视图（cycle-13 T-025 从 client.ts 拆出）
 * 模考 / 真题卷库 / 专题 / 申论评改。
 */
// cycle-52：申论草稿 localStorage 收敛到 kgStorage 门面
// cycle-52 续：手写加载/错误/空态收拢到 ui-kit 三态基建（KgLoad/KgErr/KgEmpty，C44 纪律）
import { React, entries, Stat, Bar, Card, RichText, KV_TAG, KV_BTN, KgLoad, KgErr, KgEmpty, KgChips, kgStorage, kgOptionsOf, kgIsMultiType, kgIsMultiQuestion, kgToggleLetters } from '../ui-kit.js';
// cycle-13 专题枢纽：行测刷题 / 图形推理 / 深度题库 三个既有视图嵌入本页分区（R9：h() 挂载）
import { NativePracticeView, NativeTuxingView } from './study-view.js';
// cycle-18：专题枢纽「📖 方法论」分区直接挂花生十三体系（语料由「📦 题库管理」安装到数据根）。
// 依赖方向 papers-view → huasheng13-view 是单向的；bundler 会按拓扑序排布（不会成环）。
import { NativeHuasheng13View } from './huasheng13-view.js';
// cycle-25：题目渲染接入统一组件域（QwQuestionCard 七段卡 / 答题卡 / QwZoomHost 图片放大宿主）
import { QwQuestionCard, QwZoomHost, QwPaperMode } from '../question/question-kit.js';
export function NativeExamView({ api }) {
    const [papers, setPapers] = React.useState(null);
    const [exam, setExam] = React.useState(null);
    const [answers, setAnswers] = React.useState({});
    const [idx, setIdx] = React.useState(0);
    const [left, setLeft] = React.useState(0);
    const [report, setReport] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    // 补丁：整卷模考暂停 + 超时自动交卷（未答题按 0 分计——服务端 submit 对缺失 answers 判 0）
    const [paused, setPaused] = React.useState(false);
    const autoRef = React.useRef(false);
    // cycle-25：答题卡标记旗 Set<no>——七段卡旗标与答题卡黄点共享（state 全部在组件顶部声明，不受 R9 跨渲染约束）
    const [flags, setFlags] = React.useState(() => new Set());
    React.useEffect(() => {
        api('/papers?subject=行测').then((d) => setPapers(d)).catch(() => setPapers({ papers: [] }));
    }, [api]);
    // 倒计时（仅考试中且未交卷、未暂停）；归零 → 自动交卷（未答题=answers 缺失 → 服务端判 0）
    React.useEffect(() => {
        if (!exam || report || paused)
            return;
        const t = setInterval(() => {
            setLeft((v) => {
                if (v <= 1) {
                    clearInterval(t);
                    if (!autoRef.current) {
                        autoRef.current = true;
                        doSubmitRef.current();
                    }
                    return 0;
                }
                return v - 1;
            });
        }, 1000);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [exam, report, paused]);
    const fmt = (sec) => {
        const hh = Math.floor(sec / 3600);
        const mm = Math.floor((sec % 3600) / 60);
        const ss = sec % 60;
        return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
    };
    const start = async (id) => {
        setBusy(true);
        try {
            const d = await api('/paper/exam/start?id=' + encodeURIComponent(id));
            if (d.error)
                return;
            setExam(d);
            setAnswers({});
            setFlags(new Set()); // cycle-25：开新卷清空标记旗（flags 随卷走）
            setIdx(0);
            setLeft(d.durationSec || 7200);
            setReport(null);
            setPaused(false);
            autoRef.current = false;
        }
        finally {
            setBusy(false);
        }
    };
    const doSubmit = async () => {
        if (!exam || busy)
            return;
        setBusy(true);
        try {
            const r = await api('/paper/exam/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: exam.id, answers, elapsedSec: (exam.durationSec || 0) - left }),
            });
            setReport(r);
            autoRef.current = false;
        }
        finally {
            setBusy(false);
        }
    };
    // 供倒计时 effect 归零时调用（闭包最新版）
    const doSubmitRef = React.useRef(doSubmit);
    doSubmitRef.current = doSubmit;
    // ── 分支 1：交卷报告 ──
    if (report) {
        const pct = report.totalScore ? Math.round(report.scored / report.totalScore * 100) : report.rate;
        const color = pct >= 75 ? '#10b981' : pct >= 50 ? '#6366f1' : '#f59e0b';
        const wrongList = (report.detail || []).filter((d) => !d.isCorrect);
        const wrongRows = wrongList.slice(0, 30).map((d) => React.createElement("div", { key: d.no, style: { display: 'flex', gap: 8, fontSize: 12, padding: '4px 0', borderBottom: '1px solid rgba(148,163,184,.12)' } },
            React.createElement("span", { style: { ...KV_TAG, minWidth: 52 } }, '第' + d.no + '题'),
            React.createElement("span", { style: { flex: 1, color: 'var(--text-muted)' } }, d.type || ''),
            React.createElement("span", { style: { color: '#ef4444' } }, '你 ' + (d.mine || '—')),
            React.createElement("span", { style: { color: '#10b981' } }, '对 ' + (d.right || '?'))));
        return (React.createElement("div", null,
            React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 12 } },
                React.createElement("button", { style: KV_BTN, onClick: () => { setExam(null); setReport(null); } }, '← 换一套卷')),
            React.createElement(Card, { title: '📊 模考报告 · ' + report.subject + ' ' + report.year },
                React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 14, flexWrap: 'wrap' } },
                    React.createElement("span", { style: { fontSize: 38, fontWeight: 800, color } }, pct + '%'),
                    React.createElement("span", { style: { fontSize: 14, color: 'var(--text-muted)' } }, '答 ' + report.answered + ' 题 · 对 ' + report.correct + ' 题 · 正确率 ' + report.rate + '%'),
                    React.createElement("span", { style: { fontSize: 12, color: 'var(--text-faint)' } }, '用时 ' + fmt(report.elapsedSec || 0))),
                React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 8 } }, '🎯 模块得分分布（弱→强）'),
                (report.modules || []).map((m) => React.createElement("div", { key: m.type, style: { marginBottom: 9 } },
                    React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 } },
                        React.createElement("span", null, m.type + (m.total ? '（' + m.total + ' 题）' : '')),
                        React.createElement("span", { style: { color: 'var(--text-muted)' } }, m.correct + '/' + m.answered + ' · ' + m.rate + '%')),
                    React.createElement(Bar, { pct: m.rate, color: m.rate >= 75 ? 'linear-gradient(135deg,#10b981,#34d399)' : m.rate >= 50 ? undefined : 'linear-gradient(135deg,#f59e0b,#fbbf24)' })))),
            React.createElement(Card, { title: '❌ 错题清单（' + wrongList.length + ' 题）' },
                wrongRows,
                wrongList.length === 0 ? React.createElement("div", { style: { fontSize: 12, color: '#10b981' } }, '🎉 全对！') : null)));
    }
    // ── 分支 2：考试中 ──
    if (exam) {
        const q = exam.questions[idx];
        if (!q)
            return React.createElement(KgLoad, { label: "\u9898\u76EE\u52A0\u8F7D\u5F02\u5E38" });
        { /* cycle-27：四区划分收敛进 QwPaperMode（区1 材料区·无则隐藏 / 区2 题目区 / 区3 切换区 / 区4 答题卡区）。
            QwZoomHost 整卡图片可放大；倒计时/交卷属宿主职责保留在容器外。 */
        }
        return (React.createElement(QwZoomHost, { children: React.createElement("div", null,
                React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' } },
                    React.createElement("span", { style: { fontFamily: 'monospace', fontSize: 15, fontWeight: 800, color: left < 300 ? '#ef4444' : 'var(--text-primary,#0f172a)' } }, '⏱ ' + fmt(left)),
                    React.createElement("button", { style: KV_BTN, disabled: busy, onClick: () => setPaused((p) => !p) }, paused ? '▶ 继续考试' : '⏸ 暂停'),
                    React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, paused ? '已暂停·计时冻结' : '时间到自动交卷·未答题判 0 分'),
                    React.createElement("span", { style: KV_TAG }, exam.subject + ' ' + exam.year),
                    React.createElement("button", { style: { ...KV_BTN, marginLeft: 'auto', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 0, padding: '6px 16px' }, disabled: busy, onClick: doSubmit }, busy ? '交卷中…' : '交卷')),
                React.createElement(QwPaperMode, { mode: "exam", questions: exam.questions, current: idx, onJump: (i) => setIdx(i), paperMeta: { exam: exam.subject, year: exam.year, subject: exam.subject }, answers: answers, flags: flags, onSelect: (L) => { setPaused(false); setAnswers((a) => ({ ...a, [q.no]: kgIsMultiQuestion(q) ? kgToggleLetters(a[q.no], L) : L })); }, onToggleFlag: (no) => setFlags((f) => { const n = new Set(f); n.has(no) ? n.delete(no) : n.add(no); return n; }) })) }));
    }
    // ── 分支 3：选题 ──
    const listRows = papers
        ? papers.papers.slice(0, 60).map((pp) => React.createElement("div", { key: pp.id, style: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 9, marginBottom: 4, background: 'rgba(148,163,184,.06)', fontSize: 12.5 } },
            React.createElement("span", { style: { width: 46, fontWeight: 700, color: '#6366f1' } }, pp.year),
            React.createElement("span", { style: { flex: 1 } }, pp.exam + ' · ' + pp.paperType),
            React.createElement("span", { style: { color: 'var(--text-muted)', fontSize: 11.5, marginRight: 8 } }, pp.questionCount + ' 题'),
            React.createElement("button", { style: { ...KV_BTN, padding: '3px 12px' }, disabled: busy, onClick: () => start(pp.id) }, '开始模考')))
        : null;
    return (React.createElement("div", null,
        React.createElement(Card, { title: "\u23F1 \u884C\u6D4B\u6574\u5377\u6A21\u8003\uFF08\u771F\u5B9E\u8003\u573A\u8BA1\u65F6\uFF09" },
            React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 } }, '选一套卷 → 限时作答（行测 120 分钟）→ 交卷得模块得分分布与错题清单'),
            !papers ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u5377\u5E93\u2026" }) : null,
            listRows ? React.createElement("div", { style: { maxHeight: '56vh', overflowY: 'auto' } }, listRows) : null)));
}
export function NativePapersView({ api, initialSubject = '', initialMode, initialPaperId }) {
    // cycle-13 省份维度：filters 新增 province（与 subject/year 并列，URL 构建自动透传 ?province=）
    const [filters, setFilters] = React.useState({ subject: initialSubject || '', year: '', province: '' });
    // T-019：按考点看卷
    const [mode, setMode] = React.useState('year');
    const [cats, setCats] = React.useState([]);
    const [cat, setCat] = React.useState('');
    const [catPapers, setCatPapers] = React.useState(null);
    React.useEffect(() => {
        if (mode !== 'topic' || cats.length)
            return;
        // cycle-62 收敛：/naoku/categories → /pool/kadians（响应含 k + kadian + category 超集）
        api('/pool/kadians?limit=30').then((d) => setCats(d.list || [])).catch(() => { });
    }, [mode, cats.length, api]);
    React.useEffect(() => {
        if (!cat) {
            setCatPapers(null);
            return;
        }
        // cycle-62 收敛：/naoku/papers → /pool/papers-by-kadian
        api('/pool/papers-by-kadian?category=' + encodeURIComponent(cat))
            .then((d) => setCatPapers(d.papers || []))
            .catch(() => setCatPapers([]));
    }, [cat, api]);
    const [list, setList] = React.useState(null);
    const [openId, setOpenId] = React.useState(null);
    const [detail, setDetail] = React.useState(null);
    // cycle-27：整卷浏览当前题下标（换卷重置；QwPaperMode browse 态驱动）
    const [browseIdx, setBrowseIdx] = React.useState(0);
    // cycle-30（用户报「真题卷的答案选择交互功能没了」）：browse 态恢复自答对照交互。
    // 根因：cycle-27 把整卷浏览收敛进 QwPaperMode mode="browse" 只读态（interactive=false、
    // onSelect=undefined），v1.17 前的点选行为在重构中被降级丢失；而卷面 correctAnswer 数据
    // 一直存在（parseQuestion 从 <details> 提取）。
    // 设计「自答对照」：browse 选项可点选记录自选（不自动判分）→ 主动点「对照答案」揭示卷面
    // 正确答案（绿/红判色 + 答案维度段展开）；换卷重置。纯 UI 态，宿主持有（与 practice 同构）。
    const [browseSel, setBrowseSel] = React.useState({});
    const [browseReveal, setBrowseReveal] = React.useState({});
    const curQ = detail && Array.isArray(detail.questions) ? detail.questions[browseIdx] : null;
    const browseRevealed = !!(curQ && browseReveal[curQ.no]);
    const browseSelected = curQ ? (browseSel[curQ.no] || null) : null;
    // kg-UI-14：卷面答案兼容多选题（多字母，如 'ACD'）——原来 answer 分支只认单字母 /^[A-D]$/，多选答案会被丢弃。
    const browseCorrect = curQ && typeof curQ.correctAnswer === 'string' && curQ.correctAnswer.trim() ? curQ.correctAnswer.toUpperCase().trim() : (curQ && typeof curQ.answer === 'string' && /^[A-D]{1,6}$/.test(curQ.answer.toUpperCase().trim()) ? curQ.answer.toUpperCase().trim() : null);
    // cycle-32（用户诉求：真题要有两种模式——答题模式和当前这种全卷模式）：
    // paperMode ∈ 'browse'（📖 全卷模式，cycle-30 自答对照）| 'answer'（📝 答题模式，复用
    // exam 域三端点：start 剥答案防作弊 / 限时倒计时 / submit 服务端判分）
    // | 'learn'（🎓 学习模式，cycle-32b 用户追加：单题作答 → 立即判分给答案与解析 → 下一题）。
    // 答题态三件套（answers/answerLeft/answerReport）宿主持有；换卷全部重置。
    // 学习模式（learnSel/learnReveal）：与 practice 同构——选中即判分揭示（selected/right/
    // revealed 三态由宿主持有），对错即时反馈 + 解析展开，下一题推进；无需 exam 域（解析
    // 在 /api/paper 已下发，纯客户端判分），无倒计时无交卷，节奏自控。
    const [paperMode, setPaperMode] = React.useState('browse');
    const [answerExam, setAnswerExam] = React.useState(null);
    const [answerIdx, setAnswerIdx] = React.useState(0);
    const [answerSel, setAnswerSel] = React.useState({});
    const [answerFlags, setAnswerFlags] = React.useState(() => new Set());
    const [answerLeft, setAnswerLeft] = React.useState(0);
    const [answerReport, setAnswerReport] = React.useState(null);
    const [answerBusy, setAnswerBusy] = React.useState(false);
    // 补丁：答题模式暂停 + 超时自动交卷（未答题=answers 缺失 → 服务端判 0）
    const [answerPaused, setAnswerPaused] = React.useState(false);
    const answerAutoRef = React.useRef(false);
    // 学习模式态：单题选中即揭示（对/错判色 + 解析）；learnIdx 驱动逐题推进
    const [learnIdx, setLearnIdx] = React.useState(0);
    const [learnSel, setLearnSel] = React.useState(null);
    const [learnReveal, setLearnReveal] = React.useState(false);
    const [learnCorrectCount, setLearnCorrectCount] = React.useState(0);
    const [learnAnsweredCount, setLearnAnsweredCount] = React.useState(0);
    // v1.0.11（用户诉求「返回列表仍然需要记住做题进度，加个可以重新开始的按钮」）：
    // 做题进度按卷持久化到本地（kgStorage→localStorage），换视图/返回列表/关掉再进都能接着做。
    // 计时冻结：离开即卸载、倒计时 effect 被清理；回来时把剩余秒数还原成离开时的值，不补算离开期间的时间。
    const PP_PROGRESS_KEY = 'kg-paper-progress-v1';
    const ppReadAll = () => {
        try {
            const raw = kgStorage.get(PP_PROGRESS_KEY, '');
            return raw ? JSON.parse(raw) : {};
        }
        catch {
            return {};
        }
    };
    const ppWriteSnap = (id, snap) => {
        if (!id)
            return;
        try {
            const all = ppReadAll();
            if (snap)
                all[id] = snap;
            else
                delete all[id];
            kgStorage.set(PP_PROGRESS_KEY, JSON.stringify(all));
        }
        catch { /* 隐私模式/配额满：静默降级，进度只存活于本次会话 */ }
    };
    const ppSnapOf = (id) => (id && ppReadAll()[id]) || null;
    // 一键重来：清空本卷快照 + 全部作答/浏览/学习态（限时作答退回「未开始」，可重新确认开考）
    const ppResetProgress = () => {
        ppWriteSnap(openId, null);
        setAnswerExam(null);
        setAnswerReport(null);
        setAnswerSel({});
        setAnswerFlags(new Set());
        setAnswerIdx(0);
        setAnswerPaused(false);
        setAnswerLeft(0);
        answerAutoRef.current = false;
        setLearnIdx(0);
        setLearnSel(null);
        setLearnReveal(false);
        setLearnCorrectCount(0);
        setLearnAnsweredCount(0);
        setBrowseIdx(0);
        setBrowseSel({});
        setBrowseReveal({});
    };
    // 答题模式倒计时（考试中且未交卷、未暂停）；归零 → 自动交卷（未答题判 0）
    React.useEffect(() => {
        // v1.0.11：返回列表（openId=null）时停止走表——离开期间冻结计时，回来接着走
        if (paperMode !== 'answer' || !answerExam || answerReport || answerPaused || !openId)
            return;
        const t = setInterval(() => {
            setAnswerLeft((v) => {
                if (v <= 1) {
                    clearInterval(t);
                    if (!answerAutoRef.current) {
                        answerAutoRef.current = true;
                        submitAnswerRef.current();
                    }
                    return 0;
                }
                return v - 1;
            });
        }, 1000);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [paperMode, answerExam, answerReport, answerPaused, openId]);
    const startAnswerMode = async () => {
        if (answerBusy || !openId)
            return;
        setAnswerBusy(true);
        try {
            const d = await api('/paper/exam/start?id=' + encodeURIComponent(openId));
            if (d && d.error)
                return;
            setAnswerExam(d);
            setAnswerSel({});
            setAnswerFlags(new Set());
            setAnswerIdx(0);
            setAnswerLeft(d.durationSec || (detail && detail.subject === '申论' ? 9000 : 7200));
            setAnswerReport(null);
            setAnswerPaused(false);
            answerAutoRef.current = false;
        }
        finally {
            setAnswerBusy(false);
        }
    };
    const submitAnswerMode = async () => {
        if (answerBusy || !answerExam)
            return;
        setAnswerBusy(true);
        try {
            const r = await api('/paper/exam/submit', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: answerExam.id, answers: answerSel, elapsedSec: (answerExam.durationSec || 0) - answerLeft }),
            });
            if (r && !r.error)
                setAnswerReport(r);
            answerAutoRef.current = false;
        }
        finally {
            setAnswerBusy(false);
        }
    };
    // 供倒计时 effect 归零时调用（闭包最新版）
    const submitAnswerRef = React.useRef(submitAnswerMode);
    submitAnswerRef.current = submitAnswerMode;
    const fmtAnswerClock = (sec) => {
        const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
        return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
    };
    // 答题模式：服务端判分结果 → 每题解析揭示（卷面 correctAnswer 由 start 不下发，
    // 交卷后从 report.detail（mine/right/isCorrect）重建每题判色 + 用 detail.questions 的 analysis 展示解析）
    const answerQ = answerExam && Array.isArray(answerExam.questions) ? answerExam.questions[answerIdx] : null;
    const answerDetailRow = answerReport && Array.isArray(answerReport.detail) ? answerReport.detail.find((d) => d.no === (answerQ && answerQ.no)) : null;
    const answerRevealed = !!answerReport; // 交卷后全部揭示（判色 + 解析）
    // cycle-深链融合：exam 别名路由（papers + initialMode:'answer'）的一次性开考旗标。
    // 声明置于换卷 effect 之前——换卷 effect 需读 armed 决定重置到 browse 还是直入 answer。
    const [ppDeepLinkApplied, setPpDeepLinkApplied] = React.useState(false);
    const [ppDeepLinkArmed, setPpDeepLinkArmed] = React.useState(false);
    // kg-UI-16：「开整卷」自动挑卷状态（挑卷提示 / 一次性挑卷标记）
    // kg-UI-17：挑好之后不再自动计时 —— 先停在卷面/确认页，用户点「确认开考」才发卷计时。
    const [ppAutoPick, setPpAutoPick] = React.useState(false);
    const [ppAutoHint, setPpAutoHint] = React.useState('');
    // 换卷重置双模式全部状态（browseSel/browseReveal/答题态/学习态）
    // 深链命中时 armed=true → 本次换卷重置后直接进入 answer（不覆盖深链意图）；
    // 之后立即解 armed，用户后续手动换卷仍回到 browse（换卷重置语义不变）。
    React.useEffect(() => {
        if (!openId)
            return;
        // v1.0.11：换卷/重进先还原该卷快照——有进度就接着做（含「限时作答进行中」与剩余秒数），
        // 没进度才落回 browse（深链 armed 时落 answer）。旧行为是无条件清空，所以返回列表即丢进度。
        const snap = ppSnapOf(openId);
        setPaperMode(ppDeepLinkArmed ? 'answer' : (snap && snap.mode ? snap.mode : 'browse'));
        if (ppDeepLinkArmed)
            setPpDeepLinkArmed(false);
        setAnswerExam(snap && snap.answerExam ? snap.answerExam : null);
        setAnswerReport(snap && snap.answerReport ? snap.answerReport : null);
        setAnswerSel(snap && snap.answerSel ? snap.answerSel : {});
        setAnswerFlags(new Set(snap && Array.isArray(snap.answerFlagNos) ? snap.answerFlagNos : []));
        setAnswerIdx(snap ? Number(snap.answerIdx) || 0 : 0);
        // 计时冻结：左值取快照剩余秒数；无快照则留 0（此时尚未开考，确认开考时由 startAnswerMode 赋满时长）
        setAnswerLeft(snap && Number(snap.answerLeft) > 0 ? Number(snap.answerLeft) : 0);
        setAnswerPaused(!!(snap && snap.answerPaused));
        setLearnIdx(snap ? Number(snap.learnIdx) || 0 : 0);
        setLearnSel(snap && snap.learnSel != null ? snap.learnSel : null);
        setLearnReveal(!!(snap && snap.learnReveal));
        setLearnCorrectCount(snap ? Number(snap.learnCorrectCount) || 0 : 0);
        setLearnAnsweredCount(snap ? Number(snap.learnAnsweredCount) || 0 : 0);
        setBrowseIdx(snap ? Number(snap.browseIdx) || 0 : 0);
        setBrowseSel(snap && snap.browseSel ? snap.browseSel : {});
        setBrowseReveal(snap && snap.browseReveal ? snap.browseReveal : {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openId]);
    // v1.0.11：进度落盘。只在「本卷确有作答/浏览动作」时写，避免打开卷就把空态当进度。
    React.useEffect(() => {
        if (!openId)
            return;
        const touched = !!answerExam || !!answerReport || Object.keys(answerSel || {}).length > 0
            || Object.keys(browseSel || {}).length > 0 || Object.keys(browseReveal || {}).length > 0
            || learnAnsweredCount > 0 || learnIdx > 0 || learnSel != null;
        if (!touched) {
            return;
        }
        ppWriteSnap(openId, {
            mode: paperMode,
            answerExam, answerReport, answerSel, answerFlagNos: Array.from(answerFlags || []),
            answerIdx, answerLeft, answerPaused,
            learnIdx, learnSel, learnReveal, learnCorrectCount, learnAnsweredCount,
            browseIdx, browseSel, browseReveal,
            savedAt: Date.now(),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openId, paperMode, answerExam, answerReport, answerSel, answerFlags, answerIdx, answerLeft, answerPaused, learnIdx, learnSel, learnReveal, learnCorrectCount, learnAnsweredCount, browseIdx, browseSel, browseReveal]);
    // cycle-14：材料逐份折叠（用户诉求：给定材料除全局折叠外，支持材料 1/2/3/4 单独折叠展开）。
    // 键=材料段号，值=true 表示该份折叠；换卷时重置为全展开。
    const [collapsedMats, setCollapsedMats] = React.useState({});
    const toggleMat = (no) => setCollapsedMats((m) => ({ ...m, [no]: !m[no] }));
    const mats = (detail && detail.materials) || [];
    const allCollapsed = mats.length > 0 && mats.every((m) => collapsedMats[m.no]);
    React.useEffect(() => {
        let cancelled = false;
        const qs = entries(filters).filter(([, v]) => v).map(([k, v]) => '&' + k + '=' + encodeURIComponent(v)).join('');
        api('/papers?_=1' + qs).then((d) => { if (!cancelled)
            setList(d); }).catch(() => { if (!cancelled)
            setList({ papers: [], total: 0 }); });
        return () => { cancelled = true; };
    }, [filters, api]);
    // cycle-深链融合：exam 别名路由（papers + initialMode:'answer'）直达答题模式。
    // 守纪律：仅在卷列表就绪、initialPaperId 命中列表时开考；依赖精确（list/initialMode/initialPaperId），
    // 一次性 applied 状态防死循环（setOpenId 触发的换卷 effect 不得重跑本 effect）。
    // 与「换卷重置」语义协同：本 effect 先置开考旗标，换卷 effect 见旗标命中则进入 answer 而非 browse。
    React.useEffect(() => {
        if (ppDeepLinkApplied || initialMode !== 'answer' || !initialPaperId || !list)
            return;
        const hit = Array.isArray(list.papers) && list.papers.some((p) => p && p.id === initialPaperId);
        if (!hit) {
            setPpDeepLinkApplied(true);
            return;
        }
        setPpDeepLinkArmed(true);
        setOpenId(initialPaperId);
        setPpDeepLinkApplied(true);
    }, [ppDeepLinkApplied, initialMode, initialPaperId, list]);
    // kg-UI-16：「开整卷」一键开考（计划页「📝 整卷日 · 开整卷 ›」/周格「开整卷 ›」只带 initialMode:'answer'）。
    // 旧行为落到卷列表要求用户自己挑卷（用户 2026-12-12 反馈「开整卷还要我自己选?」）。
    // 现行为：从卷列表按「行测 · 最近年份 · 题量最大」自动挑一套并直接进入限时作答；
    // 申论（150 分钟）不自动开考，保留手挑；题库无行测卷时给出提示并落回列表。
    const pickRecommendedPaper = (listData) => {
        const arr = listData && Array.isArray(listData.papers) ? listData.papers : [];
        const xc = arr.filter((p) => p && p.subject === '行测');
        if (!xc.length)
            return null;
        return xc.slice().sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || (Number(b.questionCount) || 0) - (Number(a.questionCount) || 0))[0];
    };
    React.useEffect(() => {
        if (ppDeepLinkApplied || initialMode !== 'answer' || !list || ppAutoPick)
            return;
        setPpAutoPick(true);
        const pick = pickRecommendedPaper(list);
        if (!pick || !pick.id) {
            setPpAutoHint('');
            return;
        }
        setPpAutoHint((pick.year || '') + ' ' + (pick.province || pick.exam || '') + ' ' + pick.subject + '·' + (pick.paperType || '') + ' · ' + (pick.questionCount || 0) + ' 题');
        setPpDeepLinkArmed(true);
        setOpenId(pick.id);
    }, [ppDeepLinkApplied, initialMode, list, ppAutoPick]);
    // kg-UI-17（用户 2026-12-12 确认）：自动挑好的卷先停在卷面/确认页，点「确认开考」才发卷计时。
    // 旧行为是挑完立刻 startAnswerMode()，倒计时在用户还没看清卷面时就开始跑。
    // 手动从列表点卷也走同一确认页，行为一致。
    const ppAutoConfirm = !!(ppAutoHint && openId && detail && !detail.error && paperMode === 'answer' && !answerExam && !answerReport);
    React.useEffect(() => {
        if (!openId)
            return;
        let cancelled = false;
        setCollapsedMats({}); // cycle-14：换卷重置材料折叠态（新卷默认全展开）
        setDetail(null);
        setBrowseIdx(0); // cycle-27：换卷重置整卷浏览当前题
        setBrowseSel({}); // cycle-30：换卷重置自答对照态（自选 + 揭示）
        setBrowseReveal({});
        api('/paper?id=' + encodeURIComponent(openId)).then((d) => { if (!cancelled)
            setDetail(d); }).catch(() => { if (!cancelled)
            setDetail({ error: '加载失败' }); });
        return () => { cancelled = true; };
        // cycle-26 D-2 修复：detail 曾在依赖数组里——setDetail(d) 触发本 effect 重跑 →
        // setDetail(null) + 重新 fetch 无限循环（用户感知「一直加载试卷」）。
        // 渲染用值不进取数依赖；换卷由 openId 单独驱动。
    }, [openId, api]);
    // v1.0.11：本卷已存进度 → 顶欄显示「已保存进度 · 已答 x/N」，并提示返回不丢
    // 顶栏标记取「当前活态」而非存储快照——写盘在 effect 里、不触发重渲染，读存储会慢一拍。
    const ppAnsweredN = Object.keys(answerSel || {}).length;
    const ppHasProgress = !!(answerExam || answerReport || ppAnsweredN > 0 || learnAnsweredCount > 0 || learnIdx > 0
        || learnSel != null || Object.keys(browseSel || {}).length > 0 || Object.keys(browseReveal || {}).length > 0);
    const ppLeftMin = Math.max(0, Math.round((Number(answerLeft) || 0) / 60));
    const ppProgressLabel = answerExam && !answerReport
        ? ('已答 ' + ppAnsweredN + ' 题 · 剩 ' + ppLeftMin + ' 分钟')
        : (ppAnsweredN > 0 ? '已答 ' + ppAnsweredN + ' 题' : '学习中');
    if (openId) {
        if (!detail)
            return React.createElement(KgLoad, { label: "\u52A0\u8F7D\u8BD5\u5377\u2026" });
        return (React.createElement("div", null,
            React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' } },
                React.createElement("button", { style: KV_BTN, onClick: () => { setOpenId(null); setDetail(null); }, "data-kg-back-list": "1" }, '← 返回列表'),
                ppHasProgress ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.14)', color: '#059669', fontWeight: 700 }, "data-kg-progress-badge": "1" }, '✅ 已保存进度 · ' + ppProgressLabel) : null,
                React.createElement("button", { style: { ...KV_BTN, ...(ppHasProgress ? { color: '#b45309', borderColor: 'rgba(245,158,11,.5)' } : { opacity: .55 }) }, onClick: ppResetProgress, "data-kg-reset-progress": "1", title: ppHasProgress ? '清空本卷的作答记录与计时，从头再做' : '本卷还没有作答记录' }, '↺ 重新开始'),
                ppAutoHint ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.16)', color: '#b45309' } }, '⚡ 自动挑好的卷') : null,
                ppAutoHint ? React.createElement("button", { style: KV_BTN, onClick: () => { setPpAutoHint(''); setPpDeepLinkApplied(true); setOpenId(null); setDetail(null); } }, '↺ 换一套整卷') : null,
                detail.exam ? React.createElement("span", { style: KV_TAG }, detail.exam + ' ' + detail.year) : null,
                detail.subject ? React.createElement("span", { style: KV_TAG }, detail.subject) : null,
                detail.paperType ? React.createElement("span", { style: KV_TAG }, detail.paperType) : null,
                React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, ((detail.materials || []).length) + ' 材料 · ' + ((detail.questions || []).length) + ' 题')),
            detail.error ? React.createElement(KgErr, { msg: detail.error, label: "\u8BD5\u5377\u52A0\u8F7D\u5931\u8D25" }) : null,
            (detail.materials || []).length > 0 ? React.createElement(Card, { title: "\uD83D\uDCC4 \u7ED9\u5B9A\u6750\u6599" },
                React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' } },
                    React.createElement("button", { style: KV_BTN, onClick: () => setCollapsedMats(() => {
                            const next = {};
                            for (const m of mats)
                                next[m.no] = !allCollapsed;
                            return next;
                        }) }, allCollapsed ? '▼ 展开全部材料（' + mats.length + ' 份）' : '▲ 收起全部材料'),
                    React.createElement("span", { style: { fontSize: 11, color: 'var(--text-faint)' } }, '点击「材料 N」标题可单独折叠/展开该份材料')),
                detail.materials.map((m) => {
                    const wordCount = String(m.text || '').replace(/\s/g, '').length;
                    const isCollapsed = !!collapsedMats[m.no];
                    return (React.createElement("div", { key: m.no, style: { marginBottom: 14, paddingBottom: isCollapsed ? 0 : 10, borderBottom: '1px dashed rgba(148,163,184,.18)' } },
                        React.createElement("div", { style: { fontWeight: 700, fontSize: 12, color: '#6366f1', marginBottom: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, userSelect: 'none' }, onClick: () => toggleMat(m.no), title: isCollapsed ? '展开材料 ' + m.no : '折叠材料 ' + m.no },
                            React.createElement("span", { style: { display: 'inline-block', transition: 'transform .2s', transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)' } }, '▸'),
                            React.createElement("span", null, '材料 ' + m.no),
                            React.createElement("span", { style: { fontWeight: 400, fontSize: 10.5, color: 'var(--text-faint)' } }, '约 ' + wordCount + ' 字' + (isCollapsed ? ' · 已折叠' : ''))),
                        !isCollapsed ? React.createElement(RichText, { text: m.text, maxHeight: 240 }) : null));
                })) : null,
            React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                React.createElement("button", { style: { ...KV_BTN, ...(paperMode === 'browse' ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 } : {}) }, onClick: () => setPaperMode('browse'), "data-kg-paper-mode": "browse" }, '📖 全卷模式'),
                React.createElement("button", { style: { ...KV_BTN, ...(paperMode === 'answer' ? { background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 0, fontWeight: 700 } : {}) }, onClick: () => setPaperMode('answer'), "data-kg-paper-mode": "answer" }, '📝 答题模式'),
                React.createElement("button", { style: { ...KV_BTN, ...(paperMode === 'learn' ? { background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, fontWeight: 700 } : {}) }, onClick: () => setPaperMode('learn'), "data-kg-paper-mode": "learn" }, '🎓 学习模式'),
                paperMode === 'answer' && !answerExam && !ppAutoConfirm ? (React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, fontWeight: 700 }, disabled: answerBusy, onClick: startAnswerMode, "data-kg-answer-start": "1" }, answerBusy ? '加载试卷…' : '▶ 开始作答（限时 ' + ((detail.subject === '申论' ? 150 : 120)) + ' 分钟）')) : null,
                React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, paperMode === 'browse' ? '全卷模式：逐题浏览卷面答案与解析（自答对照）'
                    : paperMode === 'learn' ? '学习模式：单题作答 → 立即判分出答案与解析 → 下一题（节奏自控）'
                        : '答题模式：限时作答 → 服务端判分 → 错题解析（answer 剥离防作弊）')),
            paperMode === 'learn' ? (
            // ── 🎓 学习模式（cycle-32b 用户追加）：单题作答 → 立即判分给答案与解析 → 下一题。
            // 与 practice 同构（选中即揭示）；解析/答案来自 /api/paper 已下发数据（纯客户端判分）。
            (() => {
                const lq = detail && Array.isArray(detail.questions) ? detail.questions[learnIdx] : null;
                if (!lq)
                    return React.createElement(Card, { title: "\uD83C\uDF93 \u5B66\u4E60\u6A21\u5F0F" },
                        React.createElement(KgEmpty, { text: "\u672C\u9898\u5377\u65E0\u9898\u76EE" }));
                const lCorrect = typeof lq.correctAnswer === 'string' ? lq.correctAnswer.toUpperCase() : (typeof lq.answer === 'string' && /^[A-D]{1,4}$/.test(lq.answer.toUpperCase()) ? lq.answer.toUpperCase() : null);
                // kg-UI-11：多选判定（题型 multi / 答案多字母）→ 学习模式支持多选
                const lMulti = kgIsMultiQuestion(lq);
                const lIsCorrect = learnSel != null && lCorrect != null && (lMulti ? String(learnSel).split('').sort().join('') === String(lCorrect).split('').sort().join('') : learnSel === lCorrect);
                const hasOpts = Object.keys(kgOptionsOf(lq.options)).length > 0;
                return (React.createElement("div", null,
                    React.createElement("div", { style: { display: 'flex', gap: 10, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                        React.createElement("span", { style: KV_TAG }, '学习进度 ' + (learnIdx + 1) + '/' + (detail.questions || []).length),
                        React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, '已答 ' + learnAnsweredCount + ' · 对 ' + learnCorrectCount),
                        React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginLeft: 'auto' } }, '选中即判分揭示（不可改选）· 节奏自控')),
                    React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "practice", questions: detail.questions || [], current: learnIdx, onJump: (i) => { setLearnIdx(i); setLearnSel(null); setLearnReveal(false); }, paperMeta: { exam: detail.exam, year: detail.year, subject: detail.subject, paperType: detail.paperType }, selected: learnSel || undefined, right: lCorrect || undefined, revealed: learnReveal, onSelect: (L) => {
                                if (learnReveal)
                                    return; // 已揭示不可改选（practice 同构语义）
                                if (lMulti) {
                                    // kg-UI-11：多选题在「学习模式」不即时判分（点选累计 → 统一提交）
                                    setLearnSel((prev) => kgToggleLetters(prev, L));
                                    return;
                                }
                                setLearnSel(L);
                                setLearnReveal(true);
                                setLearnAnsweredCount((n) => n + 1);
                                if (lCorrect != null && L === lCorrect)
                                    setLearnCorrectCount((n) => n + 1);
                            } }) }),
                    lMulti && !learnReveal && learnSel ? (React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' } },
                        React.createElement("span", { style: { fontSize: 11.5, color: '#64748b' } }, '多选题：已选 ' + String(learnSel).split('').join('、') + '，选完后点「提交判分」'),
                        React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 }, onClick: () => {
                                setLearnReveal(true);
                                setLearnAnsweredCount((n) => n + 1);
                                if (lCorrect != null && String(learnSel).split('').sort().join('') === String(lCorrect).split('').sort().join(''))
                                    setLearnCorrectCount((n) => n + 1);
                            } }, '提交判分'))) : null,
                    learnReveal && lCorrect ? (React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' } },
                        React.createElement("span", { style: { ...KV_TAG, background: lIsCorrect ? 'rgba(16,185,129,.14)' : 'rgba(239,68,68,.14)', color: lIsCorrect ? '#059669' : '#dc2626', fontWeight: 700 } }, lIsCorrect ? '✅ 回答正确（卷面：' + lCorrect + '）' : '❌ 回答错误 · 卷面答案：' + lCorrect),
                        React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 }, disabled: learnIdx >= (detail.questions || []).length - 1, onClick: () => { setLearnIdx((i) => i + 1); setLearnSel(null); setLearnReveal(false); }, "data-kg-learn-next": "1" }, learnIdx >= (detail.questions || []).length - 1 ? '已是最后一题' : '下一题 →'),
                        React.createElement("button", { style: KV_BTN, onClick: () => { setLearnSel(null); setLearnReveal(false); } }, '↺ 重做此题'))) : !hasOpts ? (
                    // 申论形态题（无选项）：学习模式不支持在线判分，引导全卷模式 + 跳下一题（防死路）
                    React.createElement("div", { style: { marginTop: 8, fontSize: 11.5, color: 'var(--text-faint)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                        React.createElement("span", null, '本题为主观题（无选项），学习模式不支持在线判分 —— 请切「📖 全卷模式」查看材料与参考答案'),
                        React.createElement("button", { style: KV_BTN, disabled: learnIdx >= (detail.questions || []).length - 1, onClick: () => { setLearnIdx((i) => i + 1); setLearnSel(null); setLearnReveal(false); }, "data-kg-learn-skip": "1" }, learnIdx >= (detail.questions || []).length - 1 ? '已是最后一题' : '跳过此题 →'))) : null));
            })()) : paperMode === 'answer' ? (
            // ── 📝 答题模式（复用 exam 域；未开始给引导，交卷后给报告+解析）──
            !answerExam && !answerReport ? (React.createElement(Card, { title: ppAutoConfirm ? "\uD83C\uDFAF \u5377\u9762\u5DF2\u5C31\u7EEA \u00B7 \u786E\u8BA4\u540E\u5F00\u59CB\u8BA1\u65F6" : "\uD83D\uDCDD \u7B54\u9898\u6A21\u5F0F\uFF08\u672A\u5F00\u59CB\uFF09" },
                ppAutoConfirm ? (React.createElement("div", null,
                    React.createElement("div", { style: { fontSize: 12.5, color: 'var(--text-main)', lineHeight: 1.9 } },
                        '已按「行测 · 最近年份 · 题量最大」为你挑好：',
                        React.createElement("b", null, ppAutoHint),
                        React.createElement("br", null),
                        '确认前不计时、不发卷；点下面的按钮才开始 ' + ((detail.subject === '申论' ? 150 : 120)) + ' 分钟倒计时。',
                        React.createElement("br", null),
                        '想换一套：点上方「↺ 换一套整卷」回卷库手挑（手挑同样先确认再计时）。'),
                    React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' } },
                        React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, fontWeight: 700, padding: '9px 20px', fontSize: 13 }, disabled: answerBusy, onClick: startAnswerMode, "data-kg-exam-confirm": "1" }, answerBusy ? '发卷中…' : '▶ 确认开考 · 开始计时（' + ((detail.subject === '申论' ? 150 : 120)) + ' 分钟）'),
                        React.createElement("span", { style: { fontSize: 11, color: 'var(--text-faint)' } }, '作答中答案不下发（防作弊）；交卷后服务端逐题判分并给解析。'))))
                    : (React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.8 } },
                        '点击上方「▶ 开始作答」进入限时答题：' + ((detail.questions || []).length) + ' 题 · 行测 ' + 120 + ' 分钟 / 申论 ' + 150 + ' 分钟',
                        React.createElement("br", null),
                        '作答中答案不下发（防作弊）；交卷后服务端判分，错题逐题显示卷面答案与解析。',
                        React.createElement("br", null),
                        '中途切回「📖 全卷模式」不会清空作答记录；换卷才会重置。')))) : answerReport ? (
            // 交卷报告（复用 exam 域判分结果；解析逐题揭示走 detail.questions.analysis）
            React.createElement("div", null,
                React.createElement(Card, { title: '📊 答题报告 · ' + (answerReport.subject || detail.subject) + ' ' + (answerReport.year || detail.year) },
                    React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 14, flexWrap: 'wrap' } },
                        React.createElement("span", { style: { fontSize: 36, fontWeight: 800, color: (answerReport.rate || 0) >= 75 ? '#10b981' : (answerReport.rate || 0) >= 50 ? '#6366f1' : '#f59e0b' } }, (answerReport.rate || 0) + '%'),
                        React.createElement("span", { style: { fontSize: 13, color: 'var(--text-muted)' } }, '答 ' + answerReport.answered + ' 题 · 对 ' + answerReport.correct + ' 题 · 用时 ' + fmtAnswerClock(answerReport.elapsedSec || 0)),
                        React.createElement("button", { style: { ...KV_BTN, marginLeft: 'auto' }, onClick: () => { setAnswerReport(null); setAnswerExam(null); setAnswerSel({}); setAnswerFlags(new Set()); setAnswerIdx(0); } }, '↺ 再来一次')),
                    (answerReport.modules || []).map((m) => React.createElement("div", { key: m.type, style: { marginBottom: 8 } },
                        React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 } },
                            React.createElement("span", null, m.type + (m.total ? '（' + m.total + ' 题）' : '')),
                            React.createElement("span", { style: { color: 'var(--text-muted)' } }, m.correct + '/' + m.answered + ' · ' + m.rate + '%')),
                        React.createElement(Bar, { pct: m.rate, color: m.rate >= 75 ? 'linear-gradient(135deg,#10b981,#34d399)' : m.rate >= 50 ? undefined : 'linear-gradient(135deg,#ef4444,#f87171)' })))),
                React.createElement(Card, { title: "\uD83D\uDCDD \u9010\u9898\u56DE\u987E\uFF08\u542B\u5377\u9762\u7B54\u6848\u4E0E\u89E3\u6790\uFF09" }, answerQ ? (React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "browse", questions: detail.questions || [], current: detail.questions.findIndex((q) => q.no === answerQ.no) >= 0 ? detail.questions.findIndex((q) => q.no === answerQ.no) : 0, onJump: (i) => setAnswerIdx(answerExam.questions.findIndex((q) => q.no === (detail.questions[i] && detail.questions[i].no)) >= 0 ? answerExam.questions.findIndex((q) => q.no === (detail.questions[i] && detail.questions[i].no)) : i), paperMeta: { exam: detail.exam, year: detail.year, subject: detail.subject, paperType: detail.paperType }, selected: (answerSel[answerQ.no] || null), right: answerDetailRow ? answerDetailRow.right : null, revealed: answerRevealed, browseAnswers: answerSel, onSelect: (letter) => setAnswerSel((m) => ({ ...m, [answerQ.no]: letter })) }) })) : React.createElement(KgEmpty, { text: "\u9898\u76EE\u7D22\u5F15\u5F02\u5E38" })))) : answerExam ? (
            // 考试中：倒计时 + QwPaperMode exam 态（交互四态 + 答题卡）
            React.createElement("div", null,
                React.createElement("div", { style: { display: 'flex', gap: 10, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                    React.createElement("span", { style: { fontFamily: 'monospace', fontSize: 15, fontWeight: 800, color: answerLeft < 300 ? '#ef4444' : 'var(--text-primary,#0f172a)' } }, '⏱ ' + fmtAnswerClock(answerLeft)),
                    React.createElement("button", { style: KV_BTN, disabled: answerBusy, onClick: () => setAnswerPaused((p) => !p) }, answerPaused ? '▶ 继续考试' : '⏸ 暂停'),
                    React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, answerPaused ? '已暂停·计时冻结' : '时间到自动交卷·未答题判 0 分'),
                    React.createElement("span", { style: KV_TAG }, (answerExam.subject || detail.subject) + ' ' + (answerExam.year || detail.year)),
                    React.createElement("button", { style: { ...KV_BTN, marginLeft: 'auto', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 0, padding: '6px 16px', fontWeight: 700 }, disabled: answerBusy, onClick: submitAnswerMode, "data-kg-answer-submit": "1" }, answerBusy ? '交卷中…' : '交卷')),
                answerQ ? (React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "exam", questions: answerExam.questions, current: answerIdx, onJump: (i) => setAnswerIdx(i), paperMeta: { exam: detail.subject, year: answerExam.year || detail.year, subject: detail.subject }, answers: answerSel, flags: answerFlags, onSelect: (L) => { setAnswerPaused(false); setAnswerSel((a) => ({ ...a, [answerQ.no]: kgIsMultiQuestion(answerQ) ? kgToggleLetters(a[answerQ.no], L) : L })); }, onToggleFlag: (no) => setAnswerFlags((f) => { const n = new Set(f); n.has(no) ? n.delete(no) : n.add(no); return n; }) }) })) : React.createElement(KgEmpty, { text: "\u9898\u76EE\u52A0\u8F7D\u5F02\u5E38" }))) : null) : (
            // ── 📖 全卷模式（cycle-30 自答对照，原形态不变）──
            React.createElement(React.Fragment, null,
                React.createElement(Card, { title: "\uD83D\uDCDD \u9898\u76EE\u4E0E\u53C2\u8003\u7B54\u6848\uFF08\u6574\u5377\u6A21\u5F0F\uFF1A\u6750\u6599\u533A \u00B7 \u9898\u76EE\u533A \u00B7 \u5207\u6362\u533A \u00B7 \u7B54\u9898\u5361\u533A\uFF09" },
                    React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "browse", questions: detail.questions || [], current: browseIdx, onJump: (i) => setBrowseIdx(i), paperMeta: { exam: detail.exam, year: detail.year, subject: detail.subject, paperType: detail.paperType }, 
                            // cycle-30：browse 态恢复自答对照交互——点选项记录自选（QwPaperMode 内部
                            // 转发 browse 语义），主动揭示对照卷面答案（绿/红判色 + 答案维度段展开）。
                            selected: browseSelected, right: browseCorrect, revealed: browseRevealed, browseAnswers: browseSel, onSelect: (letter) => setBrowseSel((m) => ({ ...m, [curQ.no]: kgIsMultiQuestion(curQ) ? kgToggleLetters(m[curQ.no], letter) : letter })) }) }),
                    curQ && typeof browseCorrect === 'string' ? (React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' } },
                        !browseRevealed ? (React.createElement("button", { style: { ...KV_BTN, background: 'rgba(99,102,241,.12)', borderColor: 'rgba(99,102,241,.5)', color: '#4f46e5', fontWeight: 700 }, onClick: () => setBrowseReveal((m) => ({ ...m, [curQ.no]: true })), "data-kg-browse-reveal": "1" }, browseSelected ? '对照答案（卷面：' + browseCorrect + '）' : '直接看答案（卷面：' + browseCorrect + '）')) : (React.createElement("button", { style: KV_BTN, onClick: () => setBrowseReveal((m) => ({ ...m, [curQ.no]: false })) }, '↺ 重做此题')),
                        React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, '点选项=记录自选 · 对照后绿=自选正确 / 红=错答 · 答案与解析自动展开'))) : null)))));
    }
    return (React.createElement("div", null,
        React.createElement(Card, { title: '📚 真题卷库' + (list ? '（' + list.total + ' 套）' : '') },
            React.createElement("div", { style: { display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, '浏览'),
                React.createElement("button", { style: { ...KV_BTN, ...(mode === 'year' ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setMode('year') }, '按科目/年份'),
                React.createElement("button", { style: { ...KV_BTN, ...(mode === 'topic' ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setMode('topic') }, '按考点'),
                cat ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, '考点：' + cat) : null),
            // kg-UI-16：一键开考提示（说清自动挑了哪套、怎么换卷）
            ppAutoHint ? React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10, padding: '7px 10px', borderRadius: 9, background: 'rgba(99,102,241,.08)', border: '1px solid rgba(99,102,241,.22)' } },
                React.createElement("span", { style: { fontSize: 11.5, color: '#4f46e5', fontWeight: 700 } }, '⚡ 一键开考：' + ppAutoHint),
                React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, '已按「行测 · 最近年份 · 题量最大」自动挑好一套；点开先看卷面，确认开考才计时。要换卷点下面任意一套。')) : null,
            mode === 'topic' ? React.createElement("div", { style: { marginBottom: 12 } },
                React.createElement("div", { style: { display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 } }, cats.slice(0, 18).map((c) => React.createElement("button", { key: c.k, style: { ...KV_BTN, fontSize: 11, ...(cat === c.k ? { background: 'rgba(99,102,241,.15)', color: '#6366f1', borderColor: '#6366f1' } : {}) }, onClick: () => setCat(cat === c.k ? '' : c.k) }, c.k + ' ' + c.c))),
                !cats.length ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u8003\u70B9\u2026" }) : null,
                cat && catPapers === null ? React.createElement(KgLoad, { label: '查询含「' + cat + '」的卷…' }) : null,
                cat && catPapers ? React.createElement("div", { style: { maxHeight: '46vh', overflowY: 'auto' } },
                    React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 } }, '共 ' + catPapers.length + ' 套卷含该考点（按题量排序）'),
                    catPapers.map((cp, i) => React.createElement("div", { key: i, style: { display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8, marginBottom: 4, background: 'rgba(148,163,184,.06)', fontSize: 12 } },
                        React.createElement("span", { style: { width: 44, fontWeight: 700, color: '#6366f1' } }, String(cp.year || '—')),
                        React.createElement("span", { style: { width: 50, color: 'var(--text-muted)' } }, cp.region || ''),
                        React.createElement("span", { style: { flex: 1 } }, String(cp.paper || '').replace(/（网友回忆版）|《行测》题|《申论》题/g, '')),
                        React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, cp.count + ' 题')))) : null) : null,
            list && list.subjects ? React.createElement("div", { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' } },
                React.createElement("button", { style: { ...KV_BTN, ...(filters.subject === '' ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setFilters({ subject: '', year: '', province: '' }) }, '全部'),
                list.subjects.map((sc) => React.createElement("button", { key: sc.subject, style: { ...KV_BTN, ...(filters.subject === sc.subject ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setFilters({ subject: sc.subject, year: '', province: '' }) }, sc.subject + ' ' + sc.count))) : null,
            list && Array.isArray(list.provinces) && list.provinces.length ? React.createElement("div", null,
                React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, '省份'),
                React.createElement(KgChips, { gap: 5, items: [
                        { key: '', text: '全部', active: filters.province === '' },
                        ...list.provinces.map((p) => ({
                            key: p.name,
                            text: p.name + ' ' + p.total,
                            active: filters.province === p.name,
                            title: p.subjects ? entries(p.subjects).map(([s, n]) => s + ' ' + n).join(' · ') + `（${p.minYear || '?'}-${p.maxYear || '?'}）` : p.name,
                        })),
                    ], onPick: k => setFilters({ ...filters, province: filters.province === k ? '' : k }) })) : null,
            React.createElement("div", { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' } }, ['2026', '2025', '2024', '2023', '2022', '2021', '2020'].map(y => React.createElement("button", { key: y, style: { ...KV_BTN, ...(filters.year === y ? { background: 'rgba(99,102,241,.15)', color: '#6366f1', borderColor: '#6366f1' } : {}) }, onClick: () => setFilters({ ...filters, year: filters.year === y ? '' : y }) }, y))),
            !list ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u4E2D\u2026" }) : null,
            list ? React.createElement("div", { style: { maxHeight: '52vh', overflowY: 'auto' } }, list.papers.map((p) => {
                // v1.0.11：列表直接标出「做过、可接着做」的卷，不用点进去才知道
                const rowSnap = ppSnapOf(p.id);
                const rowAnswered = rowSnap && rowSnap.answerSel ? Object.keys(rowSnap.answerSel).length : 0;
                const rowHas = !!(rowSnap && (rowSnap.answerExam || rowAnswered > 0 || rowSnap.learnAnsweredCount > 0 || Object.keys((rowSnap.browseSel || {})).length > 0));
                return React.createElement("div", { key: p.id, style: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 9, marginBottom: 4, cursor: 'pointer', background: 'rgba(148,163,184,.06)', fontSize: 12.5 }, onClick: () => { if (initialMode === 'answer')
                    { setPpAutoHint(''); setPpDeepLinkArmed(true); }
                    setOpenId(p.id); setDetail(null); } },
                React.createElement("span", { style: { width: 46, fontWeight: 700, color: '#6366f1' } }, p.year || '—'),
                React.createElement("span", { style: { width: 58, color: 'var(--text-muted)' } }, p.province || p.exam),
                React.createElement("span", { style: { flex: 1 } }, p.subject + ' · ' + p.paperType),
                rowHas ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.14)', color: '#059669', fontWeight: 700 }, "data-kg-row-progress": "1" }, '✅ 接着做' + (rowAnswered ? ' · 已答 ' + rowAnswered : '')) : null,
                React.createElement("span", { style: { color: 'var(--text-muted)', fontSize: 11.5 } }, p.questionCount + ' 题'),
                p.verified ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, '已核验') : null);
            })) : null)));
}
/** 专题 → 练习枢纽 */
/**
 * 专题练习枢纽（cycle-13 升级，组件名与 props 契约不变）：
 * 导航精简后「刷题 / 图形推理 / 深度题库 / 申论」四个一级入口全部收敛到本页分区 tab。
 * 分区结构：🧭 总览（v1.7.1 既有专题树，行为零变化）｜✏️ 行测刷题｜🔷 图形推理｜🧠 深度题库｜✍️ 申论｜📖 方法论。
 * 子视图懒挂载（visited 标记，首次进入才挂载）+ 常驻（display:none 隐藏）+ 固定 key：
 * 切换分区不重挂载、不丢状态、不重复请求（R9：子视图一律 h() 挂载，父 hook 数恒定）。
 */
const TOPIC_HUB_TABS = [
    { id: 'overview', label: '🧭 总览' },
    { id: 'practice', label: '✏️ 行测刷题' },
    { id: 'tuxing', label: '🔷 图形推理' },
    // cycle-63（用户要求）：深度题库分区已删除——数据层与语义完全并入统一池后，
    // 「按模块/按 kadian 抽题」在「✏️ 行测刷题」与「🗄 统一题库」都能完成，
    // 独立分区只剩重复入口价值。视图组件与路由登记同步移除。
    { id: 'essay', label: '✍️ 申论' },
    { id: 'method', label: '📖 方法论' },
];
export function NativeTopicsView({ api, onGo, initialModule = '', initialTab = '' }) {
    const [tree, setTree] = React.useState(null);
    const [channel, setChannel] = React.useState('xingce');
    // 深链优先级：initialTab（显式分区）> initialModule（历史语义→practice）> 总览。
    // cycle-49：initialTab 让 method/search 等页能一键把用户带到专题枢纽对应分区。
    const validTab = TOPIC_HUB_TABS.some(t => t.id === initialTab) ? initialTab : '';
    const seedSec = validTab || (initialModule ? 'practice' : 'overview');
    const [sec, setSec] = React.useState(seedSec);
    const [visited, setVisited] = React.useState(() => ({ overview: true, [seedSec]: true }));
    React.useEffect(() => { api('/topics').then(setTree).catch(() => setTree(null)); }, [api]);
    const visit = (id) => {
        setSec(id);
        setVisited((v) => (v[id] ? v : { ...v, [id]: true }));
    };
    // 胶囊分区 tab 条（选中渐变；data-kg-hub-tab 供测试/脚本锚定）
    const tabRow = (React.createElement("div", { style: { display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 14, padding: 4, background: 'rgba(148,163,184,.09)', borderRadius: 12 } }, TOPIC_HUB_TABS.map(tb => React.createElement("button", { key: tb.id, "data-kg-hub-tab": tb.id, style: { ...KV_BTN, border: 0, padding: '7px 15px', fontSize: 12.5, fontWeight: 700, borderRadius: 9, ...(sec === tb.id ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' } : {}) }, onClick: () => visit(tb.id) }, tb.label))));
    // ── 总览分区：既有专题树（行测/申论频道 + 练习入口），内部行为零变化 ──
    const chs = tree ? (tree.channels || []) : [];
    const cur = chs.find((c) => c.id === channel) || chs[0];
    const go = (entry) => { if (entry && onGo)
        onGo(entry.view, entry.params || {}); };
    const st = tree ? (tree.stats || {}) : {};
    // 频道切换 + 统计
    const head = (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' } }, chs.map((c) => React.createElement("button", { key: c.id, "data-kg-channel": c.id, style: { ...KV_BTN, padding: '8px 18px', fontSize: 13, ...(c.id === channel ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => setChannel(c.id) }, c.icon + ' ' + c.name + '频道'))),
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginBottom: 14 } },
            React.createElement(Stat, { v: st.paperTotal, l: "\u771F\u9898\u5377\u603B\u6570", color: "#6366f1" }),
            React.createElement(Stat, { v: st.xingcePapers, l: "\u884C\u6D4B\u5957\u5377", color: "#0ea5e9" }),
            React.createElement(Stat, { v: st.essayPapers, l: "\u7533\u8BBA\u5957\u5377", color: "#8b5cf6" }),
            React.createElement(Stat, { v: st.naokuTotal, l: "\u6DF1\u5EA6\u6807\u6CE8\u9898", color: "#10b981" }))));
    // 频道内的练习入口（cur 缺席时降级为提示，绝不抛错）
    const entriesCard = cur ? React.createElement(Card, { title: '🚀 ' + cur.name + '练习入口' },
        React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 } }, cur.desc),
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10 } }, (cur.entries || []).map((e, i) => React.createElement("div", { key: i, style: { border: '1.5px solid rgba(148,163,184,.25)', borderRadius: 12, padding: 14, cursor: 'pointer', textAlign: 'center', background: 'rgba(148,163,184,.04)' }, onClick: () => go({ view: e.view, params: e.params }) },
            React.createElement("div", { style: { fontWeight: 800, fontSize: 13.5 } }, e.label),
            React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 4 } }, '点击进入')))))
        : React.createElement(Card, { title: "\uD83D\uDE80 \u7EC3\u4E60\u5165\u53E3" },
            React.createElement(KgEmpty, { text: "\u4E13\u9898\u6570\u636E\u6682\u4E0D\u53EF\u7528 \u2014 \u53EF\u76F4\u63A5\u4F7F\u7528\u4E0A\u65B9\u5206\u533A\u7EC3\u4E60" }));
    // 专题列表（按 kind 分组）
    const topics = cur ? (cur.topics || []) : [];
    const groups = {};
    for (const t2 of topics)
        (groups[t2.kind] = groups[t2.kind] || []).push(t2);
    const KIND_LABEL = { module: '六大模块', category: '细分题型', 'essay-type': '申论题型' };
    const topicCards = entries(groups).map(([kind, list]) => React.createElement(Card, { key: kind, title: (KIND_LABEL[kind] || kind) + '（' + list.length + '）' },
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 } }, list.map((t2) => React.createElement("div", { key: t2.id, style: { border: '1.5px solid rgba(148,163,184,.25)', borderRadius: 12, padding: 13, cursor: 'pointer' }, onClick: () => go(t2.entry) },
            React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 } },
                React.createElement("span", { style: { fontWeight: 800, fontSize: 13.5 } }, t2.title),
                t2.questionCount ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, t2.questionCount + ' 题') : null,
                t2.papers ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, t2.papers + ' 套') : null),
            React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.6 } }, t2.desc || ''),
            React.createElement("div", { style: { fontSize: 10.5, color: '#6366f1', marginTop: 6, fontWeight: 600 } }, '开始练习 →'))))));
    const overview = !tree
        ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u4E13\u9898\u2026" })
        : React.createElement("div", null,
            head,
            entriesCard,
            ...topicCards);
    // 分区包裹：非当前分区 display:none 隐藏（保持挂载 → 状态不丢）
    const wrap = (id, node) => React.createElement("div", { key: id, style: sec === id ? undefined : { display: 'none' } }, node);
    return (React.createElement("div", null,
        tabRow,
        visited.overview ? wrap('overview', overview) : null,
        visited.practice ? wrap('practice', React.createElement(NativePracticeView, { key: 'topic-practice', api: api, initialModule: initialModule || '', onGoWrongbook: onGo ? () => onGo('wrongbook', {}) : undefined })) : null,
        visited.tuxing ? wrap('tuxing', React.createElement(NativeTuxingView, { key: 'topic-tuxing', api: api })) : null,
        visited.essay ? wrap('essay', React.createElement(NativeEssayView, { key: 'topic-essay', api: api, initialType: "" })) : null,
        visited.method ? wrap('method', React.createElement(TopicMethodHub, { key: 'topic-method-hub', api: api })) : null));
}
export function TopicMethodView({ api }) {
    const [topics, setTopics] = React.useState(null); // 方法论目录（10 主题）
    const [open, setOpen] = React.useState(''); // 当前展开的方法论主题
    const [contents, setContents] = React.useState({}); // 主题正文缓存 { [topic]: content }
    const [busy, setBusy] = React.useState(false);
    const [picks, setPicks] = React.useState(null); // 母题/易错点精选
    const [pickOpen, setPickOpen] = React.useState(-1);
    React.useEffect(() => {
        let cancelled = false;
        api('/methods').then((d) => { if (!cancelled)
            setTopics(d && Array.isArray(d.topics) ? d.topics : []); }).catch(() => { if (!cancelled)
            setTopics([]); });
        return () => { cancelled = true; };
    }, [api]);
    React.useEffect(() => {
        let cancelled = false;
        // cycle-62 收敛：/naoku/questions?random=0 → /pool/questions?has=mother,pitfalls
        // （`has` 在服务端做 LENGTH(col)>0 过滤，替代「取 20 题再客户端过滤」的浪费）
        api('/pool/questions?count=20&source=naoku&has=mother,pitfalls')
            .then((d) => {
            if (cancelled)
                return;
            const qs = (d && d.questions) || [];
            setPicks(qs.filter((x) => x && ((x.dims && (x.dims.mother || x.dims.pitfalls)) || x.mother || x.pitfalls)).slice(0, 6));
        })
            .catch(() => { if (!cancelled)
            setPicks([]); });
        return () => { cancelled = true; };
    }, [api]);
    const openTopic = async (label) => {
        if (open === label) {
            setOpen('');
            return;
        }
        setOpen(label);
        if (contents[label])
            return;
        setBusy(true);
        try {
            const d = await api('/method?topic=' + encodeURIComponent(label));
            setContents((c) => ({ ...c, [label]: (d && d.content) || '内容暂缺' }));
        }
        catch {
            setContents((c) => ({ ...c, [label]: '内容加载失败，请稍后重试' }));
        }
        finally {
            setBusy(false);
        }
    };
    // ① 方法论目录卡（网格）
    const methodGrid = topics === null
        ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u65B9\u6CD5\u8BBA\u76EE\u5F55\u2026" })
        : topics.length === 0
            ? React.createElement("div", { style: { fontSize: 12, color: '#f59e0b' } }, '⚠️ 方法论目录暂不可用（kaogong-skill 参考文件缺失）')
            : React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 } }, topics.map((tp) => React.createElement("div", { key: tp.id || tp.label, style: { border: '1.5px solid rgba(148,163,184,.25)', borderRadius: 12, padding: 13, cursor: 'pointer', textAlign: 'center', background: open === tp.label ? 'rgba(99,102,241,.07)' : 'rgba(148,163,184,.04)' }, onClick: () => openTopic(String(tp.label)) },
                React.createElement("div", { style: { fontWeight: 800, fontSize: 13 } }, '📖 ' + tp.label),
                React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 4 } }, open === tp.label ? '点击收起' : '点击展开全文'))));
    // 展开的方法论正文（RichText 渲染 markdown）
    const methodDetail = open && contents[open]
        ? React.createElement(Card, { title: '📖 ' + open + ' · 方法论全文' },
            React.createElement(RichText, { text: String(contents[open]), fontSize: 12.5, maxHeight: '48vh' }))
        : open ? React.createElement(Card, { title: '📖 ' + open },
            React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } }, busy ? '加载正文…' : '正文暂缺')) : null;
    // ② 母题思维 / 易错点精选卡
    const pickCards = picks === null
        ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u6BCD\u9898\u7CBE\u9009\u2026" })
        : picks.length === 0
            ? React.createElement(Card, { title: "\uD83E\uDDE9 \u6BCD\u9898\u601D\u7EF4 / \u6613\u9519\u70B9\u7CBE\u9009" },
                React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.8 } },
                    '深度题库未就绪（需 Node ≥ 22.19 内置 node:sqlite 且 GongkaoNaoku 分片存在），母题精选暂缺。',
                    React.createElement("div", { style: { marginTop: 6, color: '#4f46e5' } }, '可先阅读上方方法论；或在左栏面板「深度题库」分区练习（那里有未掌握时的回落方案）。')))
            : React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 10 } }, picks.map((q, i) => React.createElement("div", { key: q.id || i },
                React.createElement("div", { style: { border: '1.5px solid rgba(148,163,184,.25)', borderRadius: 12, padding: 13, cursor: 'pointer', background: pickOpen === i ? 'rgba(139,92,246,.06)' : 'rgba(148,163,184,.04)' }, onClick: () => setPickOpen(pickOpen === i ? -1 : i) },
                    React.createElement("div", { style: { display: 'flex', gap: 5, marginBottom: 5, flexWrap: 'wrap' } },
                        React.createElement("span", { style: KV_TAG }, q.module || '深度标注'),
                        q.type ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(139,92,246,.12)', color: '#8b5cf6' } }, q.type) : null,
                        q.mother ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(139,92,246,.12)', color: '#8b5cf6' } }, '🧩 母题') : null,
                        q.pitfalls ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(239,68,68,.12)', color: '#ef4444' } }, '⚠️ 易错') : null),
                    React.createElement("div", { style: { fontSize: 12, fontWeight: 600, lineHeight: 1.6 } }, String(q.kadian || q.stem || '').slice(0, 56) + (String(q.kadian || q.stem || '').length > 56 ? '…' : '')),
                    React.createElement("div", { style: { fontSize: 10.5, color: '#6366f1', marginTop: 6, fontWeight: 600 } }, pickOpen === i ? '收起 ▲' : '展开详情 ▼')),
                pickOpen === i ? React.createElement("div", { style: { border: '1.5px solid rgba(139,92,246,.35)', borderTop: 0, borderRadius: '0 0 12px 12px', padding: 12, background: 'rgba(139,92,246,.04)' } },
                    q.stem ? React.createElement("div", { style: { marginBottom: 8 } },
                        React.createElement("div", { style: { fontWeight: 700, fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 3 } }, '题干'),
                        React.createElement(RichText, { text: String(q.stem).slice(0, 400), fontSize: 11.5, maxHeight: 160 })) : null,
                    q.mother ? React.createElement("div", { style: { marginBottom: 8 } },
                        React.createElement("div", { style: { fontWeight: 700, fontSize: 11.5, color: '#8b5cf6', marginBottom: 3 } }, '🧩 母题思维'),
                        React.createElement(RichText, { text: q.mother, fontSize: 11.5, maxHeight: 200 })) : null,
                    q.pitfalls ? React.createElement("div", null,
                        React.createElement("div", { style: { fontWeight: 700, fontSize: 11.5, color: '#ef4444', marginBottom: 3 } }, '⚠️ 易错点'),
                        React.createElement(RichText, { text: q.pitfalls, fontSize: 11.5, maxHeight: 200 })) : null) : null)));
    return (React.createElement("div", null,
        React.createElement(Card, { title: "\uD83D\uDCD6 \u65B9\u6CD5\u8BBA\u6280\u5DE7\uFF08kaogong-skill \u5341\u4E3B\u9898\uFF09" },
            React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 } }, '行测 / 申论 / 职测 / 综应 / 公基 / 公文 / 面试 / 时政 / 报考 / 复盘 十大主题备考方法论，点击主题展开全文。'),
            methodGrid),
        methodDetail,
        React.createElement(Card, { title: "\uD83E\uDDE9 \u6BCD\u9898\u601D\u7EF4 / \u6613\u9519\u70B9\u7CBE\u9009\uFF08\u6DF1\u5EA6\u9898\u5E93\u6807\u6CE8\uFF09" },
            React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 } }, '从 GongkaoNaoku 27506 题的五维标注中精选带「母题思维 / 易错点」的真题，点击卡片展开题干与标注全文。'),
            pickCards)));
}
export function TopicMethodHub({ api }) {
    const [showLegacy, setShowLegacy] = React.useState(false);
    return (React.createElement("div", null,
        React.createElement(NativeHuasheng13View, { key: "hs13-in-hub", api: api, initialSection: "overview" }),
        React.createElement("div", { style: { marginTop: 14, borderTop: '1px dashed rgba(148,163,184,.35)', paddingTop: 12 } },
            React.createElement("button", { key: "legacy-toggle", className: "kg-navbtn", "data-kg-hub-legacy": "1", onClick: () => setShowLegacy((v) => !v) }, (showLegacy ? '▾ ' : '▸ ') + '另见：kaogong-skill 十主题方法论 + 深度题库母题精选'),
            React.createElement("div", { style: { fontSize: 11, color: 'var(--text-faint)', margin: '4px 0 0' } },
                '（这一部分是外部仓库内容：kaogong-skill 十主题 + GongkaoNaoku 母题精选；',
                '上方花生十三体系同样需要先在「📦 题库管理」安装必选包 huasheng13，未装时上方会显示安装引导）'),
            showLegacy ? React.createElement(TopicMethodView, { key: 'topic-method-legacy', api: api }) : null)));
}
export function NativeEssayView({ api, initialType = '', initialAuto }) {
    const [type, setType] = React.useState(initialType || '');
    const [list, setList] = React.useState(null);
    const [cur, setCur] = React.useState(null);
    const [answer, setAnswer] = React.useState('');
    const [result, setResult] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [paperDetail, setPaperDetail] = React.useState(null); // v1.7：材料区
    const [showMaterials, setShowMaterials] = React.useState(true);
    // cycle-14 体验：申论草稿本地暂存（localStorage，按 paperId:no 键）——误关/切题不丢作答
    const essayDraftKey = (q) => 'kg-essay-draft:' + (q && (q.id || (q.paperId + ':' + q.no)) || 'unknown');
    const readDraft = (q) => kgStorage.get(essayDraftKey(q));
    const writeDraft = (q, v) => { v ? kgStorage.set(essayDraftKey(q), v) : kgStorage.remove(essayDraftKey(q)); };
    // cycle-14：材料逐份折叠（用户诉求：全局折叠保留之外，材料 1/2/3/4 可单独折叠展开）
    const [collapsedMats, setCollapsedMats] = React.useState({});
    const toggleMat = (no) => setCollapsedMats((m) => ({ ...m, [no]: !m[no] }));
    // T-021：材料-题目联动（点关联段号 → 滚动并高亮；若目标材料处于折叠态先自动展开）
    const [hlNo, setHlNo] = React.useState(0);
    const matRefs = React.useRef({});
    const jumpToMaterial = (no) => {
        setShowMaterials(true);
        setCollapsedMats((m) => (m[no] ? { ...m, [no]: false } : m)); // 折叠中的关联材料自动展开，否则滚过去看不到正文
        setHlNo(no);
        setTimeout(() => {
            const el = matRefs.current[no];
            if (el && el.scrollIntoView)
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 160);
    };
    /** 把「材料 1、材料 3」解析成段号数组 */
    const parseMatNos = (txt) => {
        const out = [];
        for (const m of String(txt || '').matchAll(/材料\s*(\d+)/g))
            out.push(+m[1]);
        return out;
    };
    /**
     * 是否为主观题（申论/大作文）——决定是否显示「你的作答」文本域。
     *
     * 判据（cycle-62）：有作答要求 requirement（申论「不超过 800 字」这类），
     * 或**没有任何 A–D 选项**（主观题靠文字作答）。
     * 反例（行测选择题）：有四选项 → 不显示 textarea（选项交互在 QwQuestionCard 里）。
     */
    const hasEssayForm = (q) => {
        if (!q)
            return false;
        if (String(q.requirement || '').trim())
            return true;
        const opts = kgOptionsOf(q && q.options);
        const letters = Object.keys(opts);
        return !letters.some(k => /^[A-Da-d]$/.test(k));
    };
    const load = React.useCallback((t) => {
        setType(t);
        setList(null);
        setCur(null);
        setResult(null);
        api('/essay/list?limit=40' + (t ? '&type=' + encodeURIComponent(t) : '')).then(setList).catch(() => setList({ questions: [] }));
    }, [api]);
    React.useEffect(() => { load(initialType || ''); }, [load]);
    /**
     * v1.0.6（用户诉求「申论也自动选题」）：把「打开某题」的六步收敛成一个函数。
     * 列表点击与自动选题**共用同一路径**——两处各写一遍状态重置必然漂移
     * （行测整卷 kg-UI-16 自动开考就是这么收敛的，同族做法）。
     */
    const openEssay = React.useCallback((q) => {
        if (!q)
            return;
        setCur(q);
        setAnswer(readDraft(q));
        setResult(null);
        setPaperDetail(null);
        setShowMaterials(true);
        setCollapsedMats({});
        api('/paper?id=' + encodeURIComponent(q.paperId)).then((d) => setPaperDetail(d)).catch(() => setPaperDetail({ materials: [] }));
    }, [api]);
    /**
     * 申论自动选题（一次性守卫，与行测整卷同一模式）：
     * 带 `initialAuto` 进来 → 列表就绪即自动打开第一题，用户不必自己在列表里点。
     * 服务端 /api/essay/list 已按「写过的不再推」过滤（doneIds），故第一条通常是没写过的。
     * 守卫保证：用户点「← 返回题目列表」后不会又被弹回题里（只自动一次）。
     */
    const essayAutoRef = React.useRef(false);
    React.useEffect(() => {
        if (!initialAuto)
            return;
        if (essayAutoRef.current)
            return;
        const qs = (list && list.questions) || [];
        if (!qs.length)
            return;
        essayAutoRef.current = true;
        openEssay(qs[0]);
    }, [initialAuto, list, openEssay]);
    const submit = async () => {
        if (!answer.trim() || !cur)
            return;
        setBusy(true);
        try {
            // 大作文（分值≥35 或题干含「文章/议论文/自拟标题」）走结构论证制评分
            const isArticle = (cur.score || 0) >= 35 || /文章|议论文|自拟标题|联系实际/.test(cur.stem || '');
            const r = await api(isArticle ? '/essay/article' : '/essay/grade', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paperId: cur.paperId, no: cur.no, answer, requirement: cur.requirement }),
            });
            setResult({ ...r, isArticle });
            // cycle-14：提交评分成功 → 清掉该题草稿（评分结果页已留存内容，重答从零开始）
            if (!r || !r.error)
                kgStorage.remove(essayDraftKey(cur));
        }
        finally {
            setBusy(false);
        }
    };
    if (result && !result.error) {
        const pct = result.max ? Math.round(result.score / result.max * 100) : 0;
        const color = pct >= 75 ? '#10b981' : pct >= 50 ? '#6366f1' : '#f59e0b';
        return (React.createElement("div", null,
            React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 12 } },
                React.createElement("button", { style: KV_BTN, onClick: () => { setResult(null); setAnswer(''); if (cur)
                        writeDraft(cur, ''); } }, '← 重新作答'),
                React.createElement("button", { style: KV_BTN, onClick: () => { if (cur)
                        writeDraft(cur, ''); setCur(null); setResult(null); setAnswer(''); } }, '换一题')),
            React.createElement(Card, { title: "\uD83D\uDCCA \u8BC4\u5206\u7ED3\u679C" },
                React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 14 } },
                    React.createElement("span", { style: { fontSize: 40, fontWeight: 800, color } }, result.score),
                    React.createElement("span", { style: { fontSize: 16, color: 'var(--text-muted)' } }, '/ ' + result.max),
                    React.createElement("span", { style: { fontSize: 13, color: 'var(--text-muted)' } }, '(' + pct + '% · ' + result.chars + ' 字' + (result.limit ? ' / 限 ' + result.limit : '') + ')')),
                React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 8, marginBottom: 14 } }, [['要点覆盖', result.dims.coverage, '权重50%'], ['结构条理', result.dims.structure, '权重20%'], ['字数合规', result.dims.length, '权重15%'], ['语言规范', result.dims.language, '权重15%']].map(([k, v, w]) => React.createElement("div", { key: k, style: { background: 'rgba(148,163,184,.08)', borderRadius: 10, padding: 10 } },
                    React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)' } }, k + ' ' + w),
                    React.createElement("div", { style: { fontSize: 18, fontWeight: 800, marginBottom: 4 } }, v),
                    React.createElement(Bar, { pct: v, color: v >= 70 ? 'linear-gradient(135deg,#10b981,#34d399)' : v >= 40 ? undefined : 'linear-gradient(135deg,#f59e0b,#fbbf24)' })))),
                React.createElement("div", { style: { marginBottom: 12 } },
                    React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 6 } }, '💬 批改建议'),
                    (result.feedback || []).map((f, i) => React.createElement("div", { key: i, style: { fontSize: 12.5, lineHeight: 1.7 } }, '• ' + f))),
                (result.hitTerms || []).length > 0 ? React.createElement("div", { style: { marginBottom: 10 } },
                    React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5 } }, '✅ 已覆盖采分点'),
                    React.createElement("div", { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } }, result.hitTerms.map((t, i) => React.createElement("span", { key: i, style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, t)))) : null,
                (result.missingTerms || []).length > 0 ? React.createElement("div", null,
                    React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5 } }, '⚠️ 可能遗漏的要点'),
                    React.createElement("div", { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } }, result.missingTerms.map((t, i) => React.createElement("span", { key: i, style: { ...KV_TAG, background: 'rgba(245,158,11,.12)', color: '#f59e0b' } }, t)))) : null)));
    }
    if (cur) {
        return (React.createElement("div", null,
            React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' } },
                React.createElement("button", { style: KV_BTN, onClick: () => { setCur(null); setAnswer(''); } }, '← 返回题目列表'),
                React.createElement("span", { style: KV_TAG }, cur.year + ' ' + cur.exam + ' ' + cur.paperType),
                cur.score ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, cur.score + ' 分') : null),
            React.createElement(Card, { title: '第 ' + cur.no + ' 题' },
                React.createElement(QwQuestionCard, { mode: "browse", q: {
                        no: cur.no, score: cur.score,
                        // 1 来源 / 2 题型（本卷上下文已知，题目对象可能缺）
                        source: cur.source, exam: cur.exam, year: cur.year, region: cur.region,
                        paperFile: cur.paperFile, type: cur.type, module: cur.module,
                        // 3 材料：本题若绑定材料号，用材料正文补齐（无则整段隐藏）
                        groupMaterial: cur.groupMaterial || cur.material,
                        groupMaterialNo: cur.groupMaterialNo, materialRef: cur.materialRef,
                        // 4 题干 / 5 选项
                        stem: cur.stem, requirement: cur.requirement, options: cur.options,
                        // 6 答案 / 7 解析（双写法兼容：correctAnswer 与 answer 都透传）
                        correctAnswer: cur.correctAnswer, answer: cur.answer,
                        analysis: cur.analysis, dims: cur.dims, reference: cur.reference,
                    } }),
                cur.relatedMaterials ? React.createElement("div", { style: { display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 } },
                    React.createElement("span", null, '关联材料：'),
                    parseMatNos(cur.relatedMaterials).length
                        ? parseMatNos(cur.relatedMaterials).map(n => React.createElement("button", { key: n, style: { ...KV_BTN, padding: '1px 8px', fontSize: 11, borderColor: '#6366f1', color: '#6366f1' }, onClick: () => jumpToMaterial(n) }, '材料 ' + n))
                        : React.createElement("span", null, cur.relatedMaterials)) : null),
            React.createElement(Card, { title: '📄 给定材料' + (paperDetail && paperDetail.materials ? '（' + paperDetail.materials.length + ' 段）' : '') },
                React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                    React.createElement("button", { style: KV_BTN, onClick: () => setShowMaterials((v) => !v) }, showMaterials ? '▲ 收起材料' : '▼ 展开材料（' + ((paperDetail && paperDetail.materials) || []).length + ' 段）'),
                    showMaterials && paperDetail && paperDetail.materials && paperDetail.materials.length > 0 ? (() => {
                        const mats = paperDetail.materials;
                        const allCollapsed = mats.every((mm) => collapsedMats[mm.no]);
                        return React.createElement("button", { style: KV_BTN, onClick: () => setCollapsedMats(() => {
                                const next = {};
                                for (const mm of mats)
                                    next[mm.no] = !allCollapsed;
                                return next;
                            }) }, allCollapsed ? '▼ 全部展开' : '▲ 全部收起');
                    })() : null,
                    paperDetail && paperDetail.materials && paperDetail.materials.length > 0 ? React.createElement("span", { style: { fontSize: 11, color: 'var(--text-faint)' } }, '点击「材料 N」标题可单独折叠 · 阅读材料后在下方作答区作答') : null),
                !paperDetail ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u6750\u6599\u2026" }) : null,
                paperDetail && (!paperDetail.materials || paperDetail.materials.length === 0) ? React.createElement("div", { style: { fontSize: 12, color: '#f59e0b' } }, '该卷未附带材料（部分年份采集稿缺材料）') : null,
                showMaterials && paperDetail && (paperDetail.materials || []).map((mm) => {
                    const isCollapsed = !!collapsedMats[mm.no];
                    const wordCount = String(mm.text || '').replace(/\s/g, '').length;
                    return (React.createElement("div", { key: mm.no, ref: (el) => { matRefs.current[mm.no] = el; }, style: {
                            marginBottom: 14, paddingBottom: isCollapsed ? 6 : 12, paddingTop: hlNo === mm.no ? 8 : 0,
                            paddingLeft: hlNo === mm.no ? 10 : 0,
                            borderBottom: '1px dashed rgba(148,163,184,.2)',
                            borderLeft: hlNo === mm.no ? '3px solid #6366f1' : '3px solid transparent',
                            background: hlNo === mm.no ? 'rgba(99,102,241,.06)' : 'transparent',
                            borderRadius: hlNo === mm.no ? 8 : 0,
                            transition: 'all .25s',
                        } },
                        React.createElement("div", { style: { fontWeight: 700, fontSize: 11.5, color: '#6366f1', marginBottom: 5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, userSelect: 'none' }, onClick: () => toggleMat(mm.no), title: isCollapsed ? '展开材料 ' + mm.no : '折叠材料 ' + mm.no },
                            React.createElement("span", { style: { display: 'inline-block', transition: 'transform .2s', transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)' } }, '▸'),
                            React.createElement("span", null, '材料 ' + mm.no),
                            React.createElement("span", { style: { fontWeight: 400, fontSize: 10.5, color: 'var(--text-faint)' } }, '约 ' + wordCount + ' 字' + (isCollapsed ? ' · 已折叠' : ''))),
                        !isCollapsed ? React.createElement(RichText, { text: mm.text, maxHeight: 300, fontSize: 12.5 }) : null));
                })),
            (hasEssayForm(cur)) ? React.createElement(Card, { title: "\u270D\uFE0F \u4F60\u7684\u4F5C\u7B54\uFF08\u79BB\u7EBF\u8BC4\u5206\uFF0C\u65E0\u9700\u6A21\u578B\uFF09" },
                React.createElement("textarea", { value: answer, onChange: e => { setAnswer(e.target.value); writeDraft(cur, e.target.value); }, placeholder: "\u5728\u6B64\u4F5C\u7B54\u2026\u5EFA\u8BAE\u5206\u6761\uFF08\u4E00\u3001\u4E8C\u3001\u4E09 \u6216 1. 2. 3.\uFF09\uFF0C\u8981\u70B9\u8986\u76D6\u6743\u91CD\u6700\u9AD8\uFF0850%\uFF09", style: { width: '100%', minHeight: 200, padding: 12, borderRadius: 10, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 13, lineHeight: 1.75, fontFamily: 'inherit', resize: 'vertical', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)', boxSizing: 'border-box' } }),
                React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' } },
                    React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 20px', fontSize: 13, fontWeight: 700 }, disabled: busy || !answer.trim(), onClick: submit }, busy ? '评分中…' : '提交评分'),
                    React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, answer.replace(/\s/g, '').length + ' 字'),
                    React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' }, title: "\u4F5C\u7B54\u5185\u5BB9\u5DF2\u81EA\u52A8\u6682\u5B58\u5728\u672C\u673A\u6D4F\u89C8\u5668\uFF0C\u8BEF\u5173\u9875\u9762\u6216\u5207\u6362\u9898\u76EE\u4E0D\u4F1A\u4E22\u5931" }, '💾 草稿已本地暂存，误关不丢'))) : null));
    }
    return (React.createElement("div", null,
        React.createElement(Card, { title: '✍️ 申论练习' + (list ? '（' + (list.questions || []).length + ' 题）' : '') },
            React.createElement("div", { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' } }, ['', '概括', '分析', '对策', '应用文', '大作文'].map(t => React.createElement("button", { key: t || 'all', style: { ...KV_BTN, ...(type === t ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => load(t) }, t || '全部'))),
            !list ? React.createElement(KgLoad, { label: "\u52A0\u8F7D\u4E2D\u2026" }) : null,
            list ? (list.questions || []).map((q, i) => React.createElement("div", { key: i, style: { padding: '9px 11px', borderRadius: 9, marginBottom: 5, background: 'rgba(148,163,184,.06)', cursor: 'pointer', fontSize: 12.5, lineHeight: 1.65 }, onClick: () => openEssay(q) },
                React.createElement("div", { style: { display: 'flex', gap: 6, marginBottom: 3, flexWrap: 'wrap' } },
                    React.createElement("span", { style: KV_TAG }, String(q.year)),
                    React.createElement("span", { style: { ...KV_TAG, background: 'rgba(139,92,246,.12)', color: '#8b5cf6' } }, q.paperType),
                    q.score ? React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-muted)' } }, q.score + '分') : null),
                React.createElement("div", null, (q.stem || '').slice(0, 110) + ((q.stem || '').length > 110 ? '…' : '')))) : null)));
}
