/**
import { QwLightbox } from './question/question-lightbox.js';
 * client/ui-kit.ts — 无状态小组件与共享样式常量（cycle-13 T-025 从 client.ts 拆出）
 *
 * 内容：entries 守卫 · Stat/Bar/Card/RichText/Sparkline 纯组件 · KV_* 与 G_* 样式常量 ·
 *       optionStyle/OptionRow/DIM_META/DimBlock/TagRow 判分辅助 · KaogongErrorBoundary。
 * React 约定：全组合唯一一份 require('react') 在此发生（combo factory 的 require
 * 参数经闭包对模块体可见），其余模块一律 import { h, React } from './ui-kit.js'——
 * bundler 合并后所有模块体共享 factory 单作用域，require 只允许发生这一次。
 */
const React = require('react');
export const h = React.createElement;
export { React };
/**
 * cycle-25：RichText 图片点击放大 context（question-kit 的 QwZoomHost Provider 写入 openZoom 函数）。
 * 宿主视图在题目区外包 QwZoomHost 时，RichText 内 <img> 点击即弹全屏 Lightbox；
 * 未包 Provider 时 _currentValue 为 null，img 保持纯静态（零破坏降级）。
 */
export const KgZoomCtx = React.createContext(null);
/** T-022：Object.entries 在动态对象上会退化为 unknown，统一走此辅助保持 any 语义 */
export const entries = (o) => Object.entries(o || {});
    /**
     * kg-UI-01（用户报刷题页「选项没展示出来 · 显示 0 [object Object]」）：
     * 题库出站的 options 有三种形态，必须统一归一为 {字母: 选项文本}：
     *   1) 对象形态 {A:'文本', …}（/api/questions?module=…、/api/wrong 错题快照）
     *   2) 数组形态 [{key:'A',label:'文本',html:'文本',is_answer:true}]（/api/pool/questions、/api/questions?sort=srs 回炉）
     *   3) JSON 字符串（历史快照）
     * 数组形态下 Object.entries 取到键 '0'/'1'…、值 [object Object] → 渲染成「0 [object Object]」。
     * QwOptions / 纯字母判定 / 有无选项判定统一走此辅助，两种形态都显示真实选项文本。
     */
export function kgOptionsOf(raw) {
    const out = {};
    if (raw == null)
        return out;
    if (typeof raw === 'string') {
        try {
            return kgOptionsOf(JSON.parse(raw));
        }
        catch {
            return {};
        }
    }
    if (Array.isArray(raw)) {
        raw.forEach((x, i) => {
            if (x == null)
                return;
            if (typeof x === 'string') {
                out[String.fromCharCode(65 + i)] = x;
                return;
            }
            const k = String((x.key != null && String(x.key) !== '') ? x.key : String.fromCharCode(65 + i));
            const txt = (x.text != null && String(x.text) !== '') ? x.text : (x.label != null ? x.label : (x.html != null ? x.html : ''));
            out[k] = String(txt == null ? '' : txt);
        });
        return out;
    }
    if (typeof raw === 'object') {
        Object.keys(raw).forEach((k) => {
            const v = raw[k];
            if (v != null && typeof v === 'object') {
                const t = (v.text != null && String(v.text) !== '') ? v.text : (v.label != null ? v.label : (v.html != null ? v.html : ''));
                out[k] = String(t == null ? '' : t);
            }
            else
                out[k] = String(v == null ? '' : v);
        });
    }
    return out;
}
/** kg-UI-02：题型中文化（'multi'→多选题 / 'single'→单选题；子类型中文名原样保留） */
export function kgTypeLabel(type) {
    const t = String(type == null ? '' : type).trim();
    if (!t)
        return '';
    const map = { single: '单选题', multi: '多选题', multiple: '多选题', judge: '判断题', true_false: '判断题', '单选': '单选题', '多选': '多选题', '判断': '判断题' };
    return map[t] || map[t.toLowerCase()] || t;
}
/** kg-UI-03：是否多选题（用于「可多选」提示与多选作答） */
export function kgIsMultiType(type) {
    const t = String(type == null ? '' : type).trim().toLowerCase();
    return t === 'multi' || t === 'multiple' || t === '多选' || t === '多选题';
}
/**
 * kg-UI-12：整题是否多选 —— 题型 multi / 答案多于 1 个字母 二者取或。
 * 修复前该判定在每个调用点各写一份（且 read 路径漏了字母数判断），
 * 多选提交/切换/判分的口径容易分叉；收敛成单一函数，客户端所有入口共用。
 */
