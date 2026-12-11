/**
 * huasheng13-view.ts — 花生十三体系方法论消费端视图（cycle-18 · D3）
 *
 * 数据源：/api/huasheng13/{catalog,doc,search,coverage,practice,trace} 六个端点
 * （语料由「📦 题库管理」安装到数据根）。本文件只**消费**端点，不新增任何端点，
 * 也绝不 import obs-view 内部函数（视觉语言对齐但不耦合，避免模块拓扑耦合）。
 *
 * 五分区：
 *   ① 🧭 体系总览  六模块卡（图标/权重/目标用时/题量）+ 覆盖率环形进度 + 缺口清单
 *   ② 📚 目录浏览  模块 → 文档两栏；右手零依赖手写 markdown 渲染（标题/表格/代码/列表/引用/图片）
 *   ③ 🔍 检索      BM25 结果列表 + 命中高亮 + took 毫秒 + 相关性置信度
 *   ④ ✏️ 配套练习  抽题 → 作答 → 本地判分（answerIsLetter 分支，见下方说明）
 *   ⑤ 📡 白盒链路  trace 端点：命中数 / p50 / p95 / 检索命中率 / 最近调用流
 *
 * ## answerIsLetter 分支（关键，勿简化）
 * 服务端 practice 返回的题目里，只有字母形态答案（A-D）才可自动判分。
 * `answerIsLetter:false` 的题（数量关系全部、申论全部、判断推理部分）**没有**
 * 可自动比对的字母答案——此时：
 *   · 绝不渲染「0 个选项的空壳选择题」；
 *   · 选项存在时以**只读参考列表**呈现并标注「仅供对照」；
 *   · 只提供「查看解析」+ 自评（我答对了 / 我没答对）两条路径，本地记录自评结果。
 * 判据见 hs13AnswerKey / canAuto 表达式（见 Hs13Practice 内注释）。
 *
 * ## 硬性纪律（本项目历史事故沉淀）
 *  ① 单 combo 作用域：本模块**全部**顶层标识符带 hs13 / Hs13 前缀（教训⑨：撞名即重复声明 SyntaxError）。
 *  ② 子视图一律 `(Comp, props)` 真组件挂载，禁止把含 hook 的函数当普通函数直调（R9 = 宿主 GUI 白屏）。
 *  ③ 事件一律 onClick 驼峰（R6：小写 onclick 被 React 静默吞掉）。
 *  ④ 所有接口字段视为可选，缺失即卡片级降级；**绝不输出 role="alert"**（render 测试全量断言）。
 *  ⑤ 零依赖：markdown 手写渲染，不引任何 markdown 库。
 *  ⑥ 配色只用既有 CSS 变量 + 接口返回的模块 color，不硬编码新色板。
 *  ⑦ 响应式：卡片网格 repeat(auto-fit,minmax(...)) 自适应（<720px 自然单列，>=720px 两栏）。
 */
import { React, Stat, Bar, Card, KV_TAG, KV_BTN, OptionRow, KgLoad } from '../ui-kit.js';
import { hs13Num, Hs13Markdown, Hs13Snippet } from './huasheng13-md.js';
/* ═══════════════════ 常量（全部 hs13 前缀） ═══════════════════ */
/** 五分区定义（顺序即展示顺序；label 带 emoji 与既有导航口径一致） */
const HS13_SECTIONS = [
    { id: 'overview', label: '🧭 体系总览' },
    { id: 'catalog', label: '📚 目录浏览' },
    { id: 'search', label: '🔍 检索' },
    { id: 'practice', label: '✏️ 配套练习' },
    { id: 'trace', label: '📡 白盒链路' },
];
/** 检索快捷词（花生十三体系的高频方法名，点一下即搜，降低上手成本） */
const HS13_QUICK_SEARCH = ['截位直除', '假设分配', '415 份数', 'ABRX', '图形推理', '大作文'];
/** 端点中文名（trace 表格首列；未知路径原样显示，绝不臆造） */
const HS13_EP_LABEL = {
    '/api/huasheng13/catalog': '目录树',
    '/api/huasheng13/doc': '单篇全文',
    '/api/huasheng13/search': 'BM25 检索',
    '/api/huasheng13/coverage': '覆盖矩阵',
    '/api/huasheng13/practice': '配套练习',
    '/api/huasheng13/trace': '链路追踪',
};
/** 归一到 [0,1]（覆盖率、进度条共用） */
function hs13Clamp01(v) {
    const n = hs13Num(v);
    return n < 0 ? 0 : n > 1 ? 1 : n;
}
/** 字数可读化：13107 → 1.3 万字 */
function hs13FmtChars(v) {
    const n = hs13Num(v);
    if (n <= 0)
        return '—';
    if (n >= 10000)
        return (n / 10000).toFixed(1) + ' 万字';
    return Math.round(n) + ' 字';
}
/** 比例可读化：0.9756 → 97.6% */
function hs13FmtPct(v) {
    return (hs13Clamp01(v) * 100).toFixed(1) + '%';
}
/** 毫秒时间戳 → 本地 HH:MM:SS（0/无效 → '—'，绝不显示 Invalid Date） */
function hs13FmtTime(ts) {
    const n = hs13Num(ts);
    if (n <= 0)
        return '—';
    try {
        const d = new Date(n);
        if (!d || isNaN(d.getTime()))
            return '—';
        const p = (x) => String(x).padStart(2, '0');
        return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    }
    catch {
        return '—';
    }
}
/** 耗时/分值可读化：12.3456 → '12.35'（固定两位，避免长尾小数撑爆布局） */
function hs13Fmt2(v) {
    const n = hs13Num(v);
    return n.toFixed(2);
}
/**
 * 从答案原文提取可判分的选项字母。
 * 服务端 answerIsLetter 的判据是 `/^[A-Da-d](\s|$)/`，这里做同样的归一：
 * 允许前导 '*'（加粗残留）与空白，取首个 A-D 字母并大写；非字母形态返回 ''。
 */
