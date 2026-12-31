/**
 * client/question/question-kit.tsx — 统一题目渲染域（cycle-25 v1.20.0）
 *
 * 用户诉求：单题渲染逻辑用同一套七段结构——
 *   0.编号 1.来源 2.类型 3.材料 4.问题 5.选项 6.答案与解析（3-6 可含图，支持折叠/展开/放大缩小）。
 * 整卷做题模式复用同一数据结构（QwQuestion），显示逻辑按 mode 变化 + 答题卡跳转。
 *
 * 组成（全部 Qw* 前缀，combo 单作用域唯一）：
 *  - QwQuestionCard：七段组装器（宿主唯一消费面；mode: 'single' | 'practice' | 'exam' | 'browse'）
 *  - QwNumberBadge（0）/ QwSourceMeta（1）/ QwTypeTag（2）/ QwMaterial（3，受控折叠）
 *    / QwStem（4）/ QwOptions（5，interactive 三态 / readonly）/ QwAnswerDims（6 五维+参考答案）
 *  - QwExamNavigator：整卷做题答题卡（网格跳转 + 未答/已答/标记/当前四态 + 计数）
 *  - QwQuestionLightboxHost：全组件域共享一个 Lightbox 实例（context 驱动，避免每图一个遮罩）
 *
 * 纪律：
 *  - 受控折叠：QwMaterial 的 collapsed/onToggle 由宿主持有（smoke 材料折叠契约保留在视图源码）
 *  - R9：所有早退 return 在全部 hooks 之后；派生防御读取（C24-2/C24-3）
 *  - 零模块级可变状态（R7 热重载竞态）
 */
