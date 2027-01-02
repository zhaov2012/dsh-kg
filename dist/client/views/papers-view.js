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
export function NativePapersView({ api, initialSubject = '', initialMode, initialPaperId }) {
    // cycle-13 省份维度：filters 新增 province（与 subject/year 并列，URL 构建自动透传 ?province=）
    const [filters, setFilters] = React.useState({ subject: initialSubject || '', year: '', province: '' });
    // T-019：按考点看卷
    const [mode, setMode] = React.useState('year');
    const [cats, setCats] = React.useState(null);
    const [cat, setCat] = React.useState('');
    const [catPapers, setCatPapers] = React.useState(null);
    React.useEffect(() => {
        if (mode !== 'topic' || cats !== null)
            return;
        // cycle-62 收敛：/naoku/categories → /pool/kadians（响应含 k + kadian + category 超集）
        api('/pool/kadians?limit=30').then((d) => setCats(d.list || [])).catch(() => setCats([]));
    }, [mode, cats, api]);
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
    const browseNo = browseIdx + 1;
    const browseRevealed = !!browseReveal[browseNo];
    const browseSelected = browseSel[browseNo] || null;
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
    const [answerConfirmOpen, setAnswerConfirmOpen] = React.useState(false);
    const doConfirmSubmit = () => { setAnswerConfirmOpen(false); submitAnswerRef.current({ auto: true }); };
    // 学习模式态：单题选中即揭示（对/错判色 + 解析）；learnIdx 驱动逐题推进
    const [learnIdx, setLearnIdx] = React.useState(0);
    const [learnSel, setLearnSel] = React.useState(null);
    const [learnReveal, setLearnReveal] = React.useState(false);
    const [learnCorrectCount, setLearnCorrectCount] = React.useState(0);
    const [learnAnsweredCount, setLearnAnsweredCount] = React.useState(0);
    const [learnAnsMap, setLearnAnsMap] = React.useState({}); // key: posNo -> { sel, reveal, correct }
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
        setLearnAnsMap({});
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
            setAnswerLeft((v) => (v <= 1 ? 0 : v - 1));
        }, 1000);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [paperMode, answerExam, answerReport, answerPaused, openId]);
    React.useEffect(() => {
        if (answerLeft === 0 && answerExam && !answerReport && !answerPaused && openId && paperMode === 'answer' && !answerAutoRef.current) {
            answerAutoRef.current = true;
            submitAnswerRef.current({ auto: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [answerLeft]);
    const examInProgress = !!(answerExam && !answerReport && paperMode === 'answer');
    const examPosKey = (ex, m) => {
        const out = {};
        const qs = (ex && Array.isArray(ex.questions)) ? ex.questions : [];
        for (const k of Object.keys(m || {})) {
            const v = m[k];
            if (v == null || v === '') continue;
            const idx = Number(k) - 1;
            if (Number.isInteger(idx) && idx >= 0 && idx < qs.length) out[qs[idx].no] = v;
            else out[k] = v;
        }
        return out;
    };
    const snapPosKeys = (ex, m) => {
        const qs = (ex && Array.isArray(ex.questions)) ? ex.questions : [];
        const keys = Object.keys(m || {});
        // 新快照键=位置号(i+1)；旧快照键=q.no。只要存在任一「键≠该位置题号」的键，
        // 或键对应的 q.no 与位置号不一致且该位置无答案，才按 q.no 映射回位置号。
        const looksLegacy = qs.length > 0 && keys.some((k) => {
            const n = Number(k);
            return Number.isInteger(n) && n >= 1 && n <= qs.length && String(qs[n - 1].no) !== String(k) && qs.some((q) => String(q.no) === String(k));
        });
        if (!looksLegacy)
            return m || {};
        const out = {};
        for (const k of keys) {
            const idx = qs.findIndex((q) => String(q.no) === String(k));
            if (idx >= 0)
                out[idx + 1] = m[k];
            else
                out[k] = m[k];
        }
        return out;
    };
    const startAnswerMode = async () => {
        if (answerBusy || !openId)
            return;
        setAnswerBusy(true);
        setAnswerErr('');
        setAnswerConfirmOpen(false);
        try {
            const d = await api('/paper/exam/start?id=' + encodeURIComponent(openId));
            if (!d || d.error) {
                setAnswerErr('发卷失败：' + String((d && d.error) || '服务无响应'));
                return;
            }
            setAnswerExam(d);
            setAnswerSel({});
            setAnswerFlags(new Set());
            setAnswerIdx(0);
            setAnswerLeft(d.durationSec || (detail && detail.subject === '申论' ? 9000 : 7200));
            setAnswerReport(null);
            setAnswerPaused(false);
            answerAutoRef.current = false;
        }
        catch (e) {
            setAnswerErr('发卷异常：' + String((e && e.message) || e));
        }
        finally {
            setAnswerBusy(false);
        }
    };
    const submitAnswerMode = async (opts) => {
        if (answerBusy || !answerExam)
            return;
        const manual = !(opts && opts.auto === true);
        if (manual) {
            const total = (answerExam.questions || []).length;
            const answeredN = Object.keys(answerSel || {}).filter((k) => answerSel[k]).length;
            if (total - answeredN > 0) {
                setAnswerConfirmOpen(true);
                return;
            }
        }
        setAnswerBusy(true);
        setAnswerErr('');
        setAnswerConfirmOpen(false);
        try {
            const r = await api('/paper/exam/submit', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: answerExam.id, answers: examPosKey(answerExam, answerSel), elapsedSec: (answerExam.durationSec || 0) - answerLeft }),
            });
            if (r && r.error)
                setAnswerErr('交卷失败：' + String(r.error));
            else if (r)
                setAnswerReport(r);
            answerAutoRef.current = false;
        }
        catch (e) {
            setAnswerErr('交卷异常（作答进度仍保留，可重试）：' + String((e && e.message) || e));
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
    const [answerErr, setAnswerErr] = React.useState('');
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
        setAnswerSel(snap && snap.answerSel ? snapPosKeys(snap.answerExam, snap.answerSel) : {});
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
        if (!touched || (paperMode === 'answer' && answerExam && !answerReport && !answerPaused && answerLeft % 5 !== 0))
            return;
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
        if (ppDeepLinkApplied || !initialPaperId || !list)
            return;
        const hit = Array.isArray(list.papers) && list.papers.some((p) => p && p.id === initialPaperId);
        if (!hit) {
            setPpDeepLinkApplied(true);
            return;
        }
        if (initialMode === 'answer') setPpDeepLinkArmed(true);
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
                React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, (detail.subject === '申论' ? (((detail.materials || []).length) + ' 材料 · ') : '') + ((detail.questions || []).length) + ' 题')),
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
                React.createElement("button", { style: { ...KV_BTN, ...(paperMode === 'browse' ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 } : {}) }, disabled: examInProgress, onClick: () => { if (!examInProgress) setPaperMode('browse'); }, "data-kg-paper-mode": "browse" }, '📖 全卷模式' + (examInProgress ? ' 🔒' : '')),
                React.createElement("button", { style: { ...KV_BTN, ...(paperMode === 'answer' ? { background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 0, fontWeight: 700 } : {}) }, onClick: () => setPaperMode('answer'), "data-kg-paper-mode": "answer" }, '📝 答题模式'),
                React.createElement("button", { style: { ...KV_BTN, ...(paperMode === 'learn' ? { background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, fontWeight: 700 } : {}) }, disabled: examInProgress, onClick: () => { if (!examInProgress) setPaperMode('learn'); }, "data-kg-paper-mode": "learn" }, '🎓 学习模式' + (examInProgress ? ' 🔒' : '')),
                paperMode === 'answer' && !answerExam && !ppAutoConfirm ? (React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, fontWeight: 700 }, disabled: answerBusy, onClick: startAnswerMode, "data-kg-answer-start": "1" }, answerBusy ? '加载试卷…' : '▶ 开始作答（限时 ' + ((detail.subject === '申论' ? 150 : 120)) + ' 分钟）')) : null,
                examInProgress ? React.createElement("span", { style: { fontSize: 11, color: '#b45309', fontWeight: 600 } }, '🔒 考试进行中已锁定浏览/学习模式（交卷后自动解锁），防答案泄漏') : null,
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
                const lTotal = (detail.questions || []).length;
                const goLearn = (i) => {
                    setLearnIdx(i);
                    const row = learnAnsMap[i + 1];
                    setLearnSel(row ? row.sel : null);
                    setLearnReveal(row ? !!row.reveal : false);
                };
                const recordLearn = (selVal, okVal) => {
                    setLearnReveal(true);
                    setLearnAnsMap((m) => ({ ...m, [(learnIdx + 1)]: { sel: selVal, reveal: true, correct: !!okVal } }));
                    if (!learnAnsMap[learnIdx + 1] || !learnAnsMap[learnIdx + 1].reveal) {
                        setLearnAnsweredCount((n) => n + 1);
                        if (okVal) setLearnCorrectCount((n) => n + 1);
                    }
                };
                const learnPosAnswers = {};
                for (const k of Object.keys(learnAnsMap)) if (learnAnsMap[k] && learnAnsMap[k].reveal) learnPosAnswers[k] = learnAnsMap[k].sel || '';
                const learnFooter = React.createElement("div", { style: { marginTop: 12, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,.3)' } },
                    lMulti && !learnReveal && learnSel ? React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 } },
                        React.createElement("span", { style: { fontSize: 11.5, color: '#64748b' } }, '多选题：已选 ' + String(learnSel).split('').join('、') + '，选完后点「提交判分」'),
                        React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 }, onClick: () => recordLearn(learnSel, lCorrect != null && String(learnSel).split('').sort().join('') === String(lCorrect).split('').sort().join('')) }, '提交判分')) : null,
                    learnReveal && lCorrect ? React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 } },
                        React.createElement("span", { style: { ...KV_TAG, background: lIsCorrect ? 'rgba(16,185,129,.14)' : 'rgba(239,68,68,.14)', color: lIsCorrect ? '#059669' : '#dc2626', fontWeight: 700 } }, lIsCorrect ? '✅ 回答正确（卷面：' + lCorrect + '）' : '❌ 回答错误 · 卷面答案：' + lCorrect)) : null,
                    !hasOpts ? React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-faint)', marginBottom: 8 } }, '主观题无选项：可参考上方卷面答案/解析自行对照') : null,
                    React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                        React.createElement("button", { style: KV_BTN, disabled: learnIdx <= 0, onClick: () => goLearn(Math.max(0, learnIdx - 1)) }, '← 上一题'),
                        learnIdx < lTotal - 1
                            ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, padding: '8px 18px' }, onClick: () => goLearn(learnIdx + 1) }, (learnReveal || !hasOpts) ? '下一题 →' : '跳过此题 →')
                            : React.createElement("span", { style: { fontSize: 12, color: '#059669', fontWeight: 700 } }, '已到最后 · 已答 ' + learnAnsweredCount + ' 题'),
                        learnReveal ? React.createElement("button", { style: KV_BTN, onClick: () => { setLearnSel(null); setLearnReveal(false); setLearnAnsMap((m) => { const n = Object.assign({}, m); delete n[learnIdx + 1]; return n; }); } }, '↺ 重做此题') : null));
                return (React.createElement("div", null,
                    React.createElement("div", { style: { display: 'flex', gap: 10, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                        React.createElement("span", { style: KV_TAG }, '学习进度 ' + (learnIdx + 1) + '/' + lTotal),
                        React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, '已答 ' + learnAnsweredCount + ' · 对 ' + learnCorrectCount),
                        React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginLeft: 'auto' } }, '选中即判分揭示（多选需点提交）· 答题卡实时同步')),
                    React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, {
                        mode: "practice", questions: detail.questions || [], current: learnIdx, onJump: goLearn,
                        answers: learnPosAnswers,
                        paperMeta: { exam: detail.exam, year: detail.year, subject: detail.subject, paperType: detail.paperType },
                        selected: learnSel || undefined, right: lCorrect || undefined, revealed: learnReveal,
                        onSelect: (L) => {
                            if (learnReveal) return;
                            if (lMulti) { setLearnSel((prev) => kgToggleLetters(prev, L)); return; }
                            setLearnSel(L);
                            recordLearn(L, lCorrect != null && L === lCorrect);
                        },
                        afterOptions: learnFooter,
                    }) })));
            
            })()) : paperMode === 'answer' ? (
            // ── 📝 答题模式（复用 exam 域；未开始给引导，交卷后给报告+解析）──
            !answerExam && !answerReport ? (React.createElement(Card, { title: ppAutoConfirm ? "\uD83C\uDFAF \u5377\u9762\u5DF2\u5C31\u7EEA \u00B7 \u786E\u8BA4\u540E\u5F00\u59CB\u8BA1\u65F6" : "\uD83D\uDCDD \u7B54\u9898\u6A21\u5F0F\uFF08\u672A\u5F00\u59CB\uFF09" },
                answerErr ? React.createElement("div", { style: { marginBottom: 10, padding: "8px 12px", borderRadius: 8, background: "rgba(239,68,68,.08)", border: "1px solid rgba(239,68,68,.3)", color: "#dc2626", fontSize: 12 } }, answerErr) : null,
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
                        '考试进行中会锁定「全卷/学习模式」防止偷看答案；交卷后自动解锁。')))) : answerReport ? (
            // 交卷报告（复用 exam 域判分结果；解析逐题揭示走 detail.questions.analysis）
            React.createElement("div", null,
                React.createElement(Card, { title: '📊 答题报告 · ' + (answerReport.subject || detail.subject) + ' ' + (answerReport.year || detail.year) },
                    React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 14, flexWrap: 'wrap' } },
                        React.createElement("span", { style: { fontSize: 36, fontWeight: 800, color: (answerReport.rate || 0) >= 75 ? '#10b981' : (answerReport.rate || 0) >= 50 ? '#6366f1' : '#f59e0b' } }, (answerReport.rate || 0) + '%'),
                        React.createElement("span", { style: { fontSize: 13, color: 'var(--text-muted)' } }, '答 ' + answerReport.answered + ' 题 · 对 ' + answerReport.correct + ' 题 · 用时 ' + fmtAnswerClock(answerReport.elapsedSec || 0)),
                        React.createElement("button", { style: { ...KV_BTN, marginLeft: 'auto' }, onClick: () => { startAnswerMode(); } }, '↺ 再来一次')),
                    (answerReport.modules || []).map((m) => React.createElement("div", { key: m.type, style: { marginBottom: 8 } },
                        React.createElement("div", { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 } },
                            React.createElement("span", null, m.type + (m.total ? '（' + m.total + ' 题）' : '')),
                            React.createElement("span", { style: { color: 'var(--text-muted)' } }, m.correct + '/' + m.answered + ' · ' + m.rate + '%')),
                        React.createElement(Bar, { pct: m.rate, color: m.rate >= 75 ? 'linear-gradient(135deg,#10b981,#34d399)' : m.rate >= 50 ? undefined : 'linear-gradient(135deg,#ef4444,#f87171)' })))),
                React.createElement(Card, { title: "\uD83D\uDCDD \u9010\u9898\u56DE\u987E\uFF08\u542B\u5377\u9762\u7B54\u6848\u4E0E\u89E3\u6790\uFF09" }, answerQ ? (React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "browse", questions: detail.questions || [], current: Math.min(answerIdx, Math.max(0, (detail.questions || []).length - 1)), onJump: (i) => setAnswerIdx(i), paperMeta: { exam: detail.exam, year: detail.year, subject: detail.subject, paperType: detail.paperType }, selected: (answerSel[answerIdx + 1] || null), right: answerDetailRow ? answerDetailRow.right : null, revealed: answerRevealed, browseAnswers: answerSel, onSelect: undefined, disabled: true }) })) : React.createElement(KgEmpty, { text: "\u9898\u76EE\u7D22\u5F15\u5F02\u5E38" })))) : answerExam ? (
            // 考试中：倒计时 + QwPaperMode exam 态（交互四态 + 答题卡）
            React.createElement("div", null,
                React.createElement("div", { style: { display: 'flex', gap: 10, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                    React.createElement("span", { style: { fontFamily: 'monospace', fontSize: 15, fontWeight: 800, color: answerLeft < 300 ? '#ef4444' : 'var(--text-primary,#0f172a)' } }, '⏱ ' + fmtAnswerClock(answerLeft)),
                    React.createElement("button", { style: KV_BTN, disabled: answerBusy, onClick: () => setAnswerPaused((p) => !p) }, answerPaused ? '▶ 继续考试' : '⏸ 暂停'),
                    React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, answerPaused ? '已暂停·计时冻结' : '时间到自动交卷·未答题判 0 分'),
                    React.createElement("span", { style: KV_TAG }, (answerExam.subject || detail.subject) + ' ' + (answerExam.year || detail.year)),
                    React.createElement("button", { style: { ...KV_BTN, marginLeft: 'auto', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 0, padding: '6px 16px', fontWeight: 700 }, disabled: answerBusy, onClick: () => submitAnswerMode(), "data-kg-answer-submit": "1" }, answerBusy ? '交卷中…' : '交卷')),
                    answerErr ? React.createElement("div", { style: { width: '100%', fontSize: 12, color: '#dc2626', background: 'rgba(239,68,68,.08)', border: '1px solid rgba(239,68,68,.25)', borderRadius: 8, padding: '6px 10px' }, "data-kg-answer-err": "1" }, '⚠ ' + answerErr) : null,
                    answerConfirmOpen ? React.createElement("div", { style: { width: '100%', padding: '12px 14px', borderRadius: 10, border: '1.5px solid rgba(245,158,11,.55)', background: 'rgba(245,158,11,.08)' }, "data-kg-confirm-submit": "1" },
                        React.createElement("div", { style: { fontSize: 13, fontWeight: 700, color: '#b45309', marginBottom: 8 } }, '⚠ 还有 ' + Math.max(0, (answerExam.questions || []).length - Object.keys(answerSel || {}).filter((k) => answerSel[k]).length) + ' 题未作答，未答题交卷后按 0 分计入错题本。确定现在交卷吗？'),
                        React.createElement("div", { style: { display: 'flex', gap: 8 } },
                            React.createElement("button", { style: { ...KV_BTN, background: '#ef4444', color: '#fff', border: 0 }, onClick: doConfirmSubmit, "data-kg-confirm-yes": "1" }, '确认交卷'),
                            React.createElement("button", { style: KV_BTN, onClick: () => setAnswerConfirmOpen(false) }, '继续作答'))) : null,
                answerQ ? React.createElement("div", { style: { position: 'relative' } },
                    React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "exam", questions: answerExam.questions, current: answerIdx, onJump: (i) => setAnswerIdx(i), paperMeta: { exam: detail.subject, year: answerExam.year || detail.year, subject: detail.subject }, answers: answerSel, flags: answerFlags, disabled: answerPaused, onSelect: (L) => { if (answerPaused || answerBusy) return; setAnswerSel((a) => ({ ...a, [answerIdx + 1]: kgIsMultiQuestion(answerQ) ? kgToggleLetters(a[answerIdx + 1], L) : L })); }, onToggleFlag: (no) => setAnswerFlags((f) => { const n = new Set(f); n.has(no) ? n.delete(no) : n.add(no); return n; }) }) }),
                    answerPaused ? React.createElement("div", { style: { position: 'absolute', inset: 0, background: 'rgba(15,23,42,.88)', borderRadius: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: '#fff', zIndex: 20 } },
                        React.createElement("div", { style: { fontSize: 22, fontWeight: 800 } }, '⏸ 考试已暂停'),
                        React.createElement("div", { style: { fontSize: 12.5, color: '#cbd5e1' } }, '题面已遮挡 · 剩余时间 ' + fmtAnswerClock(answerLeft)),
                        React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 22px' }, onClick: () => setAnswerPaused(false) }, '▶ 继续考试')) : null) : React.createElement(KgEmpty, { text: "题目加载异常" }))) : null) : (
            // ── 📖 全卷模式（cycle-30 自答对照，原形态不变）──
            React.createElement(React.Fragment, null,
                React.createElement(Card, { title: "\uD83D\uDCDD \u9898\u76EE\u4E0E\u53C2\u8003\u7B54\u6848\uFF08\u6574\u5377\u6A21\u5F0F\uFF1A\u6750\u6599\u533A \u00B7 \u9898\u76EE\u533A \u00B7 \u5207\u6362\u533A \u00B7 \u7B54\u9898\u5361\u533A\uFF09" },
                    React.createElement(QwZoomHost, { children: React.createElement(QwPaperMode, { mode: "browse", questions: detail.questions || [], current: browseIdx, onJump: (i) => setBrowseIdx(i), paperMeta: { exam: detail.exam, year: detail.year, subject: detail.subject, paperType: detail.paperType }, 
                            // cycle-30：browse 态恢复自答对照交互——点选项记录自选（QwPaperMode 内部
                            // 转发 browse 语义），主动揭示对照卷面答案（绿/红判色 + 答案维度段展开）。
                            selected: browseSelected, right: browseCorrect, revealed: browseRevealed, browseAnswers: browseSel, onSelect: (letter) => setBrowseSel((m) => ({ ...m, [browseNo]: kgIsMultiQuestion(curQ) ? kgToggleLetters(m[browseNo], letter) : letter })) }) }),
                    curQ && typeof browseCorrect === 'string' ? (React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' } },
                        !browseRevealed ? (React.createElement("button", { style: { ...KV_BTN, background: 'rgba(99,102,241,.12)', borderColor: 'rgba(99,102,241,.5)', color: '#4f46e5', fontWeight: 700 }, onClick: () => setBrowseReveal((m) => ({ ...m, [browseNo]: true })), "data-kg-browse-reveal": "1" }, browseSelected ? '对照答案（查看卷面答案与解析）' : '直接看答案与解析')) : (React.createElement("button", { style: KV_BTN, onClick: () => setBrowseReveal((m) => ({ ...m, [browseNo]: false })) }, '↺ 重做此题')),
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
                React.createElement("div", { style: { display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 } }, (cats || []).slice(0, 18).map((c) => React.createElement("button", { key: c.k, style: { ...KV_BTN, fontSize: 11, ...(cat === c.k ? { background: 'rgba(99,102,241,.15)', color: '#6366f1', borderColor: '#6366f1' } : {}) }, onClick: () => setCat(cat === c.k ? '' : c.k) }, c.k + ' ' + (c.count ?? c.c ?? '')))),
                cats === null ? React.createElement(KgLoad, { label: "加载考点…" }) : (!cats.length ? React.createElement("div", { style: { fontSize: 12, color: "var(--text-faint)" } }, "暂无考点数据") : null),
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
    const [essayErr, setEssayErr] = React.useState('');
    const [loadingMore, setLoadingMore] = React.useState(false);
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

// Exam timer helpers for Shenlun (Zhejiang A/B/C: 3 questions 150 min; Guokao: 5 questions 180 min)
export function kgEssayFmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(r);
}
export function kgEssayScoreOf(q) {
    if (q && q.score != null && Number(q.score) > 0) return Number(q.score);
    const m = String((q && q.stem) || '').match(/[（(]\s*(\d+)\s*分\s*[)）]/);
    return m ? Number(m[1]) : 20;
}
export function kgEssaySuggestMin(q) {
    const sc = kgEssayScoreOf(q);
    if (sc >= 50) return 60;
    if (sc >= 35) return 40;
    if (sc >= 30) return 30;
    if (sc >= 20) return 22;
    if (sc >= 15) return 18;
    return 15;
}
export function kgEssayPaperRules(region, paperType) {
    if (region === '国考') {
        const note = paperType === '行政执法'
            ? '国考行政执法卷：5 题 180 分钟，侧重基层执法实务与应用文（最后一题为公文/长应用文或大作文，35 分左右）。'
            : paperType === '地市级'
                ? '国考地市级卷：5 题 180 分钟，最后一题通常为大作文（35 分）。'
                : '国考副省级卷：5 题 180 分钟，材料宏观、综合分析与大作文（35 分）要求高。';
        return { region: '国考', paperType: paperType || '副省级', questionCount: 5, minutes: 180, fullScore: 100, note };
    }
    return {
        region: '浙江', paperType: paperType || 'A类', questionCount: 3, minutes: 150, fullScore: 100,
        note: '浙江省考申论 A/B/C 卷：3 题 150 分钟（满分 100），比国考少 2 题、短 30 分钟，小题+应用文+大作文（50 分）节奏更紧凑。',
    };
}

export function KgEssayTimerBar({ title, remaining, elapsed, running, timeUp, extra, onToggle, onPreset, presets, right }) {
    const danger = !timeUp && remaining <= 120;
    return React.createElement('div', {
        'data-kg-essay-timer': title || '1',
        style: {
            position: 'sticky', bottom: 8, zIndex: 9980, boxSizing: 'border-box', width: '100%',
            display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
            padding: '10px 16px', borderRadius: 12,
            background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)',
            border: '1.5px solid ' + (danger ? '#ef4444' : 'rgba(99,102,241,.4)'),
            boxShadow: '0 6px 24px rgba(15,23,42,.16)',
        },
    },
        React.createElement('span', { style: { fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: timeUp ? '#dc2626' : danger ? '#ef4444' : '#4f46e5' } },
            timeUp ? '⏰ 已到时' : '⏱ ' + kgEssayFmtTime(remaining)),
        React.createElement('span', { style: { fontSize: 12, color: 'var(--text-muted)' } }, '已用时 ' + kgEssayFmtTime(elapsed) + (extra || '')),
        onToggle ? React.createElement('button', { style: { ...KV_BTN, padding: '4px 12px' }, 'data-kg-essay-pause': '1', onClick: onToggle }, running ? '⏸ 暂停' : '▶ 继续计时') : null,
        presets ? React.createElement('span', { style: { display: 'inline-flex', gap: 4, flexWrap: 'wrap' } }, presets.map((p) =>
            React.createElement('button', { key: p.label, style: { ...KV_BTN, fontSize: 11, padding: '2px 8px' }, onClick: () => onPreset && onPreset(p.min) }, p.label))) : null,
        right ? React.createElement('span', { style: { marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } }, right) : null);
}

export function NativeEssayView({ api, initialType = '', initialAuto, initialMode = '', initialRegion = '', initialPaperType = '', initialPaperId = '' }) {
    const [mode, setMode] = React.useState(initialMode === 'paper' ? 'paper' : 'list');
    const [regionFilter, setRegionFilter] = React.useState(initialRegion === '浙江' || initialRegion === '国考' ? initialRegion : '');
    const [type, setType] = React.useState(initialType || '');
    const [list, setList] = React.useState(null);
    const [cur, setCur] = React.useState(null);
    const [answer, setAnswer] = React.useState('');
    const [result, setResult] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [essayErr, setEssayErr] = React.useState('');
    const [loadingMore, setLoadingMore] = React.useState(false);
    const [paperDetail, setPaperDetail] = React.useState(null);
    const [showMaterials, setShowMaterials] = React.useState(true);
    const [singleLeft, setSingleLeft] = React.useState(20 * 60);
    const [singleElapsed, setSingleElapsed] = React.useState(0);
    const [singleRunning, setSingleRunning] = React.useState(true);
    const [submitElapsed, setSubmitElapsed] = React.useState(0);
    const [pkRegion, setPkRegion] = React.useState(initialRegion === '国考' ? '国考' : '浙江');
    const [pkType, setPkType] = React.useState(initialPaperType || (initialRegion === '国考' ? '副省级' : 'A类'));
    const [pkPaperList, setPkPaperList] = React.useState([]);
    const [pkPaperId, setPkPaperId] = React.useState(initialPaperId || '');
    const [pkPaper, setPkPaper] = React.useState(null);
    const [pkPos, setPkPos] = React.useState(0);
    const [pkAnswers, setPkAnswers] = React.useState({});
    const [pkResults, setPkResults] = React.useState({});
    const [pkBusy, setPkBusy] = React.useState('');
    const [pkLeft, setPkLeft] = React.useState(150 * 60);
    const [pkElapsed, setPkElapsed] = React.useState(0);
    const [pkRunning, setPkRunning] = React.useState(false);
    const [pkDone, setPkDone] = React.useState(false);
    const [pkSummary, setPkSummary] = React.useState(null);
    const [pkErr, setPkErr] = React.useState('');
    const [pkShowMats, setPkShowMats] = React.useState(true);
    const [collapsedMats, setCollapsedMats] = React.useState({});
    const toggleMat = (no) => setCollapsedMats((m) => ({ ...m, [no]: !m[no] }));
    const [hlNo, setHlNo] = React.useState(0);
    const matRefs = React.useRef({});

    const essayDraftKey = (q) => 'kg-essay-draft:' + (q && (q.id || (q.paperId + ':' + q.no)) || 'unknown');
    const readDraft = (q) => kgStorage.get(essayDraftKey(q));
    const writeDraft = (q, v) => { v ? kgStorage.set(essayDraftKey(q), v) : kgStorage.remove(essayDraftKey(q)); };
    const jumpToMaterial = (no) => {
        setShowMaterials(true);
        setPkShowMats(true);
        setCollapsedMats((m) => (m[no] ? { ...m, [no]: false } : m));
        setHlNo(no);
        setTimeout(() => { const el = matRefs.current[no]; if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 160);
    };
    const parseMatNos = (txt) => {
        const out = [];
        for (const m of String(txt || '').matchAll(/材料\s*(\d+)/g)) out.push(+m[1]);
        return out;
    };
    const hasEssayForm = (q) => {
        if (!q) return false;
        if (String(q.requirement || '').trim()) return true;
        const letters = Object.keys(kgOptionsOf(q && q.options));
        return !letters.some(k => /^[A-Da-d]$/.test(k));
    };
    const ESSAY_PAGE = 40;
    const listQs = 'region=' + encodeURIComponent(regionFilter) + (type ? '&type=' + encodeURIComponent(type) : '');
    const load = React.useCallback((t, reg) => {
        const r = reg !== undefined ? reg : regionFilter;
        setType(t);
        if (reg !== undefined) setRegionFilter(r);
        setList(null); setCur(null); setResult(null); setEssayErr('');
        const q = (t ? '&type=' + encodeURIComponent(t) : '') + (r ? '&region=' + encodeURIComponent(r) : '');
        api('/essay/list?limit=' + ESSAY_PAGE + q).then((d) => {
            if (d && d.error) { setEssayErr(String(d.error)); setList({ questions: [] }); }
            else setList(d);
        }).catch((e) => { setEssayErr(String((e && e.message) || e)); setList({ questions: [] }); });
    }, [api, regionFilter]);
    const loadMoreEssay = React.useCallback(async () => {
        if (loadingMore || !list) return;
        setLoadingMore(true); setEssayErr('');
        try {
            const d = await api('/essay/list?limit=' + ESSAY_PAGE + '&offset=' + (list.questions || []).length + '&' + listQs);
            if (d && d.error) setEssayErr(String(d.error));
            else {
                const seen = new Set((list.questions || []).map((q) => q.paperId + ':' + q.no));
                const more = ((d && d.questions) || []).filter((q) => !seen.has(q.paperId + ':' + q.no));
                setList({ ...list, total: (d && d.total) || list.total, questions: (list.questions || []).concat(more) });
            }
        } catch (e) { setEssayErr(String((e && e.message) || e)); }
        finally { setLoadingMore(false); }
    }, [api, list, loadingMore, listQs]);
    React.useEffect(() => { load(initialType || '', regionFilter); }, []);

    const openEssay = React.useCallback((q) => {
        if (!q) return;
        setCur(q); setAnswer(readDraft(q)); setResult(null); setPaperDetail(null);
        setShowMaterials(true); setCollapsedMats({});
        setSingleLeft(kgEssaySuggestMin(q) * 60); setSingleElapsed(0); setSingleRunning(true); setSubmitElapsed(0);
        api('/paper?id=' + encodeURIComponent(q.paperId)).then((d) => setPaperDetail(d)).catch(() => setPaperDetail({ materials: [] }));
    }, [api]);
    const essayAutoRef = React.useRef(false);
    React.useEffect(() => {
        if (!initialAuto || mode !== 'list' || essayAutoRef.current) return;
        const qs = (list && list.questions) || [];
        if (!qs.length) return;
        essayAutoRef.current = true;
        openEssay(qs[0]);
    }, [initialAuto, mode, list, openEssay]);
    React.useEffect(() => {
        if (!cur || !singleRunning || result) return;
        const t = setInterval(() => { setSingleLeft((s) => s - 1); setSingleElapsed((s) => s + 1); }, 1000);
        return () => clearInterval(t);
    }, [cur, singleRunning, result]);

    const gradeOne = async (q, text) => {
        const isArticle = (kgEssayScoreOf(q) || 0) >= 35 || /文章|议论文|自拟标题|联系实际/.test(q.stem || '');
        const r = await api(isArticle ? '/essay/article' : '/essay/grade', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paperId: q.paperId, no: q.no, answer: text, requirement: q.requirement }),
        });
        return { ...r, isArticle };
    };
    const submit = async () => {
        if (!answer.trim() || !cur) return;
        setBusy(true);
        try {
            const r = await gradeOne(cur, answer);
            setResult(r); setSubmitElapsed(singleElapsed); setSingleRunning(false);
            if (!r || !r.error) { setEssayErr(''); kgStorage.remove(essayDraftKey(cur)); } else setEssayErr(String(r.error));
        } catch (e) { setEssayErr(String((e && e.message) || e)); }
        finally { setBusy(false); }
    };

    React.useEffect(() => {
        if (mode !== 'paper') return;
        const qs = pkRegion === '国考' ? 'exam=' + encodeURIComponent('国考') : 'province=' + encodeURIComponent('浙江');
        api('/papers?subject=' + encodeURIComponent('申论') + '&' + qs).then((d) => {
            const arr = ((d && d.papers) || []).filter((p) => /申论/.test(p.id || '')).map((p) => ({ ...p, questionCount: Number(p.questionCount || 0) }));
            setPkPaperList(arr);
        }).catch(() => setPkPaperList([]));
    }, [mode, pkRegion, api]);

    const startPaper = React.useCallback(async (reg, pt, wantedId) => {
        setPkErr(''); setPkSummary(null); setPkDone(false); setPkResults({}); setPkAnswers({}); setPkPos(0); setPkPaper(null);
        const rules = kgEssayPaperRules(reg, pt);
        setPkRegion(rules.region); setPkType(rules.paperType);
        let chosenId = wantedId || '';
        if (!chosenId) {
            const qs = rules.region === '国考' ? 'exam=' + encodeURIComponent('国考') : 'province=' + encodeURIComponent('浙江');
            const d = await api('/papers?subject=' + encodeURIComponent('申论') + '&' + qs).catch(() => ({ papers: [] }));
            const cands = ((d && d.papers) || [])
                .filter((p) => /申论-/.test(p.id || '') && p.paperType === rules.paperType)
                .sort((a, b) => Number(b.year) - Number(a.year) || String(b.id).localeCompare(String(a.id)));
            const good = cands.find((p) => Number(p.questionCount || 0) >= rules.questionCount) || cands[0];
            if (good) chosenId = good.id;
        }
        if (!chosenId) { setPkErr('未找到该类型的申论试卷'); return; }
        setPkPaperId(chosenId);
        const pd = await api('/paper?id=' + encodeURIComponent(chosenId)).catch((e) => ({ error: String((e && e.message) || e) }));
        if (!pd || pd.error || !(pd.questions || []).length) { setPkErr((pd && pd.error) || '试卷加载失败'); return; }
        const qs = (pd.questions || []).slice().sort((a, b) => Number(a.no) - Number(b.no));
        setPkPaper({ ...pd, qs, rules });
        setPkLeft(rules.minutes * 60); setPkElapsed(0); setPkDone(false); setPkSummary(null); setPkRunning(true);
        setCollapsedMats({}); setHlNo(0);
    }, [api]);

    const pkAutoRef = React.useRef(false);
    React.useEffect(() => {
        if (mode !== 'paper' || pkAutoRef.current) return;
        pkAutoRef.current = true;
        startPaper(pkRegion, pkType, initialPaperId || '');
    }, [mode, pkRegion, pkType, initialPaperId, startPaper]);
    React.useEffect(() => {
        if (mode !== 'paper' || !pkRunning || pkDone || !pkPaper) return;
        const t = setInterval(() => { setPkLeft((s) => s - 1); setPkElapsed((s) => s + 1); }, 1000);
        return () => clearInterval(t);
    }, [mode, pkRunning, pkDone, pkPaper]);

    const pkSubmitItem = async (q) => {
        if (!q) return;
        const text = String(pkAnswers[q.no] || '');
        if (!text.trim()) { setPkErr('第 ' + q.no + ' 题还没作答，写几句后再提交'); return; }
        setPkBusy(String(q.no)); setPkErr('');
        try {
            const r = await gradeOne({ ...q, paperId: pkPaper.id }, text);
            setPkResults((m) => ({ ...m, [q.no]: r }));
        } catch (e) { setPkErr(String((e && e.message) || e)); }
        finally { setPkBusy(''); }
    };
    const pkSubmitAll = async () => {
        if (!pkPaper || pkBusy) return;
        setPkRunning(false); setPkBusy('all'); setPkErr('');
        const nextRes = { ...pkResults };
        try {
            for (const q of pkPaper.qs) {
                const text = String(pkAnswers[q.no] || '');
                if (!text.trim() || (nextRes[q.no] && !nextRes[q.no].error)) continue;
                try { nextRes[q.no] = await gradeOne({ ...q, paperId: pkPaper.id }, text); } catch (e) { nextRes[q.no] = { error: String((e && e.message) || e) }; }
            }
            setPkResults(nextRes);
            let got = 0, max = 0, answeredN = 0;
            for (const q of pkPaper.qs) {
                const sc = kgEssayScoreOf(q);
                max += sc;
                if (String(pkAnswers[q.no] || '').trim()) answeredN++;
                const r = nextRes[q.no];
                if (r && r.score != null && !isNaN(Number(r.score))) got += Number(r.score);
            }
            setPkSummary({ got: Math.round(got * 10) / 10, max, answeredN, totalN: pkPaper.qs.length });
            setPkDone(true);
        } finally { setPkBusy(''); }
    };
    const switchPaperMode = (reg, pt) => {
        pkAutoRef.current = true;
        setMode('paper');
        startPaper(reg, pt, '');
    };

    if (mode === 'paper') {
        const rules = pkPaper && pkPaper.rules ? pkPaper.rules : kgEssayPaperRules(pkRegion, pkType);
        const qs = (pkPaper && pkPaper.qs) || [];
        const q = qs[pkPos] || qs[0];
        const res = q ? pkResults[q.no] : null;
        const curText = q ? String(pkAnswers[q.no] || '') : '';
        const yearOpts = pkPaperList.filter((p) => p.paperType === rules.paperType).map((p) => p.year);
        const distinctYears = Array.from(new Set(yearOpts)).sort((a, b) => b - a);
        const currentYear = (pkPaper && pkPaper.year) || (distinctYears[0] || '');
        const typeBtns = rules.region === '国考'
            ? [['副省级', '副省级'], ['地市级', '地市级'], ['行政执法', '行政执法']]
            : [['A类', '浙江 A 类'], ['B类', '浙江 B 类'], ['C类', '浙江 C 类']];
        return React.createElement('div', { 'data-kg-essay-paper': pkPaperId || 'loading', style: { paddingBottom: 12 } },
            React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 } },
                React.createElement('button', { style: KV_BTN, 'data-kg-essay-back-list': '1', onClick: () => { setPkRunning(false); setMode('list'); } }, '← 单题列表'),
                React.createElement('button', { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } }, '⏱ 申论限时套题'),
                React.createElement('div', { style: { display: 'inline-flex', gap: 4, background: 'rgba(148,163,184,.12)', borderRadius: 9, padding: 3 } },
                    React.createElement('button', { style: { ...KV_BTN, border: 0, fontSize: 12, ...(rules.region === '浙江' ? { background: '#6366f1', color: '#fff' } : { background: 'transparent' }) }, 'data-kg-pk-region': '浙江', onClick: () => switchPaperMode('浙江', 'A类') }, '浙江省考'),
                    React.createElement('button', { style: { ...KV_BTN, border: 0, fontSize: 12, ...(rules.region === '国考' ? { background: '#6366f1', color: '#fff' } : { background: 'transparent' }) }, 'data-kg-pk-region': '国考', onClick: () => switchPaperMode('国考', '副省级') }, '国考')),
                React.createElement('div', { style: { display: 'inline-flex', gap: 4 } }, typeBtns.map(([v, label]) => React.createElement('button', { key: v, style: { ...KV_BTN, fontSize: 12, ...(rules.paperType === v ? { borderColor: '#6366f1', color: '#6366f1', fontWeight: 700 } : {}) }, 'data-kg-pk-type': v, onClick: () => switchPaperMode(rules.region, v) }, label))),
                distinctYears.length ? React.createElement('select', { value: currentYear, 'data-kg-pk-year': '1', onChange: (e) => { const y = Number(e.target.value); const found = pkPaperList.find((p) => p.paperType === rules.paperType && Number(p.year) === y); if (found) startPaper(rules.region, rules.paperType, found.id); }, style: { padding: '5px 8px', borderRadius: 8, border: '1px solid rgba(148,163,184,.4)', fontSize: 12, background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }, distinctYears.map((y) => React.createElement('option', { key: y, value: y }, y + ' 年'))) : null),
            React.createElement('div', { style: { fontSize: 12, color: 'var(--text-muted)', background: 'rgba(99,102,241,.07)', border: '1px solid rgba(99,102,241,.2)', borderRadius: 10, padding: '8px 12px', marginBottom: 12, lineHeight: 1.7 }, 'data-kg-pk-rules': rules.region },
                React.createElement('div', null, '📏 ' + rules.note),
                React.createElement('div', null, '当前试卷：' + (pkPaper ? pkPaper.id : (rules.region + ' ' + rules.paperType + ' 加载中…')) + ' · 满分 ' + rules.fullScore + ' 分 · 限时 ' + rules.minutes + ' 分钟')),
            pkErr ? React.createElement('div', { style: { color: '#dc2626', fontSize: 12.5, marginBottom: 10, fontWeight: 600 } }, '⚠ ' + pkErr) : null,
            !pkPaper && !pkErr ? React.createElement(KgLoad, { label: '正在加载申论整卷与给定材料…' }) : null,
            pkSummary ? React.createElement(Card, { title: '📊 本套申论交卷总结' },
                React.createElement('div', { style: { display: 'flex', gap: 20, alignItems: 'baseline', flexWrap: 'wrap', marginBottom: 10 } },
                    React.createElement('span', { style: { fontSize: 32, fontWeight: 800, color: '#4f46e5' } }, pkSummary.got + ' / ' + pkSummary.max + ' 分'),
                    React.createElement('span', { style: { fontSize: 13, color: 'var(--text-muted)' } }, '作答 ' + pkSummary.answeredN + '/' + pkSummary.totalN + ' 题 · 总用时 ' + kgEssayFmtTime(pkElapsed))),
                React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, qs.map((it, idx) => {
                    const r = pkResults[it.no];
                    return React.createElement('button', { key: it.no, style: { ...KV_BTN, borderColor: r && !r.error ? '#10b981' : '#f59e0b' }, onClick: () => setPkPos(idx) }, '第 ' + it.no + ' 题：' + (r && r.score != null && !r.error ? r.score + ' 分' : String(pkAnswers[it.no] || '').trim() ? '未评分' : '未作答'));
                }))) : null,
            pkPaper && q ? React.createElement(React.Fragment, null,
                React.createElement('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 } },
                    React.createElement('span', { style: { fontSize: 12, color: 'var(--text-muted)' } }, '答题卡：'),
                    qs.map((it, idx) => {
                        const st = pkResults[it.no] && !pkResults[it.no].error ? 'done' : String(pkAnswers[it.no] || '').trim() ? 'draft' : 'todo';
                        const bg = idx === pkPos ? '#6366f1' : st === 'done' ? '#10b981' : st === 'draft' ? '#f59e0b' : 'rgba(148,163,184,.18)';
                        return React.createElement('button', { key: it.no, 'data-kg-pk-tab': String(it.no), onClick: () => setPkPos(idx), style: { minWidth: 36, padding: '6px 10px', borderRadius: 8, border: idx === pkPos ? '2px solid #4338ca' : '1px solid rgba(148,163,184,.35)', background: bg, color: (st === 'done' || st === 'draft' || idx === pkPos) ? '#fff' : 'var(--text-primary,#0f172a)', fontWeight: 700, cursor: 'pointer', fontSize: 12 } }, it.no + '（' + kgEssayScoreOf(it) + '分）');
                    }),
                    React.createElement('span', { style: { marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-muted)' } }, '建议本题用时 ' + kgEssaySuggestMin(q) + ' 分钟')),
                React.createElement('div', { style: { display: 'grid', gridTemplateColumns: typeof window !== 'undefined' && window.innerWidth >= 960 ? 'minmax(0,5fr) minmax(0,6fr)' : 'minmax(0,1fr)', gap: 12, alignItems: 'start' } },
                    React.createElement(Card, { title: '📄 给定材料（' + ((pkPaper.materials || []).length) + ' 段）' },
                        React.createElement('div', { style: { marginBottom: 8 } }, React.createElement('button', { style: KV_BTN, onClick: () => setPkShowMats((v) => !v) }, pkShowMats ? '▲ 收起全部材料' : '▼ 展开全部材料')),
                        pkShowMats ? React.createElement('div', { style: { maxHeight: '68vh', overflowY: 'auto', paddingRight: 6 } },
                            (pkPaper.materials || []).map((mm) => {
                                const isC = !!collapsedMats[mm.no];
                                const hl = hlNo === mm.no;
                                return React.createElement('div', { key: mm.no, ref: (el) => { matRefs.current[mm.no] = el; }, style: { marginBottom: 10, borderLeft: hl ? '3px solid #6366f1' : '3px solid transparent', paddingLeft: hl ? 8 : 0 } },
                                    React.createElement('div', { style: { fontWeight: 700, fontSize: 11.5, color: '#6366f1', cursor: 'pointer', marginBottom: 4, userSelect: 'none' }, onClick: () => toggleMat(mm.no) }, (isC ? '▸' : '▾') + ' 材料 ' + mm.no + (isC ? '（点击展开）' : '')),
                                    !isC ? React.createElement(RichText, { text: mm.text, fontSize: 12.5 }) : null);
                            })) : React.createElement('div', { style: { fontSize: 12, color: 'var(--text-muted)' } }, '材料已收起，点上方按钮展开')),
                    React.createElement('div', null,
                        React.createElement(Card, { title: '第 ' + q.no + ' 题（' + kgEssayScoreOf(q) + ' 分）' },
                            React.createElement(RichText, { text: q.stem || '', fontSize: 13.5 }),
                            q.requirement ? React.createElement('div', { style: { marginTop: 6, fontSize: 12.5, color: 'var(--text-muted)' } }, '要求：' + q.requirement) : null,
                            q.relatedMaterials ? React.createElement('div', { style: { marginTop: 6, display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' } }, '关联材料：', parseMatNos(q.relatedMaterials).map((n) => React.createElement('button', { key: n, style: { ...KV_BTN, padding: '1px 8px', fontSize: 11, borderColor: '#6366f1', color: '#6366f1' }, onClick: () => jumpToMaterial(n) }, '材料 ' + n))) : null),
                        React.createElement(Card, { title: '✍️ 本题作答' },
                            React.createElement('textarea', { value: curText, 'data-kg-pk-textarea': String(q.no), onChange: (e) => setPkAnswers((m) => ({ ...m, [q.no]: e.target.value })), placeholder: '限时作答中…建议先列提纲再动笔（草稿自动保留在本页）', style: { width: '100%', minHeight: q && kgEssayScoreOf(q) >= 35 ? 300 : 200, padding: 12, borderRadius: 10, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 13, lineHeight: 1.75, fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }),
                            React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 } },
                                React.createElement('button', { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '7px 16px', fontWeight: 700 }, disabled: pkBusy === String(q.no) || pkBusy === 'all' || !curText.trim(), onClick: () => pkSubmitItem(q) }, pkBusy === String(q.no) ? '评分中…' : '提交本题评分'),
                                pkPos < qs.length - 1 ? React.createElement('button', { style: KV_BTN, 'data-kg-pk-next': '1', onClick: () => setPkPos(pkPos + 1) }, '下一题 →') : null,
                                pkPos > 0 ? React.createElement('button', { style: KV_BTN, onClick: () => setPkPos(pkPos - 1) }, '← 上一题') : null,
                                React.createElement('span', { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, curText.replace(/\s/g, '').length + ' 字'))),
                        res && !res.error ? React.createElement(Card, { title: '✅ 第 ' + q.no + ' 题评分结果：' + res.score + ' / ' + (res.max || kgEssayScoreOf(q)) + ' 分' },
                            React.createElement('div', { style: { fontSize: 12.5, lineHeight: 1.8 } }, (res.feedback || []).map((f, i) => React.createElement('div', { key: i }, '• ' + f))),
                            (res.hitTerms || []).length ? React.createElement('div', { style: { marginTop: 8, fontSize: 12, color: '#10b981' } }, '命中要点：' + res.hitTerms.join('、')) : null,
                            (res.missingTerms || []).length ? React.createElement('div', { style: { marginTop: 4, fontSize: 12, color: '#d97706' } }, '遗漏要点：' + res.missingTerms.join('、')) : null,
                            q.reference ? React.createElement('details', { style: { marginTop: 8 } }, React.createElement('summary', { style: { cursor: 'pointer', fontSize: 12, fontWeight: 700 } }, '查看参考答案'), React.createElement(RichText, { text: q.reference, fontSize: 12.5 })) : null) : (res && res.error ? React.createElement('div', { style: { color: '#dc2626', fontSize: 12 } }, '评分失败：' + res.error) : null))),
                React.createElement(KgEssayTimerBar, { title: 'paper', remaining: pkLeft < 0 ? 0 : pkLeft, elapsed: pkElapsed, running: pkRunning, timeUp: pkLeft < 0,
                    extra: pkLeft < 0 ? '（超时 ' + kgEssayFmtTime(-pkLeft) + '，可继续作答）' : '',
                    onToggle: () => setPkRunning((r) => !r),
                    presets: [{ label: '重置 ' + rules.minutes + ' 分钟', min: rules.minutes }],
                    onPreset: (m) => { setPkLeft(m * 60); setPkElapsed(0); setPkDone(false); setPkSummary(null); setPkRunning(true); },
                    right: React.createElement(React.Fragment, null,
                        React.createElement('span', { style: { fontSize: 12, color: 'var(--text-muted)' } }, '已答 ' + qs.filter((it) => String(pkAnswers[it.no] || '').trim()).length + '/' + qs.length + ' 题'),
                        React.createElement('button', { 'data-kg-pk-submit-all': '1', style: { ...KV_BTN, background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', border: 0, fontWeight: 700, padding: '6px 16px' }, disabled: pkBusy === 'all', onClick: pkSubmitAll }, pkBusy === 'all' ? '批改中…' : '交卷并批改全部')) })) : null);
    }

    if (result && !result.error) {
        const pct = result.max ? Math.round(result.score / result.max * 100) : 0;
        const color = pct >= 75 ? '#10b981' : pct >= 50 ? '#6366f1' : '#f59e0b';
        const qsNow = (list && list.questions) || [];
        const curIdx = cur ? qsNow.findIndex((x) => x.paperId === cur.paperId && x.no === cur.no) : -1;
        const nextQ = curIdx >= 0 && curIdx + 1 < qsNow.length ? qsNow[curIdx + 1] : null;
        return (React.createElement('div', null,
            React.createElement('div', { style: { display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' } },
                React.createElement('button', { style: KV_BTN, onClick: () => { setResult(null); setAnswer(''); if (cur) writeDraft(cur, ''); setSingleLeft(kgEssaySuggestMin(cur) * 60); setSingleElapsed(0); setSingleRunning(true); } }, '← 重新作答'),
                nextQ ? React.createElement('button', { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 }, 'data-kg-essay-next': '1', onClick: () => openEssay(nextQ) }, '下一题 →') : null,
                React.createElement('button', { style: KV_BTN, onClick: () => { if (cur) writeDraft(cur, ''); setCur(null); setResult(null); setAnswer(''); } }, '返回题目列表')),
            React.createElement(Card, { title: '📊 评分结果（本题用时 ' + kgEssayFmtTime(submitElapsed) + '）' },
                React.createElement('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 14 } },
                    React.createElement('span', { style: { fontSize: 40, fontWeight: 800, color } }, result.score),
                    React.createElement('span', { style: { fontSize: 16, color: 'var(--text-muted)' } }, '/ ' + result.max),
                    React.createElement('span', { style: { fontSize: 13, color: 'var(--text-muted)' } }, '(' + pct + '% · ' + result.chars + ' 字' + (result.limit ? ' / 限 ' + result.limit : '') + ')')),
                React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 8, marginBottom: 14 } }, [['要点覆盖', result.dims.coverage, '权重50%'], ['结构条理', result.dims.structure, '权重20%'], ['字数合规', result.dims.length, '权重15%'], ['语言规范', result.dims.language, '权重15%']].map(([k, v, w]) => React.createElement('div', { key: k, style: { background: 'rgba(148,163,184,.08)', borderRadius: 10, padding: 10 } },
                    React.createElement('div', { style: { fontSize: 11, color: 'var(--text-muted)' } }, k + ' ' + w),
                    React.createElement('div', { style: { fontSize: 18, fontWeight: 800, marginBottom: 4 } }, v),
                    React.createElement(Bar, { pct: v, color: v >= 70 ? 'linear-gradient(135deg,#10b981,#34d399)' : v >= 40 ? undefined : 'linear-gradient(135deg,#f59e0b,#fbbf24)' })))),
                React.createElement('div', { style: { marginBottom: 12 } },
                    React.createElement('div', { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 6 } }, '💬 批改建议'),
                    (result.feedback || []).map((f, i) => React.createElement('div', { key: i, style: { fontSize: 12.5, lineHeight: 1.7 } }, '• ' + f))),
                (result.hitTerms || []).length > 0 ? React.createElement('div', { style: { marginBottom: 10 } },
                    React.createElement('div', { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5 } }, '✅ 已覆盖采分点'),
                    React.createElement('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } }, result.hitTerms.map((t, i) => React.createElement('span', { key: i, style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, t)))) : null,
                (result.missingTerms || []).length > 0 ? React.createElement('div', null,
                    React.createElement('div', { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5 } }, '⚠️ 可能遗漏的要点'),
                    React.createElement('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } }, result.missingTerms.map((t, i) => React.createElement('span', { key: i, style: { ...KV_TAG, background: 'rgba(245,158,11,.12)', color: '#f59e0b' } }, t)))) : null,
                cur && cur.reference ? React.createElement('details', { style: { marginTop: 12 } }, React.createElement('summary', { style: { cursor: 'pointer', fontSize: 12.5, fontWeight: 700 } }, '查看参考答案'), React.createElement(RichText, { text: cur.reference, fontSize: 12.5 })) : null)));
    }
    if (cur) {
        return (React.createElement('div', { style: { paddingBottom: 12 } },
            React.createElement('div', { style: { display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' } },
                React.createElement('button', { style: KV_BTN, onClick: () => { setCur(null); setAnswer(''); } }, '← 返回题目列表'),
                React.createElement('button', { style: KV_BTN, onClick: () => switchPaperMode(String(cur.paperId || '').startsWith('国考') || cur.exam === '国考' ? '国考' : '浙江', cur.paperType || (cur.exam === '国考' ? '副省级' : 'A类')) }, '⏱ 进入本卷整卷限时模式'),
                React.createElement('span', { style: KV_TAG }, cur.year + ' ' + cur.exam + ' ' + cur.paperType),
                cur.score ? React.createElement('span', { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, cur.score + ' 分') : null),
            React.createElement(Card, { title: '第 ' + cur.no + ' 题（建议用时 ' + kgEssaySuggestMin(cur) + ' 分钟）' },
                React.createElement(QwQuestionCard, { mode: 'browse', q: {
                        no: cur.no, score: cur.score, source: cur.source, exam: cur.exam, year: cur.year, region: cur.region,
                        paperFile: cur.paperFile, type: cur.type, module: cur.module,
                        groupMaterial: cur.groupMaterial || cur.material, groupMaterialNo: cur.groupMaterialNo, materialRef: cur.materialRef,
                        stem: cur.stem, requirement: cur.requirement, options: cur.options,
                        correctAnswer: cur.correctAnswer, answer: cur.answer, analysis: cur.analysis, dims: cur.dims, reference: cur.reference,
                    } }),
                cur.relatedMaterials ? React.createElement('div', { style: { display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 } },
                    React.createElement('span', null, '关联材料：'),
                    parseMatNos(cur.relatedMaterials).length ? parseMatNos(cur.relatedMaterials).map(n => React.createElement('button', { key: n, style: { ...KV_BTN, padding: '1px 8px', fontSize: 11, borderColor: '#6366f1', color: '#6366f1' }, onClick: () => jumpToMaterial(n) }, '材料 ' + n)) : React.createElement('span', null, cur.relatedMaterials)) : null),
            React.createElement(Card, { title: '📄 给定材料' + (paperDetail && paperDetail.materials ? '（' + paperDetail.materials.length + ' 段）' : '') },
                React.createElement('div', { style: { display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' } },
                    React.createElement('button', { style: KV_BTN, onClick: () => setShowMaterials((v) => !v) }, showMaterials ? '▲ 收起材料' : '▼ 展开材料（' + ((paperDetail && paperDetail.materials) || []).length + ' 段）'),
                    showMaterials && paperDetail && paperDetail.materials && paperDetail.materials.length > 0 ? (() => {
                        const mats = paperDetail.materials;
                        const allCollapsed = mats.every((mm) => collapsedMats[mm.no]);
                        return React.createElement('button', { style: KV_BTN, onClick: () => setCollapsedMats(() => { const next = {}; for (const mm of mats) next[mm.no] = !allCollapsed; return next; }) }, allCollapsed ? '▼ 全部展开' : '▲ 全部收起');
                    })() : null,
                    paperDetail && paperDetail.materials && paperDetail.materials.length > 0 ? React.createElement('span', { style: { fontSize: 11, color: 'var(--text-faint)' } }, '点击「材料 N」标题可单独折叠') : null),
                !paperDetail ? React.createElement(KgLoad, { label: '加载材料…' }) : null,
                paperDetail && (!paperDetail.materials || paperDetail.materials.length === 0) ? React.createElement('div', { style: { fontSize: 12, color: '#f59e0b' } }, '该卷未附带材料') : null,
                showMaterials && paperDetail && (paperDetail.materials || []).map((mm) => {
                    const isCollapsed = !!collapsedMats[mm.no];
                    const wordCount = String(mm.text || '').replace(/\s/g, '').length;
                    return (React.createElement('div', { key: mm.no, ref: (el) => { matRefs.current[mm.no] = el; }, style: { marginBottom: 14, paddingBottom: isCollapsed ? 6 : 12, borderBottom: '1px dashed rgba(148,163,184,.2)', borderLeft: hlNo === mm.no ? '3px solid #6366f1' : '3px solid transparent', background: hlNo === mm.no ? 'rgba(99,102,241,.06)' : 'transparent' } },
                        React.createElement('div', { style: { fontWeight: 700, fontSize: 11.5, color: '#6366f1', marginBottom: 5, cursor: 'pointer' }, onClick: () => toggleMat(mm.no) }, (isCollapsed ? '▸' : '▾') + ' 材料 ' + mm.no + '（约 ' + wordCount + ' 字' + (isCollapsed ? ' · 已折叠' : '') + '）'),
                        !isCollapsed ? React.createElement(RichText, { text: mm.text, maxHeight: 300, fontSize: 12.5 }) : null));
                })),
            (hasEssayForm(cur)) ? React.createElement(Card, { title: '✍️ 你的作答（限时写作，离线评分）' },
                React.createElement('textarea', { value: answer, onChange: e => { setAnswer(e.target.value); writeDraft(cur, e.target.value); }, placeholder: '在此作答…建议分条（一、二、三 或 1. 2. 3.），要点覆盖权重最高（50%）', style: { width: '100%', minHeight: 220, padding: 12, borderRadius: 10, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 13, lineHeight: 1.75, fontFamily: 'inherit', resize: 'vertical', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)', boxSizing: 'border-box' } }),
                React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' } },
                    React.createElement('button', { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '8px 20px', fontSize: 13, fontWeight: 700 }, disabled: busy || !answer.trim(), onClick: submit }, busy ? '评分中…' : '提交评分'),
                    React.createElement('span', { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, answer.replace(/\s/g, '').length + ' 字'),
                    essayErr ? React.createElement('span', { style: { fontSize: 12, color: '#dc2626', fontWeight: 600 } }, '⚠ ' + essayErr) : null),
                React.createElement(KgEssayTimerBar, { title: 'single', remaining: singleLeft < 0 ? 0 : singleLeft, elapsed: singleElapsed, running: singleRunning, timeUp: singleLeft < 0,
                    extra: singleLeft < 0 ? '（超时 ' + kgEssayFmtTime(-singleLeft) + '）' : '',
                    onToggle: () => setSingleRunning((r) => !r),
                    presets: [{ label: '15分题 15分', min: 15 }, { label: '20分题 22分', min: 22 }, { label: '大作文 60分', min: 60 }],
                    onPreset: (m) => { setSingleLeft(m * 60); setSingleElapsed(0); setSingleRunning(true); } })) : null));
    }
    return (React.createElement('div', null,
        React.createElement(Card, { title: '⏱ 申论限时套题（按省份/国考区分卷型与时长）' },
            React.createElement('div', { style: { fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.7 } },
                '浙江 A/B/C 类：3 题 · 150 分钟 · 大作文 50 分；国考副省/地市/行政执法：5 题 · 180 分钟 · 大作文 35 分。你的主考目标「浙江 A 类」已放在默认位。'),
            React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                React.createElement('button', { 'data-kg-pk-entry': '浙江', style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700, padding: '8px 16px' }, onClick: () => switchPaperMode('浙江', 'A类') }, '浙江 A 类套题（150分钟）'),
                React.createElement('button', { style: { ...KV_BTN, padding: '8px 14px' }, onClick: () => switchPaperMode('浙江', 'B类') }, '浙江 B 类'),
                React.createElement('button', { style: { ...KV_BTN, padding: '8px 14px' }, onClick: () => switchPaperMode('浙江', 'C类') }, '浙江 C 类'),
                React.createElement('button', { 'data-kg-pk-entry': '国考', style: { ...KV_BTN, padding: '8px 16px', fontWeight: 700 }, onClick: () => switchPaperMode('国考', '副省级') }, '国考副省级（180分钟）'),
                React.createElement('button', { style: { ...KV_BTN, padding: '8px 14px' }, onClick: () => switchPaperMode('国考', '地市级') }, '国考地市级'),
                React.createElement('button', { style: { ...KV_BTN, padding: '8px 14px' }, onClick: () => switchPaperMode('国考', '行政执法') }, '国考行政执法'))),
        React.createElement(Card, { title: '✍️ 单题专项练习' + (list ? '（已加载 ' + (list.questions || []).length + ' 题）' : '') },
            React.createElement('div', { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' } },
                React.createElement('span', { style: { fontSize: 12, color: 'var(--text-muted)' } }, '地区：'),
                [['', '全部'], ['浙江', '浙江申论'], ['国考', '国考申论']].map(([k, label]) => React.createElement('button', { key: k || 'all', style: { ...KV_BTN, ...(regionFilter === k ? { background: '#6366f1', color: '#fff', border: 0 } : {}) }, 'data-kg-essay-region-filter': k || 'all', onClick: () => load(type, k) }, label))),
            essayErr ? React.createElement('div', { style: { fontSize: 12, color: '#dc2626', marginBottom: 8 } }, '⚠ ' + essayErr) : null,
            list && !(list.questions || []).length && !essayErr ? React.createElement(KgEmpty, { text: '该筛选条件下暂无更多未写题目', pad: 24 }) : null,
            React.createElement('div', { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' } }, ['', '概括', '分析', '对策', '应用文', '大作文'].map(t => React.createElement('button', { key: t || 'all', style: { ...KV_BTN, ...(type === t ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}) }, onClick: () => load(t) }, t || '全部'))),
            !list ? React.createElement(KgLoad, { label: '加载中…' }) : null,
            list ? (list.questions || []).map((q, i) => React.createElement('div', { key: i, style: { padding: '9px 11px', borderRadius: 9, marginBottom: 5, background: 'rgba(148,163,184,.06)', cursor: 'pointer', fontSize: 12.5, lineHeight: 1.65 }, onClick: () => openEssay(q) },
                React.createElement('div', { style: { display: 'flex', gap: 6, marginBottom: 3, flexWrap: 'wrap', alignItems: 'center' } },
                    React.createElement('span', { style: KV_TAG }, String(q.year)),
                    React.createElement('span', { style: { ...KV_TAG, background: 'rgba(139,92,246,.12)', color: '#8b5cf6' } }, q.paperType),
                    React.createElement('span', { style: { ...KV_TAG, fontSize: 10.5 } }, String(q.paperId || '').startsWith('国考') ? '国考' : String(q.paperId || '').includes('/浙江/') ? '浙江' : (q.exam || '')),
                    q.score ? React.createElement('span', { style: { fontSize: 10.5, color: 'var(--text-muted)' } }, q.score + '分') : null,
                    React.createElement('span', { style: { fontSize: 10.5, color: '#6366f1' } }, '⏱ 建议 ' + kgEssaySuggestMin(q) + ' 分钟')),
                React.createElement('div', null, (q.stem || '').slice(0, 110) + ((q.stem || '').length > 110 ? '…' : '')))) : null,
            list && (list.questions || []).length >= ESSAY_PAGE ? React.createElement('div', { style: { textAlign: 'center', marginTop: 12 } },
                React.createElement('button', { style: KV_BTN, disabled: loadingMore, onClick: loadMoreEssay }, loadingMore ? '加载中…' : '加载更多题目 ↓')) : null)));
}