function hs13AnswerKey(answer) {
    const m = /^[\s*"「『]*([A-Da-d])(?![\u4e00-\u9fa5A-Za-z])/.exec(String(answer == null ? '' : answer));
    return m ? m[1].toUpperCase() : '';
}
/** 模块色兜底链：接口 color → 主题变量（不新增色板） */
function hs13ColorOf(m) {
    const c = m && typeof m.color === 'string' ? m.color : '';
    return c || 'var(--brand,#6366f1)';
}
function hs13CatalogGroups(cat) {
    const out = [];
    const mods = cat && Array.isArray(cat.modules) ? cat.modules : [];
    for (const m of mods) {
        if (!m || typeof m !== 'object')
            continue;
        const docs = [];
        for (const d of (Array.isArray(m.docs) ? m.docs : [])) {
            if (d && d.file)
                docs.push({ file: String(d.file), title: d.title || d.file, desc: d.desc || '', chars: d.chars, tables: d.tables, formulas: d.formulas, kind: 'doc' });
        }
        for (const e of (Array.isArray(m.examples) ? m.examples : [])) {
            if (e && e.file)
                docs.push({ file: String(e.file), title: e.title || e.file, desc: e.desc || '', chars: e.chars, tables: e.tables, formulas: e.formulas, kind: 'example' });
        }
        out.push({ id: String(m.id || ''), label: m.label || m.id || '模块', icon: m.icon || '📄', color: hs13ColorOf(m), docs });
    }
    const strat = (cat && Array.isArray(cat.strategy) ? cat.strategy : [])
        .filter((d) => d && d.file)
        .map((d) => ({ file: String(d.file), title: d.title || d.file, desc: d.desc || '', chars: d.chars, tables: d.tables, formulas: d.formulas, kind: 'strategy' }));
    if (strat.length)
        out.push({ id: '__strategy', label: '跨模块策略', icon: '🧭', color: '#6366f1', docs: strat });
    const exs = (cat && Array.isArray(cat.examples) ? cat.examples : [])
        .filter((d) => d && d.file)
        .map((d) => ({ file: String(d.file), title: d.title || d.file, desc: d.desc || '', chars: d.chars, tables: d.tables, formulas: d.formulas, kind: 'example' }));
    if (exs.length)
        out.push({ id: '__examples', label: '真题示例', icon: '🏆', color: '#10b981', docs: exs });
    return out;
}
/**
 * practice 题目的可自动判分判据（与 answerIsLetter 分支一一对应）：
 * 必须同时满足 ① 服务端标注 answerIsLetter===true ② 能解析出 A-D 字母 ③ 选项非空。
 * 任一不满足即走「查看解析 + 自评」路径，绝不渲染空壳选择题。
 */
function hs13CanAutoGrade(it) {
    if (!it || typeof it !== 'object')
        return false;
    if (it.answerIsLetter !== true)
        return false;
    if (!hs13AnswerKey(it.answer))
        return false;
    return Array.isArray(it.options) && it.options.length > 0;
}
/** 覆盖率环形进度（纯 SVG，无 hook）。pct 0-1，中心显示百分比。 */
function Hs13Donut(props) {
    const pct = hs13Clamp01(props.pct);
    const size = hs13Num(props.size) || 96;
    const stroke = hs13Num(props.stroke) || 9;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const on = c * pct;
    const color = props.color || 'var(--brand,#6366f1)';
    const mid = size / 2;
    return (React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' } },
        React.createElement("svg", { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size, "aria-hidden": "true", style: { display: 'block', flexShrink: 0 } },
            React.createElement("circle", { cx: mid, cy: mid, r: r, fill: "none", stroke: "rgba(148,163,184,.26)", strokeWidth: stroke }),
            React.createElement("circle", { cx: mid, cy: mid, r: r, fill: "none", stroke: color, strokeWidth: stroke, strokeLinecap: "round", strokeDasharray: on.toFixed(1) + ' ' + Math.max(0, c - on).toFixed(1), transform: 'rotate(-90 ' + mid + ' ' + mid + ')' }),
            React.createElement("text", { x: mid, y: mid + 1, textAnchor: "middle", dominantBaseline: "middle", fontSize: size / 6, fontWeight: 800, fill: color, fontFamily: "inherit" }, hs13FmtPct(pct))),
        props.children || null));
}
/** 体系总览的模块卡：图标 + 名称 + 权重/目标用时/题量 + 覆盖率条 + 语料统计 */
function Hs13ModuleCard(props) {
    const m = props && props.m ? props.m : {};
    const cov = props && props.cov ? props.cov : null;
    const color = hs13ColorOf(m);
    const pct = cov ? hs13Clamp01(cov.coverage) * 100 : 0;
    const docs = Array.isArray(m.docs) ? m.docs : [];
    const exs = Array.isArray(m.examples) ? m.examples : [];
    const present = docs.filter((d) => d && d.present !== false).length;
    const pick = props && props.onPick ? props.onPick : null;
    return (React.createElement("div", { style: {
            border: '1px solid rgba(148,163,184,.22)', borderRadius: 14, padding: 14,
            background: 'var(--surface-card,#fff)', position: 'relative', overflow: 'hidden',
            cursor: pick ? 'pointer' : 'default', transition: 'transform .15s, box-shadow .15s',
        }, onClick: pick ? () => pick(m) : undefined },
        React.createElement("div", { style: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: color } }),
        React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } },
            React.createElement("span", { style: { fontSize: 19, lineHeight: 1 } }, m.icon || '📄'),
            React.createElement("span", { style: { fontWeight: 800, fontSize: 13.5 } }, m.label || m.id || '模块'),
            React.createElement("span", { style: { marginLeft: 'auto', fontSize: 11, fontWeight: 800, color: color } }, pct.toFixed(0) + '%')),
        React.createElement(Bar, { pct: pct, color: color }),
        React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 9 } },
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(99,102,241,.10)', color: '#4f46e5' } }, '权重 ' + (hs13Num(m.weight) || 1)),
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '⏱ ' + (hs13Num(m.targetMinutes) || 0) + ' 分'),
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '🎯 ' + (hs13Num(m.targetQuestions) || 0) + ' 题')),
        React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 7 } }, '语料 ' + present + '/' + docs.length + ' 篇' + (exs.length ? ' · 练习 ' + exs.length + ' 套' : '')),
        cov ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 } }, '表格 ' + (hs13Num(cov.tables) || 0) + ' · 公式 ' + (hs13Num(cov.formulas) || 0) + ' · ' + hs13FmtChars(cov.chars)) : null,
        pick ? React.createElement("div", { style: { fontSize: 10.5, color: color, fontWeight: 700, marginTop: 7 } }, "\u67E5\u770B\u76EE\u5F55 \u2192") : null));
}
function Hs13Overview(props) {
    const api = props && props.api;
    const [cat, setCat] = React.useState(null);
    const [cov, setCov] = React.useState(null);
    const [err, setErr] = React.useState('');
    React.useEffect(() => {
        let dead = false;
        if (typeof api !== 'function') {
            setErr('学习服务通道未就绪');
            return () => { };
        }
        setErr('');
        (async () => {
            try {
                const [c1, c2] = await Promise.all([
                    api('/huasheng13/catalog').catch(() => null),
                    api('/huasheng13/coverage').catch(() => null),
                ]);
                if (dead)
                    return;
                setCat(c1 && typeof c1 === 'object' ? c1 : null);
                setCov(c2 && typeof c2 === 'object' ? c2 : null);
            }
            catch (e) {
                if (!dead)
                    setErr(String((e && e.message) || e));
            }
        })();
        return () => { dead = true; };
    }, [api]);
    const mods = cat && Array.isArray(cat.modules) ? cat.modules : [];
    const covById = {};
    const covMods = cov && Array.isArray(cov.modules) ? cov.modules : [];
    for (const m of covMods)
        if (m && m.id)
            covById[String(m.id)] = m;
    const meta = (cat && cat.meta) || {};
    const overall = cov ? hs13Clamp01(cov.overall) : 0;
    const docCount = hs13Num(meta.docCount) || mods.reduce((a, m) => a + (Array.isArray(m.docs) ? m.docs.length : 0) + (Array.isArray(m.examples) ? m.examples.length : 0), 0);
    const available = meta.available != null ? hs13Num(meta.available) : docCount;
    const gaps = cov && Array.isArray(cov.gaps) ? cov.gaps : [];
    const pick = typeof (props && props.onPick) === 'function' ? props.onPick : null;
    return (React.createElement("div", null,
        React.createElement("div", { style: {
                display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14,
                padding: '10px 14px', borderRadius: 12,
                background: 'linear-gradient(135deg,rgba(99,102,241,.08),rgba(20,184,166,.06))',
                border: '1px solid rgba(99,102,241,.22)',
            } },
            React.createElement("span", { style: { fontWeight: 800, fontSize: 13 } }, "\uD83D\uDCD6 \u82B1\u751F\u5341\u4E09\u4F53\u7CFB\u65B9\u6CD5\u8BBA"),
            meta.version ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#059669' } }, 'v' + meta.version) : null,
            React.createElement("span", { style: { ...KV_TAG } }, '语料 ' + available + '/' + docCount + ' 篇'),
            meta.builtAt ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '索引 ' + hs13FmtTime(meta.builtAt)) : null,
            meta.degraded ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.14)', color: '#b45309' } }, "\u26A0 \u7D22\u5F15\u964D\u7EA7\uFF08\u90E8\u5206\u8BED\u6599\u672A\u547D\u4E2D\uFF09") : null,
            meta.upstream ? React.createElement("a", { href: String(meta.upstream), target: "_blank", rel: "noreferrer noopener", style: { ...KV_BTN, marginLeft: 'auto', textDecoration: 'none', fontSize: 10.5 } }, "\u4E0A\u6E38\u8BED\u6599 \u2197") : null),
        err ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ ' + err + '（服务可用时自动恢复）') : null,
        cov && cov.degraded ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ 覆盖矩阵降级：' + String(cov.error || '索引未就绪')) : null,
        React.createElement(Card, { title: "\uD83D\uDCCA \u4F53\u7CFB\u8986\u76D6\u7387" },
            React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, alignItems: 'center' } },
                React.createElement(Hs13Donut, { pct: overall, size: 104, color: "var(--brand,#6366f1)" },
                    React.createElement("div", null,
                        React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } }, "\u516D\u6A21\u5757\u52A0\u6743\u8986\u76D6"),
                        React.createElement("div", { style: { fontSize: 11, color: 'var(--text-faint)', marginTop: 3 } }, '缺口 ' + gaps.length + ' 项' + (cov && cov.expectedDims ? ' · 维度 ' + hs13Num(cov.presentDims) + '/' + hs13Num(cov.expectedDims) : '')))),
                React.createElement(Stat, { v: mods.length || covMods.length || 0, l: "\u6A21\u5757", color: "#6366f1" }),
                React.createElement(Stat, { v: docCount, l: "\u8BED\u6599\u7BC7\u6570", color: "#0ea5e9" }),
                React.createElement(Stat, { v: covMods.reduce((a, m) => a + (hs13Num(m.formulas) || 0), 0), l: "\u516C\u5F0F\u6761\u76EE", color: "#f59e0b" }),
                React.createElement(Stat, { v: covMods.reduce((a, m) => a + (hs13Num(m.tables) || 0), 0), l: "\u8868\u683C\u6570", color: "#10b981" }))),
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 12, marginBottom: 14 } }, mods.length
            ? mods.map((m, i) => React.createElement(Hs13ModuleCard, { key: 'hs13mod' + i, m: m, cov: covById[String(m.id)] || null, onPick: pick ? (mm) => pick(mm) : null }))
            : React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } }, cat ? '目录暂无可展示的模块' : '正在读取方法论目录…')),
        React.createElement(Card, { title: "\uD83E\uDDE9 \u8986\u76D6\u7F3A\u53E3" }, gaps.length
            ? React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 5 } }, gaps.slice(0, 24).map((g, i) => React.createElement("div", { key: 'hs13gap' + i, style: { fontSize: 11.5, color: 'var(--text-secondary)', padding: '5px 9px', borderRadius: 8, background: 'rgba(245,158,11,.08)' } }, '· ' + String(g.label || g.module || '模块') + '：' + String(g.detail || ''))))
            : React.createElement("div", { style: { fontSize: 11.5, color: '#059669' } }, "\u2713 \u516D\u6A21\u5757\u8BED\u6599\u7EF4\u5EA6\u9F50\u5168\uFF0C\u65E0\u8986\u76D6\u7F3A\u53E3"))));
}
/** 单篇全文阅读器（自管 fetch；key=file 由父组件控制重挂载，切换即干净重取） */
function Hs13DocReader(props) {
    const api = props && props.api;
    const file = String((props && props.file) || '');
    const [doc, setDoc] = React.useState(null);
    const [err, setErr] = React.useState('');
    React.useEffect(() => {
        let dead = false;
        setDoc(null);
        setErr('');
        if (!file)
            return () => { };
        if (typeof api !== 'function') {
            setErr('学习服务通道未就绪');
            return () => { };
        }
        ;
        (async () => {
            try {
                const d = await api('/huasheng13/doc?file=' + encodeURIComponent(file));
                if (dead)
                    return;
                if (d && d.error && !d.markdown)
                    setErr(String(d.error));
                else
                    setDoc(d && typeof d === 'object' ? d : null);
            }
            catch (e) {
                if (!dead)
                    setErr(String((e && e.message) || e));
            }
        })();
        return () => { dead = true; };
    }, [api, file]);
    if (!file) {
        return React.createElement(Card, { title: "\uD83D\uDCC4 \u5168\u6587\u9605\u8BFB" },
            React.createElement("div", { style: { fontSize: 12, color: 'var(--text-faint)', padding: '20px 0', textAlign: 'center' } }, "\u2190 \u4ECE\u5DE6\u4FA7\u76EE\u5F55\u9009\u62E9\u4E00\u7BC7\u8BED\u6599"));
    }
    if (err) {
        return React.createElement(Card, { title: '📄 ' + file },
            React.createElement("div", { style: { fontSize: 12, color: '#b45309' } }, '⚠ ' + err),
            React.createElement("div", { style: { fontSize: 11, color: 'var(--text-faint)', marginTop: 6 } }, "\u8BF7\u5230\u300C\uD83D\uDCE6 \u9898\u5E93\u7BA1\u7406\u300D\u5B89\u88C5\u6216\u91CD\u88C5\u5FC5\u9009\u5305 huasheng13"));
    }
    if (!doc) {
        return React.createElement(KgLoad, { label: "\u8BFB\u53D6\u8BED\u6599\u2026", pad: 30 });
    }
    const markdown = String(doc.markdown || '');
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 } },
            React.createElement("span", { style: { fontWeight: 800, fontSize: 14 } }, String(doc.title || file)),
            doc.weight != null ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.12)', color: '#b45309' } }, '密度 ' + hs13Fmt2(doc.weight)) : null,
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, hs13FmtChars(doc.chars)),
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '表 ' + (hs13Num(doc.tables) || 0)),
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '式 ' + (hs13Num(doc.formulas) || 0)),
            doc.sectionCount ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '节 ' + hs13Num(doc.sectionCount)) : null,
            React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)', marginLeft: 'auto' } }, String(doc.file || file))),
        React.createElement("div", { style: {
                background: 'var(--surface-card,#fff)', border: '1px solid rgba(148,163,184,.2)',
                borderRadius: 12, padding: '6px 16px 16px', maxHeight: '62vh', overflowY: 'auto',
            } },
            React.createElement(Hs13Markdown, { src: markdown }))));
}
function Hs13Catalog(props) {
    const api = props && props.api;
    const [cat, setCat] = React.useState(null);
    const [err, setErr] = React.useState('');
    const [modId, setModId] = React.useState(String((props && props.initialModule) || ''));
    const [file, setFile] = React.useState(String((props && props.initialFile) || ''));
    React.useEffect(() => {
        let dead = false;
        if (typeof api !== 'function') {
            setErr('学习服务通道未就绪');
            return () => { };
        }
        ;
        (async () => {
            try {
                const c = await api('/huasheng13/catalog');
                if (!dead)
                    setCat(c && typeof c === 'object' ? c : null);
            }
            catch (e) {
                if (!dead)
                    setErr(String((e && e.message) || e));
            }
        })();
        return () => { dead = true; };
    }, [api]);
    const groups = hs13CatalogGroups(cat);
    const cur = groups.find((g) => g.id === modId) || groups[0] || null;
    const docs = cur ? cur.docs : [];
    const sel = file || (docs[0] ? docs[0].file : '');
    const pickDoc = (f) => setFile(f);
    /** 左栏：模块胶囊 + 当前模块文档列表 */
    const left = (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 } }, groups.length
            ? groups.map((g) => React.createElement("button", { key: 'hs13g' + g.id, style: {
                    ...KV_BTN, border: 0, padding: '5px 10px', fontSize: 11.5, fontWeight: 700, borderRadius: 8,
                    ...(cur && cur.id === g.id ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' } : {}),
                }, onClick: () => { setModId(g.id); setFile(''); } }, g.icon + ' ' + g.label))
            : React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, cat ? '目录暂缺' : '读取目录…')),
        React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 5 } }, docs.length
            ? docs.map((d) => {
                const on = d.file === sel;
                return (React.createElement("div", { key: 'hs13d' + d.file, style: {
                        padding: '8px 10px', borderRadius: 9, cursor: 'pointer',
                        border: '1px solid ' + (on ? hs13ColorOf(cur) : 'rgba(148,163,184,.22)'),
                        background: on ? 'rgba(99,102,241,.07)' : 'transparent',
                    }, onClick: () => pickDoc(d.file) },
                    React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 5 } },
                        React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, d.title),
                        d.kind === 'example' ? React.createElement("span", { style: { ...KV_TAG, fontSize: 9, padding: '1px 6px', background: 'rgba(16,185,129,.12)', color: '#059669' } }, "\u7EC3\u4E60") : null),
                    d.desc ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 3, lineHeight: 1.55 } }, d.desc) : null,
                    React.createElement("div", { style: { fontSize: 10, color: '#cbd5e1', marginTop: 3 } }, [hs13FmtChars(d.chars), d.tables != null ? '表 ' + hs13Num(d.tables) : '', d.formulas != null ? '式 ' + hs13Num(d.formulas) : ''].filter(Boolean).join(' · '))));
            })
            : React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, "\u8BE5\u5206\u7EC4\u6682\u65E0\u6587\u6863"))));
    /** 右栏：全文（key 含 file → 切文档即重挂载重新取数，父 hook 链恒定） */
    const right = React.createElement("div", null,
        React.createElement(Hs13DocReader, { key: 'hs13doc-' + sel, api: api, file: sel }));
    return (React.createElement("div", null,
        err ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ ' + err + '（服务可用时自动恢复）') : null,
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 14, alignItems: 'start' } },
            left,
            right)));
}
function Hs13Search(props) {
    const api = props && props.api;
    const [q, setQ] = React.useState('');
    const [res, setRes] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [err, setErr] = React.useState('');
    const [openFile, setOpenFile] = React.useState('');
    const run = async (text) => {
        const query = String(text == null ? '' : text).trim();
        setOpenFile('');
        setErr('');
        if (!query) {
            setRes(null);
            return;
        }
        if (typeof api !== 'function') {
            setErr('学习服务通道未就绪');
            return;
        }
        setBusy(true);
        try {
            const d = await api('/huasheng13/search?q=' + encodeURIComponent(query) + '&limit=10');
            setRes(d && typeof d === 'object' ? d : null);
        }
        catch (e) {
            setErr(String((e && e.message) || e));
        }
        finally {
            setBusy(false);
        }
    };
    const results = res && Array.isArray(res.results) ? res.results : [];
    const conf = res && res.confidence ? String(res.confidence) : '';
    const confMeta = conf === 'high'
        ? { text: '精确命中', bg: 'rgba(16,185,129,.12)', fg: '#059669' }
        : conf === 'medium'
            ? { text: '全词共现', bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' }
            : conf === 'low' ? { text: '部分命中', bg: 'rgba(245,158,11,.14)', fg: '#b45309' } : null;
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 } },
            React.createElement("input", { value: q, placeholder: "\u8F93\u5165\u8003\u70B9/\u65B9\u6CD5\u540D\uFF0C\u5982 \u622A\u4F4D\u76F4\u9664\u3001\u5047\u8BBE\u5206\u914D\u3001ABRX", onChange: (e) => setQ(e.target.value), onKeyDown: (e) => {
                    if (e && (e.key === 'Enter' || e.keyCode === 13))
                        run(q);
                }, style: {
                    flex: '1 1 220px', minWidth: 0, padding: '8px 12px', borderRadius: 10,
                    border: '1.5px solid rgba(148,163,184,.35)', fontSize: 13, fontFamily: 'inherit',
                    background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)', outline: 'none',
                } }),
            React.createElement("button", { style: { ...KV_BTN, padding: '8px 16px', fontWeight: 700 }, onClick: () => run(q) }, busy ? '检索中…' : '检索')),
        React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 } },
            React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)', alignSelf: 'center' } }, "\u5FEB\u6377\uFF1A"),
            HS13_QUICK_SEARCH.map((w) => React.createElement("button", { key: 'hs13q' + w, style: { ...KV_BTN, borderRadius: 20, padding: '2px 11px', fontSize: 11 }, onClick: () => { setQ(w); run(w); } }, w))),
        err ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ ' + err) : null,
        res && res.degraded ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ 检索降级：' + String(res.error || '索引未就绪')) : null,
        res && !res.degraded ? React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10, fontSize: 11 } },
            React.createElement("span", { style: { color: 'var(--text-muted)' } }, '「' + String(res.query || q) + '」命中 ' + results.length + ' 篇 · ' + hs13Fmt2(res.took) + ' ms'),
            confMeta ? React.createElement("span", { style: { ...KV_TAG, background: confMeta.bg, color: confMeta.fg, fontSize: 10 } }, confMeta.text) : null,
            res.phraseHit ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, "\u6574\u4E32\u547D\u4E2D") : null,
            res.filtered ? React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)' } }, '（长尾已裁 ' + hs13Num(res.filtered) + ' 条）') : null,
            res.coverage != null ? React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)' } }, '词覆盖 ' + hs13FmtPct(res.coverage)) : null) : null,
        res && !results.length && !busy
            ? React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)', padding: '16px 0' } }, String(res.note || '未找到匹配语料'))
            : null,
        !res && !busy ? React.createElement("div", { style: { fontSize: 12, color: 'var(--text-faint)', padding: '10px 0' } }, "BM25 \u5168\u6587\u68C0\u7D22\u5185\u7F6E 25 \u7BC7\u8BED\u6599\uFF1A\u4E2D\u6587\u6309\u5B57\u7B26 bigram + \u5355\u5B57\u53CC\u7C92\u5EA6\u5207\u5206\uFF0Ctitle\u00D73 / heading\u00D72 / \u6B63\u6587\u00D71 \u52A0\u6743\u3002") : null,
        results.length
            ? React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, results.map((r, i) => {
                const on = r.file === openFile;
                return (React.createElement("div", { key: 'hs13r' + (r.file || i), style: {
                        border: '1px solid ' + (on ? 'rgba(99,102,241,.5)' : 'rgba(148,163,184,.22)'),
                        borderRadius: 12, padding: 12, background: 'var(--surface-card,#fff)', cursor: 'pointer',
                    }, onClick: () => setOpenFile(on ? '' : String(r.file || '')) },
                    React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' } },
                        React.createElement("span", { style: { fontWeight: 800, fontSize: 12.5, flex: 1, minWidth: 120 } }, String(r.title || r.file || '未命名')),
                        React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(99,102,241,.10)', color: '#4f46e5' } }, 'score ' + hs13Fmt2(r.score)),
                        r.moduleId ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, String(r.moduleId)) : null,
                        React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)' } }, String(r.file || ''))),
                    (Array.isArray(r.snippets) ? r.snippets : []).slice(0, 2).map((s, si) => React.createElement("div", { key: 'hs13sn' + si },
                        s && s.heading ? React.createElement("div", { style: { fontSize: 10.5, color: '#6366f1', fontWeight: 700, marginTop: 6 } }, '§ ' + String(s.heading)) : null,
                        React.createElement(Hs13Snippet, { text: (s && s.text) || '', terms: r.terms }))),
                    !(Array.isArray(r.snippets) && r.snippets.length) && r.highlight
                        ? React.createElement(Hs13Snippet, { text: String(r.highlight), terms: r.terms }) : null,
                    React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 7 } },
                        on ? '▾ 收起全文' : '▸ 展开全文',
                        Array.isArray(r.terms) && r.terms.length ? ' · 命中词：' + r.terms.slice(0, 8).join(' / ') : '')));
            }))
            : null,
        openFile ? React.createElement("div", { style: { marginTop: 14 } },
            React.createElement(Hs13DocReader, { key: 'hs13sdoc-' + openFile, api: api, file: openFile })) : null));
}
function Hs13Practice(props) {
    const api = props && props.api;
    const [files, setFiles] = React.useState([]);
    const [file, setFile] = React.useState(String((props && props.initialFile) || 'ziliao-lianxi'));
    const [data, setData] = React.useState(null);
    const [err, setErr] = React.useState('');
    const [idx, setIdx] = React.useState(0);
    const [marks, setMarks] = React.useState({});
    const [nonce, setNonce] = React.useState(0);
    // 练习文件清单：六模块 examples + 顶层 examples（字段缺失则清单为空，不影响主流程）
    React.useEffect(() => {
        let dead = false;
        if (typeof api !== 'function')
            return () => { };
        (async () => {
            try {
                const c = await api('/huasheng13/catalog').catch(() => null);
                if (dead)
                    return;
                const list = [];
                const mods = c && Array.isArray(c.modules) ? c.modules : [];
                for (const m of mods) {
                    for (const e of (Array.isArray(m.examples) ? m.examples : [])) {
                        if (e && e.file)
                            list.push({ file: String(e.file), title: String(e.title || e.file), label: (m.label || '') + ' · ' + String(e.title || e.file), color: hs13ColorOf(m) });
                    }
                }
                for (const e of (c && Array.isArray(c.examples) ? c.examples : [])) {
                    if (e && e.file)
                        list.push({ file: String(e.file), title: String(e.title || e.file), label: '真题 · ' + String(e.title || e.file), color: '#10b981' });
                }
                setFiles(list);
                if (list.length) {
                    setFile((prev) => (list.some((x) => x.file === prev) ? prev : list[0].file));
                }
            }
            catch {
                if (!dead)
                    setFiles([]);
            }
        })();
        return () => { dead = true; };
    }, [api]);
    // 抽题：file / nonce（重抽）变化即重取；n=20 一次取足，前端分页
    React.useEffect(() => {
        let dead = false;
        setData(null);
        setErr('');
        setIdx(0);
        if (!file)
            return () => { };
        if (typeof api !== 'function') {
            setErr('学习服务通道未就绪');
            return () => { };
        }
        ;
        (async () => {
            try {
                const d = await api('/huasheng13/practice?file=' + encodeURIComponent(file) + '&n=20');
                if (dead)
                    return;
                setData(d && typeof d === 'object' ? d : null);
            }
            catch (e) {
                if (!dead)
                    setErr(String((e && e.message) || e));
            }
        })();
        return () => { dead = true; };
    }, [api, file, nonce]);
    const items = data && Array.isArray(data.items) ? data.items : [];
    const cur = items.length ? items[Math.min(idx, items.length - 1)] : null;
    const mk = cur ? String(cur.index) : '';
    const st = (mk && marks[mk]) || {};
    const answerKey = cur ? hs13AnswerKey(cur.answer) : '';
    // ★ answerIsLetter 分支判据：只有「标注可判 + 有字母答案 + 选项非空」才走自动判分
    const canAuto = hs13CanAutoGrade(cur);
    const optCount = cur && Array.isArray(cur.options) ? cur.options.length : 0;
    const revealed = !!st.revealed;
    const selfMark = st.self === 'right' || st.self === 'wrong' ? st.self : '';
    const showVerdict = canAuto ? revealed : !!selfMark;
    const isRight = canAuto ? (revealed && !!st.chosen && st.chosen === answerKey) : selfMark === 'right';
    const patchMark = (k, patch) => setMarks((prev) => {
        if (!k)
            return prev;
        const next = Object.assign({}, prev);
        next[k] = Object.assign({}, prev[k] || {}, patch);
        return next;
    });
    // 本地统计（判分完全离线：不改服务端状态，不做 SRS 回写）
    let answered = 0;
    let correct = 0;
    for (const k of Object.keys(marks)) {
        const it = items.find((x) => String(x.index) === k);
        if (!it)
            continue;
        const m = marks[k] || {};
        if (hs13CanAutoGrade(it)) {
            if (m.revealed && m.chosen) {
                answered++;
                if (String(m.chosen) === hs13AnswerKey(it.answer))
                    correct++;
            }
        }
        else if (m.self === 'right' || m.self === 'wrong') {
            answered++;
            if (m.self === 'right')
                correct++;
        }
    }
    const pickFileChip = (f) => { setFile(f); setMarks({}); };
    /* ── 选项区：自动判分分支用可点击 OptionRow；否则只读参考列表 ── */
    const optionRows = optCount
        ? cur.options.map((o) => {
            const key = String(o && o.key != null ? o.key : '');
            const text = String(o && o.text != null ? o.text : '');
            // 自动判分分支的状态着色；只读分支统一 idle（不可点）
            let state = 'idle';
            if (canAuto) {
                if (revealed && key === answerKey)
                    state = 'right';
                else if (revealed && key === st.chosen)
                    state = 'wrong';
                else if (!revealed && key === st.chosen)
                    state = 'chosen';
            }
            return React.createElement(OptionRow, { key: 'hs13opt-' + key, label: key || '?', text: text, state: state, disabled: !canAuto || revealed, onClick: () => patchMark(mk, { chosen: key }) });
        })
        : null;
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' } },
            React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, "\u7EC3\u4E60\u96C6\uFF1A"),
            files.length
                ? files.map((f) => React.createElement("button", { key: 'hs13pf' + f.file, style: {
                        ...KV_BTN, borderRadius: 20, padding: '2px 11px', fontSize: 11,
                        ...(f.file === file ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 } : {}),
                    }, onClick: () => pickFileChip(f.file) }, f.label || f.title))
                : React.createElement("span", { style: { fontSize: 11, color: 'var(--text-faint)' } }, "\u7EC3\u4E60\u6E05\u5355\u8BFB\u53D6\u4E2D\u2026"),
            React.createElement("button", { style: { ...KV_BTN, marginLeft: 'auto', fontSize: 11 }, onClick: () => { setMarks({}); setNonce((n) => n + 1); } }, "\u21BB \u91CD\u65B0\u62BD\u9898")),
        err ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ ' + err) : null,
        data && data.degraded ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ ' + String(data.error || '语料缺失，练习不可用')) : null,
        data && data.note ? React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 } }, 'ℹ ' + String(data.note)) : null,
        !items.length && !err && data
            ? React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)', padding: '14px 0' } }, "\u8BE5\u8BED\u6599\u6CA1\u6709\u53EF\u62BD\u53D6\u7684\u7EC3\u4E60\u9898\uFF0C\u8BD5\u8BD5\u5176\u4ED6\u7EC3\u4E60\u96C6\u3002")
            : null,
        !data && !err ? React.createElement(KgLoad, { label: "\u62BD\u53D6\u7EC3\u4E60\u9898\u2026", pad: 26 }) : null,
        cur ? React.createElement(Card, { title: '✏️ ' + String(cur.title || '练习 ' + (idx + 1)) },
            React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 9 } },
                React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '第 ' + (idx + 1) + ' / ' + items.length + ' 题'),
                cur.category ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(14,165,233,.12)', color: '#0369a1' } }, String(cur.category)) : null,
                canAuto
                    ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(16,185,129,.12)', color: '#059669' } }, "\u53EF\u81EA\u52A8\u5224\u5206")
                    : React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(245,158,11,.14)', color: '#b45309' } }, "\u81EA\u8BC4\u9898\uFF08\u65E0\u5B57\u6BCD\u7B54\u6848\uFF09"),
                React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)', marginLeft: 'auto' } }, '已答 ' + answered + ' · 正确 ' + correct)),
            React.createElement("div", { style: { fontSize: 13, lineHeight: 1.85 } },
                React.createElement(Hs13Markdown, { src: String(cur.stem || '') })),
            optCount
                ? React.createElement("div", { style: { marginTop: 10 } },
                    optionRows,
                    !canAuto ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 6 } }, "\uFF08\u672C\u9898\u9009\u9879\u4EC5\u4F9B\u53C2\u8003\uFF1A\u670D\u52A1\u7AEF\u672A\u63D0\u4F9B\u53EF\u5224\u5206\u7684\u5B57\u6BCD\u7B54\u6848\uFF0C\u8BF7\u76F4\u63A5\u300C\u67E5\u770B\u89E3\u6790\u300D\u540E\u81EA\u8BC4\uFF09") : null)
                : React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 8 } }, "\uFF08\u672C\u9898\u4E3A\u4E3B\u89C2/\u65E0\u9009\u9879\u9898\uFF0C\u76F4\u63A5\u5C55\u5F00\u89E3\u6790\u540E\u81EA\u8BC4\uFF09"),
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, alignItems: 'center' } },
                canAuto
                    // ① 自动判分：提交判分（选了才可点）→ 已判分后显示下一题
                    ? (revealed
                        ? React.createElement("span", { style: { fontSize: 12, fontWeight: 800, color: isRight ? '#059669' : '#dc2626' } }, isRight ? '✓ 回答正确' : '✗ 回答错误（正确答案 ' + (answerKey || '—') + '）')
                        : React.createElement("button", { style: { ...KV_BTN, padding: '7px 16px', fontWeight: 700, ...(st.chosen ? { borderColor: '#6366f1', color: '#4f46e5' } : {}) }, onClick: () => {
                                if (st.chosen)
                                    patchMark(mk, { revealed: true });
                            } }, st.chosen ? '提交判分' : '请先选择一项'))
                    // ② 自评路径：查看解析 / 我答对了 / 我没答对（绝不渲染空壳选择题）
                    : React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                        React.createElement("button", { style: { ...KV_BTN, padding: '7px 14px', fontWeight: 700 }, onClick: () => patchMark(mk, { revealed: !revealed }) }, revealed ? '▾ 收起解析' : '▸ 查看解析'),
                        React.createElement("button", { style: { ...KV_BTN, padding: '7px 14px', fontWeight: 700, ...(selfMark === 'right' ? { borderColor: '#10b981', color: '#059669', background: 'rgba(16,185,129,.09)' } : {}) }, onClick: () => patchMark(mk, { self: 'right', revealed: true }) }, "\u2713 \u6211\u7B54\u5BF9\u4E86"),
                        React.createElement("button", { style: { ...KV_BTN, padding: '7px 14px', fontWeight: 700, ...(selfMark === 'wrong' ? { borderColor: '#ef4444', color: '#dc2626', background: 'rgba(239,68,68,.08)' } : {}) }, onClick: () => patchMark(mk, { self: 'wrong', revealed: true }) }, "\u2717 \u6211\u6CA1\u7B54\u5BF9"),
                        selfMark ? React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700, color: selfMark === 'right' ? '#059669' : '#dc2626' } }, selfMark === 'right' ? '已记为答对' : '已记为答错') : null),
                React.createElement("span", { style: { marginLeft: 'auto', display: 'flex', gap: 6 } },
                    React.createElement("button", { style: { ...KV_BTN, fontSize: 11 }, onClick: () => setIdx((n) => Math.max(0, n - 1)) }, "\u2190 \u4E0A\u4E00\u9898"),
                    React.createElement("button", { style: { ...KV_BTN, fontSize: 11 }, onClick: () => setIdx((n) => Math.min(items.length - 1, n + 1)) }, "\u4E0B\u4E00\u9898 \u2192"))),
            showVerdict ? React.createElement("div", { style: { marginTop: 12, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,.35)' } },
                React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 } },
                    React.createElement("span", { style: { fontSize: 11.5, fontWeight: 800, color: '#4f46e5' } }, "\uD83D\uDCD6 \u89E3\u6790"),
                    String(cur.answer || '')
                        ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(99,102,241,.10)', color: '#4338ca' } }, '答案：' + String(cur.answer))
                        : React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, "\u65E0\u6807\u51C6\u7B54\u6848")),
                cur.analysis
                    ? React.createElement(Hs13Markdown, { src: String(cur.analysis) })
                    : React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, "\uFF08\u8BE5\u9898\u672A\u9644\u89E3\u6790\u6B63\u6587\uFF09"),
                cur.pitfalls ? React.createElement("div", { style: { marginTop: 8, padding: '8px 11px', borderRadius: 9, background: 'rgba(239,68,68,.06)', borderLeft: '3px solid rgba(239,68,68,.5)' } },
                    React.createElement("div", { style: { fontSize: 11, fontWeight: 800, color: '#dc2626', marginBottom: 3 } }, "\u26A0\uFE0F \u6613\u9519\u70B9"),
                    React.createElement("div", { style: { fontSize: 11.5, lineHeight: 1.75, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' } }, String(cur.pitfalls))) : null) : null) : null));
}
function Hs13Trace(props) {
    const api = props && props.api;
    const [tr, setTr] = React.useState(null);
    const [err, setErr] = React.useState('');
    const [nonce, setNonce] = React.useState(0);
    React.useEffect(() => {
        let dead = false;
        if (typeof api !== 'function') {
            setErr('学习服务通道未就绪');
            return () => { };
        }
        ;
        (async () => {
            try {
                const d = await api('/huasheng13/trace');
                if (dead)
                    return;
                setTr(d && typeof d === 'object' ? d : null);
                setErr('');
            }
            catch (e) {
                if (!dead)
                    setErr(String((e && e.message) || e));
            }
        })();
        return () => { dead = true; };
    }, [api, nonce]);
    const eps = (tr && tr.endpoints && typeof tr.endpoints === 'object') ? tr.endpoints : {};
    const epRows = Object.keys(eps).map((p) => ({
        path: p,
        label: HS13_EP_LABEL[p] || p,
        hits: hs13Num(eps[p] && eps[p].hits),
        p50: hs13Num(eps[p] && eps[p].p50),
        p95: hs13Num(eps[p] && eps[p].p95),
        lastAt: hs13Num(eps[p] && eps[p].lastAt),
        samples: hs13Num(eps[p] && eps[p].samples),
    }));
    const maxHits = epRows.reduce((a, r) => Math.max(a, r.hits), 0);
    const totalHits = epRows.reduce((a, r) => a + r.hits, 0);
    const worstP95 = epRows.reduce((a, r) => Math.max(a, r.p95), 0);
    const s = (tr && tr.searches) || {};
    const reads = (tr && tr.docs && tr.docs.reads) || {};
    const recent = tr && Array.isArray(tr.recent) ? tr.recent : [];
    const decl = (tr && tr.declaration) || {};
    const corpus = (tr && tr.corpus) || {};
    const ring = (tr && tr.ring) || {};
    const frozenRows = epRows.slice().sort((a, b) => b.hits - a.hits);
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 } },
            React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, "\u672C\u57DF\u8C03\u7528\u8BA1\u6570\uFF08\u6309\u5DE5\u4F5C\u533A\u5206\u69FD\u9694\u79BB\uFF0C?ws= \u4E92\u4E0D\u6C61\u67D3\uFF09"),
            React.createElement("button", { style: { ...KV_BTN, padding: '4px 12px', fontWeight: 700 }, onClick: () => setNonce((n) => n + 1) }, "\u21BB \u5237\u65B0"),
            tr && tr.at ? React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)' } }, '采样 ' + hs13FmtTime(tr.at)) : null),
        err ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 10 } }, '⚠ ' + err) : null,
        !tr && !err ? React.createElement(KgLoad, { label: "\u8BFB\u53D6\u94FE\u8DEF\u8FFD\u8E2A\u2026", pad: 26 }) : null,
        tr ? React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 10, marginBottom: 14 } },
            React.createElement(Stat, { v: totalHits, l: "\u7AEF\u70B9\u603B\u547D\u4E2D", color: "#6366f1" }),
            React.createElement(Stat, { v: hs13FmtPct(s.hitRate), l: "\u68C0\u7D22\u547D\u4E2D\u7387", color: hs13Num(s.hitRate) >= 0.5 ? '#10b981' : '#f59e0b' }),
            React.createElement(Stat, { v: hs13Num(s.total), l: "\u68C0\u7D22\u6B21\u6570", color: "#0ea5e9" }),
            React.createElement(Stat, { v: hs13Fmt2(worstP95), l: "\u6700\u5DEE p95 (ms)", color: worstP95 > 200 ? '#ef4444' : '#10b981' }),
            React.createElement(Stat, { v: hs13Num(tr.docs && tr.docs.distinct), l: "\u88AB\u8BFB\u8BED\u6599", color: "#8b5cf6" })) : null,
        tr ? React.createElement(Card, { title: "\uD83D\uDCE1 \u7AEF\u70B9\u547D\u4E2D\u4E0E\u5EF6\u8FDF" },
            React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 7 } }, epRows.map((r) => React.createElement("div", { key: 'hs13ep' + r.path },
                React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5 } },
                    React.createElement("span", { style: { fontWeight: 700, minWidth: 86 } }, r.label),
                    React.createElement("span", { style: { ...KV_TAG, fontSize: 9.5 } }, 'p50 ' + hs13Fmt2(r.p50)),
                    React.createElement("span", { style: { ...KV_TAG, fontSize: 9.5, background: r.p95 > 200 ? 'rgba(239,68,68,.12)' : 'rgba(148,163,184,.15)', color: r.p95 > 200 ? '#dc2626' : 'var(--text-muted)' } }, 'p95 ' + hs13Fmt2(r.p95)),
                    React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint)' } }, '末次 ' + hs13FmtTime(r.lastAt)),
                    React.createElement("span", { style: { marginLeft: 'auto', fontWeight: 800, color: r.hits ? '#4f46e5' : '#cbd5e1' } }, String(r.hits))),
                React.createElement("div", { style: { marginTop: 4 } },
                    React.createElement(Bar, { pct: maxHits ? (r.hits / maxHits) * 100 : 0, color: r.hits ? '#6366f1' : 'rgba(148,163,184,.35)' })),
                React.createElement("div", { style: { fontSize: 9.5, color: '#cbd5e1', marginTop: 2 } }, r.path))))) : null,
        tr ? React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 14, alignItems: 'start' } },
            React.createElement(Card, { title: "\uD83D\uDD0D \u68C0\u7D22\u7EDF\u8BA1" },
                React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5 } },
                    hs13Kv('总检索', hs13Num(s.total)),
                    hs13Kv('命中 / 未命中', hs13Num(s.hit) + ' / ' + hs13Num(s.miss)),
                    hs13Kv('空查询', hs13Num(s.empty) + '（不计入命中率分母）'),
                    hs13Kv('命中率', hs13FmtPct(s.hitRate))),
                React.createElement("div", { style: { marginTop: 10 } },
                    React.createElement(Bar, { pct: hs13Clamp01(s.hitRate) * 100, color: "#10b981" }))),
            React.createElement(Card, { title: "\uD83D\uDCDA \u8BED\u6599\u8BFB\u53D6\u5206\u5E03" },
                Object.keys(reads).length
                    ? React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 } }, Object.keys(reads).slice(0, 12).map((f) => React.createElement("div", { key: 'hs13rd' + f, style: { display: 'flex', gap: 8 } },
                        React.createElement("span", { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' } }, f),
                        React.createElement("span", { style: { fontWeight: 700, color: '#4f46e5' } }, String(hs13Num(reads[f]))))))
                    : React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, "\u672C\u6B21\u5C1A\u65E0\u5355\u7BC7\u5168\u6587\u8BFB\u53D6\u8BB0\u5F55\uFF08\u8FDB\u300C\u76EE\u5F55\u6D4F\u89C8\u300D\u70B9\u4E00\u7BC7\u5373\u53EF\u4EA7\u751F\uFF09"),
                React.createElement("div", { style: { marginTop: 10, fontSize: 10.5, color: 'var(--text-faint)', lineHeight: 1.7 } }, '索引源 ' + String(corpus.source || 'none') + ' · 构建 ' + hs13Fmt2(corpus.buildMs) + ' ms'
                    + (corpus.snapshotPresent ? ' · 快照已落盘' : ' · 无快照')
                    + (corpus.degraded ? ' · ⚠ 降级' : '')),
                corpus.updateHint ? React.createElement("div", { style: { marginTop: 6, fontSize: 10.5, lineHeight: 1.7, color: corpus.updateHint.stale ? '#b45309' : 'var(--text-faint)' } },
                    '语料版本：最后变更 ' + String(corpus.updateHint.lastChangedAt || '—') + '（' + (corpus.updateHint.lastChangedDaysAgo || 0) + ' 天前）',
                    corpus.updateHint.stale ? ' · ⚠ 超过 30 天未更新' : '',
                    React.createElement("span", { style: { marginLeft: 6, cursor: 'pointer', color: '#4f46e5', fontWeight: 700 }, onClick: () => { try {
                            if (typeof props.onGo === 'function')
                                props.onGo('repos', {});
                        }
                        catch { } }, title: "\u6253\u5F00\u9898\u5E93\u7BA1\u7406\u68C0\u67E5\u8BED\u6599\u66F4\u65B0\uFF08pull \u5373\u53EF\uFF0CfixtureHash \u81EA\u52A8\u5931\u6548\u5FEB\u7167\uFF09" }, '→ 去题库管理更新')) : null)) : null,
        tr && decl.endpoints ? React.createElement(Card, { title: "\uD83E\uDDFE \u58F0\u660E\u5BF9\u8D26\uFF08\u8DEF\u7531 \u2194 CAPABILITIES.endpoints\uFF09" },
            React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } },
                React.createElement("span", { style: {
                        ...KV_TAG, fontSize: 10,
                        background: decl.allDeclared ? 'rgba(16,185,129,.12)' : 'rgba(239,68,68,.12)',
                        color: decl.allDeclared ? '#059669' : '#dc2626',
                    } }, decl.allDeclared ? '✓ 六端点全部已声明' : '✗ 存在未声明端点'),
                React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '声明总数 ' + hs13Num(decl.declaredTotal))),
            React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 10.5, color: 'var(--text-muted)' } }, (Array.isArray(decl.endpoints) ? decl.endpoints : []).map((d, i) => React.createElement("div", { key: 'hs13dc' + i }, (d && d.declared ? '✓ ' : '✗ ') + String((d && d.path) || ''))))) : null,
        tr ? React.createElement(Card, { title: '🧵 最近调用流（环形缓冲尾部 ' + recent.length + ' 条）' },
            recent.length
                ? React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 260, overflowY: 'auto' } }, recent.slice().reverse().map((ev, i) => React.createElement("div", { key: 'hs13ev' + i, style: { display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 10.5, padding: '3px 7px', borderRadius: 7, background: i % 2 ? 'transparent' : 'rgba(148,163,184,.06)' } },
                    React.createElement("span", { style: { color: 'var(--text-faint)', fontFamily: 'ui-monospace,Consolas,monospace', flexShrink: 0 } }, hs13FmtTime(ev && ev.at)),
                    React.createElement("span", { style: { ...KV_TAG, fontSize: 9, padding: '0 6px', background: 'rgba(99,102,241,.10)', color: '#4f46e5', flexShrink: 0 } }, String((ev && ev.kind) || '—')),
                    React.createElement("span", { style: { flex: 1, minWidth: 0, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: String((ev && ev.detail) || '') }, String((ev && ev.detail) || '')),
                    hs13Num(ev && ev.ms) ? React.createElement("span", { style: { color: 'var(--text-faint)', flexShrink: 0 } }, hs13Fmt2(ev.ms) + 'ms') : null)))
                : React.createElement("div", { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, "\u6682\u65E0\u8C03\u7528\u8BB0\u5F55\uFF08\u5728\u4E0A\u65B9\u56DB\u4E2A\u5206\u533A\u5404\u70B9\u4E00\u6B21\u5373\u53EF\u4EA7\u751F\u94FE\u8DEF\u4E8B\u4EF6\uFF09"),
            React.createElement("div", { style: { fontSize: 10, color: '#cbd5e1', marginTop: 8 } }, '环形缓冲：事件 ' + hs13Num(ring.recentLen) + '/' + hs13Num(ring.recentCap)
                + ' · 延迟样本上限 ' + hs13Num(ring.latCap)
                + ' · 工作区槽位 ' + hs13Num(ring.slots) + '/' + hs13Num(ring.slotsCap))) : null,
        tr && frozenRows.length && maxHits > 0 ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 4 } }, '最热端点：' + frozenRows[0].label + '（' + frozenRows[0].hits + ' 次，点击上方「刷新」可更新计数）') : null));
}
/** trace 用的键值行（纯函数式小工具，无 hook） */
function hs13Kv(k, v) {
    return (React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'baseline' } },
        React.createElement("span", { style: { color: 'var(--text-muted)', minWidth: 96 } }, String(k)),
        React.createElement("span", { style: { fontWeight: 700, color: 'var(--text-primary,#0f172a)' } }, String(v))));
}
export function NativeHuasheng13View(props) {
    const api = props && props.api;
    const [sec, setSec] = React.useState(String((props && props.initialSection) || 'overview'));
    const [visited, setVisited] = React.useState({ overview: true });
    // 跨分区跳转参数：总览点模块 → 目录浏览定位到该模块；检索/练习共用同一注入口
    const [catalogSeed, setCatalogSeed] = React.useState({ moduleId: '', file: '' });
    const visit = (id) => {
        setSec(id);
        setVisited((v) => (v[id] ? v : Object.assign({}, v, { [id]: true })));
    };
    const jumpToCatalog = (m) => {
        const docs = m && Array.isArray(m.docs) ? m.docs : [];
        setCatalogSeed({ moduleId: String((m && m.id) || ''), file: docs.length ? String(docs[0].file || '') : '' });
        visit('catalog');
    };
    // 分区 tab 条（胶囊选中渐变；data-kg-hs13-tab 供测试/脚本锚定）
    const tabRow = (React.createElement("div", { style: { display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 14, padding: 4, background: 'rgba(148,163,184,.09)', borderRadius: 12 } }, HS13_SECTIONS.map((tb) => React.createElement("button", { key: tb.id, 'data-kg-hs13-tab': tb.id, style: {
            ...KV_BTN, border: 0, padding: '7px 15px', fontSize: 12.5, fontWeight: 700, borderRadius: 9,
            ...(sec === tb.id ? { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff' } : {}),
        }, onClick: () => visit(tb.id) }, tb.label))));
    // 非当前分区 display:none 隐藏（保持挂载 → 状态不丢，R9：hook 链恒定）
    const wrap = (id, node) => React.createElement("div", { key: 'hs13w-' + id, style: sec === id ? undefined : { display: 'none' } }, node);
    return (React.createElement("div", { 'data-kg-hs13-root': '1' },
        tabRow,
        visited.overview ? wrap('overview', React.createElement(Hs13Overview, { key: 'hs13-overview', api: api, onPick: jumpToCatalog })) : null,
        visited.catalog ? wrap('catalog', React.createElement(Hs13Catalog, { key: 'hs13-catalog-' + catalogSeed.moduleId + '-' + catalogSeed.file, api: api, initialModule: catalogSeed.moduleId, initialFile: catalogSeed.file })) : null,
        visited.search ? wrap('search', React.createElement(Hs13Search, { key: 'hs13-search', api: api })) : null,
        visited.practice ? wrap('practice', React.createElement(Hs13Practice, { key: 'hs13-practice', api: api })) : null,
        visited.trace ? wrap('trace', React.createElement(Hs13Trace, { key: 'hs13-trace', api: api })) : null));
}