import { React, entries, RichText, AnalysisRichText, OptionRow, DimBlock, SourceBadge, KV_TAG, KV_BTN, kgOptionsOf, kgTypeLabel, kgIsMultiType } from '../ui-kit.js';
import { QwLightbox } from './question-lightbox.js';
/* ══════════════ Lightbox 宿主（context 驱动，全组件域共享单实例） ══════════════ */
/** Lightbox 上下文：openLightbox(src, alt) 由 Host 提供；null = 未启用缩放 */
const QwZoomCtx = React.createContext(null);
export function QwZoomHost({ children }) {
    const [cur, setCur] = React.useState(null);
    const openLightbox = React.useCallback((src, alt) => {
        setCur({ src: String(src || ''), alt: String(alt || '题目配图') });
    }, []);
    return (React.createElement(QwZoomCtx.Provider, { value: openLightbox },
        children,
        cur ? React.createElement(QwLightbox, { src: cur.src, alt: cur.alt, onClose: () => setCur(null) }) : null));
}
export function QwNumberBadge({ no, score, flagged, onToggleFlag }) {
    /**
     * cycle-62 题号字段修复（用户报「题号显示 ?」）：本组件收的是 `no`，而调用方
     * `QwQuestionCard` 传 `q.no` —— 统一池出站形状历史上只有 `number`（且恒 0）、
     * 真题卷形态才用 `no` → 练习/专题链路的题号整段显示 `?`。
     * 正解 = 组件内双字段兼容（number 优先，与出站映射的语义一致），
     * 两者都无/为 0 时才显示 `?`（不臆造编号）。
     */
    const n = (no != null && no !== '' && no !== 0) ? no : null;
    return (React.createElement("span", { style: { display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 } },
        React.createElement("span", { style: { width: 30, height: 30, borderRadius: '50%', background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13.5, flexShrink: 0 } }, String(n == null ? '?' : n)),
        typeof score === 'number' && score > 0 ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#10b981' } }, score + ' 分') : null,
        typeof onToggleFlag === 'function'
            ? React.createElement("span", { title: flagged ? '取消标记本题' : '标记本题（答题卡黄点）', onClick: onToggleFlag, style: { cursor: 'pointer', fontSize: 14, lineHeight: 1, userSelect: 'none' } }, flagged ? '🚩' : '🏳️')
            : null));
}
export function QwSourceMeta({ q, hideInBrowse }) {
    if (hideInBrowse && !q.source && !(Array.isArray(q.sources) && q.sources.length))
        return null;
    if (!q.source && !q.exam && !q.paperFile && !(Array.isArray(q.sources) && q.sources.length))
        return null;
    // cycle-64：透传 sources[]（多源同题 → 逐个列出具体外源题库，而非只说「统一题库」）
    return React.createElement(SourceBadge, { ...{ source: q.source, sources: q.sources, exam: q.exam, year: q.year, region: q.region, paperFile: q.paperFile } });
}
export function QwTypeTag({ q }) {
    if (!q.type && !q.module && !q.moduleSegment)
        return null;
    // kg-UI-05：题型中文化 + 多选提示（用户报「没说明是单选还是多选」）
    const isMulti = kgIsMultiType(q.type);
    const typeLabel = kgTypeLabel(q.type);
    return (React.createElement("span", { style: { display: 'inline-flex', gap: 5, flexWrap: 'wrap', marginBottom: 8 } },
        // kg-UI-20：模块分段优先（整卷 question.module 恒为「行测」，只有一个粗值）
        (q.moduleSegment || q.module) ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.1)', color: '#4338ca' } }, '📕 ' + String(q.moduleSegment || q.module)) : null,
        q.type ? React.createElement("span", { style: { ...KV_TAG, background: isMulti ? 'rgba(245,158,11,.14)' : 'rgba(14,165,233,.1)', color: isMulti ? '#b45309' : '#0284c7' } }, (isMulti ? '☑️ ' : '🔘 ') + typeLabel) : null,
        isMulti ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.14)', color: '#b45309' } }, '可多选 · 需选全') : null));
}
export function QwMaterial({ text, matRef: materialRef, collapsed, onToggle }) {
    /* ── R9：hooks 全顶部；自治模式才用的 useState（受控模式下恒 false，hook 链恒定） ── */
    const [selfCollapsed, setSelfCollapsed] = React.useState(false);
    const body = String(text || '');
    if (!body)
        return null;
    const wordCount = body.replace(/\s/g, '').length;
    // 受控模式：collapsed prop 生效；自治模式：默认展开（用户可手动收起，状态本次挂载内记忆）
    const isCollapsed = typeof onToggle === 'function'
        ? !!collapsed
        : !!selfCollapsed;
    const toggle = typeof onToggle === 'function' ? onToggle : () => setSelfCollapsed((v) => !v);
    return (React.createElement("div", { style: { marginBottom: 10, padding: 12, background: 'rgba(14,165,233,.06)', borderRadius: 10, borderLeft: '3px solid #0ea5e9' } },
        React.createElement("div", { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: '#0ea5e9', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' }, onClick: toggle, title: isCollapsed ? '展开材料' : '折叠材料' },
            React.createElement("span", { style: { display: 'inline-block', transition: 'transform .2s', transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)' } }, '▸'),
            React.createElement("span", null, '📄 材料'),
            materialRef ? React.createElement("span", { style: { fontWeight: 400, fontSize: 10.5, color: '#64748b' } }, String(materialRef).slice(0, 40)) : null,
            React.createElement("span", { style: { fontWeight: 400, fontSize: 10.5, color: '#94a3b8' } }, '约 ' + wordCount + ' 字' + (isCollapsed ? ' · 点击展开' : ''))),
        !isCollapsed ? React.createElement(RichText, { text: body, fontSize: 12.5, splitItems: true }) : null));
}
export function QwStem({ q }) {
    const body = String(q.stem || '');
    if (!body)
        return null;
    // kg-UI-19（用户 2026-12-13「题目不都有问了吗，你这个提示的意义是啥」）：
    // 旧的 kg-UI-06 给每道选择题都补一行「作答要求：单选题——选择唯一正确的选项」，
    // 与题干自身的问法（「下列说法不准确的是」）和题型标签（☑️ 多选题 · 需选全）完全重复，纯噪声。
    // 现在的规则：只显示题库里真实存在的 requirement（申论字数/文体等硬约束）；
    // 仅当题干末尾看不出要作答什么时，才补一句极短提示。
    const reqRaw = String(q.requirement == null ? '' : q.requirement).trim();
    const ASK_WORDS = /(的是|为|是|哪|请|选出|选择|判断|不正确|不准确|错误|符合|属于|排序|排列|说法|词语|成语|意思|主题)/;
    const tail = body.slice(-48);
    // 题干以「（　）」「____」收尾＝留空待填，本身已说明要作答
    const hasAsk = ASK_WORDS.test(tail) || /[（(]\s*[）)]|_{2,}/.test(tail);
    const hint = reqRaw || hasAsk ? '' : (kgIsMultiType(q.type) ? '选择全部正确选项' : '选择最符合题意的一项');
    return (React.createElement("div", { style: { marginBottom: 10 } },
        React.createElement(RichText, { text: body, fontSize: 14, splitItems: true }),
        reqRaw ? React.createElement("div", { style: { fontSize: 11.5, color: '#f59e0b', marginTop: 6 } }, '作答要求：' + reqRaw) : null,
        hint ? React.createElement("div", { style: { fontSize: 11.5, color: '#94a3b8', marginTop: 6 } }, '▸ ' + hint) : null));
}
export function QwOptions({ q, interactive, selected, right, revealed, disabled, onSelect }) {
    // kg-UI-07：选项归一（兼容对象/数组/JSON 字符串三种出站形态）+ 多选按字母集合判定
    const opts = entries(kgOptionsOf(q.options));
    if (!opts.length)
        return null;
    const letterSet = (v) => new Set(String(v == null ? '' : v).toUpperCase().split('').filter((c) => /[A-Z]/.test(c)));
    const selSet = letterSet(selected);
    const rightSet = letterSet(right);
    if (!interactive) {
        // 浏览态：答案字母描边高亮（right 已知时），其余纯展示
        return React.createElement("div", null, opts.map(([L, txt]) => {
            const isRight = revealed && rightSet.has(String(L).toUpperCase());
            return (React.createElement("div", { key: L, style: { display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 12px', marginTop: 6, border: '1.5px solid ' + (isRight ? '#10b981' : 'rgba(148,163,184,.22)'), background: isRight ? 'rgba(16,185,129,.07)' : 'transparent', borderRadius: 10, fontSize: 13, lineHeight: 1.6 } },
                React.createElement("div", { style: { width: 24, height: 24, borderRadius: '50%', background: isRight ? '#10b981' : 'rgba(148,163,184,.15)', color: isRight ? '#fff' : 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12, flexShrink: 0 } }, L),
                React.createElement("div", { style: { flex: 1, minWidth: 0 } }, React.createElement(RichText, { text: String(txt == null ? '' : txt), fontSize: 13 }))));
        }));
    }
    // 交互态：OptionRow 三态（idle/chosen/right/wrong）
    return React.createElement("div", null, opts.map(([L, text]) => {
        let state = 'idle';
        const lu = String(L).toUpperCase();
        if (selSet.has(lu))
            state = 'chosen';
        if (revealed && rightSet.size > 0) {
            if (rightSet.has(lu))
                state = 'right';
            else if (selSet.has(lu))
                state = 'wrong';
        }
        return React.createElement(OptionRow, { ...{ key: L, label: L, text: String(text || ''), state, disabled, onClick: () => { if (!disabled && typeof onSelect === 'function')
                    onSelect(L); } } });
    }));
}
// Clean markdown residue (**, leading >) from dim strings for clean plain-text rendering.
function qwCleanDimText(raw) {
    return String(raw == null ? '' : raw).replace(/\*\*/g, '').replace(/^\s*>\s?/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
// Split "reasoning" into step body and the duplicated trailing "最快解法" block, then dedupe against `fastest`.
export function qwSplitReasoningFastest(reasoning, fastest) {
    const full = qwCleanDimText(reasoning);
    const fField = qwCleanDimText(fastest);
    if (!full) return { steps: '', fastest: fField };
    const m = /(?:^|\n+)\s*(?:⚡\s*)?(?:【)?最快解法(?:（[^）]*）)?(?:】)?\s*[：:]/i.exec(full);
    let steps = full;
    let fInline = '';
    if (m) {
        steps = full.slice(0, m.index).trim();
        fInline = full.slice(m.index).replace(/^[\s\n]*(?:⚡\s*)?(?:【)?最快解法(?:（[^）]*）)?(?:】)?\s*[：:]\s*/i, '').trim();
    }
    // Always strip the inline tail from steps; `fastest` field takes precedence over inline copy.
    return { steps, fastest: fField || fInline };
}
export function QwAnswerDims({ q, revealed, answerOf, hideBeforeAnswer }) {
    const d = q.dims || {};
    const { steps, fastest } = qwSplitReasoningFastest(d.reasoning, d.fastest);
    const analysisText = String(d.analysis || q.analysis || '').trim();
    const kadianText = qwCleanDimText(d.kadian || '').slice(0, 48);
    const pitfallsText = qwCleanDimText(d.pitfalls || '');
    const motherText = qwCleanDimText(d.mother || '');
    const hasDims = !!(analysisText || steps || fastest || pitfallsText || motherText);
    const normAns = (v) => Array.isArray(v) ? v.map(x => String(x || '').trim()).filter(Boolean).join('、') : (typeof v === 'string' ? v : '');
    const answerText = normAns(q.correctAnswer) || normAns(q.answer);
    const hasPlain = !!answerText || !!q.reference;
    if (!revealed && !hasDims && !hasPlain)
        return null;
    if (!revealed && hideBeforeAnswer) {
        return React.createElement("div", { style: { marginTop: 10, fontSize: 11.5, color: '#94a3b8' } }, '提交作答后显示答案与解析');
    }
    const fold = (key, label, content, openBg) => React.createElement("details", { key: key, open: undefined, style: { marginTop: 8, borderRadius: 8, background: openBg || 'rgba(148,163,184,.06)', padding: '7px 10px' } },
        React.createElement("summary", { style: { cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#475569' } }, label),
        React.createElement("div", { style: { marginTop: 7 } }, content));
    // Fold blocks are shown collapsed by default so the main view stays compact; auto-open via toggle on click.
    return (React.createElement("div", { "data-kg-analysis-card": "unified", style: { marginTop: 12, padding: '13px 14px', background: 'rgba(148,163,184,.06)', border: '1px solid rgba(148,163,184,.22)', borderRadius: 10 } },
        React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 } },
            React.createElement("span", { style: { fontWeight: 700, fontSize: 13, color: '#334155' } }, '📖 解析'),
            kadianText ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.11)', color: '#4f46e5' } }, '🎯 ' + kadianText) : null,
            !analysisText && !steps && answerText ? React.createElement("span", { style: { fontSize: 12, fontWeight: 600, color: '#059669' } }, '答案：' + (answerOf || answerText)) : null),
        fastest ? React.createElement("div", { "data-kg-fastest-bar": "1", style: { marginBottom: 10, padding: '8px 11px', background: 'rgba(245,158,11,.1)', borderLeft: '3px solid #f59e0b', borderRadius: 7 } },
            React.createElement("span", { style: { fontWeight: 700, fontSize: 12.5, color: '#b45309' } }, '⚡ 最快解法　'),
            React.createElement(RichText, { text: fastest.replace(/^⚡\s*/, ''), fontSize: 12.5 })) : null,
        analysisText ? React.createElement(AnalysisRichText, { text: analysisText, fontSize: 13 }) : null,
        !analysisText && steps ? React.createElement(RichText, { text: steps, fontSize: 13 }) : null,
        (analysisText && steps) ? fold('reasoning', '🧠 分步推理过程（共 ' + (steps.split(/\n+/).filter(Boolean).length) + ' 步）', React.createElement(RichText, { text: steps, fontSize: 12.5 })) : null,
        (pitfallsText || motherText) ? fold('extra', [pitfallsText ? '⚠️ 易错点' : '', motherText ? '🧩 母题规律' : ''].filter(Boolean).join(' · '), React.createElement(React.Fragment, null,
            pitfallsText ? React.createElement("div", { style: { marginBottom: motherText ? 8 : 0 } }, React.createElement(RichText, { text: pitfallsText, fontSize: 12.5 })) : null,
            motherText ? React.createElement("div", { style: { fontSize: 12.5 } }, React.createElement(RichText, { text: motherText, fontSize: 12.5 })) : null)) : null,
        q.reference ? React.createElement("details", { style: { fontSize: 12, lineHeight: 1.75, marginTop: 8 } },
            React.createElement("summary", { style: { cursor: 'pointer', color: '#6366f1', fontWeight: 600, fontSize: 12 } }, '▸ 参考答案'),
            React.createElement("div", { style: { marginTop: 8, padding: 10, background: 'rgba(148,163,184,.08)', borderRadius: 8 } },
                React.createElement(RichText, { text: q.reference }))) : null));
}
export function QwExamNavigator({ questions, answers, flags, current, onJump }) {
    /**
     * 序号口径（cycle-62 · 用户确认）：**答题卡一律用位置号 `i + 1`**。
     *
     * 原实现用题目自带的 `q.no` 作格子文案与状态键，但统一池出站形状的 `no`
     * 依赖卷内序号 `seq`：naoku 等源**没有卷内序号**（seq=0）→ 格子显示 `0`/空，
     * 且 `answers[q.no]` 全部撞成同一个 key（`0`）→ 已答态互相污染。
     *
     * 位置号是答题卡唯一自洽的口径：第 i 格 = 第 i+1 题，与「当前题 current」
     * 和题目卡头的编号同源。答案/标记的状态键也随之收敛到位置号（DOM 内一致）。
     */
    const noOf = (_, i) => i + 1;
    const answeredCount = questions.filter((q, i) => answers[noOf(q, i)] != null).length;
    const total = questions.length;
    const pct = total ? Math.round(answeredCount / total * 100) : 0;
    /**
     * kg-UI-20（用户 2026-12-13「答题卡里各个类型的题目请放在一起,并且标明哪些题目属于哪个模块,
     * 不要一会儿综合一会数量的」）：
     *
     * 原答题卡是一张平铺网格，只有题号，没有任何模块信息；题卡上的「📕 行测」和乱标的
     * category（综合/片段阅读/定义判断）让用户完全看不出这一题属于哪个模块。
     * 现在按**卷内模块分段**分区：同一模块的题连续聚成一区，区头标模块名 + 题号区间 + 已答进度。
     * 分段来自源卷 overview 表的题号区间（服务端算好挂在每题的 `moduleSegment` 上）。
     * 分段缺失（申论卷 / 无 overview 表 / 练习与专题队列）→ 退化为单区平铺，行为与旧版一致。
     */
    const segOf = (q) => String((q && q.moduleSegment) || '');
    const groups = [];
    for (let i = 0; i < total; i++) {
        const name = segOf(questions[i]);
        const last = groups[groups.length - 1];
        if (!last || last.name !== name)
            groups.push({ name: name, idx: [i] });
        else
            last.idx.push(i);
    }
    const cell = (i) => {
        const q = questions[i] || {};
        const no = noOf(q, i);
        const answered = answers[no] != null;
        const flagged = !!(flags && flags.has(no));
        const isCur = i === current;
        // 提示里带上模块名（分段可用时），否则退回题型——鼠标悬停即可确认归属
        const tag = segOf(q) || (q.type ? String(q.type) : '');
        return (React.createElement("div", { key: no + '-' + i, title: '第 ' + no + ' 题' + (tag ? ' · ' + tag : '') + (answered ? ' · 已答 ' + answers[no] : ' · 未答') + (flagged ? ' · 已标记' : ''), onClick: () => onJump(i), style: {
                height: 34, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11.5, fontWeight: 700, cursor: 'pointer', userSelect: 'none',
                background: isCur ? 'linear-gradient(135deg,#6366f1,#8b5cf6)' : answered ? 'rgba(99,102,241,.12)' : 'rgba(148,163,184,.1)',
                color: isCur ? '#fff' : answered ? '#4338ca' : '#64748b',
                border: isCur ? '2px solid #4f46e5' : flagged ? '2px solid #f59e0b' : '1px solid rgba(148,163,184,.18)',
            } }, String(no)));
    };
    const grid = (idx) => React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(38px, 1fr))', gap: 6 } }, idx.map(cell));
    const hasSeg = groups.some((g) => !!g.name);
    const segHead = (g) => {
        const first = noOf(questions[g.idx[0]], g.idx[0]);
        const last = noOf(questions[g.idx[g.idx.length - 1]], g.idx[g.idx.length - 1]);
        const done = g.idx.filter((i) => answers[noOf(questions[i], i)] != null).length;
        return (React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' } },
            React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.1)', color: '#4338ca' } }, '📘 ' + (g.name || '未分模块')),
            React.createElement("span", { style: { fontSize: 10.5, color: '#94a3b8' } }, '第 ' + first + (last !== first ? '–' + last : '') + ' 题 · ' + g.idx.length + ' 题 · 已答 ' + done + '/' + g.idx.length),
            React.createElement("span", { style: { flex: 1, minWidth: 20, height: 1, background: 'rgba(148,163,184,.22)' } })));
    };
    return (React.createElement("div", { style: { padding: 12, border: '1px solid rgba(148,163,184,.2)', borderRadius: 12, background: 'var(--surface-card,#fff)', marginBottom: 12 } },
        React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' } },
            React.createElement("span", { style: { fontWeight: 700, fontSize: 12.5 } }, '🗂 答题卡'),
            React.createElement("span", { style: { fontSize: 11.5, color: '#64748b' } }, '已答 ' + answeredCount + '/' + total + '（' + pct + '%）'),
            React.createElement("span", { style: { fontSize: 10.5, color: '#94a3b8' } }, '🚩 标记 ' + ((flags && flags.size) || 0)),
            hasSeg ? React.createElement("span", { style: { fontSize: 10.5, color: '#94a3b8' } }, '📘 ' + groups.length + ' 个模块') : null,
            React.createElement("span", { style: { fontSize: 10.5, color: '#94a3b8', marginLeft: 'auto' } }, '灰=未答 · 蓝=已答 · 黄=标记 · 描边=当前')),
        hasSeg
            ? groups.map((g, gi) => React.createElement("div", { key: 'seg-' + gi, style: { marginBottom: gi === groups.length - 1 ? 0 : 11 } }, segHead(g), grid(g.idx)))
            : grid(questions.map((_, i) => i))));
}
export function QwQuestionCard({ q, mode = 'single', interactive, selected, right, revealed, disabled, onSelect, matCollapsed, matOnToggle, onToggleFlag, afterOptions }) {
    const isBrowse = mode === 'browse';
    /**
     * 题号双字段兼容（cycle-62）：统一池出站形状是 `number`，真题卷/模考是 `no`——
     * 原实现只传 `q.no` → 池链路（练习/专题/深度题库）题号恒 `?`。
     */
    const qNo = (q.no != null && q.no !== '') ? q.no : (q.number != null && q.number !== '' ? q.number : null);
    return (React.createElement("div", { style: { padding: '14px 16px', background: 'var(--surface-card,#fff)', borderRadius: 14, border: '1px solid rgba(148,163,184,.15)', boxShadow: '0 1px 3px rgba(0,0,0,.07)', marginBottom: 12 } },
        React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' } },
            React.createElement(QwNumberBadge, { no: qNo, score: q.score, flagged: q.flagged, onToggleFlag: onToggleFlag }),
            React.createElement("div", { style: { flex: 1, minWidth: 120 } },
                React.createElement(QwSourceMeta, { q: q, hideInBrowse: isBrowse }),
                React.createElement(QwTypeTag, { q: q }))),
        React.createElement(QwMaterial, { text: q.groupMaterial || q.material || '', matRef: q.materialRef || '', collapsed: matCollapsed, onToggle: matOnToggle }),
        React.createElement(QwStem, { q: q }),
        React.createElement(QwOptions, { q: q, interactive: interactive, selected: selected, right: right, revealed: revealed, disabled: disabled, onSelect: onSelect }),
        // 宿主注入槽：练习模式的提交按钮/判分结果卡紧贴选项下方（在解析之前）
        afterOptions || null,
        React.createElement(QwAnswerDims, { q: q, revealed: revealed, hideBeforeAnswer: mode === 'practice' || mode === 'exam' })));
}
/** 题组材料 key：取材料文本头 24 字（同组题材料一致 → key 稳定 → 切题不重挂） */
function qwMatKey(text) {
    return String(text || '').slice(0, 24);
}
export function QwPaperMode({ questions, current, onJump, mode = 'exam', paperMeta, answers, flags, onSelect, onToggleFlag, selected, right, revealed, disabled, browseAnswers, afterOptions }) {
    /* ── hooks（R9）：全顶部恒定 ── */
    const [navCollapsed, setNavCollapsed] = React.useState(false);
    const [matWidth, setMatWidth] = React.useState(() => {
        try { const w = parseInt(localStorage.getItem('kg-mat-width') || '', 10); return w >= 280 && w <= 1400 ? w : 460; } catch { return 460; }
    });
    const [matLayout, setMatLayout] = React.useState(() => {
        try { return localStorage.getItem('kg-mat-layout') === 'stack' ? 'stack' : 'side'; } catch { return 'side'; }
    });
    const matWrapRef = React.useRef(null);
    const startMatDrag = React.useCallback((e) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = matWidth;
        const onMove = (ev) => {
            const maxW = Math.max(380, Math.round((window.innerWidth || 1280) * 0.62));
            const w = Math.min(maxW, Math.max(280, startW + ev.clientX - startX));
            setMatWidth(w);
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            setMatWidth((w) => { try { localStorage.setItem('kg-mat-width', String(w)); } catch {} return w; });
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }, [matWidth]);
    const q = questions[current] || {};
    const isExam = mode === 'exam';
    const isPractice = mode === 'practice';
    const isBrowse = mode === 'browse';
    // 题组材料：同组题共享同一段文本；无组材料的题整区隐藏
    const groupMaterial = String(q.groupMaterial || '');
    // 该材料被多少题共享 + 当前题在组内的位置（O(N) 顺序遍历，确定性）
    let groupCount = 0;
    let groupPos = 0;
    if (groupMaterial) {
        for (const x of questions)
            if (x.groupMaterial === q.groupMaterial)
                groupCount++;
        // 组内位置：本组内排在当前题之前的题数 + 1（同组按题目顺序）
        for (let i = 0; i < current && i < questions.length; i++)
            if (questions[i].groupMaterial === q.groupMaterial)
                groupPos++;
        groupPos++;
    }
    const wide = typeof window !== 'undefined' && window.innerWidth >= 1100;
    const sideBySide = wide && matLayout === 'side' && !!groupMaterial;
    const matMaxWidth = (typeof window !== 'undefined' ? window.innerWidth : 1280) - 360;
    const matColStyle = sideBySide
        ? { width: Math.min(matWidth, Math.max(300, matMaxWidth)), maxWidth: '62%', flexShrink: 0, maxHeight: '76vh', overflowY: 'auto', paddingRight: 2 }
        : { marginBottom: 10, maxHeight: sideBySide ? undefined : '36vh', overflowY: 'auto' };
    const matToolbar = groupMaterial ? (React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' } },
        React.createElement("div", { style: { fontSize: 11, color: '#64748b', flex: 1, minWidth: 120 } },
            '📄 题组材料 · 共 ' + groupCount + ' 题用此材料 · 本组第 ' + groupPos + '/' + groupCount + ' 题',
            current + 1 < questions.length && questions[current + 1].groupMaterial === q.groupMaterial ? '' : current > 0 && questions[current - 1].groupMaterial === q.groupMaterial ? ' · 下一题换材料' : ''),
        wide ? React.createElement("button", { style: { ...KV_BTN, fontSize: 10.5, padding: '2px 9px' }, onClick: () => { const next = matLayout === 'side' ? 'stack' : 'side'; setMatLayout(next); try { localStorage.setItem('kg-mat-layout', next); } catch {} } }, matLayout === 'side' ? '⇅ 切换上下通栏' : '◫ 切换左右并排') : null,
        sideBySide ? React.createElement("button", { style: { ...KV_BTN, fontSize: 10.5, padding: '2px 8px' }, title: '重置材料栏宽度', onClick: () => { setMatWidth(460); try { localStorage.setItem('kg-mat-width', '460'); } catch {} } }, '宽度复位') : null)) : null;
    const matBlock = groupMaterial ? (React.createElement("div", { ref: matWrapRef, key: qwMatKey(groupMaterial), style: matColStyle },
        matToolbar,
        React.createElement(QwMaterial, { text: groupMaterial, matRef: String(q.materialRef || '') || ('材料 ' + String(q.groupMaterialNo || '')) }))) : null;
    return (React.createElement("div", null,
        mode === 'browse' && paperMeta ? (React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' } },
            paperMeta.exam ? React.createElement("span", { style: KV_TAG }, paperMeta.exam + ' ' + paperMeta.year) : null,
            paperMeta.subject ? React.createElement("span", { style: KV_TAG }, paperMeta.subject + (paperMeta.paperType ? ' · ' + paperMeta.paperType : '')) : null,
            React.createElement("span", { style: { fontSize: 11.5, color: '#64748b' } }, (questions.length) + ' 题 · 整卷浏览'))) : null,
        React.createElement("div", { style: { marginBottom: 12 } },
            React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
                React.createElement("span", { style: { fontWeight: 700, fontSize: 12.5 } }, '🗂 答题卡'),
                React.createElement("button", { style: { ...KV_BTN, fontSize: 10.5, padding: '2px 8px' }, onClick: () => setNavCollapsed((v) => !v) }, navCollapsed ? '展开答题卡' : '收起答题卡')),
            !navCollapsed ? (React.createElement(QwExamNavigator, { questions: questions, answers: (isBrowse && browseAnswers) ? browseAnswers : (answers || {}), flags: flags, current: current, onJump: onJump })) : null),
        React.createElement("div", { style: sideBySide ? { display: 'flex', gap: 0, alignItems: 'flex-start' } : undefined },
            matBlock,
            sideBySide ? React.createElement("div", { onMouseDown: startMatDrag, title: '拖动调整材料栏宽度', style: { width: 14, alignSelf: 'stretch', cursor: 'col-resize', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', userSelect: 'none', color: '#cbd5e1', fontSize: 12 } }, '⋮') : null,
            React.createElement("div", { style: wide ? { flex: 1, minWidth: 0 } : undefined },
                React.createElement(QwQuestionCard, { mode: mode, interactive: isExam || isPractice || isBrowse, 
                    /**
                     * 题号口径（cycle-62 · 用户确认）：**专题/模考/整卷一律用答题卡位置号**
                     * （`current + 1`），不依赖题目自带 `no`/`seq`。
                     * 理由：专题刷题队列是按卷抽出的题组，题面自带的 seq 可能为 0（naoku 等源
                     * 无卷内序号）→ 显示 `?` 与答题卡格里显示的序号**自相矛盾**。
                     * 答题卡（QwExamNavigator）本来就是「第 i+1 题」，两处口径必须同源。
                     */
                    q: {
                        no: current + 1, score: q.score, type: q.type, groupMaterialNo: q.groupMaterialNo || 0,
                        exam: isExam || isPractice ? (paperMeta && paperMeta.subject) || q.exam : q.exam,
                        year: isExam || isPractice ? (paperMeta && paperMeta.year) || q.year : q.year,
                        module: q.module,
                        moduleSegment: q.moduleSegment,
                        // cycle-64：sources[] 透传（多源同题的出处链，徽章逐个列出外源题库）
                        source: q.source, sources: q.sources, region: q.region, paperFile: q.paperFile,
                        stem: q.stem, options: q.options,
                        // 标记旗与答题卡同键（位置号）——原实现用 q.no，专题下 seq=0 会全部撞键
                        flagged: flags && flags.has ? flags.has(current + 1) : false,
                        requirement: q.requirement, reference: q.reference,
                        // 答案双写法透传（cycle-62：原实现只传 answer，池出站是 correctAnswer
                        // → 专题/模考路径的「✅ 答案」整行永远不渲染）
                        answer: q.answer, correctAnswer: q.correctAnswer,
                        analysis: q.analysis,
                        dims: q.dims,
                        // 材料：整卷路径的材料在「区 1 材料区」渲染，题目卡不再重复（避免双事实源）；
                        // 但 materialRef 仍传，供卡片头部的材料副标题显示（若有）
                        materialRef: q.materialRef,
                    }, 
                    // exam 态：answers[位置号]（与答题卡同键）；practice 态：宿主 selected/right/revealed 三态
                    // cycle-30：browse 态自答对照——selected/revealed/onSelect 与 practice 同构转发
                    // （interactive=true 使选项可点；揭示只在宿主主动对照后发生，不自动判分）
                    selected: isExam ? (answers && answers[current + 1]) : selected, right: right, revealed: isExam ? false : revealed, disabled: isPractice ? disabled : undefined, onSelect: isExam || isPractice || isBrowse ? onSelect : undefined, onToggleFlag: onToggleFlag ? () => onToggleFlag(current + 1) : undefined, afterOptions: isPractice ? afterOptions : undefined }))),
        // 练习宿主通过 afterOptions 自带提交/判分/翻题区时，不再重复渲染默认底部导航条
        !(isPractice && afterOptions) ? React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' } },
            React.createElement("button", { style: KV_BTN, disabled: current <= 0, onClick: () => onJump(Math.max(0, current - 1)) }, '← 上一题'),
            React.createElement("button", { style: KV_BTN, disabled: current >= questions.length - 1, onClick: () => onJump(Math.min(questions.length - 1, current + 1)) }, '下一题 →'),
            React.createElement("span", { style: { marginLeft: 'auto', fontSize: 11.5, color: '#64748b' } }, (current + 1) + ' / ' + questions.length)) : null));
}