export function kgIsMultiQuestion(q) {
    if (!q)
        return false;
    if (kgIsMultiType(q.type))
        return true;
    const right = (q.correctAnswer != null && String(q.correctAnswer) !== '') ? q.correctAnswer : q.answer;
    return String(right == null ? '' : right).replace(/[^A-Za-z]/g, '').length > 1;
}
/** kg-UI-04：多选字母集合切换（返回排序后的字母串，如 'ACD'；单选场景同样可用） */
export function kgToggleLetters(cur, L) {
    const s = new Set(String(cur == null ? '' : cur).toUpperCase().split(''));
    const k = String(L == null ? '' : L).toUpperCase();
    if (k) {
        if (s.has(k))
            s.delete(k);
        else
            s.add(k);
    }
    return Array.from(s).sort().join('');
}

/**
 * cycle-52 状态管理收敛：localStorage 唯一门面。
 *
 * 收敛前实测 6 处直读散落 2 文件（client.tsx 视图偏好 3 处 / papers-view.tsx 申论草稿 3 处），
 * 其中 client.tsx:95 初始化**无 try/catch**——隐私模式/禁用存储时会抛错击穿渲染。
 * 统一到此门面：所有读写静默降级（失败返回兜底值），调用方零分支。
 * 注意：仅收敛「UI 偏好/草稿」这类轻量本地态；用户学习数据仍走 progress（ws 命名空间隔离，
 * 见 CLAUDE.md cycle-15 决策），不要把 progress 也塞进 localStorage。
 */
export const kgStorage = {
    get(key, fallback = '') {
        try {
            return localStorage.getItem(key) || fallback;
        }
        catch {
            return fallback;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(key, value);
        }
        catch { /* 隐私模式/配额满：静默降级，不影响主流程 */ }
    },
    remove(key) {
        try {
            localStorage.removeItem(key);
        }
        catch { /* 同上 */ }
    },
};
export const MOUNT_PATH = '/dsh-kg';
export const PORTS = [8410, 8411, 8412, 8413, 8414];
export const APP_NAME = 'dsh-kg';
export function Stat({ v, l, color }) {
    return (React.createElement("div", { style: { background: 'var(--surface-card,#fff)', borderRadius: 14, padding: '16px 8px', textAlign: 'center', boxShadow: '0 1px 3px rgba(0,0,0,.07)', border: '1px solid rgba(148,163,184,.12)' } },
        React.createElement("div", { style: { fontSize: 24, fontWeight: 800, color: color || 'var(--text-primary,#0f172a)' } }, String(v)),
        React.createElement("div", { style: { fontSize: 11.5, color: '#64748b', marginTop: 3 } }, l)));
}
export function Bar({ pct, color }) {
    return (React.createElement("div", { style: { height: 7, background: 'rgba(148,163,184,.25)', borderRadius: 4, overflow: 'hidden' } },
        React.createElement("i", { style: { display: 'block', height: '100%', width: Math.max(0, Math.min(100, pct)) + '%', background: color || 'linear-gradient(135deg,#6366f1,#8b5cf6)', borderRadius: 4, transition: 'width .5s' } })));
}
export function Card({ title, children }) {
    return (React.createElement("div", { style: { background: 'var(--surface-card,#fff)', borderRadius: 14, padding: 18, marginBottom: 14, boxShadow: '0 1px 3px rgba(0,0,0,.07)', border: '1px solid rgba(148,163,184,.12)' } },
        title ? React.createElement("div", { style: { fontWeight: 700, fontSize: 13.5, marginBottom: 12 } }, title) : null,
        children));
}
// Normalize NBSP/full-width blank runs left from stripped <u> underline blanks so stems
// never show huge gaps or line-break before "%". Pure display-layer cleanup (DB untouched).
export function kgCleanRichTextSpaces(raw) {
    let s = String(raw == null ? '' : raw);
    s = s.replace(/（[ \u00a0\u3000]{2,}）|\([ \u00a0\u3000]{2,}\)/g, m => (m[0] === '（' ? '（　）' : '( )'));
    s = s.replace(/\u00a0\u00a0+/g, '______');
    s = s.replace(/\u3000\u3000+/g, '______');
    s = s.replace(/\u00a0/g, ' ');
    s = s.replace(/([^\n])[ ]{3,}/g, '$1  ');
    s = s.replace(/\n[ ]+/g, '\n');
    return s;
}
export function RichText({ text: rawText, fontSize, maxHeight }) {
    const [zoom, setZoom] = React.useState(null);
    const toImgUrl = (u) => /^kgimg:\/\//.test(u) ? MOUNT_PATH + '/api/kg-img?p=' + encodeURIComponent(u.replace(/^kgimg:\/\//, '')) : u;
    const src = String(rawText || '');
    const withImgs = kgCleanRichTextSpaces(src).replace(/【图:kgimg:\/\/([^\]】]+)】/g, (_f, rel) => `![](kgimg://${rel})`);
    const parts = [];
    const re = /!\[([^\]]*)\]\(([^)]+)\)/g;
    let last = 0, m, n = 0;
    while ((m = re.exec(withImgs)) !== null) {
        if (m.index > last)
            parts.push({ t: 'text', k: 't' + (n++), v: withImgs.slice(last, m.index) });
        parts.push({ t: 'img', k: 'i' + (n++), alt: m[1], src: m[2] });
        last = m.index + m[0].length;
    }
    if (last < withImgs.length)
        parts.push({ t: 'text', k: 't' + (n++), v: withImgs.slice(last) });
    // Keep inline formula images glued to adjacent text (e.g. "30" + "%" + "以上") via word-joiner U+2060
    for (let i = 1; i < parts.length - 1; i++) {
        if (parts[i].t === 'img' && /公式图\//.test(parts[i].src)) {
            if (parts[i - 1].t === 'text') parts[i - 1].v = parts[i - 1].v.replace(/ +$/, '') + '\u2060';
            if (parts[i + 1].t === 'text') parts[i + 1].v = '\u2060' + parts[i + 1].v.replace(/^ +/, '');
        }
    }
    const mh = maxHeight;
    return (React.createElement(React.Fragment, null,
        React.createElement("div", { style: { fontSize: fontSize || 12.5, lineHeight: 1.85, maxHeight: mh || 'none', overflowY: mh ? 'auto' : 'visible' } }, parts.map(pt => pt.t === 'img'
        ? React.createElement("img", { key: pt.k, src: toImgUrl(pt.src), alt: pt.alt || (/公式图\//.test(pt.src) ? '公式' : '题目配图'), loading: "lazy",
            onClick: (e) => { e.stopPropagation(); setZoom({ url: toImgUrl(pt.src), alt: pt.alt }); }, title: /公式图\//.test(pt.src) ? undefined : '点击放大查看',
            style: /公式图\//.test(pt.src)
                ? { maxHeight: '1.5em', height: 'auto', width: 'auto', maxWidth: '95%', display: 'inline-block', verticalAlign: 'baseline', margin: '0 1px', borderRadius: 2, cursor: 'default' }
                : { maxWidth: '100%', maxHeight: 320, display: 'block', margin: '10px 0', borderRadius: 8, border: '1px solid rgba(148,163,184,.25)', cursor: 'zoom-in' }, onError: (e) => { if (e && e.target) {
                e.target.style.display = 'none';
                if (e.target.parentNode && !e.target.parentNode.querySelector('.kg-img-fallback')) { const hint = document.createElement('span'); hint.className = 'kg-img-fallback'; hint.style.cssText = 'display:inline-block;margin:6px 0;padding:6px 10px;border-radius:8px;background:rgba(245,158,11,.1);border:1px dashed rgba(245,158,11,.45);color:#b45309;font-size:11.5px'; hint.textContent = '⚠ 配图加载失败，可到真题卷查看原卷'; e.target.parentNode.appendChild(hint); }
            } } })
        : React.createElement("span", { key: pt.k, style: { whiteSpace: 'pre-wrap' } }, pt.v))),
        zoom ? React.createElement(QwLightbox, { src: zoom.url, alt: zoom.alt, onClose: () => setZoom(null) }) : null));
}

/** 图谱区通用样式（纯对象，无 hook） */
export const G_BTN = { border: '1px solid rgba(148,163,184,.35)', background: 'transparent', color: 'var(--text-muted,#64748b)', borderRadius: 8, padding: '3px 9px', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' };
export const G_BTN_ON = { background: 'rgba(99,102,241,.12)', borderColor: 'rgba(99,102,241,.5)', color: '#4f46e5', fontWeight: 700 };
export const G_TAG = { background: 'rgba(148,163,184,.15)', color: '#475569', padding: '2px 8px', borderRadius: 20, fontSize: 10.5, fontWeight: 600, whiteSpace: 'nowrap' };
export const G_CHIP = { border: '1px solid rgba(148,163,184,.35)', background: 'transparent', color: '#64748b', borderRadius: 20, padding: '2px 9px', fontSize: 10.5, cursor: 'pointer', fontFamily: 'inherit', lineHeight: 1.6 };
/** 迷你折线（纯 SVG，无 canvas/无 hook；样本不足 2 个返回占位） */
export function Sparkline({ series, color, width = 84, height: hh = 20 }) {
    const arr = Array.isArray(series) ? series.filter(v => typeof v === 'number' && isFinite(v)) : [];
    if (arr.length < 2)
        return h('span', { style: { color: '#cbd5e1', fontSize: 10 } }, '—');
    const max = Math.max.apply(null, arr) || 1;
    const min = Math.min.apply(null, arr);
    const span = Math.max(1, max - min);
    const stepX = width / Math.max(1, arr.length - 1);
    const pts = arr.map((v, i) => (i * stepX).toFixed(1) + ',' + (hh - ((v - min) / span) * (hh - 3) - 1.5).toFixed(1)).join(' ');
    return h('svg', { width, height: hh, viewBox: '0 0 ' + width + ' ' + hh, style: { display: 'block' }, 'aria-hidden': 'true' }, h('polyline', { points: pts, fill: 'none', stroke: color || '#6366f1', strokeWidth: 1.6, strokeLinejoin: 'round' }));
}
/** 生命周期阶段配色（done / current / pending 三态） */
export function stageColor(state) {
    if (state === 'done')
        return { bg: 'rgba(16,185,129,.12)', fg: '#059669', dot: '#10b981' };
    if (state === 'current')
        return { bg: 'rgba(99,102,241,.14)', fg: '#4f46e5', dot: '#6366f1' };
    return { bg: 'rgba(148,163,184,.14)', fg: '#94a3b8', dot: '#cbd5e1' };
}
/** 告警分级配色 */
export function alertColor(level) {
    if (level === 'error')
        return { bg: 'rgba(239,68,68,.1)', fg: '#dc2626', border: 'rgba(239,68,68,.35)', icon: '⛔' };
    if (level === 'warn')
        return { bg: 'rgba(245,158,11,.1)', fg: '#b45309', border: 'rgba(245,158,11,.35)', icon: '⚠️' };
    return { bg: 'rgba(148,163,184,.1)', fg: '#64748b', border: 'rgba(148,163,184,.3)', icon: 'ℹ️' };
}
export const KV_TAG = { background: '#eef2ff', color: '#4338ca', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' };
export const KV_BTN = { border: '1px solid rgba(148,163,184,.35)', background: 'transparent', color: 'var(--text-muted,#64748b)', borderRadius: 8, padding: '3px 10px', fontSize: 11.5, cursor: 'pointer', fontFamily: 'inherit' };
export const KV_TH = { fontWeight: 700, fontSize: 13.5, marginBottom: 12 };
/**
 * R14：复杂度治理辅助——把「选项渲染 / 标注块 / 标签行」三处高频重复
 * 从各视图内联三元中提出来，既降分支密度也让样式口径统一。
 */
export function optionStyle(state) {
    // state: 'idle' | 'chosen' | 'right' | 'wrong'
    if (state === 'right')
        return { border: '#10b981', bg: 'rgba(16,185,129,.09)', badge: '#10b981', color: '#fff' };
    if (state === 'wrong')
        return { border: '#ef4444', bg: 'rgba(239,68,68,.08)', badge: '#ef4444', color: '#fff' };
    if (state === 'chosen')
        return { border: '#6366f1', bg: 'rgba(99,102,241,.08)', badge: '#6366f1', color: '#fff' };
    return { border: 'rgba(148,163,184,.3)', bg: 'transparent', badge: 'rgba(148,163,184,.15)', color: 'inherit' };
}
export function OptionRow({ label, text, state, onClick, disabled }) {
    const st = optionStyle(state);
    // cycle-22：选项可携带配图占位（资料分析公式图/数学运算图/判断推理选项图）——
    // 含 kgimg:// 占位的选项文本走 RichText 渲染出图，纯文本走原链路（零变化）。
    const hasImg = typeof text === 'string' && text.includes('kgimg://');
    const body = hasImg ? h(RichText, { text, fontSize: 13 }) : text;
    return h('div', {
        style: { display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', border: '2px solid ' + st.border, background: st.bg, borderRadius: 10, marginTop: 8, cursor: disabled ? 'default' : 'pointer', fontSize: 13, lineHeight: 1.6 },
        onClick: disabled ? undefined : onClick,
    }, h('div', { style: { width: 24, height: 24, borderRadius: '50%', background: st.badge, color: st.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12, flexShrink: 0 } }, label), h('div', { style: { flex: 1, minWidth: 0 } }, body));
}
/** 五维标注块：kind ∈ analysis/kadian/reasoning/fastest/pitfalls/mother */
export const DIM_META = {
    analysis: { icon: '📖', title: '解析', color: '#64748b', border: 'rgba(148,163,184,.4)' },
    kadian: { icon: '🎯', title: '考点定位', color: '#6366f1', border: '#6366f1' },
    reasoning: { icon: '🧠', title: '解题推理链', color: '#0ea5e9', border: '#0ea5e9' },
    fastest: { icon: '⚡', title: '最快解法（考场用）', color: '#f59e0b', border: '#f59e0b' },
    pitfalls: { icon: '⚠️', title: '易错点', color: '#ef4444', border: '#ef4444' },
    mother: { icon: '🧩', title: '母题思维', color: '#8b5cf6', border: '#8b5cf6' },
};
export function DimBlock({ kind, text }) {
    const m = DIM_META[kind];
    if (!m || !text)
        return null;
    return h('div', { style: { marginBottom: 10, padding: 12, background: 'rgba(148,163,184,.07)', borderRadius: 10, borderLeft: '3px solid ' + m.border } }, h('div', { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: m.color } }, m.icon + ' ' + m.title), h(RichText, { text }));
}
/** 标签行 */
export function TagRow({ items }) {
    const list = (items || []).filter(Boolean);
    if (!list.length)
        return null;
    return h('div', { style: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' } }, list.map((it, i) => h('span', { key: i, style: { ...KV_TAG, ...(it.style || {}) } }, it.text)));
}
/**
 * cycle-21：题库出处徽章（用户要求「每道题标明出处」）
 * 统一映射四库来源 → 中文标签；exam/year/paperFile 存在时拼接「卷名 · 年份」。
 * 无出处信息（旧错题等）整行不渲染（不臆造来源）。
 */
export const KG_SOURCE_META = {
    xingcezhenti: { label: '题库·真题', color: '#6366f1' },
    naoku: { label: '深度题库', color: '#8b5cf6' },
    'gk-tuxing': { label: '图形推理专项', color: '#0ea5e9' },
    /**
     * ⚠️ cycle-64：key 必须是**连字符** `gwy-zhenti`——这是池内 `source_id` 的真实取值
     * （实测 48,880 题）。原写成下划线 `gwy_zhenti` → 查表恒 miss → 这个**题量最大的源**
     * 在徽章上一直落到灰底显示原始 id。
     */
    'gwy-zhenti': { label: '真题卷', color: '#14b8a6' },
    gwy_zhenti: { label: '真题卷', color: '#14b8a6' }, // 兼容旧数据/旧快照的写法
    // cycle-35 新源（统一池接入；徽章色板与 pool-view 关系词表同风格）
    'xingce-app': { label: '刷题 App 题库', color: '#22c55e' },
    'qiuzhao-epi-bank': { label: '秋招 EPI', color: '#f59e0b' },
    'civil-exam-agent': { label: '督导题库', color: '#ef4444' },
    pool: { label: '统一题库', color: '#3b82f6' },
};
/**
 * 题库出处徽章（cycle-21 用户要求「每道题标明出处」；cycle-64 扩多源）。
 *
 * 统一映射外源库 → 中文标签；exam/year/paperFile 存在时拼接「卷名 · 年份」。
 * 无出处信息（旧错题等）整行不渲染（**不臆造来源**）。
 *
 * ── cycle-64（用户报「来源要细到具体外源题库，不是统一题库」）──
 * 新增 `sources` 入参：统一池的题可能一道题有 N 处出处（跨源聚合），
 * 此时**逐个列出外源库**（如「深度题库」「刷题 App 题库」），而不是笼统显示
 * 一个「统一题库」。`source` 单值仍兼容（老调用面）。
 * 兜底：`source === 'pool'`（池泛值，意味着服务端没给出具体源）→ 用 sources[] 的
 * 具体源替换，避免徽章只说「统一题库」这种信息量为零的话。
 */
export function SourceBadge({ source, sources, exam, year, region, paperFile, extra }) {
    // 归一：外源库 id 列表（去重 + 去空 + 剥掉 'pool' 泛值）
    const ids = [];
    const pushId = (v) => {
        const s = String(v || '').trim();
        if (s && s !== 'pool' && !ids.includes(s))
            ids.push(s);
    };
    for (const x of (Array.isArray(sources) ? sources : []))
        pushId(x && (x.sourceId || x.source_id || x.source));
    pushId(source);
    const vol = [exam || paperFile, year, region].filter(Boolean);
    if (!ids.length && !vol.length && !extra)
        return null;
    return h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8, fontSize: 10.5 } }, 
    // 逐个列出**具体外源题库**（多源同题 = 多枚徽章，title 悬停给卷名/年份）
    ...ids.map(id => {
        const m = KG_SOURCE_META[id];
        const hit = (Array.isArray(sources) ? sources : []).find((x) => (x && (x.sourceId || x.source_id || x.source)) === id);
        const tip = hit ? [hit.paper, hit.year, hit.region].filter(Boolean).join(' · ') : '';
        return h('span', {
            key: 'src-' + id,
            title: tip || (m ? m.label : id),
            style: { ...KV_TAG, background: (m ? m.color : '#64748b') + '14', color: m ? m.color : '#64748b' },
        }, '📌 ' + (m ? m.label : id));
    }), ids.length > 1 ? h('span', { style: { ...KV_TAG, background: 'rgba(148,163,184,.14)', color: '#64748b' }, title: '同一道题在多个外源题库中出现' }, '×' + ids.length + ' 源') : null, vol.length ? h('span', { style: KV_TAG, title: vol[0] }, vol.join(' · ')) : null, extra || null);
}
export function KgLoad({ label, pad, flex }) {
    return React.createElement("div", { className: "kg-load", style: pad ? { padding: pad } : flex ? { flex: 1 } : undefined },
        React.createElement("div", { className: "kg-spin", role: "status" }),
        label || null);
}
export function KgErr({ msg, label, onRetry }) {
    return React.createElement("div", { style: { color: '#ef4444', fontSize: 13 } },
        (label || '加载失败') + ': ' + String(msg || '无数据'),
        onRetry ? React.createElement("button", { className: "kg-navbtn", style: { marginLeft: 8 }, onClick: onRetry }, "\u21BB \u91CD\u8BD5") : null);
}
export function KgEmpty({ text, fontSize, color, pad }) {
    return React.createElement("div", { style: { fontSize: fontSize || 12, color: color || '#64748b', padding: pad ? pad + 'px 0' : undefined } }, text);
}
export function KgChips({ items, onPick, gap }) {
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    if (!list.length)
        return null;
    return React.createElement("div", { style: { display: 'flex', gap: gap != null ? gap : 6, flexWrap: 'wrap', marginBottom: 10 } }, list.map(it => {
        const base = Object.assign({}, G_CHIP, it.active ? G_BTN_ON : {}, it.style || {});
        return React.createElement("button", { key: it.key, title: it.title || undefined, style: base, onClick: onPick ? () => onPick(it.key) : undefined }, it.icon != null ? React.createElement("span", { style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            it.icon,
            it.text) : it.text);
    }));
}
/** 渲染错误边界（R9 纵深）：子树抛错降级提示条，绝不白屏宿主 GUI */
export class KaogongErrorBoundary extends React.Component {
    constructor(props) { super(props); this.state = { err: null }; }
    static getDerivedStateFromError(e) { return { err: String((e && e.message) || e) }; }
    componentDidCatch(e) { try {
        console.error('[kaogong] 渲染降级:', e);
    }
    catch { } }
    render() {
        if (this.state.err) {
            return h('div', { className: 'kg-load', role: 'alert' }, '⚠️ 面板渲染降级（宿主 GUI 不受影响）: ' + this.state.err, h('button', { className: 'kg-navbtn', onClick: () => this.setState({ err: null }) }, '↻ 重试'));
        }
        return this.props.children;
    }
}
