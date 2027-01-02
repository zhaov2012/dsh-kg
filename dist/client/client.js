/**
 * client/client.js — DSH Web GUI 双入口 · v1.5.1（combo 格式修复 R11）
 *
 * R11 事故（沙箱闭环取证）：宿主 Web 组合加载器要求 **combo factory 格式**
 * （window.__ModuleLoader__.load + require 取依赖）；裸 ESM `export` 直接
 * `SyntaxError: Unexpected token 'export'` → 插件条目不激活 → GUI 显示
 * "Failed to load plugins"。此前「注册成功」日志全部来自 Host 半，
 * Client 半从未真正加载。格式照实测参考 @wlv-zedd/dsh-chatgpt-web（无构建步骤）。
 *
 * R9 保留：子视图一律组件化挂载（直调含 hook 函数 → hook 漂移 → GUI 白屏）+ ErrorBoundary。
 * R6 保留：React 事件一律 onClick 驼峰。
 *
 * 席位契约：
 *  - 左栏 = sidebar.panellist register{id,order,label()}（svg 带 data-dsh-panel-entry）+ main keyed slot
 *  - 右侧 = sidebarRightTabs.register(定义) + sidebar.right.pane.tab keyed slot（双注册同 id）+ guide 函数式
 *  - 通道 = 同源 /kaogong/*（ctx.webServer 挂载，主）→ 独立端口（兜底）
 *
 * cycle-13 T-025：本文件原 3362 行（复杂度 677）已拆分为 ui-kit / graph-analytics /
 * graph-physics / graph-engine / graph-view / obs-view / study-view / papers-view
 * 八个真 ESM 模块（组件名零改动）；构建期 scripts/bundle-client.mjs 把 tsc 多文件
 * 产物按依赖拓扑序合并回本 combo factory（微模块注册表 __kgM/__kgR 桥接），
 * 宿主加载器契约（单文件 combo、无行首 export、factory 返回 {inject, apply}）不变。
 */
// cycle-52：localStorage 收敛到 kgStorage 门面（含隐私模式防御，修复视图偏好初始化无 try/catch 崩溃点）

// cycle-13 对话窗口瘦身：会话练题控件已删除（会话输入区 slot 随之下线）


// cycle-深链融合：NativeExamView 组件本体保留在 papers-view（别名兼容导出），exam 路由收敛为深链。



// cycle-34 阶段 1：统一题库视图（`.kaogong.db` 存储层的可见面）

// issue #4 阶段 4：图片搜题视图（上传题目图→模型结构化抽取→统一检索匹配原题）
// cycle-18 花生十三体系方法论（消费 /api/huasheng13/*，自管数据视图）


// cycle-61 v9：视图元数据注册表（导航/图标/分组/归属域的唯一事实源）

window.__ModuleLoader__.load({
    id: 'dsh-kg',
    factory(require) {
    /* ═══ 微模块注册表（cycle-13 AD-13.1：tsc 多文件产物 → 单 combo 工厂的桥） ═══
       __kgM 登记 / __kgR 取用；模块体按依赖拓扑序排列（依赖在前），
       合并后共享 factory 单作用域：模块导出名即其顶层声明（同名绑定以声明为准，
       import 改写按名去重），__kgR 对未登记 id 响亮抛错绝不静默降级。 ═══ */
    const __kg_reg = Object.create(null)
    function __kgM(id, ex) { __kg_reg[id] = ex; if (typeof window !== 'undefined') { window.__KGX = window.__KGX || {}; window.__KGX[id] = ex; } }
    function __kgR(id) { if (!(id in __kg_reg)) throw new Error('kaogong bundle 缺模块: ' + id); return __kg_reg[id] }

    /* ════════════ 模块 client/ui-kit（拓扑序依赖在前） ════════════ */

/**
 * client/ui-kit.ts — 无状态小组件与共享样式常量（cycle-13 T-025 从 client.ts 拆出）
 *
 * 内容：entries 守卫 · Stat/Bar/Card/RichText/Sparkline 纯组件 · KV_* 与 G_* 样式常量 ·
 *       optionStyle/OptionRow/DIM_META/DimBlock/TagRow 判分辅助 · KaogongErrorBoundary。
 * React 约定：全组合唯一一份 require('react') 在此发生（combo factory 的 require
 * 参数经闭包对模块体可见），其余模块一律 import { h, React } from './ui-kit.js'——
 * bundler 合并后所有模块体共享 factory 单作用域，require 只允许发生这一次。
 */
const React = require('react');
const h = React.createElement;
/**
 * cycle-25：RichText 图片点击放大 context（question-kit 的 QwZoomHost Provider 写入 openZoom 函数）。
 * 宿主视图在题目区外包 QwZoomHost 时，RichText 内 <img> 点击即弹全屏 Lightbox；
 * 未包 Provider 时 _currentValue 为 null，img 保持纯静态（零破坏降级）。
 */
const KgZoomCtx = React.createContext(null);
/** T-022：Object.entries 在动态对象上会退化为 unknown，统一走此辅助保持 any 语义 */
const entries = (o) => Object.entries(o || {});
    /**
     * kg-UI-01（用户报刷题页「选项没展示出来 · 显示 0 [object Object]」）：
     * 题库出站的 options 有三种形态，必须统一归一为 {字母: 选项文本}：
     *   1) 对象形态 {A:'文本', …}（/api/questions?module=…、/api/wrong 错题快照）
     *   2) 数组形态 [{key:'A',label:'文本',html:'文本',is_answer:true}]（/api/pool/questions、/api/questions?sort=srs 回炉）
     *   3) JSON 字符串（历史快照）
     * 数组形态下 Object.entries 取到键 '0'/'1'…、值 [object Object] → 渲染成「0 [object Object]」。
     * QwOptions / 纯字母判定 / 有无选项判定统一走此辅助，两种形态都显示真实选项文本。
     */
function kgOptionsOf(raw) {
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
            const _t = (x.text != null ? String(x.text).trim() : '');
            const _l = (x.label != null ? String(x.label).trim() : '');
            const _h = (x.html != null ? String(x.html).trim() : '');
            const txt = (_h && (_h.indexOf('kgimg') >= 0 || _h.indexOf('![') >= 0 || (!_t && !_l))) ? _h : (_t || _l || _h);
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
function kgTypeLabel(type) {
    const t = String(type == null ? '' : type).trim();
    if (!t)
        return '';
    const map = { single: '单选题', multi: '多选题', multiple: '多选题', judge: '判断题', true_false: '判断题', '单选': '单选题', '多选': '多选题', '判断': '判断题' };
    return map[t] || map[t.toLowerCase()] || t;
}
/** kg-UI-03：是否多选题（用于「可多选」提示与多选作答） */
function kgIsMultiType(type) {
    const t = String(type == null ? '' : type).trim().toLowerCase();
    return t === 'multi' || t === 'multiple' || t === '多选' || t === '多选题';
}
/**
 * kg-UI-12：整题是否多选 —— 题型 multi / 答案多于 1 个字母 二者取或。
 * 修复前该判定在每个调用点各写一份（且 read 路径漏了字母数判断），
 * 多选提交/切换/判分的口径容易分叉；收敛成单一函数，客户端所有入口共用。
 */
function kgIsMultiQuestion(q) {
    if (!q)
        return false;
    if (kgIsMultiType(q.type))
        return true;
    const right = (q.correctAnswer != null && String(q.correctAnswer) !== '') ? q.correctAnswer : q.answer;
    return String(right == null ? '' : right).replace(/[^A-Za-z]/g, '').length > 1;
}
/** kg-UI-04：多选字母集合切换（返回排序后的字母串，如 'ACD'；单选场景同样可用） */
function kgToggleLetters(cur, L) {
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
const kgStorage = {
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
const MOUNT_PATH = '/dsh-kg';
const PORTS = [8410, 8411, 8412, 8413, 8414];
const APP_NAME = 'dsh-kg';
function Stat({ v, l, color }) {
    return (React.createElement("div", { style: { background: 'var(--surface-card,#fff)', borderRadius: 14, padding: '16px 8px', textAlign: 'center', boxShadow: '0 1px 3px rgba(0,0,0,.07)', border: '1px solid rgba(148,163,184,.12)' } },
        React.createElement("div", { style: { fontSize: 24, fontWeight: 800, color: color || 'var(--text-primary,#0f172a)' } }, String(v)),
        React.createElement("div", { style: { fontSize: 11.5, color: '#64748b', marginTop: 3 } }, l)));
}
function Bar({ pct, color }) {
    return (React.createElement("div", { style: { height: 7, background: 'rgba(148,163,184,.25)', borderRadius: 4, overflow: 'hidden' } },
        React.createElement("i", { style: { display: 'block', height: '100%', width: Math.max(0, Math.min(100, pct)) + '%', background: color || 'linear-gradient(135deg,#6366f1,#8b5cf6)', borderRadius: 4, transition: 'width .5s' } })));
}
function Card({ title, children }) {
    return (React.createElement("div", { style: { background: 'var(--surface-card,#fff)', borderRadius: 14, padding: 18, marginBottom: 14, boxShadow: '0 1px 3px rgba(0,0,0,.07)', border: '1px solid rgba(148,163,184,.12)' } },
        title ? React.createElement("div", { style: { fontWeight: 700, fontSize: 13.5, marginBottom: 12 } }, title) : null,
        children));
}
// Normalize NBSP/full-width blank runs left from stripped <u> underline blanks so stems
// never show huge gaps or line-break before "%". Pure display-layer cleanup (DB untouched).
// Decode common HTML entities left in source stems/analyses (&lt; &gt; &amp; etc.)
// in ONE pass so "&amp;lt;" never double-decodes. Rendered as React text nodes (never innerHTML).
function kgDecodeEntities(raw) {
    return String(raw == null ? '' : raw).replace(/&(?:lt|#60);/gi, '<').replace(/&(?:gt|#62);/gi, '>').replace(/&(?:quot|#34);/gi, '"').replace(/&(?:apos|#39);/gi, "'").replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&');
}
function kgCleanRichTextSpaces(raw) {
    let s = kgDecodeEntities(raw);
    s = s.replace(/（[ \u00a0\u3000]{2,}）|\([ \u00a0\u3000]{2,}\)/g, m => (m[0] === '（' ? '（　）' : '( )'));
    s = s.replace(/\u00a0\u00a0+/g, '______');
    s = s.replace(/\u3000\u3000+/g, '______');
    s = s.replace(/\u00a0/g, ' ');
    s = s.replace(/([^\n])[ ]{3,}/g, '$1  ');
    s = s.replace(/\n[ ]+/g, '\n');
    return s;
}
/**
 * Insert line breaks before enumerated sub-items inside a stem/material so
 * ①…②…③… and (1)(2)(3) render one per line like a printed exam paper.
 * Enumerated references ("①、②和③", "①组…②组") never split.
 */
function splitStemItems(raw) {
    let s = String(raw == null ? '' : raw);
    if (!s)
        return s;
    const isCircPre = (prev) => prev === '' || /[\n\r：:；;。]/.test(prev);
    const circ = [];
    for (const m of s.matchAll(/[①-⑩]/g)) {
        const i = m.index;
        const prev = i > 0 ? s[i - 1] : '';
        const next = s[i + m[0].length] || '';
        if (next === '、' || next === '和' || next === '与' || next === '或')
            continue;
        if (isCircPre(prev))
            circ.push(i);
    }
    const paren = [];
    for (const m of s.matchAll(/[（(]([1-9])[）)](?![\d.])/g)) {
        const i = m.index;
        const prev = i > 0 ? s[i - 1] : '';
        if (prev === '' || /[\n\r：:；;。.]/.test(prev))
            paren.push(i);
    }
    const breaks = new Set();
    if (circ.length >= 2)
        circ.forEach((i) => breaks.add(i));
    if (paren.length >= 2)
        paren.forEach((i) => breaks.add(i));
    if (!breaks.size)
        return s;
    const sorted = [...breaks].sort((a, b) => b - a);
    for (const i of sorted) {
        let head = s.slice(0, i).replace(/[ \t]+$/g, '');
        if (/[，,；;]$/.test(head))
            head = head.slice(0, -1);
        if (!/\n$/.test(head))
            s = head + '\n' + s.slice(i);
        else
            s = head + s.slice(i);
    }
    return s;
}
const KG_FORMULA_BASELINE_CACHE = new Map();
// Measure the main glyph baseline of a formula webp from its alpha channel so the
// transparent bottom padding (and parens/descenders) never push numbers up above text baseline.
function kgMeasureFormulaBaseline(img) {
    try {
        const key = img.currentSrc || img.src || '';
        if (!key) return null;
        if (KG_FORMULA_BASELINE_CACHE.has(key))
            return KG_FORMULA_BASELINE_CACHE.get(key);
        const nw = img.naturalWidth, nh = img.naturalHeight;
        if (!nw || !nh || typeof document === 'undefined')
            return null;
        const c = document.createElement('canvas');
        c.width = nw;
        c.height = nh;
        const ctx = c.getContext('2d');
        if (!ctx)
            return null;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, nw, nh).data;
        const rowCounts = new Array(nh).fill(0);
        let maxRow = 0;
        for (let y = 0; y < nh; y++) {
            let cnt = 0;
            for (let x = 0; x < nw; x++) {
                if (data[(y * nw + x) * 4 + 3] > 40)
                    cnt++;
            }
            rowCounts[y] = cnt;
            if (cnt > maxRow) maxRow = cnt;
        }
        let res = { shiftRatio: 0, nh };
        if (maxRow > 0) {
            const thresh = maxRow * 0.35;
            let mainBottom = 0;
            for (let y = nh - 1; y >= 0; y--) {
                if (rowCounts[y] >= thresh) { mainBottom = y + 1; break; }
            }
            res = { shiftRatio: Math.max(0, (nh - mainBottom) / nh), nh };
        }
        KG_FORMULA_BASELINE_CACHE.set(key, res);
        return res;
    } catch {
        return null;
    }
}
function kgApplyFormulaBaseline(el) {
    if (!el)
        return;
    const m = kgMeasureFormulaBaseline(el);
    if (!m)
        return;
    const renderedH = (el.getBoundingClientRect && el.getBoundingClientRect().height) || el.height || m.nh;
    const shift = (m.shiftRatio * renderedH).toFixed(2);
    el.style.verticalAlign = (-Number(shift)) + 'px';
}
function RichText({ text: rawText, fontSize, maxHeight, splitItems }) {
    const [zoom, setZoom] = React.useState(null);
    const toImgUrl = (u) => /^kgimg:\/\//.test(u) ? MOUNT_PATH + '/api/kg-img?p=' + encodeURIComponent(u.replace(/^kgimg:\/\//, '')) : u;
    const src = String(rawText || '');
    const cleaned = splitItems ? splitStemItems(kgCleanRichTextSpaces(src)) : kgCleanRichTextSpaces(src);
    const withImgs = cleaned.replace(/【图:kgimg:\/\/([^\]】]+)】/g, (_f, rel) => `![](kgimg://${rel})`);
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
            'data-kg-formula': /公式图\//.test(pt.src) ? '1' : undefined,
            onLoad: (e) => { if (/公式图\//.test(pt.src)) kgApplyFormulaBaseline(e.target); },
            ref: (el) => { if (el && /公式图\//.test(pt.src) && el.complete && el.naturalWidth) kgApplyFormulaBaseline(el); },
            onClick: /公式图\//.test(pt.src) ? (e) => { e.stopPropagation(); } : (e) => { e.stopPropagation(); setZoom({ url: toImgUrl(pt.src), alt: pt.alt }); }, title: /公式图\//.test(pt.src) ? undefined : '点击放大查看',
            style: /公式图\//.test(pt.src)
                ? { maxHeight: '1.45em', height: 'auto', width: 'auto', maxWidth: '95%', display: 'inline-block', verticalAlign: '-0.2em', margin: '0 1px', borderRadius: 2, cursor: 'default' }
                : { maxWidth: '100%', maxHeight: 320, display: 'block', margin: '10px 0', borderRadius: 8, border: '1px solid rgba(148,163,184,.25)', cursor: 'zoom-in' }, onError: (e) => { if (e && e.target) {
                e.target.style.display = 'none';
                if (e.target.parentNode && !e.target.parentNode.querySelector('.kg-img-fallback')) { const hint = document.createElement('span'); hint.className = 'kg-img-fallback'; hint.style.cssText = 'display:inline-block;margin:6px 0;padding:6px 10px;border-radius:8px;background:rgba(245,158,11,.1);border:1px dashed rgba(245,158,11,.45);color:#b45309;font-size:11.5px'; hint.textContent = '⚠ 配图加载失败，可到真题卷查看原卷'; e.target.parentNode.appendChild(hint); }
            } } })
        : React.createElement("span", { key: pt.k, style: { whiteSpace: 'pre-wrap' } }, pt.v))),
        zoom ? React.createElement(QwLightbox, { src: zoom.url, alt: zoom.alt, onClose: () => setZoom(null) }) : null));
}

/** Lightweight Markdown renderer for reference documents (headings / tables / lists / quotes / bold / code). */
function kgInlineMd(text) {
    const parts = [];
    const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
    let last = 0, m, i = 0;
    const str = String(text || '');
    while ((m = re.exec(str)) !== null) {
        if (m.index > last) parts.push(str.slice(last, m.index));
        if (m[1] != null) parts.push(React.createElement('strong', { key: 'b' + (i++), style: { fontWeight: 700, color: 'var(--text-primary,#1e293b)' } }, m[1]));
        else parts.push(React.createElement('code', { key: 'c' + (i++), style: { fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', fontSize: '0.92em', background: 'rgba(99,102,241,.1)', color: '#4338ca', padding: '1px 5px', borderRadius: 4 } }, m[2]));
        last = m.index + m[0].length;
    }
    if (last < str.length) parts.push(str.slice(last));
    return parts;
}
function KgMarkdownDoc({ text, fontSize = 13 }) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let i = 0, k = 0;
    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed) { i++; continue; }
        if (/^\|.*\|$/.test(trimmed) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
            const rows = [];
            let j = i;
            while (j < lines.length && /^\|.*\|$/.test(lines[j].trim())) {
                if (j !== i + 1) rows.push(lines[j].trim().slice(1, -1).split('|').map(c => c.trim()));
                j++;
            }
            const ths = (rows[0] || []).map((c, ci) => React.createElement('th', { key: ci, style: { textAlign: 'left', padding: '7px 10px', background: 'rgba(99,102,241,.09)', border: '1px solid rgba(148,163,184,.3)', fontWeight: 700, color: '#4338ca', whiteSpace: 'nowrap' } }, kgInlineMd(c)));
            const trs = rows.slice(1).map((r, ri) => {
                const cells = r.map((c, ci) => React.createElement('td', { key: ci, style: { padding: '6px 10px', border: '1px solid rgba(148,163,184,.25)', verticalAlign: 'top' } }, kgInlineMd(c)));
                return React.createElement('tr', { key: ri }, cells);
            });
            const tbl = React.createElement('table', { style: { borderCollapse: 'collapse', width: '100%', fontSize: fontSize - 1, lineHeight: 1.6 } }, React.createElement('thead', null, React.createElement('tr', null, ths)), React.createElement('tbody', null, trs));
            blocks.push(React.createElement('div', { key: 't' + (k++), style: { overflowX: 'auto', margin: '10px 0 14px' } }, tbl));
            i = j; continue;
        }
        const hM = /^(#{1,4})\s+(.*)$/.exec(trimmed);
        if (hM) {
            const lvl = hM[1].length;
            const st = lvl === 1
                ? { fontSize: fontSize + 5, fontWeight: 800, margin: '4px 0 12px', color: '#4338ca' }
                : lvl === 2
                    ? { fontSize: fontSize + 2.5, fontWeight: 800, margin: '20px 0 8px', paddingBottom: 5, borderBottom: '2px solid rgba(99,102,241,.2)', color: '#4338ca' }
                    : { fontSize: fontSize + 0.5, fontWeight: 700, margin: '14px 0 6px', color: '#1e40af' };
            blocks.push(React.createElement(lvl === 1 ? 'h1' : lvl === 2 ? 'h2' : 'h3', { key: 'h' + (k++), style: st }, kgInlineMd(hM[2])));
            i++; continue;
        }
        if (/^>\s?/.test(trimmed)) {
            const q = [];
            while (i < lines.length && /^>\s?/.test(lines[i].trim())) { q.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
            blocks.push(React.createElement('blockquote', { key: 'q' + (k++), style: { margin: '10px 0', padding: '8px 14px', borderLeft: '3px solid #6366f1', background: 'rgba(99,102,241,.06)', borderRadius: '0 8px 8px 0', color: 'var(--text-muted,#475569)', lineHeight: 1.75 } }, q.map((t, qi) => React.createElement('div', { key: qi }, kgInlineMd(t)))));
            continue;
        }
        if (/^(?:[-*+]\s+|\d+[.、]\s*)/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^(?:[-*+]\s+|\d+[.、]\s*)/.test(lines[i].trim())) {
                const t = lines[i].trim();
                const ol = /^\d+/.test(t);
                items.push({ ol, text: t.replace(/^(?:[-*+]\s+|\d+[.、]\s*)/, '') });
                i++;
            }
            blocks.push(React.createElement('ul', { key: 'u' + (k++), style: { margin: '4px 0 10px', paddingLeft: 22, lineHeight: 1.8, listStyleType: 'disc' } },
                items.map((it, ii) => React.createElement('li', { key: ii, style: { marginBottom: 3, listStyleType: it.ol ? 'decimal' : 'disc' } }, kgInlineMd(it.text)))));
            continue;
        }
        const para = [trimmed];
        i++;
        while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||>\s?|[-*+]\s+|\d+[.、]\s*)/.test(lines[i].trim())) { para.push(lines[i].trim()); i++; }
        blocks.push(React.createElement('p', { key: 'p' + (k++), style: { margin: '0 0 9px', lineHeight: 1.85 } }, kgInlineMd(para.join(' '))));
    }
    return React.createElement('div', { 'data-kg-md-doc': '1', style: { fontSize, color: 'var(--text-primary,#1e293b)' } }, blocks);
}

/** 图谱区通用样式（纯对象，无 hook） */
const G_BTN = { border: '1px solid rgba(148,163,184,.35)', background: 'transparent', color: 'var(--text-muted,#64748b)', borderRadius: 8, padding: '3px 9px', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' };
const G_BTN_ON = { background: 'rgba(99,102,241,.12)', borderColor: 'rgba(99,102,241,.5)', color: '#4f46e5', fontWeight: 700 };
const G_TAG = { background: 'rgba(148,163,184,.15)', color: '#475569', padding: '2px 8px', borderRadius: 20, fontSize: 10.5, fontWeight: 600, whiteSpace: 'nowrap' };
const G_CHIP = { border: '1px solid rgba(148,163,184,.35)', background: 'transparent', color: '#64748b', borderRadius: 20, padding: '2px 9px', fontSize: 10.5, cursor: 'pointer', fontFamily: 'inherit', lineHeight: 1.6 };
/** 迷你折线（纯 SVG，无 canvas/无 hook；样本不足 2 个返回占位） */
function Sparkline({ series, color, width = 84, height: hh = 20 }) {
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
function stageColor(state) {
    if (state === 'done')
        return { bg: 'rgba(16,185,129,.12)', fg: '#059669', dot: '#10b981' };
    if (state === 'current')
        return { bg: 'rgba(99,102,241,.14)', fg: '#4f46e5', dot: '#6366f1' };
    return { bg: 'rgba(148,163,184,.14)', fg: '#94a3b8', dot: '#cbd5e1' };
}
/** 告警分级配色 */
function alertColor(level) {
    if (level === 'error')
        return { bg: 'rgba(239,68,68,.1)', fg: '#dc2626', border: 'rgba(239,68,68,.35)', icon: '⛔' };
    if (level === 'warn')
        return { bg: 'rgba(245,158,11,.1)', fg: '#b45309', border: 'rgba(245,158,11,.35)', icon: '⚠️' };
    return { bg: 'rgba(148,163,184,.1)', fg: '#64748b', border: 'rgba(148,163,184,.3)', icon: 'ℹ️' };
}
const KV_TAG = { background: '#eef2ff', color: '#4338ca', padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' };
const KV_BTN = { border: '1px solid rgba(148,163,184,.35)', background: 'transparent', color: 'var(--text-muted,#64748b)', borderRadius: 8, padding: '3px 10px', fontSize: 11.5, cursor: 'pointer', fontFamily: 'inherit' };
const KV_TH = { fontWeight: 700, fontSize: 13.5, marginBottom: 12 };
/**
 * R14：复杂度治理辅助——把「选项渲染 / 标注块 / 标签行」三处高频重复
 * 从各视图内联三元中提出来，既降分支密度也让样式口径统一。
 */
function optionStyle(state) {
    // state: 'idle' | 'chosen' | 'right' | 'wrong'
    if (state === 'right')
        return { border: '#10b981', bg: 'rgba(16,185,129,.09)', badge: '#10b981', color: '#fff' };
    if (state === 'wrong')
        return { border: '#ef4444', bg: 'rgba(239,68,68,.08)', badge: '#ef4444', color: '#fff' };
    if (state === 'chosen')
        return { border: '#6366f1', bg: 'rgba(99,102,241,.08)', badge: '#6366f1', color: '#fff' };
    return { border: 'rgba(148,163,184,.3)', bg: 'transparent', badge: 'rgba(148,163,184,.15)', color: 'inherit' };
}
function OptionRow({ label, text, state, onClick, disabled }) {
    const st = optionStyle(state);
    // cycle-22：选项可携带配图占位（资料分析公式图/数学运算图/判断推理选项图）——
    // 含 kgimg:// 占位的选项文本走 RichText 渲染出图，纯文本走原链路（零变化）。
    const body = h(RichText, { text: kgDecodeEntities(text), fontSize: 13 });
    return h('div', {
        style: { display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', border: '2px solid ' + st.border, background: st.bg, borderRadius: 10, marginTop: 8, cursor: disabled ? 'default' : 'pointer', fontSize: 13, lineHeight: 1.6 },
        onClick: disabled ? undefined : onClick,
    }, h('div', { style: { width: 24, height: 24, borderRadius: '50%', background: st.badge, color: st.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12, flexShrink: 0 } }, label), h('div', { style: { flex: 1, minWidth: 0 } }, body));
}
/** 五维标注块：kind ∈ analysis/kadian/reasoning/fastest/pitfalls/mother */
const DIM_META = {
    analysis: { icon: '📖', title: '解析', color: '#64748b', border: 'rgba(148,163,184,.4)' },
    kadian: { icon: '🎯', title: '考点定位', color: '#6366f1', border: '#6366f1' },
    reasoning: { icon: '🧠', title: '解题推理链', color: '#0ea5e9', border: '#0ea5e9' },
    fastest: { icon: '⚡', title: '最快解法（考场用）', color: '#f59e0b', border: '#f59e0b' },
    pitfalls: { icon: '⚠️', title: '易错点', color: '#ef4444', border: '#ef4444' },
    mother: { icon: '🧩', title: '母题思维', color: '#8b5cf6', border: '#8b5cf6' },
};
/**
 * Split an analysis into intro / per-option / summary-tail segments so A/B/C/D each get
 * their own line. Conservative: requires >=2 distinct option heads at sentence/clause
 * boundaries, so inline mentions like "只有A项符合" never trigger a split.
 */
// Bare letters never treat "、" as a head separator (that misread "B、C两项" as option B).
const KG_ANALYSIS_SEP_RE = /(?:^|\n+|(?:[。；;！？!?][”’"'』】）)\]]*)\s*|[”’"'』】](?=\s*[A-D](?:项|[:：．.]|正确|错误))|[，,]\s*(?=[A-D](?:[、,，]\s*[A-D]){1,3}\s*(?:两|三|四)?项|[A-D](?:项|[:：．.]|正确|错误)))/;
const KG_ANALYSIS_HEAD_SRC = '(?:【([A-D])】|[（(]([A-D])[）)]|([A-D](?:[、,，]\\s*[A-D]){1,3}\\s*(?:两|三|四)?项)(?=[\\s:：,，．.正确错误])|([A-D])(?:项|(?=\\s*[:：．.])|(?=\\s*(?:正确|错误|表述|说法|当选|符合|不符))))([\\s:：,，．.]*)';
const KG_ANALYSIS_HEAD_RE = new RegExp(KG_ANALYSIS_HEAD_SRC);
const KG_ANALYSIS_HEAD_TAIL_RE = new RegExp(KG_ANALYSIS_HEAD_SRC + '$');
function splitAnalysisOptions(text) {
    const raw = String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim();
    if (!raw)
        return [];
    const re = new RegExp(KG_ANALYSIS_SEP_RE.source + KG_ANALYSIS_HEAD_SRC, 'g');
    const marks = [];
    let m;
    while ((m = re.exec(raw)) !== null) {
        let letter = '';
        const group = !!m[3];
        if (m[1]) { letter = m[1]; }
        else if (m[2]) { letter = m[2]; }
        else if (m[3]) { letter = m[3].replace(/[^A-D]/g, '').slice(0, 4); }
        else if (m[4]) { letter = m[4]; }
        if (!letter)
            continue;
        const rel = group ? m[0].indexOf(m[3]) : m[0].search(KG_ANALYSIS_HEAD_RE);
        const hs = m.index + (rel >= 0 ? rel : 0);
        marks.push({ letter, headStart: hs, group, sortKey: letter.charCodeAt(0) });
    }
    if (marks.length < 2 || new Set(marks.map((x) => x.letter)).size < 2)
        return [{ type: 'plain', text: raw }];
    const segs = [];
    let cursor = 0;
    const usedLetters = new Set();
    for (let i = 0; i < marks.length; i++) {
        const mk = marks[i];
        if (mk.headStart < cursor)
            continue;
        // Skip repeated mentions of an option letter that already owns a block.
        const letters = mk.letter.split('');
        if (!mk.group && letters.some((L) => usedLetters.has(L)))
            continue;
        letters.forEach((L) => usedLetters.add(L));
        if (mk.headStart > cursor) {
            const chunk = raw.slice(cursor, mk.headStart).replace(/[\n\s；;，,]+$/g, '').trim();
            if (chunk)
                segs.push({ type: i === 0 ? 'intro' : 'plain', text: chunk });
        }
        let nextIdx = i + 1;
        while (nextIdx < marks.length && marks[nextIdx].headStart <= cursor) nextIdx++;
        const nextStart = nextIdx < marks.length ? marks[nextIdx].headStart : raw.length;
        let body = raw.slice(mk.headStart, nextStart).trim();
        let tailText = null;
        const tRe = /(?:\n+|(?<=[。！？!?；;”’"）】]\s*))((?:本题(?:为)?选非题[，,]?\s*)?(?:故)?正确答案(?:为|是)[:：]?[A-D]+[。！!]?\s*|【文段出处】[^\n]*)/g;
        let tMatch;
        while ((tMatch = tRe.exec(body)) !== null) {
            if (tMatch.index >= 4)
                tailText = tMatch[1].trim();
        }
        if (tailText)
            body = body.slice(0, body.lastIndexOf(tailText));
        if (!mk.group)
            body = body.replace(/^(?:【[A-D]】|[（(][A-D][）)]|[A-D](?:项)?)\s*[:：、．.]?\s*/, '').trim();
        else {
            const stripped = body.replace(/^[A-D][、,，][A-D](?:[、,，][A-D])?(?:两|三|四)?项\s*/, '').trim();
            if (stripped) body = stripped;
        }
        body = body.replace(/[\s；;，,]+$/g, '').trim();
        if (body)
            segs.push({ type: 'opt', letter: mk.letter, sortKey: mk.sortKey, text: body });
        if (tailText)
            segs.push({ type: 'tail', text: tailText });
        cursor = nextStart;
    }
    if (cursor < raw.length) {
        const tail = raw.slice(cursor).trim();
        if (tail)
            segs.push({ type: 'tail', text: tail });
    }
    const merged = [];
    for (const s of segs) {
        const prev = merged[merged.length - 1];
        if (prev && prev.type === s.type && (s.type === 'tail' || s.type === 'plain'))
            prev.text += '\n' + s.text;
        else
            merged.push(Object.assign({}, s));
    }
    // Sort contiguous runs of option blocks alphabetically (A before B) without crossing prose.
    for (let i = 0; i < merged.length;) {
        if (merged[i].type !== 'opt') { i++; continue; }
        let j = i;
        while (j < merged.length && merged[j].type === 'opt') j++;
        const run = merged.slice(i, j).sort((a, b) => (a.sortKey || 0) - (b.sortKey || 0));
        for (let k = i; k < j; k++) merged[k] = run[k - i];
        i = j;
    }
    return merged.length ? merged : [{ type: 'plain', text: raw }];
}
/** Analysis renderer: one row per option letter when per-option structure is detected. */
function AnalysisRichText({ text, fontSize = 13 }) {
    const segs = splitAnalysisOptions(text);
    if (segs.length === 1 && segs[0].type === 'plain')
        return h(RichText, { text, fontSize });
    return h('div', { className: 'kg-analysis-segs' }, segs.map((s, i) => {
        if (s.type === 'opt') {
            const verdictText = s.text.slice(0, 14);
            const isGood = /正确|当选|符合(?!题意的是错误)/.test(verdictText) && !/错误|不符/.test(verdictText);
            const isBad = /错误|不符/.test(verdictText);
            const badgeBg = isGood ? 'rgba(16,185,129,.16)' : isBad ? 'rgba(148,163,184,.2)' : 'rgba(99,102,241,.14)';
            const badgeColor = isGood ? '#059669' : isBad ? '#64748b' : '#4f46e5';
            return h('div', { key: i, 'data-kg-opt-seg': s.letter, style: { display: 'flex', alignItems: 'flex-start', gap: 9, marginTop: i === 0 ? 0 : 6, padding: '7px 10px', background: isGood ? 'rgba(16,185,129,.05)' : 'rgba(148,163,184,.06)', borderRadius: 8, lineHeight: 1.75 } },
                h('span', { style: { flexShrink: 0, minWidth: 24, height: 24, padding: '0 5px', borderRadius: 7, background: badgeBg, color: badgeColor, fontWeight: 800, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, s.letter),
                h('div', { style: { flex: 1, minWidth: 0 } }, h(RichText, { text: s.text, fontSize })));
        }
        if (s.type === 'tail') {
            const isAns = /正确答案/.test(s.text);
            return h('div', { key: i, className: 'kg-analysis-tail', style: { marginTop: 8, padding: '2px 2px 0', fontWeight: isAns ? 700 : 400, fontSize: isAns ? fontSize : fontSize - 1, color: isAns ? '#059669' : '#64748b' } }, h(RichText, { text: s.text, fontSize: isAns ? fontSize : fontSize - 1 }));
        }
        return h('div', { key: i, style: { marginTop: i === 0 ? 0 : 7, lineHeight: 1.75 } }, h(RichText, { text: s.text, fontSize }));
    }));
}
function DimBlock({ kind, text }) {
    const m = DIM_META[kind];
    if (!m || !text)
        return null;
    return h('div', { style: { marginBottom: 10, padding: 12, background: 'rgba(148,163,184,.07)', borderRadius: 10, borderLeft: '3px solid ' + m.border } }, h('div', { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: m.color } }, m.icon + ' ' + m.title), kind === 'analysis' ? h(AnalysisRichText, { text, fontSize: 13 }) : h(RichText, { text }));
}
/** 标签行 */
function TagRow({ items }) {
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
const KG_SOURCE_META = {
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
function SourceBadge({ source, sources, exam, year, region, paperFile, extra }) {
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
function KgLoad({ label, pad, flex }) {
    return React.createElement("div", { className: "kg-load", style: pad ? { padding: pad } : flex ? { flex: 1 } : undefined },
        React.createElement("div", { className: "kg-spin", role: "status" }),
        label || null);
}
function KgErr({ msg, label, onRetry }) {
    return React.createElement("div", { style: { color: '#ef4444', fontSize: 13 } },
        (label || '加载失败') + ': ' + String(msg || '无数据'),
        onRetry ? React.createElement("button", { className: "kg-navbtn", style: { marginLeft: 8 }, onClick: onRetry }, "\u21BB \u91CD\u8BD5") : null);
}
function KgEmpty({ text, fontSize, color, pad }) {
    return React.createElement("div", { style: { fontSize: fontSize || 12, color: color || '#64748b', padding: pad ? pad + 'px 0' : undefined } }, text);
}
function KgChips({ items, onPick, gap }) {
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
class KaogongErrorBoundary extends React.Component {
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

    __kgM('client/ui-kit', { h, React, KgZoomCtx, entries, kgOptionsOf, kgTypeLabel, kgIsMultiType, kgIsMultiQuestion, kgToggleLetters, kgStorage, MOUNT_PATH, PORTS, APP_NAME, Stat, Bar, Card, kgDecodeEntities, kgCleanRichTextSpaces, splitStemItems, RichText, KgMarkdownDoc, G_BTN, G_BTN_ON, G_TAG, G_CHIP, Sparkline, stageColor, alertColor, KV_TAG, KV_BTN, KV_TH, optionStyle, OptionRow, DIM_META, splitAnalysisOptions, AnalysisRichText, DimBlock, TagRow, KG_SOURCE_META, SourceBadge, KgLoad, KgErr, KgEmpty, KgChips, KaogongErrorBoundary })

    /* ════════════ 模块 client/question/question-lightbox（拓扑序依赖在前） ════════════ */
/**
 * client/question/question-lightbox.tsx — 题目图片放大/缩小组件（cycle-25 统一题目渲染域）
 *
 * 设计动机（用户诉求）：题目的材料/题干/选项/解析（段 3-6）可能含图，
 * 前端需支持「点击放大、滚轮缩放、拖拽平移」。此前 RichText 内 <img> 是静态的，
 * 资料分析统计图/图形推理图在 320px 高度约束下不可辨识。
 *
 * 组成：
 *  - QwZoomImg：RichText 场景内联替身——点击打开全屏 Lightbox（无遮罩状态时零开销）
 *  - QwLightbox：全屏遮罩查看器——滚轮缩放（0.5-4x，围绕指针缩放）、拖拽平移、
 *    ESC/点击遮罩关闭、双击复位。状态全部组件内 useState（R7：无模块级可变状态）。
 *
 * R9 纪律：QwLightbox 的早退 return 在全部 hooks 之后；hook 链跨渲染恒定。
 * 前缀纪律：Qw* 顶层名全局唯一（combo 单作用域，教训⑨）。
 */
/** 缩放常量：0.5x-4x，滚轮单步 ×1.15 */
const QW_ZOOM_MIN = 0.5;
const QW_ZOOM_MAX = 4;
const QW_ZOOM_STEP = 1.15;
/**
 * QwLightbox — 全屏图片查看器（缩放/平移/关闭）。
 * 交互借鉴主流看图器：滚轮围绕指针缩放、按住拖拽平移、双击复位、ESC 关闭。
 */
function QwLightbox({ src, alt, onClose }) {
    /* ── hooks 全顶部（R9）：scale/offset/drag 三状态 + 三 ref ── */
    const [scale, setScale] = React.useState(1);
    const [offset, setOffset] = React.useState({ x: 0, y: 0 });
    const dragRef = React.useRef(null);
    const imgRef = React.useRef(null);
    /* ── 事件（useEffect 内挂 window 级监听，cleanup 成对） ── */
    React.useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
        } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    /** 围绕指针缩放：先记指针在内容坐标系的位置，缩放后平移使其保持不动 */
    const wheelZoom = (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? QW_ZOOM_STEP : 1 / QW_ZOOM_STEP;
        setScale((prev) => {
            const next = Math.min(QW_ZOOM_MAX, Math.max(QW_ZOOM_MIN, prev * factor));
            if (next === prev)
                return prev;
            // 指针相对遮罩中心的偏移 → 缩放前后该内容点保持在指针下
            const rect = e.currentTarget.getBoundingClientRect();
            const px = e.clientX - rect.left - rect.width / 2;
            const py = e.clientY - rect.top - rect.height / 2;
            setOffset((o) => ({
                x: px - (px - o.x) * (next / prev),
                y: py - (py - o.y) * (next / prev),
            }));
            return next;
        });
    };
    const dragStart = (e) => {
        if (e.button !== 0)
            return;
        dragRef.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y };
    };
    const dragMove = (e) => {
        const d = dragRef.current;
        if (!d)
            return;
        setOffset({ x: d.ox + (e.clientX - d.sx), y: d.oy + (e.clientY - d.sy) });
    };
    const dragEnd = () => { dragRef.current = null; };
    const dblReset = () => { setScale(1); setOffset({ x: 0, y: 0 }); };
    return (React.createElement("div", { style: { position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(8,12,24,.86)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: scale > 1 ? 'grab' : 'zoom-out' }, onClick: onClose, onWheel: wheelZoom, onMouseDown: dragStart, onMouseMove: dragMove, onMouseUp: dragEnd, onMouseLeave: dragEnd, onDoubleClick: dblReset, title: '滚轮缩放（0.5-4x）· 拖拽平移 · 双击复位 · ESC/点击遮罩关闭' },
        React.createElement("div", { style: { position: 'fixed', top: 12, right: 16, display: 'flex', gap: 8, alignItems: 'center' }, onClick: (e) => e.stopPropagation() },
            React.createElement("span", { style: { color: '#cbd5e1', fontSize: 12, fontFamily: 'monospace' } }, Math.round(scale * 100) + '%'),
            React.createElement("button", { style: { background: 'rgba(255,255,255,.12)', color: '#e2e8f0', border: 0, borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontSize: 13 }, onClick: () => setScale((s) => Math.max(QW_ZOOM_MIN, s / QW_ZOOM_STEP)) }, '－'),
            React.createElement("button", { style: { background: 'rgba(255,255,255,.12)', color: '#e2e8f0', border: 0, borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontSize: 13 }, onClick: () => setScale((s) => Math.min(QW_ZOOM_MAX, s * QW_ZOOM_STEP)) }, '＋'),
            React.createElement("button", { style: { background: 'rgba(255,255,255,.12)', color: '#e2e8f0', border: 0, borderRadius: 8, padding: '4px 10px', cursor: 'pointer', fontSize: 12 }, onClick: dblReset }, '复位'),
            React.createElement("button", { style: { background: 'rgba(239,68,68,.75)', color: '#fff', border: 0, borderRadius: 8, padding: '4px 12px', cursor: 'pointer', fontSize: 12 }, onClick: onClose }, '✕ 关闭')),
        React.createElement("img", { ref: imgRef, src: src, alt: alt || '题目配图放大查看', draggable: false, style: { maxWidth: '92vw', maxHeight: '88vh', transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + scale + ')', transition: dragRef.current ? 'none' : 'transform .12s ease-out', userSelect: 'none', borderRadius: 6, boxShadow: '0 8px 40px rgba(0,0,0,.5)' }, onClick: (e) => e.stopPropagation() })));
}
/**
 * QwZoomImg — 内联图片替身：渲染原 <img>，点击打开 QwLightbox。
 * 用于 RichText 的图片渲染替换（cycle-25 起 RichText 经 props.enableZoom 启用）。
 */
function QwZoomImg({ src, alt, style, onZoom }) {
    const [open, setOpen] = React.useState(false);
    return (React.createElement("span", { style: { display: 'inline-block', position: 'relative' } },
        React.createElement("img", { src: src, alt: alt || '题目配图（点击放大）', loading: "lazy", style: { ...style, cursor: 'zoom-in' }, onClick: (e) => { e.stopPropagation(); if (typeof onZoom === 'function')
                onZoom(); setOpen(true); }, title: '点击放大查看' }),
        open ? React.createElement(QwLightbox, { src: src, alt: alt, onClose: () => setOpen(false) }) : null));
}
    __kgM('client/question/question-lightbox', { QwLightbox, QwZoomImg })

    /* ════════════ 模块 client/question/question-kit（拓扑序依赖在前） ════════════ */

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
/* ══════════════ Lightbox 宿主（context 驱动，全组件域共享单实例） ══════════════ */
/** Lightbox 上下文：openLightbox(src, alt) 由 Host 提供；null = 未启用缩放 */
const QwZoomCtx = React.createContext(null);
function QwZoomHost({ children }) {
    const [cur, setCur] = React.useState(null);
    const openLightbox = React.useCallback((src, alt) => {
        setCur({ src: String(src || ''), alt: String(alt || '题目配图') });
    }, []);
    return (React.createElement(QwZoomCtx.Provider, { value: openLightbox },
        children,
        cur ? React.createElement(QwLightbox, { src: cur.src, alt: cur.alt, onClose: () => setCur(null) }) : null));
}
function QwNumberBadge({ no, score, flagged, onToggleFlag }) {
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
function QwSourceMeta({ q, hideInBrowse }) {
    if (hideInBrowse && !q.source && !(Array.isArray(q.sources) && q.sources.length))
        return null;
    if (!q.source && !q.exam && !q.paperFile && !(Array.isArray(q.sources) && q.sources.length))
        return null;
    // cycle-64：透传 sources[]（多源同题 → 逐个列出具体外源题库，而非只说「统一题库」）
    return React.createElement(SourceBadge, { ...{ source: q.source, sources: q.sources, exam: q.exam, year: q.year, region: q.region, paperFile: q.paperFile } });
}
function QwTypeTag({ q }) {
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
function QwMaterial({ text, matRef: materialRef, collapsed, onToggle }) {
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
function QwStem({ q }) {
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
function QwOptions({ q, interactive, selected, right, revealed, disabled, onSelect }) {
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
function qwSplitReasoningFastest(reasoning, fastest) {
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
function QwAnswerDims({ q, revealed, answerOf, hideBeforeAnswer }) {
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
function QwExamNavigator({ questions, answers, flags, current, onJump }) {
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
function QwQuestionCard({ q, mode = 'single', interactive, selected, right, revealed, disabled, onSelect, matCollapsed, matOnToggle, onToggleFlag, afterOptions }) {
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
function QwPaperMode({ questions, current, onJump, mode = 'exam', paperMeta, answers, flags, onSelect, onToggleFlag, selected, right, revealed, disabled, browseAnswers, afterOptions }) {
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

    __kgM('client/question/question-kit', { QwZoomHost, QwNumberBadge, QwSourceMeta, QwTypeTag, QwMaterial, QwStem, QwOptions, qwSplitReasoningFastest, QwAnswerDims, QwExamNavigator, QwQuestionCard, QwPaperMode })

    /* ════════════ 模块 client/views/study-view（拓扑序依赖在前） ════════════ */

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
function kgPaperLimitSec(n, mode) {
    const per = mode === 'srs' ? KG_PRACTICE_LIMITS['SRS 智能（错题回炉）'] : KG_PRACTICE_LIMITS['随机 / 专项 / 题型卷'];
    return n * per;
}
function kgFormatClock(sec) {
    const t = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
async function kgSubmitBlank(api, q) {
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
// cycle-25：题目七段渲染接入统一组件域 question-kit（组装器 + QwZoomHost 图片放大宿主）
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
function NativeDashboardView({ api, onGo }) {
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

function NativePracticeView({ api, onGoWrongbook, initialModule = '', initialSrs, initialKadian = '', initialCategory = '', initialQuestionId = '', initialMix = '', initialMixLabel = '', initialReviewDate = '', initialReviewTarget = 0, initialReviewMix = '' }) {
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
function NativeWrongbookView({ api, onGoPractice }) {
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
function NativeTuxingView({ api }) {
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

    __kgM('client/views/study-view', { kgPaperLimitSec, kgFormatClock, kgSubmitBlank, NativeDashboardView, NativePracticeView, NativeWrongbookView, NativeTuxingView })

    /* ════════════ 模块 client/views/huasheng13-md（拓扑序依赖在前） ════════════ */
/**
 * client/huasheng13-md.ts — 方法论视图的零依赖 Markdown 渲染链（cycle-18 复杂度拆分）
 *
 * 拆分动因：huasheng13-view.ts 单文件复杂度 218 > 预算 180（.cycles/config.yml complexity_budget）。
 * 拆法＝**只读纯函数外提**（本项目既定模式，见 CLAUDE.md cycle-13 教训①）：
 * 本模块只做「Markdown 文本 → React 节点」的纯变换，不持有可变状态、不发请求、不读盘。
 *
 * 覆盖：标题 / 段落 / 无序·有序列表 / 表格 / 代码围栏 / 引用 / 分隔线；检索命中高亮。
 * 安全：一切文本经 h() 生成元素，**绝不拼 HTML 字符串**（服务端从不注入 HTML，避免 XSS 面）。
 * 零 npm 依赖（不引 markdown 库）。
 *
 * ⚠️ 事故警示（cycle-18 R26）：本文件首次拆分用「朴素花括号计数」定位函数边界，
 * 被正则字面量里的 `{}`（如 /{1,6}/、/[.*+?^${}()|[\]\\]/）骗过 → 函数被截断、
 * 源文件语法损坏。教训：**拆分脚本必须以「顶层声明行号」为边界，禁止用括号平衡推断**；
 * 且重构前先确认可恢复路径（本次靠 dist/ 上一版产物无损恢复）。
 */
/** 命中高亮底色（检索命中与模块强调共用，克制使用） */
const HS13_HIT_BG = 'rgba(245,158,11,.32)';
/* ═══════════════════ 纯函数工具 ═══════════════════ */
/** 数值兜底：非数/NaN/Infinity 一律归 0（接口字段全部可选，不能把 NaN 带进渲染） */
function hs13Num(v) {
    const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v));
    return isFinite(n) ? n : 0;
}
/** 表格行拆分：去掉首尾竖线后按 | 切（单元格 trim） */
function hs13SplitRow(line) {
    let s = String(line == null ? '' : line).trim();
    if (s.charAt(0) === '|')
        s = s.slice(1);
    if (s.charAt(s.length - 1) === '|')
        s = s.slice(0, -1);
    return s.split('|').map((x) => x.trim());
}
/** 表格分隔行判定（| --- | :---: | 等；必须含 '-' 且只由 | - : 空白组成） */
function hs13IsTableSep(line) {
    const s = String(line == null ? '' : line).trim();
    if (!s || s.indexOf('-') < 0)
        return false;
    return /^\|?[\s:|-]+\|?$/.test(s);
}
/** 行是否属于「块起始」（段落累积在遇到块起始时截断，避免列表被并进段落） */
function hs13BlockStart(line) {
    const t = String(line == null ? '' : line).trim();
    if (!t)
        return true;
    if (/^```/.test(t))
        return true;
    if (/^#{1,6}\s+/.test(t))
        return true;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t))
        return true;
    if (/^\|/.test(t))
        return true;
    if (/^>\s?/.test(t))
        return true;
    if (/^([-*+]|\d+[.)])\s+/.test(t))
        return true;
    return false;
}
/**
 * markdown → 块级 token 数组（零依赖手写；复杂度 O(n)，n = 行数）。
 * 支持的块：标题(#1-6) / 段落 / 无序列表 / 有序列表 / 表格 / 代码围栏 / 引用 / 分隔线。
 * CRLF 先归一（语料历史是 CRLF，不归一会让表头判定全部失败）。
 */
function hs13MarkdownBlocks(src) {
    const lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
        const raw = lines[i];
        const t = String(raw == null ? '' : raw).trim();
        if (!t) {
            i++;
            continue;
        }
        // ── 代码围栏（闭合缺失也容忍：吃到文末） ──
        const fence = /^```\s*([\w#+-]*)\s*$/.exec(t);
        if (fence) {
            const lang = fence[1] || '';
            const buf = [];
            i++;
            while (i < lines.length && !/^```\s*$/.test(String(lines[i]).trim())) {
                buf.push(lines[i]);
                i++;
            }
            i++;
            blocks.push({ t: 'code', lang, text: buf.join('\n') });
            continue;
        }
        // ── 标题 ──
        const hm = /^(#{1,6})\s+(.*)$/.exec(t);
        if (hm) {
            blocks.push({ t: 'h', level: hm[1].length, text: hm[2] });
            i++;
            continue;
        }
        // ── 分隔线 ──
        if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
            blocks.push({ t: 'hr' });
            i++;
            continue;
        }
        // ── 表格（当前行以 | 开头 且 下一行是分隔行）──
        if (/^\|/.test(t) && i + 1 < lines.length && hs13IsTableSep(lines[i + 1])) {
            const head = hs13SplitRow(t);
            const rows = [];
            i += 2;
            while (i < lines.length && /^\|/.test(String(lines[i]).trim())) {
                rows.push(hs13SplitRow(lines[i]));
                i++;
            }
            blocks.push({ t: 'table', head, rows });
            continue;
        }
        // ── 引用（连续的 > 行合并为一块）──
        if (/^>\s?/.test(t)) {
            const buf = [];
            while (i < lines.length && /^>\s?/.test(String(lines[i]).trim())) {
                buf.push(String(lines[i]).trim().replace(/^>\s?/, ''));
                i++;
            }
            blocks.push({ t: 'quote', text: buf.join('\n') });
            continue;
        }
        // ── 无序列表（后续非块行并进上一项，兼容软换行）──
        if (/^([-*+])\s+/.test(t)) {
            const items = [];
            while (i < lines.length) {
                const s = String(lines[i]).trim();
                if (/^([-*+])\s+/.test(s)) {
                    items.push(s.replace(/^([-*+])\s+/, ''));
                    i++;
                }
                else if (s && !hs13BlockStart(s) && items.length) {
                    items[items.length - 1] += '\n' + s;
                    i++;
                }
                else
                    break;
            }
            blocks.push({ t: 'ul', items });
            continue;
        }
        // ── 有序列表 ──
        const ol = /^(\d+)[.)]\s+/.exec(t);
        if (ol) {
            const items = [];
            while (i < lines.length) {
                const s = String(lines[i]).trim();
                const m2 = /^(\d+)[.)]\s+/.exec(s);
                if (m2) {
                    items.push(s.replace(/^(\d+)[.)]\s+/, ''));
                    i++;
                }
                else if (s && !hs13BlockStart(s) && items.length) {
                    items[items.length - 1] += '\n' + s;
                    i++;
                }
                else
                    break;
            }
            blocks.push({ t: 'ol', items });
            continue;
        }
        // ── 段落：连续非块起始行合并（保留原换行，CJK 语料不宜强行补空格）──
        const buf = [];
        while (i < lines.length) {
            const s = String(lines[i]);
            if (!String(s).trim())
                break;
            if (buf.length > 0 && hs13BlockStart(s))
                break;
            buf.push(s);
            i++;
        }
        if (buf.length) {
            blocks.push({ t: 'p', text: buf.join('\n') });
        }
        else {
            // 防御分支：「看着像块起始但上面各分支都没接住」的行（如孤立的 |无表头|）
            // 也要保住原文 —— 按段落吐出并前进一行，绝不静默丢语料、绝不原地死循环
            blocks.push({ t: 'p', text: String(lines[i] == null ? '' : lines[i]) });
            i++;
        }
    }
    return blocks;
}
/** 正则字面量转义（检索词来自用户输入，必须转义后才能拼 RegExp） */
function hs13EscapeRe(s) {
    return String(s == null ? '' : s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
/**
 * 命中高亮切分：按 terms 里任一子串切段，返回 [{hit, v}]。
 * terms 是服务端 BM25 的 token（中文 bigram + 单字），可能重叠 → 交替匹配即可，
 * 视觉上仍正确（不会重复叠加样式）。空 terms 原样返回单段，调用方无需分支。
 */
function hs13HighlightParts(text, terms) {
    const src = String(text == null ? '' : text);
    const list = (Array.isArray(terms) ? terms : [])
        .filter((x) => typeof x === 'string' && x.length > 0)
        .slice(0, 24);
    if (!src || !list.length)
        return [{ hit: false, v: src }];
    const re = new RegExp('(' + list.map(hs13EscapeRe).join('|') + ')', 'g');
    const out = [];
    let last = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
        if (!m[0]) {
            re.lastIndex++;
            continue;
        } // 零宽匹配防御，绝不死循环
        if (m.index > last)
            out.push({ hit: false, v: src.slice(last, m.index) });
        out.push({ hit: true, v: m[0] });
        last = m.index + m[0].length;
    }
    if (last < src.length)
        out.push({ hit: false, v: src.slice(last) });
    return out;
}
/**
 * 行内 markdown → React 节点数组：**加粗** / `行内代码` / ![alt](src) 图片。
 * 必须用 h() 生成元素（不能拼 HTML 字符串，服务端不注入 HTML 就是为了避免 XSS 面）。
 */
function hs13Inline(text, keyBase) {
    const src = String(text == null ? '' : text);
    const out = [];
    const re = /!\[([^\]]*)\]\(([^)\s]+)[^)]*\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
    let last = 0;
    let n = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
        if (m.index > last)
            out.push(h('span', { key: keyBase + '-t' + (n++) }, src.slice(last, m.index)));
        if (m[2] !== undefined) {
            out.push(h('img', {
                key: keyBase + '-i' + (n++), src: m[2], alt: m[1] || '配图', loading: 'lazy',
                style: { maxWidth: '100%', maxHeight: 300, display: 'block', margin: '8px 0', borderRadius: 8, border: '1px solid rgba(148,163,184,.25)' },
                onError: (e) => {
                    if (e && e.target)
                        e.target.style.display = 'none';
                },
            }));
        }
        else if (m[3] !== undefined) {
            out.push(h('strong', { key: keyBase + '-b' + (n++), style: { fontWeight: 800 } }, m[3]));
        }
        else if (m[4] !== undefined) {
            out.push(h('code', {
                key: keyBase + '-c' + (n++),
                style: { background: 'rgba(99,102,241,.10)', color: '#4f46e5', padding: '1px 5px', borderRadius: 5, fontSize: 12, fontFamily: 'ui-monospace,Consolas,Menlo,monospace' },
            }, m[4]));
        }
        last = m.index + m[0].length;
    }
    if (last < src.length)
        out.push(h('span', { key: keyBase + '-t' + (n++) }, src.slice(last)));
    return out;
}
/** 单块渲染（纯函数，无 hook；供 hs13RenderBlocks 调用） */
function hs13RenderBlock(b, key) {
    if (!b || typeof b !== 'object')
        return null;
    if (b.t === 'h') {
        const lv = hs13Num(b.level) || 1;
        const style = {
            fontWeight: 800,
            lineHeight: 1.5,
            margin: lv <= 1 ? '4px 0 12px' : lv === 2 ? '18px 0 9px' : '14px 0 7px',
            fontSize: lv <= 1 ? 19 : lv === 2 ? 16.5 : lv === 3 ? 14.5 : 13.5,
            color: 'var(--text-primary,#0f172a)',
        };
        if (lv === 2) {
            style.paddingLeft = 9;
            style.borderLeft = '3px solid rgba(99,102,241,.55)';
        }
        return h('div', { key, style }, ...hs13Inline(b.text, key));
    }
    if (b.t === 'p') {
        return h('div', { key, style: { fontSize: 13, lineHeight: 1.85, margin: '8px 0', whiteSpace: 'pre-wrap', color: 'var(--text-primary,#0f172a)' } }, ...hs13Inline(b.text, key));
    }
    if (b.t === 'ul' || b.t === 'ol') {
        const items = Array.isArray(b.items) ? b.items : [];
        return h(b.t === 'ol' ? 'ol' : 'ul', { key, style: { margin: '8px 0', paddingLeft: 22, fontSize: 13, lineHeight: 1.85 } }, items.map((it, i) => h('li', { key: key + '-li' + i, style: { marginBottom: 3, whiteSpace: 'pre-wrap' } }, ...hs13Inline(it, key + '-li' + i))));
    }
    if (b.t === 'quote') {
        return h('div', { key, style: { margin: '10px 0', padding: '8px 12px', borderLeft: '3px solid rgba(148,163,184,.6)', background: 'rgba(148,163,184,.09)', borderRadius: '0 8px 8px 0', fontSize: 12.5, lineHeight: 1.8, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' } }, ...hs13Inline(b.text, key));
    }
    if (b.t === 'code') {
        return h('div', { key, style: { margin: '10px 0', background: 'rgba(15,23,42,.05)', borderRadius: 9, padding: '9px 12px', overflowX: 'auto' } }, h('pre', { style: { margin: 0, fontFamily: 'ui-monospace,Consolas,Menlo,monospace', fontSize: 11.5, lineHeight: 1.7, color: 'var(--text-primary)', whiteSpace: 'pre' } }, b.text || ''));
    }
    if (b.t === 'table') {
        const head = Array.isArray(b.head) ? b.head : [];
        const rows = Array.isArray(b.rows) ? b.rows : [];
        const cellStyle = { border: '1px solid rgba(148,163,184,.3)', padding: '5px 9px', fontSize: 12, lineHeight: 1.6, textAlign: 'left', verticalAlign: 'top' };
        return h('div', { key, style: { margin: '10px 0', overflowX: 'auto' } }, h('table', { style: { borderCollapse: 'collapse', width: '100%', minWidth: 260 } }, head.length ? h('thead', null, h('tr', null, head.map((c, i) => h('th', { key: key + '-th' + i, style: { ...cellStyle, background: 'rgba(99,102,241,.08)', fontWeight: 800, color: '#4338ca', whiteSpace: 'nowrap' } }, ...hs13Inline(c, key + '-th' + i))))) : null, h('tbody', null, rows.map((r, ri) => h('tr', { key: key + '-tr' + ri }, r.map((c, ci) => h('td', { key: key + '-td' + ri + '-' + ci, style: cellStyle }, ...hs13Inline(c, key + '-td' + ri + '-' + ci))))))));
    }
    if (b.t === 'hr') {
        return h('div', { key, style: { height: 1, background: 'rgba(148,163,184,.3)', margin: '14px 0' } });
    }
    return null;
}
/** 块数组 → React 节点数组 */
function hs13RenderBlocks(src, keyBase) {
    const blocks = hs13MarkdownBlocks(src);
    return blocks.map((b, i) => hs13RenderBlock(b, keyBase + '-k' + i)).filter(Boolean);
}
/**
 * catalog → 分组（左栏数据源）。
 * 六模块在前（保持 META 声明顺序 = 学习优先级），随后追加两个跨模块分组：
 * 策略层（strategy）与真题示例（examples）——它们不属于任何单一模块，但必须可见。
 */
/** markdown 渲染组件（零依赖；供文档正文与题干复用） */
function Hs13Markdown(props) {
    const src = props && props.src != null ? props.src : '';
    if (!String(src).trim())
        return h('div', { style: { fontSize: 12, color: 'var(--text-faint)' } }, '（正文为空）');
    return h('div', { style: { fontSize: props && props.fontSize ? props.fontSize : 13 } }, ...hs13RenderBlocks(src, 'hs13md'));
}
/** 命中高亮片段（检索结果 / 摘要共用） */
function Hs13Snippet(props) {
    const text = String((props && props.text) || '');
    if (!text)
        return null;
    const parts = hs13HighlightParts(text, props && props.terms);
    return h('div', {
        style: {
            fontSize: 11.5, lineHeight: 1.75, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap',
            background: 'rgba(148,163,184,.07)', borderRadius: 8, padding: '6px 9px', marginTop: 5,
        },
    }, parts.map((p, i) => (p.hit
        ? h('mark', { key: 'hs13h' + i, style: { background: HS13_HIT_BG, color: 'inherit', borderRadius: 3, padding: '0 1px' } }, p.v)
        : h('span', { key: 'hs13h' + i }, p.v))));
}
    __kgM('client/views/huasheng13-md', { hs13Num, Hs13Markdown, Hs13Snippet })

    /* ════════════ 模块 client/views/huasheng13-view（拓扑序依赖在前） ════════════ */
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
function NativeHuasheng13View(props) {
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
    __kgM('client/views/huasheng13-view', { NativeHuasheng13View })

    /* ════════════ 模块 client/views/papers-view（拓扑序依赖在前） ════════════ */

/**
 * papers-view.ts — 真题卷族视图（cycle-13 T-025 从 client.ts 拆出）
 * 模考 / 真题卷库 / 专题 / 申论评改。
 */
// cycle-52：申论草稿 localStorage 收敛到 kgStorage 门面
// cycle-52 续：手写加载/错误/空态收拢到 ui-kit 三态基建（KgLoad/KgErr/KgEmpty，C44 纪律）
// cycle-13 专题枢纽：行测刷题 / 图形推理 / 深度题库 三个既有视图嵌入本页分区（R9：h() 挂载）
// cycle-18：专题枢纽「📖 方法论」分区直接挂花生十三体系（语料由「📦 题库管理」安装到数据根）。
// 依赖方向 papers-view → huasheng13-view 是单向的；bundler 会按拓扑序排布（不会成环）。
// cycle-25：题目渲染接入统一组件域（QwQuestionCard 七段卡 / 答题卡 / QwZoomHost 图片放大宿主）
function NativePapersView({ api, initialSubject = '', initialMode, initialPaperId }) {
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
function NativeTopicsView({ api, onGo, initialModule = '', initialTab = '' }) {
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
function TopicMethodView({ api }) {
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
function TopicMethodHub({ api }) {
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
function kgEssayFmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(r);
}
function kgEssayScoreOf(q) {
    if (q && q.score != null && Number(q.score) > 0) return Number(q.score);
    const m = String((q && q.stem) || '').match(/[（(]\s*(\d+)\s*分\s*[)）]/);
    return m ? Number(m[1]) : 20;
}
function kgEssaySuggestMin(q) {
    const sc = kgEssayScoreOf(q);
    if (sc >= 50) return 60;
    if (sc >= 35) return 40;
    if (sc >= 30) return 30;
    if (sc >= 20) return 22;
    if (sc >= 15) return 18;
    return 15;
}
function kgEssayPaperRules(region, paperType) {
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

function KgEssayTimerBar({ title, remaining, elapsed, running, timeUp, extra, onToggle, onPreset, presets, right }) {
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

function NativeEssayView({ api, initialType = '', initialAuto, initialMode = '', initialRegion = '', initialPaperType = '', initialPaperId = '' }) {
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

    __kgM('client/views/papers-view', { NativePapersView, NativeTopicsView, TopicMethodView, TopicMethodHub, kgEssayFmtTime, kgEssayScoreOf, kgEssaySuggestMin, kgEssayPaperRules, KgEssayTimerBar, NativeEssayView })

    /* ════════════ 模块 shared/kernel（拓扑序依赖在前） ════════════ */
/**
 * shared/kernel.ts — L4 内核层纯函数（cycle-49 统一内核第一步）
 *
 * ── 定位（四层依赖最上层，见 docs/agents/STORAGE-LAYER.md §1）──
 *   内核层只放**确定性纯算法**：同一输入必然同一输出，不碰 fs / db / 网络 / 时间。
 *   server 与 client 双方共用，是「同一业务语义只有一个事实源」的物理载体。
 *
 * ── 为什么必须有这个模块 ──
 *   收敛前实测漂移（cycle-49 三域调研）：
 *     · percentile 在 telemetry.ts:67 与 methodologyApi.ts:84 逐字重复（注释自称同口径却各写一份）；
 *     · PageRank 服务端 manifest.ts:424 iter=40、客户端 graph-analytics.ts:80 iter=24
 *       → 同一张图两侧中心性不同（白盒 pagerank 着色与图算法快照对不上）。
 *   本模块收口这些算法，调用方一律 import，禁止再写第二份。
 *
 * ── 铁律 ──
 *   ① 零 IO（禁一切文件读写 / 时钟 / 随机源）——tests/smoke/kernel.test.mjs I1/I2 机器化守卫；
 *      注：守卫按源码字面匹配，故注释中亦不写文件读写函数名，避免假阳性；
 *   ② 确定性：遍历顺序固定（索引序 + 字典序），不依赖对象插入序的语义差异；
 *   ③ 客户端消费走 bundler 递归发现（cycle-24）：本文件可被 client/graph/*.ts import type 之外的
 *      值导入——bundler 会把模块 id 解析为 posix 相对路径（shared/kernel），顶层名须全局唯一；
 *   ④ 本文件只导出带 kgKernel 前缀或通用纯名（percentile/pageRank 等），不引入任何 DOM/Node 类型。
 */
/** 数值归一：任何非法输入收敛为 0（避免 NaN 污染 JSON 响应） */
function kgNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}
/** 覆盖率归一：强制落到 [0,1] */
function kgClamp01(v) {
    const n = Number(v);
    if (!Number.isFinite(n))
        return 0;
    return Math.min(1, Math.max(0, n));
}
/** 定点小数（2 位）——遥测/评分展示口径统一 */
function kgRound2(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
/** 定点小数（4 位）——BM25 score 口径统一 */
function kgRound4(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}
/**
 * 有序样本百分位（p∈[0,100]，最近秩法）。
 * 唯一事实源：原 telemetry.ts:67 与 methodologyApi.ts:84 两份逐字重复实现收敛于此。
 * 输入须已排序；空样本返回 0（不臆造、不抛错）。
 */
function percentile(sorted, p) {
    if (!sorted.length)
        return 0;
    return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}
/**
 * PageRank 幂迭代（d 阻尼系数，iter 迭代次数）。
 * 唯一事实源：服务端 manifest.ts:424（iter=40）与客户端 graph-analytics.ts:80（iter=24）
 * 参数漂移收敛于此——调用方若需不同迭代数须显式传参并在调用处注明理由，
 * 默认口径为 iter=40（服务端权威基线）。
 *
 * 确定性：初始化 1/n，遍历按 nodes 数组顺序；dangling 质量均分；过程无随机。
 */
function pageRank(nodes, edges, opts = {}) {
    const d = opts.d == null ? 0.85 : opts.d;
    const iter = opts.iter == null ? 40 : opts.iter;
    const list = Array.isArray(nodes) ? nodes : [];
    const es = Array.isArray(edges) ? edges : [];
    const n = list.length;
    const out = {};
    if (!n)
        return out;
    const adj = {};
    for (const x of list) {
        out[x.id] = 1 / n;
        adj[x.id] = [];
    }
    for (const e of es) {
        if (adj[e.source] && out[e.target] !== undefined)
            adj[e.source].push(e.target);
    }
    for (let it = 0; it < iter; it++) {
        let dangling = 0;
        for (const x of list)
            if (adj[x.id].length === 0)
                dangling += out[x.id];
        const next = {};
        for (const x of list)
            next[x.id] = (1 - d) / n + d * (dangling / n);
        for (const x of list) {
            const share = out[x.id] / (adj[x.id].length || 1);
            for (const t of adj[x.id])
                if (next[t] !== undefined)
                    next[t] += d * share;
        }
        for (const x of list)
            out[x.id] = next[x.id];
    }
    return out;
}
/** 页面名次默认迭代数（单一事实源——服务端/客户端/守卫三方共用） */
const KG_PAGERANK_ITER = 40;
/**
 * 弱点权重公式 1/(rate+0.15)（SRS 抽题 / 智能排程 / 池抽题三处同源模型的纯公式）。
 *
 * 收敛纪律（cycle-50）：公式本身是唯一事实源，但「无数据先验」是**业务语义差异**，
 * 由各调用方自行决定并显式传 rate——本函数不做默认先验，避免把差异藏进内核：
 *   · srs.ts:107       无数据 rate=0.5 → 中性权重 1.538（抽题不偏爱新模块）；
 *   · planSchedule.ts  无数据 rate=0   → 最高权重 6.67（排程优先接触新模块）；
 *   · poolApi.ts       无数据 rate=0   → 同排程（moduleRate 返回 0）。
 * rate 统一 clamp 到 [0,1]；非法输入收敛为 0（与调用方必传数值的契约一致）。
 */
function weaknessWeight(rate) {
    const n = Number(rate);
    const r = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    return 1 / (r + 0.15);
}
/**
 * 环形缓冲裁剪（cycle-60：telemetry LAT_RING 与 methodologyApi RECENT_RING 同语义统一）。
 * 语义：就地保留数组末 max 项，返回同一数组引用（调用方无感，零拷贝）。
 * 确定性：纯数组操作，无时钟/随机；max<=0 清空。
 * 用法：`ringPush(arr, item, max)` 等价于 `arr.push(item); ringTrim(arr, max)`。
 */
function ringTrim(arr, max) {
    const m = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 0;
    if (arr.length > m)
        arr.splice(0, arr.length - m);
    return arr;
}
/** 环形写入糖：push + trim，返回被裁剪后的数组（同一引用） */
function ringPush(arr, item, max) {
    arr.push(item);
    return ringTrim(arr, max);
}
/**
 * 计算多层配额的**确定性命中名额**（守恒 + 让渡）。
 *
 * @param total  本次要抽的总题数 n
 * @param layers 按优先级排列的层（前面的层先吃名额）
 * @returns 每层应取的条数（Σ ≤ total，且每项 ≥ 0）
 *
 * 语义：`cap` 是「这层最多吃多少」，剩余名额是硬约束——两者取小。
 * 只在最后一层（兜底）允许「不足」：上游查询可能真的没那么多题。
 */
function quotaPlan(total, layers) {
    const n = Math.max(0, Math.floor(kgNum(total)));
    let left = n;
    return (Array.isArray(layers) ? layers : []).map(l => {
        const cap = Math.max(0, Math.floor(kgNum(l.cap)));
        const take = Math.min(cap, left);
        left -= take;
        return take;
    });
}
/**
 * 加权随机抽样（无放回，确定性可注入 rand）。
 *
 * @param weights 每项权重（非负；全 0 时退化为均匀）
 * @param n       抽几个
 * @param rand    随机源（默认 Math.random；测试注入固定序列以获得确定性）
 * @returns 选中项的下标数组（按抽取顺序）
 *
 * 语义：权重正比于「越弱越密」（weaknessWeight 的输出直接喂进来）。
 * 抽完一项后该位置权重置 0（无放回），避免重复。
 */
function weightedPickIndex(weights, n, rand = Math.random) {
    const w = (Array.isArray(weights) ? weights : []).map(x => Math.max(0, kgNum(x)));
    const want = Math.max(0, Math.min(Math.floor(kgNum(n)), w.length));
    const picked = [];
    const used = new Array(w.length).fill(false);
    for (let k = 0; k < want; k++) {
        const total = w.reduce((s, x, i) => (used[i] ? s : s + x), 0);
        if (total <= 0) {
            // 全 0/抽空 → 退化为「取第一个未用的」（保证一定能抽满，不返回短数组）
            const idx = used.findIndex(u => !u);
            if (idx < 0)
                break;
            picked.push(idx);
            used[idx] = true;
            continue;
        }
        let r = rand() * total;
        let chosen = -1;
        for (let i = 0; i < w.length; i++) {
            if (used[i])
                continue;
            r -= w[i];
            if (r <= 0) {
                chosen = i;
                break;
            }
        }
        if (chosen < 0)
            chosen = w.findIndex((_, i) => !used[i]); // 浮点兜底
        if (chosen < 0)
            break;
        picked.push(chosen);
        used[chosen] = true;
    }
    return picked;
}
/**
 * 模块弱点权重向量（SRS 抽题 / 池抽题 / 智能排程共用）。
 *
 * @param modules 模块名数组（顺序即返回顺序）
 * @param byModule 进度里的模块统计 `{ [module]: {answered, correct} }`
 * @param emptyRate 「无作答数据」时的中性/激进先验（**业务语义差异由调用方声明**：
 *                  SRS 用 0.5 中性、排程与池抽题用 0 优先新模块）
 *
 * 为什么把 emptyRate 做成参数而不是常量：cycle-50 的教训——公式是单一事实源，
 * 但「无数据意味着什么」是业务判断，必须留在调用侧显式可见，不能藏进内核默认值。
 */
function moduleWeakness(modules, byModule, emptyRate = 0.5) {
    return (Array.isArray(modules) ? modules : []).map(m => {
        const s = byModule && byModule[m];
        const rate = s && kgNum(s.answered) > 0 ? kgNum(s.correct) / kgNum(s.answered) : emptyRate;
        return weaknessWeight(rate);
    });
}
    __kgM('shared/kernel', { kgNum, kgClamp01, kgRound2, kgRound4, percentile, pageRank, KG_PAGERANK_ITER, weaknessWeight, ringTrim, ringPush, quotaPlan, weightedPickIndex, moduleWeakness })

    /* ════════════ 模块 client/graph/graph-analytics（拓扑序依赖在前） ════════════ */
/**
 * graph-analytics.ts — 图谱纯分析工具与语义色板（cycle-13 T-025 从 client.ts 拆出）
 *
 * GRAPH_NODE_META / GRAPH_EDGE_META：图语义降级色板（服务端下发时以服务端为准，
 * 与 manifest 的 NODE_META 同构）；graphHash：FNV-1a 确定性散列（替代 Math.random，
 * 布局可复现）；graphFuzzyIndex：模糊搜索打分；graphLocalPageRank/graphLocalAnalytics：
 * 服务端 analytics 缺席时的本地确定性降级；graphReadPresetLayout/graphReadLayers：
 * 服务端布局/层级字段读取；graphEngineStub：canvas 不可用时的无操作引擎壳。
 * 本模块零状态、零 DOM 依赖，可被引擎/物理/视图三方安全共享。
 */
/* ════════════════════════════════════════════════════════════════════
 * cycle-12 · 原生交互式图谱（Canvas 2D 力导向）
 * 契约 §3：真交互（缩放/平移/拖节点 pin/hover/选中详情/搜索/类型过滤/
 * 布局切换/路径分析/自适应/降级）。R9：本视图仍是 props.data 驱动的真组件，
 * 全部 hook 写在组件顶部、数量跨渲染恒定；事件一律 onClick 驼峰。
 *
 * 【与服务端并行开发的兼容策略】task-1 追加的 nodeMeta / edgeMeta /
 * analytics / layout 字段在本文件里**全部按可选消费**：
 *   · 无 nodeMeta / edgeMeta → 用下方 GRAPH_NODE_META / GRAPH_EDGE_META 降级常量；
 *   · 无 analytics → 本地算 degree / 连通分量 / 标签传播社区 / 集聚系数 / PageRank；
 *   · 无 layout → 确定性圆环初始化（hash(id) 抖动，绝不用 Math.random，保证可复现）；
 *   · 无 nodes / edges（旧路由或 render mock）→ 友好空态，且不渲染 role="alert"。
 * ════════════════════════════════════════════════════════════════════ */
/** 节点类型元数据降级副本（与服务端 NODE_META 同构；服务端下发时以服务端为准） */
const GRAPH_NODE_META = {
    plugin: { label: '插件', color: '#6366f1', icon: '📦', layer: 0 },
    lifecycle: { label: '生命周期', color: '#0ea5e9', icon: '🔁', layer: 1 },
    entry: { label: '入口', color: '#8b5cf6', icon: '🚪', layer: 1 },
    channel: { label: '通道', color: '#14b8a6', icon: '🔌', layer: 1 },
    view: { label: '视图', color: '#f59e0b', icon: '🖥', layer: 2 },
    endpoint: { label: '端点', color: '#3b82f6', icon: '🔗', layer: 2 },
    tool: { label: '工具', color: '#ec4899', icon: '🧰', layer: 2 },
    domain: { label: '数据域', color: '#10b981', icon: '🗂', layer: 3 },
    repo: { label: '仓库', color: '#64748b', icon: '📚', layer: 4 },
    module: { label: '模块', color: '#84cc16', icon: '🧩', layer: 5 },
    method: { label: '方法论', color: '#a855f7', icon: '📖', layer: 5 },
    phase: { label: '阶段', color: '#f97316', icon: '📅', layer: 5 },
    day: { label: '日', color: '#94a3b8', icon: '·', layer: 6 },
};
/** 边类型元数据降级副本（与服务端 EDGE_META 同构） */
const GRAPH_EDGE_META = {
    contains: { label: '包含', color: '#94a3b8' },
    produces: { label: '生产', color: '#3b82f6' },
    consumes: { label: '消费', color: '#10b981' },
    registers: { label: '注册', color: '#6366f1' },
    serves: { label: '服务', color: '#14b8a6' },
    hosts: { label: '承载', color: '#8b5cf6' },
    next: { label: '下一阶段', color: '#0ea5e9' },
    'consumed-by': { label: '被消费', color: '#f59e0b' },
    feeds: { label: '喂给', color: '#84cc16' },
};
/** 字符串 → [0,1) 的确定性散列（FNV-1a；替代 Math.random，保证布局可复现） */
function graphHash(s) {
    const str = String(s == null ? '' : s);
    let hv = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        hv ^= str.charCodeAt(i);
        hv = Math.imul(hv, 16777619);
    }
    return ((hv >>> 0) % 100000) / 100000;
}
function graphClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
/** 模糊匹配：先子串，再子序列；命中返回权重（越小越靠前），未命中 -1 */
function graphFuzzyIndex(hay, needle) {
    if (!needle)
        return -1;
    const direct = hay.indexOf(needle);
    if (direct >= 0)
        return direct;
    let pos = 0;
    for (let i = 0; i < needle.length; i++) {
        const at = hay.indexOf(needle[i], pos);
        if (at < 0)
            return -1;
        pos = at + 1;
    }
    return 999;
}
/**
 * 本地 PageRank（幂迭代 d=0.85）：服务端 rank 只有 top12，着色/抽屉需要任意节点值
 *  （W2b 起导出：着色模型 pagerank 模式的全量分数来源）。
 *
 * cycle-49 内核收敛：迭代数从 24 对齐到 kernel 事实源 KG_PAGERANK_ITER=40
 *（原客户端 24 / 服务端 manifest.ts:424 为 40，同一图两侧中心性不同 = 真实漂移）。
 * cycle-60 R5：bundler 已支持跨目录值导入（白名单 shared/kernel）——本函数直接调用
 * kernel.pageRank，彻底消灭「镜像常量 + 镜像算法体」漂移（不再有两份实现）。
 */
const KG_LOCAL_PAGERANK_ITER = KG_PAGERANK_ITER;
function graphLocalPageRank(nodes, edges) {
    try {
        return pageRank(nodes, edges, { iter: KG_PAGERANK_ITER });
    }
    catch {
        return {};
    }
}
/**
 * 本地图分析降级实现（analytics 缺失时使用）：
 * degree / 连通分量（迭代并查集，无递归）/ 孤儿 / 标签传播社区 / 平均集聚系数 / PageRank。
 * 全部确定性（索引序 + 字典序），同输入两次输出深相等。
 */
function graphLocalAnalytics(nodes, edges) {
    const empty = { degree: {}, density: 0, components: 0, orphans: [], communities: [], clustering: { avg: 0 }, pagerank: {} };
    try {
        const list = (Array.isArray(nodes) ? nodes : []).filter(x => x && x.id);
        const es = (Array.isArray(edges) ? edges : []).filter(e => e && e.source && e.target);
        const degree = {}, adj = {};
        for (const n of list) {
            degree[n.id] = { in: 0, out: 0, total: 0 };
            adj[n.id] = new Set();
        }
        for (const e of es) {
            if (!degree[e.source] || !degree[e.target])
                continue;
            degree[e.source].out++;
            degree[e.target].in++;
            adj[e.source].add(e.target);
            adj[e.target].add(e.source);
        }
        for (const id of Object.keys(degree))
            degree[id].total = degree[id].in + degree[id].out;
        const V = list.length, E = es.length;
        // 连通分量
        const parent = {};
        for (const n of list)
            parent[n.id] = n.id;
        const find = (x) => { let r = x; while (parent[r] !== r)
            r = parent[r]; while (parent[x] !== r) {
            const nx = parent[x];
            parent[x] = r;
            x = nx;
        } return r; };
        for (const e of es) {
            if (parent[e.source] === undefined || parent[e.target] === undefined)
                continue;
            const a = find(e.source), b = find(e.target);
            if (a !== b)
                parent[a] = b;
        }
        const roots = new Set();
        for (const n of list)
            roots.add(find(n.id));
        // 孤儿（度 0）
        const orphans = list.filter(n => (degree[n.id] || {}).total === 0).map(n => n.id);
        // 社区：标签传播（索引序 + 平票取字典序最小标签，确定性）
        const label = {};
        for (const n of list)
            label[n.id] = String(n.id);
        for (let it = 0; it < 20; it++) {
            let changed = false;
            for (const n of list) {
                const cnt = {};
                adj[n.id].forEach((nb) => { const l = label[nb]; cnt[l] = (cnt[l] || 0) + 1; });
                let best = label[n.id], bestC = 0;
                const keys = Object.keys(cnt).sort();
                for (const k of keys)
                    if (cnt[k] > bestC) {
                        best = k;
                        bestC = cnt[k];
                    }
                if (best !== label[n.id]) {
                    label[n.id] = best;
                    changed = true;
                }
            }
            if (!changed)
                break;
        }
        const groups = {};
        for (const n of list) {
            const l = label[n.id];
            (groups[l] = groups[l] || []).push(n.id);
        }
        const communities = Object.keys(groups).sort().map(id => ({ id, size: groups[id].length, members: groups[id] }))
            .sort((a, b) => b.size - a.size || (a.id < b.id ? -1 : 1));
        // 平均集聚系数（无向；度 <2 记 0）
        let sum = 0;
        for (const n of list) {
            const nb = Array.from(adj[n.id]);
            const k = nb.length;
            if (k < 2)
                continue;
            let links = 0;
            for (let i = 0; i < k; i++)
                for (let j = i + 1; j < k; j++)
                    if (adj[nb[i]].has(nb[j]))
                        links++;
            sum += (2 * links) / (k * (k - 1));
        }
        return {
            degree,
            density: V > 1 ? +(E / (V * (V - 1))).toFixed(4) : 0,
            components: roots.size,
            orphans,
            communities,
            clustering: { avg: V ? +(sum / V).toFixed(4) : 0 },
            pagerank: graphLocalPageRank(list, es),
        };
    }
    catch {
        return empty;
    }
}
/** 读取服务端预置布局：兼容 {id:{x,y}} / {nodes:{...}} / {id:{...}} 三种形态 */
function graphReadPresetLayout(raw) {
    try {
        const l = raw && raw.layout;
        if (!l || typeof l !== 'object')
            return null;
        if (l.nodes && typeof l.nodes === 'object')
            return l.nodes;
        let found = false;
        for (const k of Object.keys(l)) {
            const v = l[k];
            if (v && typeof v === 'object' && typeof v.x === 'number' && typeof v.y === 'number') {
                found = true;
                break;
            }
        }
        return found ? l : null;
    }
    catch {
        return null;
    }
}
/** 读取服务端分层结果：analytics.layers.layer（id→层号） */
function graphReadLayers(raw) {
    try {
        const an = raw && raw.analytics;
        const l = an && an.layers;
        if (l && l.layer && typeof l.layer === 'object')
            return l.layer;
        return null;
    }
    catch {
        return null;
    }
}
/* ══ cycle-13 W2b · 着色模式支持（确定性纯函数族：视图 useMemo 一次计算 O(V)，
 *    引擎每帧只查表，不做重计算）══ */
/** 连续指标五停色渐变带（低 → 高；线性 RGB 插值，确定性；#6366f1→#22d3ee→#34d399→#f59e0b→#ef4444） */
const GRAPH_SEQ_STOPS = ['#6366f1', '#22d3ee', '#34d399', '#f59e0b', '#ef4444'];
/** 社区定性色板（12 色循环；按社区在 communities 数组中的确定性序取色） */
const GRAPH_COMMUNITY_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ec4899', '#0ea5e9', '#8b5cf6', '#f97316', '#14b8a6', '#ef4444', '#84cc16', '#a855f7', '#64748b'];
/** 着色模式描述（控制条胶囊与提示文案共用；id 与视图 state 一一对应） */
const GRAPH_COLOR_MODES = [
    { id: 'type', label: '类型', tip: '按节点类型着色（默认）' },
    { id: 'community', label: '社区', tip: '按标签传播社区着色（12 色循环）' },
    { id: 'pagerank', label: 'PageRank', tip: '按 PageRank 分数渐变着色' },
    { id: 'betweenness', label: '中介', tip: '按中介中心性渐变着色' },
    { id: 'degree', label: '度', tip: '按节点度数渐变着色' },
    // cycle-21 W2 学习画像叠加（T-026）：模块掌握率弱→强渐变；模块/端点/视图三类节点生效
    { id: 'mastery', label: '掌握度', tip: '按「我的模块正确率」弱→强着色（红=弱区）' },
];
/** hex → [r,g,b]（解析失败返回 null，调用方必须兜底；不抛错） */
function graphParseHex(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m)
        return null;
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
/** 颜色明暗调整：f>0 向白混合（提亮高光），f<0 向黑混合（压暗边缘）；纯计算，确定性 */
function graphShade(hex, f) {
    const rgb = graphParseHex(hex);
    if (!rgb)
        return String(hex || '#94a3b8');
    const k = graphClamp(Number(f) || 0, -1, 1);
    const mix = (c) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
    return '#' + rgb.map(c => graphClamp(mix(c), 0, 255).toString(16).padStart(2, '0')).join('');
}
/** 连续指标 → 渐变色（t ∈ [0,1]，越界收敛；确定性） */
function graphSeqColor(t) {
    const x = graphClamp(Number(t) || 0, 0, 1);
    const n = GRAPH_SEQ_STOPS.length - 1;
    const seg = Math.min(n - 1, Math.floor(x * n));
    const f = x * n - seg;
    const a = graphParseHex(GRAPH_SEQ_STOPS[seg]), b = graphParseHex(GRAPH_SEQ_STOPS[seg + 1]);
    if (!a || !b)
        return GRAPH_SEQ_STOPS[seg];
    return '#' + a.map((c, i) => Math.round(c + (b[i] - c) * f).toString(16).padStart(2, '0')).join('');
}
/**
 * 本地 Brandes 介数中心性（无向、无权）—— O(V·E)，V=600/E=2k 量级毫秒级。
 * 服务端 analytics.betweenness 只下发 top20（不足以给全部节点着色），视图切到
 * 「中介」模式时用本函数全量补齐；实现确定性（id 字典序 + 邻接升序）。
 * @returns {[id]: score} 归一化 0..1（与 manifest 版同口径：除以 ((V-1)(V-2)/2)）
 */
function graphLocalBetweenness(nodes, edges) {
    const out = {};
    try {
        const list = (Array.isArray(nodes) ? nodes : []).filter(x => x && x.id != null).map(x => String(x.id)).sort();
        const es = (Array.isArray(edges) ? edges : []).filter(e => e && e.source && e.target);
        const adj = {};
        for (const id of list)
            adj[id] = [];
        const seen = {};
        for (const e of es) {
            const a = String(e.source), b = String(e.target);
            if (!adj[a] || !adj[b] || a === b)
                continue;
            const k = a < b ? a + '|' + b : b + '|' + a; // 无向去重（并行边只计一次）
            if (seen[k])
                continue;
            seen[k] = true;
            adj[a].push(b);
            adj[b].push(a);
        }
        for (const id of list)
            adj[id].sort();
        const n = list.length;
        if (n < 3) {
            for (const id of list)
                out[id] = 0;
            return out;
        }
        const idx = {};
        list.forEach((id, i) => { idx[id] = i; });
        const adjIdx = list.map(id => adj[id].map((x) => idx[x]));
        // TypedArray + 复用前驱表（每源清零重填，零分配抖动）
        const CB = new Float64Array(n), sigma = new Float64Array(n), delta = new Float64Array(n);
        const dist = new Int32Array(n), stack = new Int32Array(n), order = new Int32Array(n);
        const preds = new Array(n);
        for (let i = 0; i < n; i++)
            preds[i] = [];
        for (let s = 0; s < n; s++) {
            sigma.fill(0);
            delta.fill(0);
            dist.fill(-1);
            for (let i = 0; i < n; i++)
                preds[i].length = 0;
            sigma[s] = 1;
            dist[s] = 0;
            let qh = 0, qt = 0, sp = 0;
            order[qt++] = s;
            while (qh < qt) {
                const v = order[qh++];
                stack[sp++] = v;
                const dv = dist[v] + 1;
                for (const w of adjIdx[v]) {
                    if (dist[w] < 0) {
                        dist[w] = dv;
                        order[qt++] = w;
                    }
                    if (dist[w] === dv) {
                        sigma[w] += sigma[v];
                        preds[w].push(v);
                    }
                }
            }
            while (sp > 0) {
                const w = stack[--sp];
                const sw = sigma[w];
                for (const v of preds[w])
                    if (sw > 0)
                        delta[v] += (sigma[v] / sw) * (1 + delta[w]);
                if (w !== s)
                    CB[w] += delta[w];
            }
        }
        const norm = 1 / (((n - 1) * (n - 2)) / 2);
        for (let i = 0; i < n; i++) {
            const sc = CB[i] * norm;
            out[list[i]] = isFinite(sc) ? +sc.toFixed(6) : 0;
        }
        return out;
    }
    catch {
        return out;
    }
}
/** 度分布直方图 bins（{deg,count} 按度升序）：服务端 degreeStats 缺席时用本地 degree map 兜底 */
function graphDegreeHistogram(degreeMap) {
    try {
        const cnt = {};
        for (const k of Object.keys(degreeMap || {})) {
            const d = degreeMap[k];
            const t = (d && typeof d.total === 'number') ? d.total : (((d && d.in) || 0) + ((d && d.out) || 0));
            cnt[t] = (cnt[t] || 0) + 1;
        }
        return Object.keys(cnt).map(Number).sort((a, b) => a - b).map(deg => ({ deg, count: cnt[deg] }));
    }
    catch {
        return [];
    }
}
/**
 * 着色模型（W2b 核心纯函数）：
 *  · type        → null（引擎回退 GRAPH_NODE_META 色板，行为与旧版逐字节一致）
 *  · community   → 12 色定性循环（未入社区 → 灰 #94a3b8）
 *  · pagerank/betweenness/degree → 五停渐变（按 min-max 归一化分数取色）
 * src.boost 开启时连续模式半径随分数 +10%~30% 浮动（纯视觉：不影响 hitTest 与布局）。
 * @returns {colors:{[id]:css色}, radius:{[id]:系数}, legend, min, max} 或 null
 */
function graphPaintModel(nodes, mode, src) {
    try {
        const m = String(mode || 'type');
        if (m === 'type')
            return null;
        const list = (Array.isArray(nodes) ? nodes : []).filter(x => x && x.id != null);
        const colors = {}, radius = {};
        if (m === 'community') {
            const comms = Array.isArray(src && src.communities) ? src.communities : [];
            const indexOf = {};
            comms.forEach((c, i) => { for (const id of (c && c.members) || [])
                indexOf[String(id)] = i; });
            for (const n of list) {
                const ci = indexOf[String(n.id)];
                colors[String(n.id)] = (ci != null && ci >= 0) ? GRAPH_COMMUNITY_COLORS[ci % GRAPH_COMMUNITY_COLORS.length] : '#94a3b8';
                radius[String(n.id)] = 1;
            }
            const items = comms.slice(0, GRAPH_COMMUNITY_COLORS.length).map((c, i) => ({
                idx: i,
                color: GRAPH_COMMUNITY_COLORS[i % GRAPH_COMMUNITY_COLORS.length],
                count: (c && c.size) || ((c && c.members) || []).length,
            }));
            return { colors, radius, legend: { kind: 'community', items, rest: Math.max(0, comms.length - GRAPH_COMMUNITY_COLORS.length) } };
        }
        // 连续模式：取值表（视图传入的确定性 map）
        let vals = null;
        if (m === 'pagerank')
            vals = (src && src.prMap) || {};
        else if (m === 'betweenness')
            vals = (src && src.btMap) || {};
        else if (m === 'degree')
            vals = (src && src.degMap) || {};
        else if (m === 'mastery') {
            // cycle-21 W2 学习画像：mastery[模块名].rate（0-100）弱→强。
            // 生效节点 = module:* 与直连视图/端点（掌握率向关联节点透传 0.5 中性值不渲染噪声）。
            const mastery = (src && src.masteryMap) || {};
            const modRate = {};
            for (const [name, v] of Object.entries(mastery)) {
                const rate = Number(v && v.rate);
                if (isFinite(rate))
                    modRate[String(name)] = rate / 100;
            }
            const colors = {}, radius = {}, items = [];
            let covered = 0;
            for (const n of list) {
                const nidStr = String(n.id);
                if (nidStr.startsWith('module:')) {
                    const name = nidStr.slice('module:'.length);
                    const t = modRate[name] != null ? modRate[name] : null;
                    colors[nidStr] = t != null ? graphSeqColor(1 - t) : '#94a3b8'; // 弱区=红端（t 小 → 1-t 大 → 红）
                    radius[nidStr] = 1.15;
                    if (t != null)
                        covered++;
                }
                else {
                    colors[nidStr] = '#cbd5e1';
                    radius[nidStr] = 1;
                }
            }
            // 图例：六模块掌握率红→绿梯度条（与视图热力条同色系语义）
            const mods = Object.keys(modRate);
            if (mods.length)
                for (const name of mods)
                    items.push({ idx: 0, name, rate: Math.round(modRate[name] * 100) });
            return { colors, radius, legend: { kind: 'mastery', items, covered }, covered };
        }
        else
            return null;
        let min = Infinity, max = -Infinity;
        const score = {};
        for (const n of list) {
            const v = Number(vals[String(n.id)]);
            const sv = isFinite(v) ? v : 0;
            score[String(n.id)] = sv;
            if (sv < min)
                min = sv;
            if (sv > max)
                max = sv;
        }
        const span = max - min;
        for (const n of list) {
            const t = span > 0 ? (score[String(n.id)] - min) / span : 0.5;
            colors[String(n.id)] = graphSeqColor(t);
            // 半径浮动：1.10 ~ 1.30（t=0 → +10%，t=1 → +30%；开关关闭时恒 1）
            radius[String(n.id)] = (src && src.boost) ? +(1.1 + 0.2 * t).toFixed(3) : 1;
        }
        return { colors, radius, legend: { kind: 'seq', min, max, stops: GRAPH_SEQ_STOPS }, min, max };
    }
    catch {
        return null;
    }
}
/** 空引擎（画布不可用 / 2D 上下文缺失时的静默降级桩，方法齐全便于组件无脑调用） */
function graphEngineStub() {
    return {
        ok: false,
        kick() { }, requestDraw() { }, destroy() { }, setLayout() { }, setView() { },
        setPath() { }, setFocus() { }, fit() { }, reset() { }, focusNode() { }, resize() { },
        zoomBy() { }, panTo() { }, getViewport() { return null; }, layoutMode() { return 'force'; },
    };
}
    __kgM('client/graph/graph-analytics', { GRAPH_NODE_META, GRAPH_EDGE_META, graphHash, graphClamp, graphFuzzyIndex, KG_LOCAL_PAGERANK_ITER, graphLocalPageRank, graphLocalAnalytics, graphReadPresetLayout, graphReadLayers, GRAPH_SEQ_STOPS, GRAPH_COMMUNITY_COLORS, GRAPH_COLOR_MODES, graphShade, graphSeqColor, graphLocalBetweenness, graphDegreeHistogram, graphPaintModel, graphEngineStub })

    /* ════════════ 模块 client/graph/graph-physics（拓扑序依赖在前） ════════════ */
/**
 * graph-physics.ts — 图谱引擎物理/渲染/查询原语（cycle-13 T-025 复杂度拆分）
 *
 * 实测 createGraphEngine 单函数复杂度 260 > 预算 180，且内部函数与引擎共享可变
 * 状态（zoom/pan/alpha/simNodes…）为深度闭包，无法直接外提。拆法（行为等价）：
 *  · 只读共享状态的函数（step/draw/applyLayered/worldOf/localPt/hitTest 及
 *    metaOf 等小原语）外提至本模块：原闭包变量改为【同名参数】在调用点穿线——
 *    「读调用时刻的闭包值」与「读调用时刻的实参」语义一致，函数体逐字节未动。
 *  · 需要写引擎原语状态（alpha/zoom/panX/panY/raf…）的函数（relax/fit/reset/
 *    frame/事件族/装配）留在 graph-engine.ts，闭包语义原样保留。
 *  · 本模块对共享状态只读；唯一写入是节点对象属性（本就是堆上共享对象，与
 *    原实现一致）。节点/边模型构建（buildGraphModel）为纯函数，确定性初始化。
 */
/** cycle-15：流动粒子语义边集合（produces/consumes/feeds/serves = 注册→生产→消费 的数据流关系） */
const KG_FLOW_RELS = ['produces', 'consumes', 'feeds', 'serves'];
/* ── 节点/边模型（服务端边缺失端点时直接跳过该边，不抛错） ── */
/** buildGraphModel — 原 createGraphEngine 内联模型构建段逐字节等价外提；
 *  BASE_R 随模型返回，供引擎 reset 复用同一确定性初值（v1.8 事故簿契约）。 */
function buildGraphModel(nodesIn, edgesIn, presetLayout) {
    const simNodes = [];
    const byId = {};
    const indexById = {};
    // 力学参数（v1.8.0 重标定）：原 LINK=90/REP=9000/向心 0.004 在 V≈140 时
    // 弹簧与向心压过斥力 → 全图塌缩成中心一团（标签 100% 重叠、不可读）。
    // 现按「节点数自适应」标定：斥力随 V 放大、弹簧随 V 拉长、向心减半。
    const BASE_R = 300, BASE_W = 520, BASE_H = 380;
    for (let i = 0; i < nodesIn.length; i++) {
        const n = nodesIn[i] || {};
        const id = String(n.id == null ? 'n' + i : n.id);
        if (byId[id])
            continue;
        const lp = presetLayout && presetLayout[id];
        let x, y;
        if (lp && isFinite(lp.x) && isFinite(lp.y)) {
            // 服务端归一化 0..1 → 世界坐标（确定性，无随机）
            x = (Number(lp.x) - 0.5) * 2 * BASE_W;
            y = (Number(lp.y) - 0.5) * 2 * BASE_H;
        }
        else {
            // 降级初始化：圆环 + id 散列抖动（可复现；不用 Math.random）
            const ang = (i / Math.max(1, nodesIn.length)) * Math.PI * 2 + graphHash(id + '#a') * 0.7;
            const rad = BASE_R * (0.7 + graphHash(id + '#r') * 0.55);
            x = Math.cos(ang) * rad * 1.3;
            y = Math.sin(ang) * rad;
        }
        const node = { id, type: String(n.type || 'unknown'), label: String(n.label == null ? id : n.label), x, y, vx: 0, vy: 0, pinned: false, deg: 0, idx: simNodes.length };
        byId[id] = node;
        indexById[id] = node.idx;
        simNodes.push(node);
    }
    const simEdges = [];
    for (const e of edgesIn) {
        if (!e || !e.source || !e.target)
            continue;
        const a = byId[String(e.source)], b = byId[String(e.target)];
        if (!a || !b || a === b)
            continue;
        simEdges.push({ a: a.idx, b: b.idx, rel: String(e.rel || ''), w: Number(e.w) || 1 });
    }
    for (const e of simEdges) {
        simNodes[e.a].deg++;
        simNodes[e.b].deg++;
    }
    return { simNodes, simEdges, byId, indexById, BASE_R };
}
function metaOf(type, nodeMeta) {
    return (nodeMeta && nodeMeta[type]) || GRAPH_NODE_META[type] || { label: String(type || '未知'), color: '#94a3b8', icon: '•', layer: 0 };
}
function colorOfEdge(rel, edgeMeta) {
    const m = (edgeMeta && edgeMeta[rel]) || GRAPH_EDGE_META[rel];
    return (m && m.color) || '#94a3b8';
}
function screenRadius(n, zoom) {
    const world = 5 + Math.min(9, Math.sqrt(Math.max(0, n.deg)) * 2.4);
    return graphClamp(world * zoom, 3, 30);
}
function nodeVisible(n, view, focusSet) {
    if (!n)
        return false;
    if (view.hiddenTypes.has(n.type))
        return false;
    if (!view.showOrphans && n.deg === 0)
        return false;
    if (focusSet && !focusSet.has(n.id))
        return false;
    return true;
}
function neighborSetOf(id, simNodes, simEdges) {
    const set = new Set();
    if (!id)
        return set;
    for (const e of simEdges) {
        const a = simNodes[e.a], b = simNodes[e.b];
        if (!a || !b)
            continue;
        if (a.id === id)
            set.add(b.id);
        else if (b.id === id)
            set.add(a.id);
    }
    return set;
}
function edgeKey(e) { return Math.min(e.a, e.b) + '-' + Math.max(e.a, e.b); }
/* ── 坐标换算 ── */
function worldOf(sx, sy, zoom, panX, panY) { return { x: (sx - panX) / zoom, y: (sy - panY) / zoom }; }
function localPt(ev, canvas) {
    let sx = 0, sy = 0;
    try {
        const r = canvas.getBoundingClientRect();
        sx = ev.clientX - r.left;
        sy = ev.clientY - r.top;
    }
    catch { }
    return { x: sx, y: sy };
}
function hitTest(sx, sy, simNodes, view, focusSet, zoom, panX, panY) {
    let best = null, bestD = Infinity;
    for (let i = simNodes.length - 1; i >= 0; i--) {
        const n = simNodes[i];
        if (!nodeVisible(n, view, focusSet))
            continue;
        const px = n.x * zoom + panX, py = n.y * zoom + panY;
        const d = Math.sqrt((px - sx) * (px - sx) + (py - sy) * (py - sy));
        if (d <= screenRadius(n, zoom) + 4 && d < bestD) {
            best = n;
            bestD = d;
        }
    }
    return best;
}
/* ── 物理步进（v1.8.0 重写：Fruchterman-Reingold 风格）──
   原实现是「凭空斥力 + 定长弹簧」，两个缺陷：
   ① 斥力对全部点对同权，中心枢纽（度 60+）与其 60 个邻居被同量推开，
      但弹簧又把它们全部拉回 LINK 处 → 邻居在中心半径 ~LINK 的环上挤成一圈；
   ② 没有「理想边长」概念，节点度数差异无法反映到几何（deg 61 与 deg 1 同样距离）。
   现改用 FR 经典形式：
     k = sqrt(area / V)              —— 理想边长（由画布面积与节点数导出）
     fa(d) = k²/d                     —— 斥力（与距离成反比，近处急剧增大）
     fr(d) = d²/k                     —— 引力（远处强，近处弱）
   并按度加权理想边长 k_ij = k·(1 + log2(1+min(deg_i,deg_j))/4)：
   高度节点拥有更长的边 → 枢纽自然撑开，叶子紧密成簇。 */
/* ── 物理步进 ── */
function step(simNodes, simEdges, alpha, W, H, zoom) {
    const n = simNodes.length;
    if (!n)
        return;
    const a0 = Math.max(0.02, alpha);
    const stride = n > 600 ? Math.ceil(n / 600) : 1;
    // 理想边长 k：由「可视区域面积 / 节点数」导出（视野随缩放变化，k 只在力模拟用世界坐标）
    const areaW = Math.max(900, W / Math.max(0.2, zoom));
    const areaH = Math.max(700, H / Math.max(0.2, zoom));
    const K = Math.sqrt((areaW * areaH) / Math.max(1, n));
    // ① FR 斥力 fa(d)=k²/d（O(V²)；>600 节点抽样，保持帧预算）
    for (let i = 0; i < n; i++) {
        const a = simNodes[i];
        if (a.pinned)
            continue;
        let fx = 0, fy = 0;
        for (let j = 0; j < n; j += stride) {
            if (i === j)
                continue;
            const b = simNodes[j];
            let dx = a.x - b.x, dy = a.y - b.y;
            let d2 = dx * dx + dy * dy;
            if (d2 < 0.01) {
                // 重合点用确定性散列错开，避免除零
                dx = (graphHash(a.id + '#x') - 0.5) * 0.3 + 0.05;
                dy = (graphHash(b.id + '#y') - 0.5) * 0.3 + 0.05;
                d2 = dx * dx + dy * dy;
            }
            const d = Math.sqrt(d2);
            // fa 与 k²/d 成正比；上限防止极端贴近时数值爆炸
            const f = Math.min((K * K) / d, K * 3);
            fx += (dx / d) * f;
            fy += (dy / d) * f;
        }
        a.vx += fx * 0.012 * a0;
        a.vy += fy * 0.012 * a0;
    }
    // ② FR 引力 fr(d)=d²/k，理想边长按两端度加权（枢纽→更长边）
    for (const e of simEdges) {
        const a = simNodes[e.a], b = simNodes[e.b];
        if (!a || !b || a === b)
            continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const dmin = Math.min(a.deg, b.deg);
        const kij = K * (1 + Math.log2(1 + Math.min(60, dmin)) / 5);
        const f = (d * d / kij) * 0.012 * a0;
        const ux = dx / d, uy = dy / d;
        if (!a.pinned) {
            a.vx += ux * f;
            a.vy += uy * f;
        }
        if (!b.pinned) {
            b.vx -= ux * f;
            b.vy -= uy * f;
        }
    }
    // 向心 + 阻尼 + 位移
    for (const a of simNodes) {
        if (a.pinned) {
            a.vx = 0;
            a.vy = 0;
            continue;
        }
        // 向心：把整体收在 K*sqrt(V) 量级的盘内（避免孤立簇飘远）
        a.vx += -a.x * (0.0012 * a0);
        a.vy += -a.y * (0.0012 * a0);
        a.vx *= 0.86;
        a.vy *= 0.86;
        const sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
        if (sp > 40) {
            a.vx = a.vx / sp * 40;
            a.vy = a.vy / sp * 40;
        }
        a.x += a.vx;
        a.y += a.vy;
    }
}
/* ── 渲染 ── */
/* ── 视觉精灵缓存（W2b 现代化）：径向渐变（主色→提亮高光→压暗边缘）+ 柔和投影
      + 白描边预烘焙成离屏 canvas，每帧只 drawImage——避免逐节点
      createRadialGradient/shadowBlur 的每帧开销。纯视觉缓存：不参与布局、
      不影响确定性；键 = 颜色|半径桶|dpr，超上限防御性清空。 ── */
const spriteCache = new Map();
function nodeSprite(color, r, dpr) {
    const rb = Math.max(2, Math.round(r));
    const key = String(color) + '|' + rb + '|' + dpr;
    const hit = spriteCache.get(key);
    if (hit)
        return hit;
    try {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function')
            return null;
        const pad = Math.ceil(rb * 0.9) + 2;
        const size = (rb + pad) * 2;
        const cv = document.createElement('canvas');
        cv.width = Math.max(2, Math.ceil(size * dpr));
        cv.height = cv.width;
        const c = cv.getContext('2d');
        if (!c)
            return null;
        c.scale(dpr, dpr);
        const cx = rb + pad, cy = rb + pad;
        // 柔和投影（烘焙一次，逐帧零成本）
        c.shadowColor = 'rgba(15,23,42,.32)';
        c.shadowBlur = Math.max(3, rb * 0.6);
        c.shadowOffsetY = 1;
        // 径向渐变：高光偏左上 → 主色 → 压暗边缘（立体质感）
        const g = c.createRadialGradient(cx - rb * 0.35, cy - rb * 0.4, rb * 0.12, cx, cy, rb);
        g.addColorStop(0, graphShade(color, 0.3));
        g.addColorStop(0.55, color);
        g.addColorStop(1, graphShade(color, -0.36));
        c.beginPath();
        c.arc(cx, cy, rb, 0, Math.PI * 2);
        c.fillStyle = g;
        c.fill();
        // 1px 白描边烘焙（原逐节点 stroke 移入精灵）
        c.shadowColor = 'transparent';
        c.lineWidth = 1.2;
        c.strokeStyle = 'rgba(255,255,255,.95)';
        c.stroke();
        const sp = { cv, logical: size };
        if (spriteCache.size > 1600)
            spriteCache.clear(); // 防御性上限（渐变模式可能产生大量颜色）
        spriteCache.set(key, sp);
        return sp;
    }
    catch {
        return null;
    }
}
/** 选中/hover 外圈光环脉冲（相位 0..1 由引擎按帧时钟推进；纯过渡视觉，不影响布局） */
function pulseRing(ctx, sx, sy, r, color, ph) {
    try {
        ctx.beginPath();
        ctx.arc(sx, sy, r + 3 + ph * 8, 0, Math.PI * 2);
        ctx.globalAlpha = (1 - ph) * 0.55;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    catch { }
}
/** 圆角矩形路径（标签底板/工具提示；不依赖 ctx.roundRect 以兼容旧 WebView） */
function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
}
/* ── 渲染主函数（W2b：新增绘制状态经【选项对象 o】穿线，位置参数不再增长）──
   o: { hoverId, selectedId, simNodes, simEdges, byId, view, pathNodeSet,
        pathEdgeSet, hoverPos, focusSet, nodeMeta, edgeMeta, colorModel, pulse }
   colorModel：graphPaintModel 产物（colors/radius 表）或 null（= 类型着色，旧行为）。 */
function draw(ctx, dpr, W, H, zoom, panX, panY, o) {
    if (!ctx)
        return;
    const hoverId = o && o.hoverId, selectedId = o && o.selectedId;
    const simNodes = (o && o.simNodes) || [], simEdges = (o && o.simEdges) || [];
    const byId = (o && o.byId) || {};
    const view = (o && o.view) || { hiddenTypes: new Set(), hiddenEdges: new Set(), showOrphans: true, showLabels: true };
    const pathNodeSet = o && o.pathNodeSet, pathEdgeSet = o && o.pathEdgeSet;
    const hoverPos = o && o.hoverPos, focusSet = o && o.focusSet;
    const nodeMeta = o && o.nodeMeta, edgeMeta = o && o.edgeMeta;
    const colorModel = o && o.colorModel;
    const pulse = typeof (o && o.pulse) === 'number' ? o.pulse : 0.5;
    try {
        if (typeof ctx.setTransform === 'function')
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        // 背景点阵（随平移/缩放轻微跟随，提供空间参考）
        const gap = graphClamp(30 * zoom, 18, 64);
        ctx.fillStyle = 'rgba(148,163,184,.22)';
        const ox = ((panX % gap) + gap) % gap;
        const oy = ((panY % gap) + gap) % gap;
        for (let gx = ox; gx < W; gx += gap)
            for (let gy = oy; gy < H; gy += gap)
                ctx.fillRect(gx, gy, 1.1, 1.1);
        const active = hoverId || selectedId;
        const nbs = active ? neighborSetOf(active, simNodes, simEdges) : null;
        // 性能护栏：V<200 才启用二次贝塞尔弧线（控制点确定性）；大图退回直线
        const arcOn = simNodes.length < 200;
        // ── 边：低透明度基线 + hover 邻域增强 + 路径高亮（V<200 时轻微弧线）──
        for (const e of simEdges) {
            const a = simNodes[e.a], b = simNodes[e.b];
            if (!a || !b || !nodeVisible(a, view, focusSet) || !nodeVisible(b, view, focusSet))
                continue;
            if (view.hiddenEdges.has(e.rel))
                continue;
            const onPath = !!(pathEdgeSet && pathEdgeSet.has(edgeKey(e)));
            let color = colorOfEdge(e.rel, edgeMeta), lw = 1 / zoom, ea = 0.3;
            if (onPath) {
                color = '#f59e0b';
                lw = 3 / zoom;
                ea = 1;
            }
            else if (active) {
                if (a.id === active || b.id === active) {
                    ea = 0.9;
                    lw = Math.max(lw, 1.7 / zoom);
                } // 邻域高亮增强
                else if (nbs && (nbs.has(a.id) || nbs.has(b.id)))
                    ea = 0.45;
                else
                    ea = pathNodeSet ? 0.16 : 0.1;
            }
            ctx.globalAlpha = ea;
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            const ax = a.x * zoom + panX, ay = a.y * zoom + panY;
            const bx = b.x * zoom + panX, by = b.y * zoom + panY;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            if (arcOn && !onPath) {
                // 轻微二次贝塞尔弧线：控制点 = 中点 + 法向偏移；
                // 偏移方向由边端点 id 散列决定（确定性：同输入同弧向），幅度随边长收敛
                const dx = bx - ax, dy = by - ay;
                const len = Math.sqrt(dx * dx + dy * dy) || 1;
                const side = graphHash(a.id + '>' + b.id) >= 0.5 ? 1 : -1;
                const off = Math.min(18, len * 0.14) * side;
                ctx.quadraticCurveTo((ax + bx) / 2 - (dy / len) * off, (ay + by) / 2 + (dx / len) * off, bx, by);
            }
            else {
                ctx.lineTo(bx, by);
            }
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        /* ── cycle-15：边流动粒子（数据流可视化，opt-in）──
           仅 KG_FLOW_RELS 四类「流动语义」边沿线画匀速粒子；每边相位由端点 id 散列
           决定（确定性：同输入同相位），时间项由引擎以 now/周期 传入（渲染层无时钟
           副作用）。开启期间引擎保持 rAF，关闭即恢复省电停帧。 */
        if (o && o.flow && o.flow.on) {
            const ft = (typeof o.flow.t === 'number' && isFinite(o.flow.t)) ? o.flow.t % 1 : 0;
            for (const e of simEdges) {
                const rel = e && e.rel;
                if (!rel || KG_FLOW_RELS.indexOf(rel) < 0)
                    continue;
                const a = simNodes[e.a], b = simNodes[e.b];
                if (!a || !b || !nodeVisible(a, view, focusSet) || !nodeVisible(b, view, focusSet))
                    continue;
                if (view.hiddenEdges.has(rel))
                    continue;
                const ax2 = a.x * zoom + panX, ay2 = a.y * zoom + panY;
                const bx2 = b.x * zoom + panX, by2 = b.y * zoom + panY;
                const phase = graphHash(String(e.a) + '>' + String(e.b));
                const pr = Math.max(1.6, 2.4 / zoom + 1.1);
                ctx.fillStyle = colorOfEdge(rel, edgeMeta);
                ctx.globalAlpha = 0.85;
                for (let k = 0; k < 2; k++) {
                    const tt = (ft + phase + k * 0.5) % 1;
                    ctx.beginPath();
                    ctx.arc(ax2 + (bx2 - ax2) * tt, ay2 + (by2 - ay2) * tt, pr, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.globalAlpha = 1;
        }
        /* 标签去重叠（贪心占位）：算法不变（labelBoxes 包围盒冲突即跳过）。
           现代化：节点改用预烘焙径向渐变精灵 + 柔和阴影；选中/hover 外圈脉冲光环。 */
        const labelBoxes = [];
        const labelCands = [];
        // 节点
        for (const n of simNodes) {
            if (!nodeVisible(n, view, focusSet))
                continue;
            const sx = n.x * zoom + panX, sy = n.y * zoom + panY;
            if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40)
                continue;
            const m = metaOf(n.type, nodeMeta);
            // 着色模式：colorModel 表优先（视图 useMemo 确定性预计算），缺失回退类型色板
            const col = (colorModel && colorModel.colors && colorModel.colors[n.id]) || m.color || '#94a3b8';
            // 半径微调（连续模式 + 开关开启时 ×1.10~1.30）；只影响绘制，不影响 hitTest/布局
            let r = screenRadius(n, zoom);
            if (colorModel && colorModel.radius && colorModel.radius[n.id])
                r = graphClamp(r * colorModel.radius[n.id], 3, 34);
            // 压暗强度：普通 hover/选中 0.34；有路径高亮时其余节点保留 0.5
            const dim = active && active !== n.id && !(nbs && nbs.has(n.id)) && !(pathNodeSet && pathNodeSet.has(n.id));
            ctx.globalAlpha = dim ? (pathNodeSet ? 0.5 : 0.34) : 1;
            // 高亮：选中（静态环 + 脉冲）> 路径（静态环）> hover（脉冲）
            if (n.id === selectedId) {
                ctx.beginPath();
                ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
                ctx.strokeStyle = '#4f46e5';
                ctx.lineWidth = 2.4;
                ctx.stroke();
                pulseRing(ctx, sx, sy, r, '#6366f1', pulse);
            }
            else if (pathNodeSet && pathNodeSet.has(n.id)) {
                ctx.beginPath();
                ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = 2.2;
                ctx.stroke();
            }
            else if (n.id === hoverId) {
                pulseRing(ctx, sx, sy, r, col, pulse);
            }
            // 节点本体：优先精灵（径向渐变 + 阴影已烘焙），创建失败回退纯色圆
            const sp = nodeSprite(col, r, dpr);
            if (sp) {
                ctx.drawImage(sp.cv, sx - sp.logical / 2, sy - sp.logical / 2, sp.logical, sp.logical);
            }
            else {
                ctx.beginPath();
                ctx.arc(sx, sy, r, 0, Math.PI * 2);
                ctx.fillStyle = col;
                ctx.fill();
                ctx.lineWidth = 1.4;
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();
            }
            // 钉住标记（右上角小方块）
            if (n.pinned) {
                ctx.fillStyle = '#0f172a';
                ctx.fillRect(sx + r * 0.55, sy - r * 1.05, 4, 4);
            }
            // 标签候选（延后统一绘制，做去重叠）
            const mustLabel = n.id === active || (pathNodeSet && pathNodeSet.has(n.id));
            if (mustLabel || view.showLabels) {
                labelCands.push({
                    n, sx, sy, r, dim, color: col,
                    pri: mustLabel ? 4 : (n.deg >= 6 ? 3 : n.deg >= 3 ? 2 : 1),
                    text: String(n.label || n.id),
                });
            }
        }
        // 优先级：选中/路径 > 高度数 > 低度数；同优先级按 deg 降序、id 字典序（确定性）
        labelCands.sort((a, b) => (b.pri - a.pri) || (b.n.deg - a.n.deg) || (a.n.id < b.n.id ? -1 : a.n.id > b.n.id ? 1 : 0));
        for (const c of labelCands) {
            if (c.n.id !== active && !(pathNodeSet && pathNodeSet.has(c.n.id)) && zoom < 0.55 && c.pri < 3)
                continue;
            const text = c.text;
            const short = text.length > 14 ? text.slice(0, 13) + '…' : text;
            const fs = graphClamp(10.5 / zoom, 7, 18);
            ctx.font = '600 ' + fs.toFixed(1) + 'px ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
            const tw = ctx.measureText(short).width;
            // 圆角底板：半透明 surface 色 + 类型色左边条 + 1px 细描边（尺寸随文本）
            const padX = 5, barW = 3, gapBar = 3;
            const bw = padX + barW + gapBar + tw + padX;
            const bh = fs * 1.35 + 4;
            const bx0 = c.sx - bw / 2, by0 = c.sy + c.r + 2;
            // 与已放置标签冲突 → 跳过（去重叠的全部成本：O(k²)，k 为候选数）
            let clash = false;
            for (const b of labelBoxes) {
                if (bx0 < b.x + b.w && bx0 + bw > b.x && by0 < b.y + b.h && by0 + bh > b.y) {
                    clash = true;
                    break;
                }
            }
            if (clash)
                continue;
            labelBoxes.push({ x: bx0, y: by0, w: bw, h: bh });
            ctx.globalAlpha = c.dim ? (pathNodeSet ? 0.62 : 0.44) : 1;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            roundRectPath(ctx, bx0, by0, bw, bh, Math.min(5, bh / 2));
            ctx.fillStyle = 'rgba(248,250,252,.88)';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(148,163,184,.4)';
            ctx.stroke();
            ctx.fillStyle = c.color || '#6366f1'; // 类型色左边条
            ctx.fillRect(bx0 + padX * 0.6, by0 + 2.5, barW, bh - 5);
            ctx.fillStyle = c.dim ? 'rgba(51,65,85,.45)' : '#334155';
            ctx.fillText(short, bx0 + padX + barW + gapBar, by0 + (bh - fs * 1.15) / 2);
        }
        ctx.globalAlpha = 1;
        // 悬停工具提示（屏幕坐标系，避免随缩放变形；圆角玻璃底 + 细描边）
        if (hoverId && hoverPos) {
            const n = byId[hoverId];
            if (n) {
                const m = metaOf(n.type, nodeMeta);
                const line1 = String(n.label || n.id);
                const line2 = (m.icon || '•') + ' ' + (m.label || n.type) + ' · 度 ' + n.deg + (n.pinned ? ' · 已钉住' : '');
                // cycle-22 P1：tooltip 第三行——模块/端点/视图节点叠加掌握率（与「掌握度」着色模式同口径）
                const mst = o && o.masteryMap && (n.type === 'module' || n.type === 'endpoint' || n.type === 'view')
                    ? (o.masteryMap[String(n.label || '')] || o.masteryMap[String(n.id || '')]) : null;
                const line3 = mst && typeof mst.rate === 'number'
                    ? '🎯 掌握率 ' + mst.rate + '%' + (typeof mst.answered === 'number' ? ' · ' + mst.answered + ' 题' : '')
                    : '';
                ctx.font = '700 11.5px ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
                const w1 = ctx.measureText(line1).width;
                ctx.font = '11px ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
                const w2 = ctx.measureText(line2).width;
                const w3 = line3 ? ctx.measureText(line3).width : 0;
                const bh = line3 ? 52 : 38;
                const bw = Math.min(W - 12, Math.max(w1, w2, w3) + 18);
                let bx = hoverPos.x + 12, by = hoverPos.y + 12;
                if (bx + bw > W - 6)
                    bx = Math.max(6, hoverPos.x - bw - 12);
                if (by + bh > H - 6)
                    by = Math.max(6, hoverPos.y - bh - 12);
                ctx.fillStyle = 'rgba(15,23,42,.92)';
                roundRectPath(ctx, bx, by, bw, bh, 8);
                ctx.fill();
                ctx.lineWidth = 1;
                ctx.strokeStyle = 'rgba(148,163,184,.35)';
                ctx.stroke();
                ctx.fillStyle = '#f8fafc';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.font = '700 11.5px ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
                ctx.fillText(line1.length > 30 ? line1.slice(0, 29) + '…' : line1, bx + 9, by + 6);
                ctx.fillStyle = 'rgba(203,213,225,.95)';
                ctx.font = '11px ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif';
                ctx.fillText(line2, bx + 9, by + 21);
                if (line3) {
                    ctx.fillStyle = mst.rate >= 75 ? '#34d399' : mst.rate >= 50 ? '#fbbf24' : '#f87171';
                    ctx.fillText(line3, bx + 9, by + 36);
                }
            }
        }
    }
    catch { /* 渲染期任何异常都不得扩散到 React 树 */ }
}
/* ── 小地图原语（W2b）：世界总览 + 视口框。
      miniTransform 给出唯一的 world→mini 线性映射（绘制与「点击→世界坐标」
      共用同一映射，保证框与点击落点一致）；drawMini 每帧由引擎调用。 ── */
/** world→mini 映射：mx = wx*s + ox（等比缩放 + 内容居中；无节点返回 empty） */
function miniTransform(simNodes, mw, mh) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of simNodes) {
        if (!n || !isFinite(n.x) || !isFinite(n.y))
            continue;
        if (n.x < minX)
            minX = n.x;
        if (n.y < minY)
            minY = n.y;
        if (n.x > maxX)
            maxX = n.x;
        if (n.y > maxY)
            maxY = n.y;
    }
    if (!simNodes.length || !isFinite(minX))
        return { s: 0, ox: 0, oy: 0, empty: true };
    const pad = 10;
    const spanX = Math.max(1, maxX - minX), spanY = Math.max(1, maxY - minY);
    const s = Math.min((mw - pad * 2) / spanX, (mh - pad * 2) / spanY) || 0;
    const ox = (mw - spanX * s) / 2 - minX * s;
    const oy = (mh - spanY * s) / 2 - minY * s;
    return { s, ox, oy, empty: false };
}
/** mini → world（点击/拖拽小地图时的逆映射；tr 来自 miniTransform） */
function miniToWorld(mx, my, tr) {
    const s = (tr && tr.s) || 1;
    return { x: ((mx || 0) - ((tr && tr.ox) || 0)) / s, y: ((my || 0) - ((tr && tr.oy) || 0)) / s };
}
/**
 * 小地图绘制（引擎每帧调用）：全部节点降采样点（着色随当前模式）+ 主画布视口矩形框。
 * 性能护栏：节点 > 800 时跳过点绘制（只画视口框 + 提示文字），防每帧重压。
 * 任何异常吞掉——小地图故障不得影响主画布。
 */
function drawMini(mc, mdpr, mw, mh, o) {
    if (!mc)
        return;
    const simNodes = (o && o.simNodes) || [];
    const zoom = (o && o.zoom) || 1, panX = (o && o.panX) || 0, panY = (o && o.panY) || 0;
    const W = (o && o.W) || 640, H = (o && o.H) || 420;
    const colorModel = o && o.colorModel, nodeMeta = o && o.nodeMeta;
    const focusSet = o && o.focusSet, view = o && o.view;
    try {
        if (typeof mc.setTransform === 'function')
            mc.setTransform(mdpr, 0, 0, mdpr, 0, 0);
        mc.clearRect(0, 0, mw, mh);
        const tr = miniTransform(simNodes, mw, mh);
        // 主画布可见区域 → 世界矩形 → 小地图矩形
        const vx0 = (0 - panX) / zoom, vy0 = (0 - panY) / zoom;
        const vw = W / zoom, vh = H / zoom;
        const vpx = vx0 * tr.s + tr.ox, vpy = vy0 * tr.s + tr.oy;
        const vpw = Math.max(3, vw * tr.s), vph = Math.max(3, vh * tr.s);
        if (!tr.empty && simNodes.length <= 800) {
            // 降采样点：直接 fillRect（2.8px 方点比 arc 便宜一个量级，150×100 下视觉等价）
            for (const n of simNodes) {
                if (!n || !isFinite(n.x) || !isFinite(n.y))
                    continue;
                const m = metaOf(n.type, nodeMeta);
                const col = (colorModel && colorModel.colors && colorModel.colors[n.id]) || (m && m.color) || '#94a3b8';
                mc.globalAlpha = nodeVisible(n, view, focusSet) ? 0.9 : 0.28;
                mc.fillStyle = col;
                mc.fillRect(n.x * tr.s + tr.ox - 1.4, n.y * tr.s + tr.oy - 1.4, 2.8, 2.8);
            }
            mc.globalAlpha = 1;
        }
        else if (!tr.empty) {
            // 超大图：只画视口框 + 一行提示（护栏生效时点绘制跳过）
            mc.globalAlpha = 1;
            mc.fillStyle = '#94a3b8';
            mc.font = '10px ui-sans-serif,system-ui,sans-serif';
            mc.textAlign = 'center';
            mc.textBaseline = 'middle';
            mc.fillText('节点 ' + simNodes.length + ' · 已省略点绘制', mw / 2, mh / 2);
        }
        mc.globalAlpha = 1;
        mc.strokeStyle = '#4f46e5';
        mc.lineWidth = 1.4;
        mc.strokeRect(vpx, vpy, vpw, vph);
        mc.fillStyle = 'rgba(99,102,241,.08)';
        mc.fillRect(vpx, vpy, vpw, vph);
    }
    catch { /* 小地图任何异常不得影响主画布 */ }
}
/* ── 分层布局（优先服务端 layers，否则用类型层级兜底；确定性） ── */
function applyLayered(simNodes, layers, nodeMeta) {
    try {
        const groups = {};
        for (const n of simNodes) {
            let L = layers ? Number(layers[n.id]) : NaN;
            if (!isFinite(L)) {
                const m = metaOf(n.type, nodeMeta);
                L = (m && typeof m.layer === 'number') ? m.layer : 0;
            }
            ;
            (groups[L] = groups[L] || []).push(n);
        }
        const ls = Object.keys(groups).map(Number).sort((a, b) => a - b);
        if (!ls.length)
            return;
        let maxRow = 1;
        for (const L of ls)
            maxRow = Math.max(maxRow, groups[L].length);
        const gapX = graphClamp(900 / maxRow, 46, 190);
        const gapY = 150;
        for (let li = 0; li < ls.length; li++) {
            const arr = groups[ls[li]];
            const cy = (li - (ls.length - 1) / 2) * gapY;
            for (let i = 0; i < arr.length; i++) {
                const n = arr[i];
                n.x = (i - (arr.length - 1) / 2) * gapX;
                n.y = cy + (graphHash(n.id + '#ly') - 0.5) * 26;
                n.vx = 0;
                n.vy = 0;
            }
        }
    }
    catch { }
}
/* ══ cycle-13 W3 复杂度拆分追加：引擎侧「只读计算段 / 仅写节点对象段」外提原语 ══
   沿本文件头注释同一模式：闭包变量在调用点以同名参数穿线（读调用时刻实参 ≡
   读调用时刻闭包值）；唯一写入面仍是节点堆对象属性（本就是堆上共享对象）。 */
/** fit() 的包围盒计算段（纯读节点坐标）：min/max 四元组，空列表返回 Infinity 哨兵 */
function graphViewBBox(list) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of list) {
        if (n.x < minX)
            minX = n.x;
        if (n.y < minY)
            minY = n.y;
        if (n.x > maxX)
            maxX = n.x;
        if (n.y > maxY)
            maxY = n.y;
    }
    return { minX, minY, maxX, maxY };
}
/** relax() 的「限速 + 积分」段（只写节点对象）：单步位移截断到温度 T 后原地推进 */
function graphRelaxIntegrate(simNodes, T) {
    for (const a of simNodes) {
        const sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
        if (sp > T) {
            a.vx = a.vx / sp * T;
            a.vy = a.vy / sp * T;
        }
    }
    for (const a of simNodes) {
        a.x += a.vx;
        a.y += a.vy;
        a.vx = 0;
        a.vy = 0;
    }
}
/** reset() 的确定性初值段（只写节点对象）：解钉 + 环形散列初值（与原实现逐字节等价） */
function graphResetInitialCoords(simNodes, baseR) {
    for (const n of simNodes) {
        n.pinned = false;
        n.vx = 0;
        n.vy = 0;
    }
    for (let i = 0; i < simNodes.length; i++) {
        const n = simNodes[i];
        const ang = (i / Math.max(1, simNodes.length)) * Math.PI * 2 + graphHash(n.id + '#a') * 0.7;
        const rad = baseR * (0.7 + graphHash(n.id + '#r') * 0.55);
        n.x = Math.cos(ang) * rad * 1.3;
        n.y = Math.sin(ang) * rad;
    }
}
/** setPath() 的路径边集计算段（纯读）：相邻 id 对 → 「min-max」无向边键集合 */
function graphPathEdgeSet(ids, simEdges, indexById) {
    const pathEdgeSet = new Set();
    for (let i = 0; i < ids.length - 1; i++) {
        const a = indexById[String(ids[i])], b = indexById[String(ids[i + 1])];
        if (a != null && b != null)
            pathEdgeSet.add(Math.min(a, b) + '-' + Math.max(a, b));
    }
    return pathEdgeSet;
}
/** setFocus() 的 1 跳邻域集计算段（纯读）：中心自身 + 所有相邻节点 id */
function graphNeighborSet(id, simNodes, simEdges) {
    const set = new Set([String(id)]);
    for (const e of simEdges) {
        const a = simNodes[e.a], b = simNodes[e.b];
        if (!a || !b)
            continue;
        if (a.id === id)
            set.add(b.id);
        else if (b.id === id)
            set.add(a.id);
    }
    return set;
}
    __kgM('client/graph/graph-physics', { buildGraphModel, nodeVisible, worldOf, localPt, hitTest, step, draw, miniTransform, miniToWorld, drawMini, applyLayered, graphViewBBox, graphRelaxIntegrate, graphResetInitialCoords, graphPathEdgeSet, graphNeighborSet })

    /* ════════════ 模块 client/graph/graph-transition（拓扑序依赖在前） ════════════ */
/**
 * graph-transition.ts — 图谱布局过渡动画插值 + 视口查询 + 键盘命令映射（cycle-13 W3 复杂度拆分）
 *
 * 沿用 W1 先例（graph-physics.ts 头注释）：只读纯函数外提 + 闭包值同名参数穿线，
 * 「读调用时刻实参 ≡ 读调用时刻闭包值」，函数体语义逐字节等价。本模块拆分来源：
 *  · graph-engine.ts：setLayout / stepTrans 中只读或只写【节点堆对象】的插值计算段
 *    （引擎原语 alpha / zoom / pan / raf 的写入保留在引擎侧薄壳，闭包语义原样不变）；
 *  · graph-view.ts：onCanvasKey 的 key→命令判定（纯表、无副作用）——命令的执行
 *    （引擎调用 / setState）仍留在视图组件，本模块只回答「这个键是什么命令」。
 * 确定性：无 Math.random 真调用；同输入两次输出深相等（smoke 断言口径）。
 */
/* ── 布局过渡时长（setLayout 与 stepTrans 共用同一常量，避免两处魔数漂移） ── */
const GRAPH_TRANS_DUR = 350;
/** 过渡进度：clamp((now − t0) / dur, 0, 1)；dur 缺省/非法时回退 350（与原 `dur || 350` 等价） */
function graphTransProgress(now, t0, dur) {
    const d = (typeof dur === 'number' && dur > 0) ? dur : GRAPH_TRANS_DUR;
    const t = (now - t0) / d;
    return t < 0 ? 0 : t > 1 ? 1 : t;
}
/** easeInOutCubic 缓动：先缓后急再缓（与 CSS ease-in-out 观感一致） */
function graphTransEase(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
/** 起点坐标快照（setLayout 第①步）：纯读节点对象，分配 Float64Array（确定性布局快照） */
function graphTransSnapshotFrom(simNodes) {
    const V = simNodes.length;
    const fx = new Float64Array(V), fy = new Float64Array(V);
    for (let i = 0; i < V; i++) {
        fx[i] = simNodes[i].x;
        fy[i] = simNodes[i].y;
    }
    return { fx, fy };
}
/** 终点坐标快照 + 总位移（setLayout 第③步）：dist 用于「已在目标布局」时跳过动画 */
function graphTransSnapshotTo(simNodes, fx, fy) {
    const V = simNodes.length;
    const tx = new Float64Array(V), ty = new Float64Array(V);
    let dist = 0;
    for (let i = 0; i < V; i++) {
        tx[i] = simNodes[i].x;
        ty[i] = simNodes[i].y;
        dist += Math.abs(tx[i] - fx[i]) + Math.abs(ty[i] - fy[i]);
    }
    return { tx, ty, dist };
}
/** 回写起点坐标并清零速度（setLayout 第④步）：只写节点堆对象（W1 先例允许的写入面） */
function graphTransRestoreFrom(simNodes, fx, fy) {
    for (let i = 0; i < simNodes.length; i++) {
        simNodes[i].x = fx[i];
        simNodes[i].y = fy[i];
        simNodes[i].vx = 0;
        simNodes[i].vy = 0;
    }
}
/** 逐帧插值：按缓动值 e 写过渡态坐标并清零速度（stepTrans 每帧；只写节点堆对象） */
function graphTransLerpCoords(simNodes, fx, fy, tx, ty, e) {
    for (let i = 0; i < simNodes.length; i++) {
        const n = simNodes[i];
        n.x = fx[i] + (tx[i] - fx[i]) * e;
        n.y = fy[i] + (ty[i] - fy[i]) * e;
        n.vx = 0;
        n.vy = 0;
    }
}
/** 终态精确回写目标坐标（过渡 t≥1 时调用，保证与「无动画」路径深相等） */
function graphTransSnapCoords(simNodes, tx, ty) {
    for (let i = 0; i < simNodes.length; i++) {
        simNodes[i].x = tx[i];
        simNodes[i].y = ty[i];
    }
}
/* ── 视口查询（W2b 小地图视口框 / 导出等消费）：纯读，状态在调用点穿线 ── */
/** 主画布可见区域的世界坐标矩形 + 缩放（zoom/panX/panY/W/H 由引擎调用时刻传入） */
function graphViewportOf(zoom, panX, panY, W, H) {
    return {
        zoom,
        x: (0 - panX) / zoom, y: (0 - panY) / zoom, // 世界矩形左上角
        w: W / zoom, h: H / zoom, // 世界矩形尺寸
        sw: W, sh: H, // 屏幕尺寸（逻辑像素）
    };
}
/* ── 键盘命令映射（W2b 快捷键）：key → 命令纯表，无副作用 ──
   +/= 放大 · −/_ 缩小 · 0/f/F 适配画布 · l/L 切换布局 · Esc 清除选中/退出聚焦 */
function graphKeyCommand(key) {
    const k = (key === undefined || key === null) ? '' : String(key);
    if (k === '+' || k === '=')
        return 'zoom-in';
    if (k === '-' || k === '_')
        return 'zoom-out';
    if (k === '0' || k === 'f' || k === 'F')
        return 'fit';
    if (k === 'l' || k === 'L')
        return 'toggle-layout';
    if (k === 'Escape')
        return 'clear';
    return null;
}
/* ── 视图过滤态字段级合并（W2b setView 的「字段级合并」语义实现段）──
   只写 view 堆对象属性（过滤集合 / 开关），标量引擎字段（selected/colorModel/
   radiusBoost）的赋值留在引擎闭包内 —— 与本文件头的拆分纪律一致。 */
function graphMergeViewFilters(view, v) {
    if (v.hiddenTypes !== undefined)
        view.hiddenTypes = (v.hiddenTypes instanceof Set) ? v.hiddenTypes : new Set(v.hiddenTypes || []);
    if (v.hiddenEdges !== undefined)
        view.hiddenEdges = (v.hiddenEdges instanceof Set) ? v.hiddenEdges : new Set(v.hiddenEdges || []);
    if (v.showOrphans !== undefined)
        view.showOrphans = v.showOrphans !== false;
    if (v.showLabels !== undefined)
        view.showLabels = v.showLabels !== false;
}
/* ── cycle-15：环形布局（第三布局，setLayout 的 'circular' 终态计算段）──
   数学模型：语义环 = 节点按 NODE_META.layer（插件→生命周期→入口/通道→视图/端点/工具→
   数据域→仓库→模块…）分层序 + 同层内 id 字典序排序，沿单位圆顺时针铺开；
   半径自适应：R = min(R_fit, max(R_need, 140))，其中 R_need = V·labelGap/(2π)
   （周长恰好容纳 V 个标签间距），R_fit = 0.42·min(W,H)（画布可容纳上限）——
   标签不重叠由周长约束保证，画布不溢出由 fit 上限保证。
   确定性：排序键固定（layer,id）→ 同输入两次输出坐标深相等（smoke 口径）。
   写入面：仅节点堆对象属性 x/y/vx/vy（W1 先例允许面，与 graphTransSnapCoords 同级）。 */
function graphCircularLayout(simNodes, nodeMeta, W, H) {
    const V = simNodes.length;
    if (!V)
        return;
    const ordered = simNodes.slice().sort((a, b) => {
        const la = (nodeMeta && nodeMeta[a.type] && nodeMeta[a.type].layer) || 0;
        const lb = (nodeMeta && nodeMeta[b.type] && nodeMeta[b.type].layer) || 0;
        if (la !== lb)
            return la - lb;
        const sa = String(a.id), sb = String(b.id);
        return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
    const labelGap = 26; // 单标签占位弧长（px，与标签字号匹配）
    const rFit = Math.max(120, Math.min(Number(W) || 640, Number(H) || 420) * 0.42);
    const rNeed = (V * labelGap) / (2 * Math.PI); // 周长约束半径
    const R = Math.min(rFit, Math.max(rNeed, 140));
    const cx = (Number(W) || 640) / 2, cy = (Number(H) || 420) / 2;
    for (let i = 0; i < V; i++) {
        const ang = -Math.PI / 2 + (2 * Math.PI * i) / V; // 顶部起、顺时针
        const n = ordered[i];
        n.x = cx + R * Math.cos(ang);
        n.y = cy + R * Math.sin(ang);
        n.vx = 0;
        n.vy = 0;
    }
}
    __kgM('client/graph/graph-transition', { GRAPH_TRANS_DUR, graphTransProgress, graphTransEase, graphTransSnapshotFrom, graphTransSnapshotTo, graphTransRestoreFrom, graphTransLerpCoords, graphTransSnapCoords, graphViewportOf, graphKeyCommand, graphMergeViewFilters, graphCircularLayout })

    /* ════════════ 模块 client/graph/graph-canvas（拓扑序依赖在前） ════════════ */
/**
 * graph-canvas.ts — 图谱画布装配原语（cycle-13 W3 复杂度拆分）
 *
 * 沿用 W1 先例（graph-physics.ts 头注释）：只读/仅写【堆上共享对象】的函数外提 +
 * 闭包值同名参数穿线。本模块的写入面收敛为 canvas/ctx 堆对象属性（尺寸 / 样式 /
 * 变换 / 监听器 / 光标），绝不触碰引擎原语（W/H/zoom/pan/alpha/raf/miniCtx/ro 的
 * 赋值保留在 graph-engine.ts 闭包内）；引擎侧只保留「状态赋值 + 调用」。
 * 确定性：无 Math.random 真调用；同输入两次输出效果一致。
 */
/** 视口尺寸测量（resize 消费）：wrap 优先、canvas 兜底、640×420/最小 120 兜底链原样保留 */
function graphMeasureSize(wrap, canvas) {
    let w = 0, hh = 0;
    if (wrap && typeof wrap.getBoundingClientRect === 'function') {
        const r = wrap.getBoundingClientRect();
        w = r && r.width ? r.width : 0;
        hh = r && r.height ? r.height : 0;
    }
    if (!w)
        w = canvas.clientWidth || 640;
    if (!hh)
        hh = canvas.clientHeight || 420;
    return { w: Math.max(120, Math.round(w)), h: Math.max(120, Math.round(hh)) };
}
/** 画布物理尺寸应用（DPR 感知）：写 canvas 像素尺寸 + CSS 尺寸 + ctx 变换矩阵 */
function graphApplyCanvasSize(canvas, ctx, w, h, dpr) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (canvas.style) {
        canvas.style.width = '100%';
        canvas.style.height = '100%';
    }
    if (typeof ctx.setTransform === 'function')
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
/** 光标守卫写入（canvas.style 缺席的宿主环境静默跳过，不抛错） */
function graphSetCursor(canvas, cur) {
    if (canvas && canvas.style)
        canvas.style.cursor = cur;
}
/** 小地图装配（DPR 感知尺寸 + 交互绑定）：写 miniCanvas 堆对象，返回 2D 上下文（失败 null）。
 *  getContext 不可用 / 抛错时返回 null 且不绑定监听 —— 与原 if(miniCtx) 门语义一致。 */
function graphBindMiniMap(miniCanvas, dpr, w, h, handlers) {
    let mc = null;
    try {
        miniCanvas.width = Math.round(w * dpr);
        miniCanvas.height = Math.round(h * dpr);
    }
    catch { }
    try {
        mc = miniCanvas.getContext('2d');
    }
    catch {
        mc = null;
    }
    if (mc) {
        miniCanvas.addEventListener('pointerdown', handlers.onDown);
        miniCanvas.addEventListener('pointermove', handlers.onMove);
        miniCanvas.addEventListener('pointerup', handlers.onUp);
        miniCanvas.addEventListener('pointercancel', handlers.onUp);
        miniCanvas.addEventListener('pointerleave', handlers.onUp);
    }
    return mc;
}
/** 小地图解绑（与 graphBindMiniMap 严格成对；miniCanvas 缺席时安全 no-op）。
 *  多余解绑对未绑定的监听是安全 no-op（与原 destroy 行为一致）。 */
function graphUnbindMiniMap(miniCanvas, handlers) {
    if (!miniCanvas)
        return;
    miniCanvas.removeEventListener('pointerdown', handlers.onDown);
    miniCanvas.removeEventListener('pointermove', handlers.onMove);
    miniCanvas.removeEventListener('pointerup', handlers.onUp);
    miniCanvas.removeEventListener('pointercancel', handlers.onUp);
    miniCanvas.removeEventListener('pointerleave', handlers.onUp);
}
    __kgM('client/graph/graph-canvas', { graphMeasureSize, graphApplyCanvasSize, graphSetCursor, graphBindMiniMap, graphUnbindMiniMap })

    /* ════════════ 模块 client/graph/graph-engine（拓扑序依赖在前） ════════════ */
/**
 * graph-engine.ts — createGraphEngine 主体（cycle-13 T-025 复杂度拆分后）
 *
 * 保留：引擎状态与闭包写路径（alpha/zoom/pan/raf/事件族/装配销毁/对外 API）。
 * 外提：只读型物理/渲染/查询原语在 ./graph-physics.ts（同名参数在调用点穿线，
 * 读取语义 = 调用时刻闭包值，行为逐字节等价）；模型构建 = buildGraphModel。
 */
/**
 * 力导向图引擎（纯函数式闭包，内部无 hook；由组件在 useEffect 里创建与销毁）。
 * 物理模型：斥力（O(V²)，V>600 时按步长抽样保帧预算）+ 弹簧 + 向心 + 阻尼；
 * alpha 从 1 衰减到 0.02，稳定后停 rAF（省电），交互再 kick 重启。
 */
function createGraphEngine(cfg) {
    const canvas = cfg && cfg.canvas;
    const wrap = cfg && cfg.wrap;
    let ctx = null;
    try {
        if (canvas && typeof canvas.getContext === 'function')
            ctx = canvas.getContext('2d');
    }
    catch {
        ctx = null;
    }
    if (!canvas || !ctx)
        return graphEngineStub();
    const nodesIn = Array.isArray(cfg.nodes) ? cfg.nodes : [];
    const edgesIn = Array.isArray(cfg.edges) ? cfg.edges : [];
    const nodeMeta = cfg.nodeMeta || GRAPH_NODE_META;
    const edgeMeta = cfg.edgeMeta || GRAPH_EDGE_META;
    const presetLayout = cfg.presetLayout || null;
    const layers = cfg.layers || null;
    const onSelect = typeof cfg.onSelect === 'function' ? cfg.onSelect : () => { };
    const onRequestPath = typeof cfg.onRequestPath === 'function' ? cfg.onRequestPath : () => { };
    const dpr = graphClamp((typeof globalThis !== 'undefined' && globalThis.devicePixelRatio) || 1, 1, 3);
    const rafFn = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb) => setTimeout(cb, 16);
    const cafFn = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : (id) => clearTimeout(id);
    // 过渡动画时钟：rAF 时间戳与 performance.now 同源；setTimeout 兜底时退化为 Date.now
    const nowFn = (typeof performance !== 'undefined' && performance && typeof performance.now === 'function')
        ? () => performance.now()
        : () => Date.now();
    let W = 640, H = 420;
    let zoom = 1, panX = 0, panY = 0;
    let alpha = 1, raf = null, sized = false, autoFitted = false;
    let userAdjusted = false; // 用户是否手动缩放过/平移过（决定了 resize 时要不要重新 fit）
    let layoutMode = 'force';
    let hoverId = null, selectedId = null;
    let drag = null, pan = null, pinch = null, downPt = null;
    let hoverPos = null;
    let focusSet = null;
    let pathNodeSet = null;
    let pathEdgeSet = null;
    let view = { hiddenTypes: new Set(), hiddenEdges: new Set(), showOrphans: true, showLabels: true };
    const pointers = new Map();
    /* ── W2b 新增状态：着色模型 + 布局过渡动画 ──
       colorModel：graphPaintModel 产物 {colors,radius,legend}，null = 类型着色（旧行为）；
       radiusBoost 与 colorModel 一起经 setView 传入（只影响绘制半径，不影响布局/hitTest）；
       trans：350ms 布局过渡（force↔layered），过渡期物理步进暂停。 */
    let colorModel = null;
    let radiusBoost = false; // cycle-22 P1 半成品：学习画像半径提升（写入链已通，绘制消费待接线）
    // cycle-22 P1：学习画像掌握率表（tooltip 第三行；setView 传入，结构与 stats.mastery 一致）
    let masteryMap = null;
    const trans = { active: false, t0: 0, dur: 350, fx: null, fy: null, tx: null, ty: null };
    // cycle-15：边流动粒子开关（opt-in；开启期间 frame 保持 rAF，关闭恢复省电停帧）
    let flowOn = false;
    // 脉冲环限频：hover/选中存在时以 ~30fps 重绘（60fps 裸跑会翻倍每秒工作量）
    let lastPulseDraw = 0;
    /* ── W2b 小地图：右下角 150×100 覆盖层（HTML 容器内嵌小 canvas 由视图传入）。
          引擎负责：DPR 尺寸设置、每帧 drawMini、点击/拖拽 → 受控平移。 ── */
    const miniCanvas = (cfg && cfg.miniCanvas) || null;
    const MINI_W = 150, MINI_H = 100;
    const miniDpr = dpr;
    let miniCtx = null;
    let miniDrag = false;
    /* ── 节点/边模型：构建在 graph-physics.ts 的 buildGraphModel（逐字节等价外提；
       BASE_R 随模型返回，reset 与初值共用同一确定性来源） ── */
    const { simNodes, simEdges, byId, indexById, BASE_R } = buildGraphModel(nodesIn, edgesIn, presetLayout);
    /* ── 画布尺寸（DPR 感知）：测量/应用段外提 graph-canvas.ts（只写 canvas/ctx 堆对象），
          W/H 引擎原语赋值与首次收敛/适配编排留在本闭包 ── */
    function resize() {
        try {
            const ms = graphMeasureSize(wrap, canvas);
            W = ms.w;
            H = ms.h;
            graphApplyCanvasSize(canvas, ctx, W, H, dpr);
            if (!sized) {
                sized = true;
                // 首次拿到尺寸：预收敛到稳态 → 适配视口 → 停止在线物理（省电且不抖）
                relax(140);
            }
            // 视口尺寸变化：用户没有手动缩放/平移过时，重新适配（否则图会溢出画布）
            // 修复点：首帧 wrap 尺寸可能为 0（按 640×420 兜底算 fit），真实尺寸到达后必须重算。
            if (!userAdjusted)
                fit();
            alpha = 0;
            autoFitted = true;
        }
        catch {
            W = 640;
            H = 420;
        }
    }
    /* ── 坐标换算/命中检测原语在 graph-physics.ts（worldOf/localPt/hitTest，
       调用点穿线共享状态；metaOf 等元数据原语同在物理模块） ── */
    /**
     * 预收敛（v1.8.0）：同步跑若干 FR 迭代把图先收敛到一个稳定、适合画布的形状，
     * 再 fit() 适配视口。理由：纯在线 rAF 力模拟会在几十帧里持续膨胀，
     * 用户打开图谱时先看到「糊成一团」再看到「飞出画布」，体验与可读性都差。
     * 这里用「较少迭代 + 温度调度（位移随迭代衰减）」得到与在线模拟相同的稳态，
     * 却在一帧内完成（141 节点 × 120 迭代 ≈ 数万次运算，实测 < 30ms）。
     * 确定性：初始化用 id 散列（无 Math.random），迭代顺序固定 → 每次打开位置一致。
     */
    function relax(iterations, temperature) {
        try {
            const n = simNodes.length;
            if (!n)
                return;
            const T0 = typeof temperature === 'number' ? temperature : Math.max(W, H) * 0.16;
            const savedAlpha = alpha;
            for (let it = 0; it < iterations; it++) {
                alpha = Math.max(0.02, 1 - it / Math.max(1, iterations));
                step(simNodes, simEdges, alpha, W, H, zoom);
                // 温度调度：限制单步位移，避免早期炸开、后期震荡（限速+积分外提为 graphRelaxIntegrate）
                const T = T0 * (1 - it / Math.max(1, iterations)) + 1;
                graphRelaxIntegrate(simNodes, T);
            }
            alpha = savedAlpha;
        }
        catch { }
    }
    /* ── 物理步进 step / 渲染 draw（FR 力模型 + 标签去重叠）在 graph-physics.ts，
       调用点经同名参数穿线（step 见 relax/frame；draw 见 frame）；applyLayered 同。 ── */
    /* ── W2b：布局过渡插值（~350ms ease-in-out）。起点/终点坐标在 setLayout 里
          一次性确定（终点 = 与「无动画」路径完全相同的确定性布局结果）；
          过渡期物理步进暂停（alpha 保持 0），插值只写过渡态坐标，终态深相等。
          插值计算段（进度/缓动/坐标插值/终态回写）已外提 graph-transition.ts，
          本函数只保留「写引擎原语」（trans.active / alpha / autoFitted / fit）的编排。 ── */
    function stepTrans(now) {
        try {
            const t = graphTransProgress(now, trans.t0, trans.dur);
            graphTransLerpCoords(simNodes, trans.fx, trans.fy, trans.tx, trans.ty, graphTransEase(t));
            if (t >= 1) {
                // 终态：精确回写目标坐标（保证与无动画路径深相等）→ fit 适配 → 停物理
                graphTransSnapCoords(simNodes, trans.tx, trans.ty);
                trans.active = false;
                alpha = 0;
                autoFitted = true;
                fit();
            }
        }
        catch {
            trans.active = false;
        }
    }
    /* ── 帧循环：alpha 稳定后自动停 rAF（省电）；过渡/脉冲期间按需续帧 ── */
    function frame(ts) {
        raf = null;
        const now = (typeof ts === 'number' && isFinite(ts)) ? ts : nowFn();
        let busy = false;
        try {
            if (trans.active) {
                // 过渡优先：物理步进暂停，只做坐标插值
                stepTrans(now);
                busy = trans.active;
            }
            else if (alpha > 0.02) {
                step(simNodes, simEdges, alpha, W, H, zoom);
                alpha *= 0.986;
                if (alpha <= 0.02)
                    alpha = 0;
                busy = alpha > 0.02;
            }
            // 脉冲限频：无物理/过渡时 hover/选中脉冲按 ~30fps 重绘（每帧工作量受控）
            const pulseOn = !!(hoverId || selectedId);
            if (!busy && pulseOn && now - lastPulseDraw < 30) {
                schedule();
                return;
            }
            if (pulseOn || busy)
                lastPulseDraw = now;
            const ph = pulseOn ? (now % 1600) / 1600 : 0.5;
            // 主画布：新增绘制状态（着色/脉冲相位/流动粒子）经选项对象 o 穿线
            draw(ctx, dpr, W, H, zoom, panX, panY, {
                hoverId, selectedId, simNodes, simEdges, byId, view, pathNodeSet, pathEdgeSet,
                hoverPos, focusSet, nodeMeta, edgeMeta, colorModel, pulse: ph,
                masteryMap, // cycle-22 P1：tooltip 掌握率（空表时零开销）
                radiusBoost, // cycle-48 接线补全：学习画像半径提升 → analytics 消费（半断链修复）
                flow: { on: flowOn, t: now / 1700 }, // cycle-15：粒子时间项（确定性相位 + 时间推进）
            });
            // 小地图：同一帧内绘制（数据/视口/着色天然一致，无第二循环）
            if (miniCtx) {
                drawMini(miniCtx, miniDpr, MINI_W, MINI_H, {
                    simNodes, zoom, panX, panY, W, H, colorModel, nodeMeta, view, focusSet,
                });
            }
            // FR 力模型跑开后图会扩张到远超初始视口；冷却结束时自动适配一次
            // （只在「自然冷却到 0」时触发，用户交互 kick 不会反复抖动视图）
            if (alpha === 0 && !autoFitted && !trans.active) {
                autoFitted = true;
                fit();
            }
        }
        catch { }
        // cycle-15：流动粒子开启期间持续 rAF（即使无物理/hover）；关闭即自然停帧（省电）
        if (busy || hoverId || selectedId || flowOn)
            schedule();
    }
    function schedule() { if (!raf) {
        try {
            raf = rafFn(frame);
        }
        catch {
            raf = null;
        }
    } }
    function kick(boost) { autoFitted = false; alpha = Math.max(alpha, typeof boost === 'number' ? boost : 0.6); schedule(); }
    // W2b 修复：requestDraw 语义 = 「只重绘一帧」。原实现 kick(0) 会顺带把 autoFitted
    // 清回 false —— 冷却结束的 fit() 内部调 requestDraw 又把 autoFitted 打回 false，
    // 下一帧再触发布局后自适应 → 无限 60fps 重绘循环（交互结束后 CPU 常驻高占用）。
    // kick(0) 本就不抬升 alpha（max(alpha,0)），去掉 autoFitted 副作用后视觉行为不变，
    // 且冷却自适应恰好执行一次后 rAF 正确停止（省电视铁律）。
    function requestDraw() { schedule(); }
    /* ── 视图适配/聚焦 ── */
    function fit() {
        try {
            userAdjusted = false;
            const list = simNodes.filter((n) => nodeVisible(n, view, focusSet));
            if (!list.length) {
                zoom = 1;
                panX = W / 2;
                panY = H / 2;
                requestDraw();
                return;
            }
            // 包围盒计算段外提 graph-physics.ts（纯读，min/max 四元组同名穿线）
            const { minX, minY, maxX, maxY } = graphViewBBox(list);
            // 标签画在节点圆心下方（半径 + 字号），所以「真实可视占用」是
            // [minY, maxY + 标签高度]。两个修正必须同时做，否则贴边：
            //   ① 高度按「节点 bbox + 下方标签余量」放大
            //   ② 纵向中心按下移后的区间中心平移（否则底部仍溢出）
            const LABEL_PAD = 26;
            const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY + LABEL_PAD);
            zoom = graphClamp(Math.min((W - 96) / bw, (H - 48) / bh), 0.1, 4);
            panX = W / 2 - ((minX + maxX) / 2) * zoom;
            panY = H / 2 - ((minY + maxY + LABEL_PAD) / 2) * zoom;
            requestDraw();
        }
        catch { }
    }
    function reset() {
        try {
            trans.active = false; // 重置走确定性路径，进行中的过渡作废
            // 重置 = 回到确定性初值再预收敛（不是把力模拟重新烧一遍；初值段外提 graph-physics.ts）
            graphResetInitialCoords(simNodes, BASE_R);
            relax(140);
            fit();
            alpha = 0;
            autoFitted = true;
            requestDraw();
        }
        catch { }
    }
    function focusNode(id) {
        try {
            const n = byId[id];
            if (!n)
                return;
            zoom = Math.max(zoom, 0.9);
            panX = W / 2 - n.x * zoom;
            panY = H / 2 - n.y * zoom;
            requestDraw();
        }
        catch { }
    }
    /* ── W2b 视口查询与受控平移（小地图/键盘快捷键消费） ── */
    /** 受控平移：把世界点 (wx,wy) 平移到画布中心（小地图点击/拖拽的落点）。
     *  用户接管语义：标记 userAdjusted（resize 不再强制 fit），并终止进行中的过渡。 */
    function panTo(wx, wy) {
        try {
            if (!isFinite(wx) || !isFinite(wy))
                return;
            trans.active = false; // 手动接管视口 → 过渡态作废
            panX = W / 2 - wx * zoom;
            panY = H / 2 - wy * zoom;
            userAdjusted = true;
            requestDraw();
        }
        catch { }
    }
    /** 受控缩放：以画布中心为锚点乘性缩放（键盘 +/− 快捷键；f≈1.25 一档） */
    function zoomBy(f) {
        try {
            const k = Number(f);
            if (!isFinite(k) || k <= 0 || k === 1)
                return;
            applyZoomAt(zoom * k, W / 2, H / 2);
        }
        catch { }
    }
    /* ── W2b 小地图交互：点击/拖拽 → 换算世界坐标 → panTo 受控平移。
          与主画布共用 miniTransform 映射（绘制与拾取一致）。 ── */
    function miniPanTo(ev) {
        try {
            if (!miniCanvas)
                return;
            const p = localPt(ev, miniCanvas);
            const tr = miniTransform(simNodes, MINI_W, MINI_H);
            if (tr.empty || !tr.s)
                return;
            const w = miniToWorld(p.x, p.y, tr);
            panTo(w.x, w.y);
        }
        catch { }
    }
    function onMiniDown(ev) {
        try {
            miniDrag = true;
            try {
                if (miniCanvas && miniCanvas.setPointerCapture)
                    miniCanvas.setPointerCapture(ev.pointerId);
            }
            catch { }
            miniPanTo(ev);
        }
        catch { }
    }
    function onMiniMove(ev) {
        try {
            if (miniDrag)
                miniPanTo(ev);
        }
        catch { }
    }
    function onMiniUp() { try {
        miniDrag = false;
    }
    catch { } }
    /* ── 对外 API ── */
    /**
     * 布局切换（W2b：~350ms ease-in-out 过渡动画）。
     * 终态与「无动画」路径逐字节相同：layered = applyLayered(+fit)，force = relax(90)(+fit)；
     * 实现要点：① 记录起点坐标 → ② 按原路径计算目标（此刻节点坐标即终态）→
     * ③ 快照终点 → ④ 回写起点 → ⑤ rAF 内插值到终点，过渡期物理步进暂停。
     * 确定性：动画只影响过渡态，终点坐标精确回写 → 同输入布局结果深相等。
     */
    function setLayout(mode) {
        try {
            // cycle-15：三布局——force（FR 力导向）/ layered（Kahn 分层）/ circular（语义环形）
            const target = mode === 'layered' ? 'layered' : mode === 'circular' ? 'circular' : 'force';
            const V = simNodes.length;
            // ① 起点坐标快照（纯读外提 graph-transition.ts，同名参数穿线）
            const { fx, fy } = graphTransSnapshotFrom(simNodes);
            // ② 终态计算（与无动画路径完全一致的确定性结果；applyLayered/circular/relax 原地写坐标）
            if (target === 'layered')
                applyLayered(simNodes, layers, nodeMeta);
            else if (target === 'circular')
                graphCircularLayout(simNodes, nodeMeta, W, H);
            else
                relax(90);
            // ③ 终点快照 + 总位移（用于「已在目标布局」时跳过动画）
            const { tx, ty, dist } = graphTransSnapshotTo(simNodes, fx, fy);
            layoutMode = target;
            alpha = 0;
            if (!V || dist < 1) {
                // 无位移（V=0 或重复切换到当前布局）：直接呈现终态（与旧行为一致）
                trans.active = false;
                fit();
                autoFitted = true;
                requestDraw();
                return;
            }
            // ④ 回写起点 → ⑤ 启动过渡（fit 延迟到过渡结束，避免中途视图跳动）
            graphTransRestoreFrom(simNodes, fx, fy);
            trans.active = true;
            trans.t0 = nowFn();
            trans.dur = GRAPH_TRANS_DUR;
            trans.fx = fx;
            trans.fy = fy;
            trans.tx = tx;
            trans.ty = ty;
            requestDraw();
        }
        catch {
            trans.active = false;
        }
    }
    /**
     * 视图状态同步（W2b：改为「字段级合并」语义——未出现的字段保持现值）。
     * 原因：视图层有多个独立 effect 分别传过滤/着色/选中，整体覆盖会互相踩掉
     * 对方刚设置的 colorModel 等；字段级合并让各 effect 只声明自己关心的字段。
     */
    function setView(v) {
        try {
            if (!v)
                return;
            // 过滤/开关字段级合并外提 graph-transition.ts（只写 view 堆对象属性）
            graphMergeViewFilters(view, v);
            if (v.selected !== undefined)
                selectedId = v.selected || null;
            if (v.colorModel !== undefined)
                colorModel = (v.colorModel && typeof v.colorModel === 'object') ? v.colorModel : null;
            if (v.radiusBoost !== undefined)
                radiusBoost = !!v.radiusBoost;
            if (v.flowParticles !== undefined)
                flowOn = !!v.flowParticles; // cycle-15：粒子开关（字段级合并语义）
            if (v.masteryMap !== undefined)
                masteryMap = (v.masteryMap && typeof v.masteryMap === 'object') ? v.masteryMap : null; // cycle-22 P1：tooltip 掌握率
            requestDraw();
        }
        catch { }
    }
    function setPath(ids) {
        try {
            if (!ids || !ids.length) {
                pathNodeSet = null;
                pathEdgeSet = null;
                requestDraw();
                return;
            }
            pathNodeSet = new Set(ids);
            // 路径边集计算段外提 graph-physics.ts（纯读，ids/simEdges/indexById 同名穿线）
            pathEdgeSet = graphPathEdgeSet(ids, simEdges, indexById);
            requestDraw();
            kick(0.25);
        }
        catch { }
    }
    function setFocus(id) {
        try {
            if (!id) {
                focusSet = null;
                requestDraw();
                return;
            }
            // 1 跳邻域集计算段外提 graph-physics.ts（纯读，遍历顺序固定 → 确定性）
            focusSet = graphNeighborSet(id, simNodes, simEdges);
            selectedId = String(id);
            fit();
            requestDraw();
        }
        catch { }
    }
    /* ── 事件（原生监听：wheel 必须 passive:false 才能 preventDefault） ── */
    function applyZoomAt(nextZoom, sx, sy) {
        const z = graphClamp(nextZoom, 0.1, 4);
        if (!isFinite(z) || z === zoom)
            return;
        panX = sx - (sx - panX) * (z / zoom);
        panY = sy - (sy - panY) * (z / zoom);
        zoom = z;
        userAdjusted = true; // 用户接管视图后，resize 不再强制 fit
        requestDraw();
    }
    function onWheel(ev) {
        try {
            if (ev.preventDefault)
                ev.preventDefault();
            const p = localPt(ev, canvas);
            applyZoomAt(zoom * Math.exp(-(ev.deltaY || 0) * 0.0015), p.x, p.y);
        }
        catch { }
    }
    function onDown(ev) {
        try {
            if (ev.button !== undefined && ev.button > 0)
                return;
            // 用户触碰画布 = 接管视口/节点 → 进行中的布局过渡立即作废（过渡只属过渡态）
            if (trans.active) {
                trans.active = false;
                alpha = 0;
            }
            const p = localPt(ev, canvas);
            pointers.set(ev.pointerId, p);
            try {
                if (canvas.setPointerCapture)
                    canvas.setPointerCapture(ev.pointerId);
            }
            catch { }
            if (pointers.size === 2) {
                const arr = Array.from(pointers.values());
                const p1 = arr[0], p2 = arr[1];
                pinch = { dist: Math.sqrt((p1.x - p2.x) * (p1.x - p2.x) + (p1.y - p2.y) * (p1.y - p2.y)) || 1 };
                drag = null;
                pan = null;
                return;
            }
            if (pointers.size > 2)
                return;
            downPt = p;
            const hit = hitTest(p.x, p.y, simNodes, view, focusSet, zoom, panX, panY);
            if (hit)
                drag = { id: hit.id, moved: false };
            else
                pan = { x: p.x, y: p.y, panX, panY, moved: false };
        }
        catch { }
    }
    function onMove(ev) {
        try {
            const p = localPt(ev, canvas);
            hoverPos = p;
            if (pointers.has(ev.pointerId))
                pointers.set(ev.pointerId, p);
            if (pinch && pointers.size === 2) {
                const arr = Array.from(pointers.values());
                const p1 = arr[0], p2 = arr[1];
                const d = Math.sqrt((p1.x - p2.x) * (p1.x - p2.x) + (p1.y - p2.y) * (p1.y - p2.y)) || 1;
                applyZoomAt(zoom * (d / pinch.dist), (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
                pinch.dist = d;
                return;
            }
            if (drag) {
                const node = byId[drag.id];
                if (!node)
                    return;
                const moved = Math.abs(p.x - downPt.x) + Math.abs(p.y - downPt.y) > 3;
                if (moved)
                    drag.moved = true;
                if (drag.moved) {
                    const w = worldOf(p.x, p.y, zoom, panX, panY);
                    node.x = w.x;
                    node.y = w.y;
                    node.vx = 0;
                    node.vy = 0;
                    node.pinned = true; // 拖拽即钉住（pin），重置视图可解钉
                    alpha = Math.max(alpha, 0.25);
                    kick(0.25);
                    return;
                }
            }
            if (pan) {
                pan.moved = Math.abs(p.x - pan.x) + Math.abs(p.y - pan.y) > 3;
                if (pan.moved)
                    userAdjusted = true;
                panX = pan.panX + (p.x - pan.x);
                panY = pan.panY + (p.y - pan.y);
                graphSetCursor(canvas, 'grabbing');
                requestDraw();
                return;
            }
            const hit = hitTest(p.x, p.y, simNodes, view, focusSet, zoom, panX, panY);
            const hId = hit ? hit.id : null;
            graphSetCursor(canvas, hId ? 'pointer' : 'grab');
            if (hId !== hoverId) {
                hoverId = hId;
                requestDraw();
            }
            else if (hId)
                requestDraw();
        }
        catch { }
    }
    function onUp(ev) {
        try {
            pointers.delete(ev.pointerId);
            if (pointers.size < 2)
                pinch = null;
            if (drag) {
                if (drag.moved)
                    kick(0.35);
                else {
                    // 单击：选中；Shift+点击 = 路径分析（A→B）
                    const node = byId[drag.id];
                    if (node) {
                        if (ev.shiftKey && selectedId && selectedId !== node.id)
                            onRequestPath(selectedId, node.id);
                        else
                            onSelect(node.id);
                    }
                }
                drag = null;
            }
            else if (pan) {
                if (!pan.moved)
                    onSelect(null); // 点空白 = 关闭详情
                pan = null;
            }
            downPt = null;
            graphSetCursor(canvas, hoverId ? 'pointer' : 'grab');
        }
        catch { }
    }
    function onLeave() {
        try {
            hoverId = null;
            hoverPos = null;
            requestDraw();
        }
        catch { }
    }
    function onDblClick(ev) {
        try {
            const p = localPt(ev, canvas);
            const hit = hitTest(p.x, p.y, simNodes, view, focusSet, zoom, panX, panY);
            if (hit) {
                setFocus(hit.id);
                onSelect(hit.id);
            } // 双击节点 = 聚焦 1 跳邻域
            else
                reset(); // 双击空白 = 重置视图
        }
        catch { }
    }
    /* ── 装配 / 销毁 ── */
    let ro = null;
    try {
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onUp);
        canvas.addEventListener('pointerleave', onLeave);
        canvas.addEventListener('wheel', onWheel, { passive: false });
        canvas.addEventListener('dblclick', onDblClick);
        // 小地图：DPR 感知尺寸 + 交互绑定（装配原语在 graph-canvas.ts；与 destroy 解绑严格成对）
        if (miniCanvas) {
            miniCtx = graphBindMiniMap(miniCanvas, miniDpr, MINI_W, MINI_H, { onMiniDown, onMiniMove, onMiniUp });
        }
        if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(() => { try {
                resize();
                requestDraw();
            }
            catch { } });
            ro.observe(wrap || canvas);
        }
        else if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('resize', resize);
        }
    }
    catch { }
    resize();
    schedule();
    return {
        ok: true,
        kick: kick,
        requestDraw: requestDraw,
        destroy() {
            try {
                if (raf != null)
                    cafFn(raf);
                raf = null;
                canvas.removeEventListener('pointerdown', onDown);
                canvas.removeEventListener('pointermove', onMove);
                canvas.removeEventListener('pointerup', onUp);
                canvas.removeEventListener('pointercancel', onUp);
                canvas.removeEventListener('pointerleave', onLeave);
                canvas.removeEventListener('wheel', onWheel);
                canvas.removeEventListener('dblclick', onDblClick);
                // 小地图解绑（与装配成对；多余解绑对未绑定的监听是安全 no-op）
                graphUnbindMiniMap(miniCanvas, { onMiniDown, onMiniMove, onMiniUp });
                if (ro && ro.disconnect)
                    ro.disconnect();
                if (typeof window !== 'undefined' && window.removeEventListener)
                    window.removeEventListener('resize', resize);
            }
            catch { }
        },
        setLayout: setLayout,
        setView: setView,
        setPath: setPath,
        setFocus: setFocus,
        fit: fit,
        reset: reset,
        focusNode: focusNode,
        resize: resize,
        layoutMode: () => layoutMode,
        // ── W2b 新增 API ──
        getViewport: () => graphViewportOf(zoom, panX, panY, W, H), // 视口查询（世界矩形 + 缩放 + 屏幕尺寸；纯计算外提）
        panTo: panTo, // 受控平移（世界点 → 画布中心）
        zoomBy: zoomBy, // 受控缩放（画布中心锚点，键盘 +/−）
    };
}
    __kgM('client/graph/graph-engine', { createGraphEngine })

    /* ════════════ 模块 client/graph/graph-subgraph（拓扑序依赖在前） ════════════ */
/**
 * graph-subgraph.ts — 子图取数与归一化纯函数族（cycle-29 P1 从 graph-view 外提）
 *
 * 契约（cycle-13 教训①固定的拆法）：「只读纯函数外提 + 闭包值同名参数穿线」——
 * 本文件零 React 依赖、零写入面，组件闭包的 setState 留在视图层；
 * 读取语义 =「调用时刻实参 ≡ 调用时刻闭包值」，行为逐字节等价。
 *
 * 服务端契约（src/server/http.ts graphQuery）：
 * - /api/graph/neighborhood?node=&depth= → {center,depth,nodes[],edges[],stats}（error 时 200 + {error}）
 * - /api/graph/impact?node=              → {node,dependents[],count}（只有 id 集 → 客户端在全图快照上派生子图）
 *
 * 命名纪律（cycle-15 教训⑨）：combo 单作用域，本文件顶层名一律 graph* 前缀。
 */
/** 取数双通道（api 注入优先、fetch 兜底；ws 隔离键贯穿）——与 pathRequest 同构 */
async function graphFetchSubgraph(kind, id, depth, api, wsKey) {
    const qs = (kind === 'impact')
        ? '?node=' + encodeURIComponent(id)
        : '?node=' + encodeURIComponent(id) + '&depth=' + depth;
    const rel = (kind === 'impact') ? '/graph/impact' : '/graph/neighborhood';
    if (typeof api === 'function')
        return api(rel + qs);
    if (typeof fetch === 'function') {
        const wsSuffix = wsKey ? '&ws=' + encodeURIComponent(String(wsKey)) : '';
        const r = await fetch('/dsh-kg/api' + rel + qs + wsSuffix);
        return r.json();
    }
    throw new Error('api 通道未注入');
}
/** neighborhood 响应归一化：error 响亮抛出；节点缺 label 时从全图 nodeIndex 补齐（绝不臆造） */
function graphNormalizeNeighborhood(d, nodeIndex, depth) {
    if (d && d.error)
        throw new Error(String(d.error));
    const ns = (d && Array.isArray(d.nodes)) ? d.nodes : [];
    const es = (d && Array.isArray(d.edges)) ? d.edges : [];
    const fixed = ns.map((n) => (n && n.label != null)
        ? n
        : Object.assign({}, n, { label: (nodeIndex[String(n && n.id)] && nodeIndex[String(n && n.id)].label) || (n && n.id) }));
    return {
        kind: 'neighborhood',
        center: (d && d.center) || '',
        depth: (d && d.depth) || depth,
        label: depth + ' 跳邻域 · ' + ((d && d.center) || ''),
        nodes: fixed,
        edges: es,
        idSet: new Set(ns.map((n) => String(n && n.id))),
        count: ((d && d.stats && d.stats.nodes) || ns.length),
    };
}
/** impact 响应派生子图：dependents 只有 id 集 → 在全图快照上过滤出节点/边（纯表操作 O(V+E)） */
function graphDeriveImpact(d, nodeIndex, edges) {
    const ids = (d && Array.isArray(d.dependents)) ? d.dependents : [];
    const idSet = new Set(ids.map(String));
    const center = String((d && d.node) || '');
    return {
        kind: 'impact',
        center,
        depth: null,
        label: '影响面 · ' + center,
        nodes: ids.map((x) => nodeIndex[String(x)]).filter(Boolean),
        edges: edges.filter((e) => e && idSet.has(String(e.source)) && idSet.has(String(e.target))),
        idSet,
        count: (d && d.count) || ids.length,
    };
}
    __kgM('client/graph/graph-subgraph', { graphFetchSubgraph, graphNormalizeNeighborhood, graphDeriveImpact })

    /* ════════════ 模块 client/graph/graph-lookup（拓扑序依赖在前） ════════════ */
/**
 * client/graph/graph-lookup.ts — 图谱只读查询原语（cycle-60 R13 复杂度治理）
 *
 * ── 为什么外提 ──
 *   `graph-view.tsx` 的 `NativeGraphView` 复杂度 208 > 预算 180（band-detector 唯一超标文件）。
 *   沿用 cycle-13 教训① 的固定拆法：**只读纯函数外提 + 闭包值同名参数穿线**——
 *   本文件只承载「从快照里查某个节点的度/PageRank/社区/邻居」四类纯投影，
 *   函数体逐语义等价（不做行为改动），写引擎原语状态的逻辑仍留在组件闭包。
 *
 * ── 纪律 ──
 *   ① 零 IO / 零 DOM / 零 hook：同一输入必然同一输出；
 *   ② combo 单作用域：顶层名统一 graph* 前缀（教训⑨，禁裸词）；
 *   ③ 组件侧以同名参数传入（raw/local/edges/nodeIndex/edgeMeta），读取语义等价。
 */
/** 节点度（服务端 analytics.degree 优先，缺失回落本地度） */
function graphDegreeOf(id, raw, local) {
    try {
        const an = raw.analytics;
        const d = an && an.degree && an.degree[id];
        if (d && typeof d.in === 'number')
            return { in: d.in, out: d.out, total: typeof d.total === 'number' ? d.total : d.in + d.out };
        return local.degree[id] || { in: 0, out: 0, total: 0 };
    }
    catch {
        return { in: 0, out: 0, total: 0 };
    }
}
/** 节点 PageRank 显示值（analytics.pagerank → raw.rank top12 → 本地值 → '—'） */
function graphPrOf(id, raw, local) {
    try {
        const an = raw.analytics;
        const fromAn = an && an.pagerank && an.pagerank[id];
        if (typeof fromAn === 'number')
            return fromAn.toFixed(4);
        const rk = Array.isArray(raw.rank) ? raw.rank.find((r) => r && r.id === id) : null;
        if (rk && typeof rk.pr === 'number')
            return rk.pr.toFixed(4);
        const lv = local.pagerank[id];
        return typeof lv === 'number' ? lv.toFixed(4) : '—';
    }
    catch {
        return '—';
    }
}
/** 节点所属社区显示串（服务端 communities 优先，回落本地） */
function graphCommunityOf(id, raw, local) {
    try {
        const an = raw.analytics;
        const list = (an && Array.isArray(an.communities)) ? an.communities : local.communities;
        for (let i = 0; i < list.length; i++) {
            const c = list[i] || {};
            if (Array.isArray(c.members) && c.members.indexOf(id) >= 0)
                return '#' + (i + 1) + '（' + (c.size || c.members.length) + ' 节点）';
        }
        return '—';
    }
    catch {
        return '—';
    }
}
/** 节点邻居行（去重 (other|rel)、方向标注、上限 16 条） */
function graphNeighborRows(id, edges, nodeIndex, edgeMeta) {
    const rows = [];
    try {
        const seen = {};
        for (const e of edges) {
            if (!e)
                continue;
            let other = null, dir = '';
            if (String(e.source) === String(id)) {
                other = e.target;
                dir = '→出';
            }
            else if (String(e.target) === String(id)) {
                other = e.source;
                dir = '←入';
            }
            if (other == null)
                continue;
            const key = String(other) + '|' + String(e.rel || '');
            if (seen[key])
                continue;
            seen[key] = true;
            const om = nodeIndex[String(other)];
            rows.push({
                key,
                other: String(other),
                label: om ? String(om.label == null ? om.id : om.label) : String(other),
                rel: String(e.rel || ''),
                relLabel: (edgeMeta[e.rel] && edgeMeta[e.rel].label) || (GRAPH_EDGE_META[e.rel] && GRAPH_EDGE_META[e.rel].label) || String(e.rel || ''),
                dir,
            });
            if (rows.length >= 16)
                break;
        }
    }
    catch { /* 畸形图数据 → 空行，不抛 */ }
    return rows;
}
/**
 * 搜索框键盘导航纯决策表（cycle-60 R13 复杂度治理）。
 * 输入：按键 + 当前命中索引 + 命中总数；输出：{ kind, nextIdx? }
 *   'locate'  回车 → 循环推进并定位
 *   'down'/'up'  方向键 → 夹紧索引
 *   'clear'  Esc → 清空检索
 *   'none'   其它键 → 不处理
 * 纯函数：调用方据此执行副作用（setState/locate），决策与副作用分离。
 */
function graphSearchKeyPlan(key, hitIdx, matchCount) {
    const k = String(key || '');
    if (k === 'Enter') {
        if (!matchCount)
            return { kind: 'none' };
        return { kind: 'locate', nextIdx: hitIdx < matchCount - 1 ? hitIdx + 1 : 0 };
    }
    if (k === 'ArrowDown')
        return { kind: 'down', nextIdx: Math.min(matchCount - 1, hitIdx + 1) };
    if (k === 'ArrowUp')
        return { kind: 'up', nextIdx: Math.max(0, hitIdx - 1) };
    if (k === 'Escape')
        return { kind: 'clear', nextIdx: 0 };
    return { kind: 'none' };
}
/**
 * 图例数值格式化（cycle-60 R13）：绝对值 ≥100 取整，否则 3 位小数去尾零。
 * 纯函数，图例卡/抽屉共用同一口径（原本地 fmt 内联在 renderColorLegend）。
 */
function graphLegendFmt(v) {
    if (typeof v !== 'number')
        return String(v);
    if (Math.abs(v) >= 100)
        return v.toFixed(0);
    return v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}
/** 着色模式中文标签（纯查表；缺失返回空串，不抛） */
function graphColorModeLabel(modes, id) {
    const m = (modes || []).find((x) => x && x.id === id);
    return m && m.label ? String(m.label) : '';
}
    __kgM('client/graph/graph-lookup', { graphDegreeOf, graphPrOf, graphCommunityOf, graphNeighborRows, graphSearchKeyPlan, graphLegendFmt, graphColorModeLabel })

    /* ════════════ 模块 client/views/graph-view（拓扑序依赖在前） ════════════ */
/**
 * graph-view.ts — NativeGraphView 原生交互图谱视图（cycle-13 T-025 从 client.ts 拆出）
 * 契约 §3：Canvas 2D 力导向 + 搜索/类型过滤/布局切换/路径分析；引擎见 ./graph-engine.ts。
 * W2b 功能升级包：着色模式（类型/社区/PageRank/中介/度）+ 图例卡（节点/边过滤）+
 * 小地图 + 导出 PNG + 布局过渡动画（引擎侧）+ 键盘快捷键 + 度分布直方图 +
 * 空态/加载骨架 + 视觉现代化（精灵渐变/脉冲环/弧线/玻璃拟态）。
 */
// cycle-60 R13：四个只读查询原语外提（复杂度治理，cycle-13 固定拆法）
/* ── cycle-15：布局三态序列 + 文案（工具条按钮与键盘 l 键共用同一序列，单一事实源）──
   force=FR 力导向 · layered=Kahn 拓扑分层 · circular=语义环形（NODE_META.layer 层序圆周）。 */
const KG_LAYOUTS = ['force', 'layered', 'circular'];
const KG_LAYOUT_LABEL = { force: '布局：力导向', layered: '布局：分层', circular: '布局：环形' };
const kgNextLayout = (v) => KG_LAYOUTS[(KG_LAYOUTS.indexOf(String(v)) + 1) % KG_LAYOUTS.length];
/**
 * NativeGraphView — 契约 §3 的原生交互图谱（真组件；hook 数量恒定）。
 * cycle-24 P0-1 取数下沉：props 收窄为 { api, wsKey, statsApi?, onGo? }，
 * /api/graph 与 /api/stats 由视图自治拉取（原 data.g 由父层 Promise.all 下发）。
 * api 必传；statsApi 缺省复用 api；onGo 供节点直达业务视图。
 */
function NativeGraphView(props) {
    const liveRef = React.useRef({});
    liveRef.current = { api: props && props.api, wsKey: props && props.wsKey }; // 每次渲染刷新最新 props（供异步回调用）
    /* ── 自治取数（R9：hooks 全部在组件顶部，跨渲染数量恒定） ── */
    const [graphData, setGraphData] = React.useState(null);
    const [statsData, setStatsData] = React.useState(null);
    const [, setFetchErr] = React.useState(null);
    const [graphLoading, setGraphLoading] = React.useState(true);
    React.useEffect(() => {
        let cancelled = false;
        setGraphLoading(true);
        const apiFn = (props && props.api) || props && props.statsApi;
        if (!apiFn) {
            setFetchErr('api 通道未注入');
            setGraphLoading(false);
            return;
        }
        Promise.all([
            apiFn('/graph'),
            (props.statsApi || apiFn)('/stats').catch(() => null),
        ]).then(([g, st]) => {
            if (cancelled)
                return;
            setGraphData(g || {});
            setStatsData(st);
            setFetchErr(null);
            setGraphLoading(false);
        }).catch((e) => {
            if (!cancelled) {
                setFetchErr(String((e && e.message) || e));
                setGraphLoading(false);
            }
        });
        return () => { cancelled = true; };
    }, [props && props.api, props && props.statsApi]);
    const raw = graphData || {};
    const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
    const edges = Array.isArray(raw.edges) ? raw.edges : [];
    const nodeMeta = (raw.nodeMeta && typeof raw.nodeMeta === 'object') ? raw.nodeMeta : GRAPH_NODE_META;
    const edgeMeta = (raw.edgeMeta && typeof raw.edgeMeta === 'object') ? raw.edgeMeta : GRAPH_EDGE_META;
    const stats = statsData;
    /* ── hooks：全部在组件顶部，跨渲染数量恒定（R9） ── */
    const canvasRef = React.useRef(null);
    const wrapRef = React.useRef(null);
    const engineRef = React.useRef(null);
    const searchRef = React.useRef(null);
    const miniRef = React.useRef(null); // W2b：小地图 canvas（150×100，DPR 感知由引擎负责）
    const aliveRef = React.useRef(true);
    const pathRequestRef = React.useRef(null);
    const [selected, setSelected] = React.useState(null);
    const [layout, setLayout] = React.useState('force');
    const [showLabels, setShowLabels] = React.useState(true);
    const [hiddenTypes, setHiddenTypes] = React.useState(() => new Set());
    const [hiddenEdges, setHiddenEdges] = React.useState(() => new Set());
    const [showOrphans, setShowOrphans] = React.useState(true);
    const [searchQ, setSearchQ] = React.useState('');
    const [searchHit, setSearchHit] = React.useState(0);
    const [pathState, setPathState] = React.useState({ from: null, to: null, path: null, loading: false, error: null });
    const [narrow, setNarrow] = React.useState(false);
    const [canvasOk, setCanvasOk] = React.useState(true);
    const [focusId, setFocusId] = React.useState(null);
    // cycle-29 P1：子图模式（图谱节点按需加载）——服务端 /api/graph/neighborhood（k 跳邻域）
    // 与 /api/graph/impact（反向可达影响面）端点早已声明并实现，但 UI 一直未消费。
    // subData = { kind:'neighborhood'|'impact', center, depth?, label, nodes, edges, idSet }
    // 非空时引擎只渲染子图（全图分析面板/图例保持全图口径；面包屑一键返回全图）。
    const [subData, setSubData] = React.useState(null);
    const [subLoading, setSubLoading] = React.useState(false);
    const [subErr, setSubErr] = React.useState(null);
    // W2b 新增：着色模式 / 半径随指标 / 图例折叠
    const [colorMode, setColorMode] = React.useState('type');
    const [radiusBoost, setRadiusBoost] = React.useState(false);
    const [legendOpen, setLegendOpen] = React.useState(true);
    const [flowOn, setFlowOn] = React.useState(false); // cycle-15：边流动粒子开关（opt-in，开启期间引擎保持 rAF）
    // 本地降级分析（analytics 缺失时作为唯一事实源；也用于抽屉的任意节点 PageRank）
    const local = React.useMemo(() => graphLocalAnalytics(nodes, edges), [nodes, edges]);
    const nodeIndex = React.useMemo(() => {
        const m = {};
        for (const n of nodes)
            if (n && n.id != null)
                m[String(n.id)] = n;
        return m;
    }, [nodes]);
    const typeChips = React.useMemo(() => {
        const seen = {};
        for (const n of nodes)
            if (n && n.type)
                seen[String(n.type)] = true;
        return Object.keys(seen).map(t => ({ type: t, meta: nodeMeta[t] || GRAPH_NODE_META[t] || { label: t, color: 'var(--text-faint)', icon: '•', layer: 0 } }))
            .sort((a, b) => (a.meta.layer || 0) - (b.meta.layer || 0) || String(a.meta.label).localeCompare(String(b.meta.label)));
    }, [nodes, nodeMeta]);
    const edgeChips = React.useMemo(() => {
        const seen = {};
        for (const e of edges)
            if (e && e.rel)
                seen[String(e.rel)] = true;
        return Object.keys(seen).map(r => ({ rel: r, meta: edgeMeta[r] || GRAPH_EDGE_META[r] || { label: r, color: 'var(--text-faint)' } }));
    }, [edges, edgeMeta]);
    // W2b：节点/边类型计数（图例卡显示；确定性）
    const typeCounts = React.useMemo(() => {
        const m = {};
        for (const n of nodes)
            if (n && n.type)
                m[String(n.type)] = (m[String(n.type)] || 0) + 1;
        return m;
    }, [nodes]);
    const edgeCounts = React.useMemo(() => {
        const m = {};
        for (const e of edges)
            if (e && e.rel)
                m[String(e.rel)] = (m[String(e.rel)] || 0) + 1;
        return m;
    }, [edges]);
    // W2b：着色模型（useMemo 一次 O(V)；引擎每帧只查表，避免 render 函数内重计算）
    const paint = React.useMemo(() => {
        try {
            const an = raw.analytics || {};
            // 度数表：服务端 analytics.degree 优先，缺失用本地降级
            const degSrc = (an.degree && typeof an.degree === 'object') ? an.degree : local.degree;
            const degMap = {};
            for (const k of Object.keys(degSrc || {})) {
                const d = degSrc[k];
                degMap[k] = (d && typeof d.total === 'number') ? d.total : (((d && d.in) || 0) + ((d && d.out) || 0));
            }
            // 介数表：服务端只下发 top20，不足以全量着色 → 「中介」模式下本地 Brandes 补齐（确定性）
            let btMap = null;
            if (colorMode === 'betweenness') {
                btMap = {};
                try {
                    for (const it of graphLocalBetweenness(nodes, edges))
                        btMap[it.id] = it.score;
                }
                catch {
                    btMap = {};
                }
            }
            const communities = Array.isArray(an.communities) ? an.communities : local.communities;
            // cycle-21 W2 学习画像：mastery 模式把 stats.mastery（模块正确率）传进着色模型
            const masteryMap = colorMode === 'mastery' ? ((stats && stats.mastery) || {}) : {};
            return graphPaintModel(nodes, colorMode, { communities, prMap: local.pagerank, btMap, degMap, boost: radiusBoost, masteryMap });
        }
        catch {
            return null;
        }
    }, [raw, nodes, edges, local, colorMode, radiusBoost]);
    // W2b：度分布直方图 bins（服务端 degreeStats.histogram 优先，本地兜底；展示前 26 桶）
    const hist = React.useMemo(() => {
        try {
            const an = raw.analytics;
            if (an && an.degreeStats && Array.isArray(an.degreeStats.histogram) && an.degreeStats.histogram.length) {
                return an.degreeStats.histogram.slice(0, 26);
            }
            return graphDegreeHistogram(local.degree).slice(0, 26);
        }
        catch {
            return [];
        }
    }, [raw, local]);
    const searchMatches = React.useMemo(() => {
        const q = String(searchQ || '').trim().toLowerCase();
        if (!q)
            return [];
        const out = [];
        for (const n of nodes) {
            if (!n)
                continue;
            const label = String(n.label == null ? n.id : n.label);
            const hay = (label + ' ' + String(n.id == null ? '' : n.id)).toLowerCase();
            const score = graphFuzzyIndex(hay, q);
            if (score < 0)
                continue;
            out.push({ id: String(n.id), label, score });
        }
        out.sort((a, b) => a.score - b.score || (a.label < b.label ? -1 : 1));
        return out.slice(0, 8);
    }, [searchQ, nodes]);
    const metrics = React.useMemo(() => {
        try {
            const gm = raw.metrics || {};
            const an = raw.analytics || {};
            const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
            return {
                V: num(gm.V, nodes.length),
                E: num(gm.E, edges.length),
                density: num(gm.density, local.density),
                components: num(gm.components, local.components),
                orphans: Array.isArray(gm.orphans) ? gm.orphans.length : local.orphans.length,
                health: (raw.health && typeof raw.health.total === 'number') ? raw.health.total : null,
                communities: Array.isArray(an.communities) ? an.communities.length : local.communities.length,
                clustering: (an.clustering && typeof an.clustering.avg === 'number') ? an.clustering.avg : local.clustering.avg,
            };
        }
        catch {
            return { V: nodes.length, E: edges.length, density: 0, components: 0, orphans: 0, health: null, communities: 0, clustering: 0 };
        }
    }, [raw, nodes, edges, local]);
    /* ── 异步回调（组件卸载后不再 setState） ── */
    const requestPath = React.useCallback(async (from, to) => {
        if (!from || !to || from === to)
            return;
        setPathState({ from, to, path: null, loading: true, error: null });
        try {
            let d = null;
            const api = liveRef.current && liveRef.current.api;
            const qs = '?from=' + encodeURIComponent(String(from)) + '&to=' + encodeURIComponent(String(to));
            if (typeof api === 'function')
                d = await api('/graph/path' + qs);
            else if (typeof fetch === 'function') {
                const ws = liveRef.current && liveRef.current.wsKey;
                const r = await fetch(MOUNT_PATH + '/api/graph/path' + qs + (ws ? '&ws=' + encodeURIComponent(String(ws)) : ''));
                d = await r.json();
            }
            if (!aliveRef.current)
                return;
            if (d && d.found && Array.isArray(d.path) && d.path.length)
                setPathState({ from, to, path: d.path, loading: false, error: null });
            else
                setPathState({ from, to, path: null, loading: false, error: '两节点之间暂无无向可达路径' });
        }
        catch {
            // 静默降级：端点未就绪/网络失败不抛到渲染期，仅给一行灰字提示
            if (aliveRef.current)
                setPathState({ from, to, path: null, loading: false, error: '路径服务未就绪（已静默降级）' });
        }
    }, []);
    pathRequestRef.current = requestPath;
    const locate = React.useCallback((id) => {
        setSelected(id == null ? null : String(id));
        try {
            const e = engineRef.current;
            if (e && e.ok)
                e.focusNode(String(id));
        }
        catch { }
    }, []);
    /* ── cycle-29 P1：子图取数（按需加载；崩溃安全：任何失败收敛为灰字提示）──
       纯函数族外提到 graph-subgraph.ts（cycle-13 教训①拆法：只读外提+参数穿线），
       本处只保留状态编排（setState），O(V+E) 归一化在模块层。 */
    const loadSubgraph = React.useCallback(async (kind, id, depth) => {
        const nid = String(id == null ? '' : id);
        if (!nid || !nid.includes(':'))
            return; // 节点 id 形如 type:key，防御性只对合规 id 提供
        setSubLoading(true);
        setSubErr(null);
        try {
            const api = liveRef.current && liveRef.current.api;
            const wsKey = liveRef.current && liveRef.current.wsKey;
            const d = await graphFetchSubgraph(String(kind), nid, Number(depth) || 1, api, wsKey);
            const norm = String(kind) === 'impact'
                ? graphDeriveImpact(d, nodeIndex, edges)
                : graphNormalizeNeighborhood(d, nodeIndex, Number(depth) || 1);
            if (!aliveRef.current)
                return;
            if (!norm.nodes || !norm.nodes.length) {
                setSubErr('子图为空（可能是孤儿节点或未知节点）');
                setSubLoading(false);
                return;
            }
            setSubData(norm);
            setSelected(null);
            setFocusId(null);
            setSubLoading(false);
        }
        catch (e) {
            if (aliveRef.current) {
                setSubErr(String((e && e.message) || e));
                setSubLoading(false);
            }
        }
    }, [nodes, edges, nodeIndex]);
    /* ── 引擎装配（数据变化即重建；canvas/wrap 缺失时静默降级） ──
       cycle-29 P1：子图模式优先——subData 非空时引擎装配子图（nodes/edges 换源，
       其余配置同构）；返回全图 = subData 置空 → effect 依 [activeNodes, activeEdges] 自动重建。 */
    const activeNodes = (subData && Array.isArray(subData.nodes) && subData.nodes.length) ? subData.nodes : nodes;
    const activeEdges = (subData && Array.isArray(subData.edges)) ? subData.edges : edges;
    React.useEffect(() => {
        aliveRef.current = true;
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap)
            return;
        let eng = null;
        try {
            eng = createGraphEngine({
                canvas, wrap, nodes: activeNodes, edges: activeEdges,
                presetLayout: graphReadPresetLayout(raw),
                layers: graphReadLayers(raw),
                nodeMeta, edgeMeta,
                miniCanvas: miniRef.current, // W2b：小地图 canvas（可能为 null，引擎自行降级）
                onSelect: (id) => { try {
                    setSelected(id == null ? null : String(id));
                }
                catch { } },
                onRequestPath: (from, to) => { try {
                    pathRequestRef.current && pathRequestRef.current(from, to);
                }
                catch { } },
            });
        }
        catch (e) {
            try {
                console.warn('[kaogong] 图谱引擎初始化失败（已降级为统计视图）:', e);
            }
            catch { }
            eng = graphEngineStub();
        }
        engineRef.current = eng;
        setCanvasOk(!!(eng && eng.ok));
        return () => {
            aliveRef.current = false;
            try {
                if (eng && eng.destroy)
                    eng.destroy();
            }
            catch { }
            engineRef.current = null;
        };
    }, [raw, activeNodes, activeEdges]);
    // 布局模式同步
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        try {
            e.setLayout(layout);
        }
        catch { }
    }, [layout]);
    // 过滤/标签/选中同步
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        try {
            e.setView({ hiddenTypes, hiddenEdges, showOrphans, showLabels, selected });
        }
        catch { }
    }, [hiddenTypes, hiddenEdges, showOrphans, showLabels, selected]);
    // W2b：着色模型 / 半径微调同步（引擎按字段级合并语义消费，不踩其他字段）
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        try {
            e.setView({ colorModel: paint, radiusBoost });
        }
        catch { }
    }, [paint, radiusBoost]);
    // cycle-22 P1：掌握率表同步（tooltip 第三行；与「掌握度」着色模式同口径同数据源）
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        const mm = (stats && stats.mastery) || null;
        try {
            e.setView({ masteryMap: mm });
        }
        catch { }
    }, [statsData]);
    // cycle-15：流动粒子开关同步（字段级合并语义；关闭即恢复省电停帧）
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        try {
            e.setView({ flowParticles: flowOn });
        }
        catch { }
    }, [flowOn]);
    // 路径高亮同步
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        try {
            e.setPath(pathState.path || null);
        }
        catch { }
    }, [pathState.path]);
    // 聚焦（1 跳邻域子图）同步
    React.useEffect(() => {
        const e = engineRef.current;
        if (!e || !e.ok)
            return;
        try {
            e.setFocus(focusId || null);
        }
        catch { }
    }, [focusId]);
    // 窄屏检测（<520px：详情抽屉改底部面板，容器高度降到 320）
    React.useEffect(() => {
        const wrap = wrapRef.current;
        if (!wrap)
            return;
        let ro = null;
        const measure = () => {
            try {
                const w = wrap.getBoundingClientRect ? wrap.getBoundingClientRect().width : (wrap.clientWidth || 0);
                if (w > 0)
                    setNarrow(w < 520);
            }
            catch { }
        };
        try {
            if (typeof ResizeObserver !== 'undefined') {
                ro = new ResizeObserver(measure);
                ro.observe(wrap);
            }
            else if (typeof window !== 'undefined' && window.addEventListener)
                window.addEventListener('resize', measure);
            measure();
        }
        catch { }
        return () => {
            try {
                if (ro && ro.disconnect)
                    ro.disconnect();
            }
            catch { }
            try {
                if (typeof window !== 'undefined' && window.removeEventListener)
                    window.removeEventListener('resize', measure);
            }
            catch { }
        };
    }, []);
    /* ── 交互处理器（普通函数，非组件，无 hook） ── */
    function toggleType(type) {
        setHiddenTypes((prev) => { const next = new Set(prev); if (next.has(type))
            next.delete(type);
        else
            next.add(type); return next; });
    }
    function toggleEdge(rel) {
        setHiddenEdges((prev) => { const next = new Set(prev); if (next.has(rel))
            next.delete(rel);
        else
            next.add(rel); return next; });
    }
    function pickSearchResult(id, keepQuery) {
        // cycle-19 R-GRAPH-1：keepQuery=true 时保留搜索词——「回车循环」体验：
        // 连按 Enter 逐个命中循环定位（searchHit 推进），Esc 或点结果项才收起面板。
        if (!keepQuery) {
            setSearchQ('');
            setSearchHit(0);
        }
        locate(id);
    }
    function onSearchKey(ev) {
        // cycle-60 R13：决策外提到 graphSearchKeyPlan（纯函数），此处只执行副作用。
        const plan = graphSearchKeyPlan(ev && ev.key, searchHit, searchMatches.length);
        if (plan.kind === 'none')
            return;
        if (ev && ev.preventDefault)
            ev.preventDefault();
        if (plan.kind === 'locate') {
            setSearchHit(plan.nextIdx);
            pickSearchResult(searchMatches[plan.nextIdx].id, true);
        }
        else if (plan.kind === 'down' || plan.kind === 'up') {
            setSearchHit(plan.nextIdx);
        }
        else if (plan.kind === 'clear') {
            setSearchQ('');
            setSearchHit(0);
        }
    }
    /* ── W2b：导出 PNG（主 canvas 原生分辨率 + 已含白底 → 直接 toBlob；
          失败静默降级：不抛错、不 role=alert） ── */
    function exportPNG() {
        try {
            const cv = canvasRef.current;
            if (!cv || typeof cv.toBlob !== 'function')
                return;
            cv.toBlob((blob) => {
                try {
                    if (!blob || typeof document === 'undefined')
                        return;
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'kaogong-graph-' + metrics.V + 'x' + metrics.E + '.png';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => { try {
                        URL.revokeObjectURL(url);
                    }
                    catch { } }, 3000);
                }
                catch { }
            }, 'image/png');
        }
        catch { }
    }
    /* ── W2b：键盘快捷键（容器 tabIndex=0；目标不是输入控件时才生效）──
       +/= 放大 · − 缩小 · 0/f 适配画布 · l 切换布局 · Esc 清除选中/退出聚焦。
       key→命令判定已外提为 graph-transition.ts 的纯表 graphKeyCommand；本函数只执行命令。 */
    function onCanvasKey(ev) {
        try {
            const t = ev && ev.target;
            const tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable))
                return;
            const cmd = graphKeyCommand(ev && ev.key);
            if (!cmd)
                return;
            const e = engineRef.current;
            if (cmd === 'zoom-in') {
                if (e && e.ok) {
                    e.zoomBy(1.25);
                    if (ev.preventDefault)
                        ev.preventDefault();
                }
            }
            else if (cmd === 'zoom-out') {
                if (e && e.ok) {
                    e.zoomBy(1 / 1.25);
                    if (ev.preventDefault)
                        ev.preventDefault();
                }
            }
            else if (cmd === 'fit') {
                if (e && e.ok) {
                    e.fit();
                    if (ev.preventDefault)
                        ev.preventDefault();
                }
            }
            else if (cmd === 'toggle-layout') {
                // cycle-15：l 键在 力导向→分层→环形 三态间轮换（与工具条按钮同一序列）
                setLayout((v) => kgNextLayout(v));
                if (ev.preventDefault)
                    ev.preventDefault();
            }
            else if (cmd === 'clear') {
                setSelected(null);
                setFocusId(null);
            }
        }
        catch { }
    }
    /* ── W2b：着色模式图例（随模式联动；连续=渐变条+min/max，离散=色块+社区计数）── */
    function renderColorLegend() {
        const lg = paint && paint.legend;
        if (!lg)
            return null;
        const fmt = graphLegendFmt;
        if (lg.kind === 'seq') {
            const modeLabel = graphColorModeLabel(GRAPH_COLOR_MODES, colorMode);
            return h('div', { key: 'g-legend-seq', style: { marginTop: 8, fontSize: 10, color: 'var(--text-muted)' } }, h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } }, h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, fmt(lg.min)), h('i', { style: { flex: 1, height: 8, borderRadius: 4, display: 'inline-block', border: '1px solid rgba(148,163,184,.25)', background: 'linear-gradient(90deg,' + GRAPH_SEQ_STOPS.join(',') + ')' } }), h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, fmt(lg.max))), h('div', { style: { marginTop: 3, color: 'var(--text-faint)' } }, modeLabel + ' 低 → 高（min-max 归一化着色' + (radiusBoost ? '，半径 +10%~30%' : '') + '）'));
        }
        if (lg.kind === 'community') {
            return h('div', { key: 'g-legend-com', style: { marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4, fontSize: 10 } }, lg.items.map((it) => h('span', {
                key: it.idx,
                title: '社区 ' + (it.idx + 1) + '：' + it.count + ' 个节点',
                style: { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 7px', borderRadius: 9, background: it.color + '1a', color: it.color, fontWeight: 700 },
            }, h('i', { style: { width: 7, height: 7, borderRadius: '50%', background: it.color, display: 'inline-block' } }), '社区' + (it.idx + 1) + ' · ' + it.count)), lg.rest > 0 ? h('span', { style: { color: 'var(--text-faint)', alignSelf: 'center' } }, '其余 ' + lg.rest + ' 个社区（色板循环）') : null);
        }
        // cycle-21 W2 学习画像图例：模块掌握率 chips（红=弱区→绿=强区，与 graphSeqColor 反向语义一致）
        if (lg.kind === 'mastery') {
            return h('div', { key: 'g-legend-mastery', style: { marginTop: 8, fontSize: 10, color: 'var(--text-muted)' } }, h('div', { style: { marginBottom: 4 } }, '学习画像 · 我的模块掌握率（' + (lg.covered || 0) + ' 个模块有数据）· 红色=弱区'), h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 4 } }, (lg.items || []).slice().sort((a, b) => a.rate - b.rate).map((it) => h('span', {
                key: it.name,
                title: it.name + ' 正确率 ' + it.rate + '%',
                style: { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '1px 7px', borderRadius: 9, background: graphSeqColor(1 - it.rate / 100) + '1a', color: graphSeqColor(1 - it.rate / 100), fontWeight: 700 },
            }, h('i', { style: { width: 7, height: 7, borderRadius: '50%', background: graphSeqColor(1 - it.rate / 100), display: 'inline-block' } }), it.name + ' ' + it.rate + '%'))));
        }
        return null;
    }
    // cycle-60 R13：四个只读查询原语外提到 graph-lookup.ts（复杂度 208→预算内）；
    // 闭包值按同义形参传入，读取语义逐字等价（cycle-13 固定拆法）。
    function degreeOf(id) { return graphDegreeOf(id, raw, local); }
    function prOf(id) { return graphPrOf(id, raw, local); }
    function communityOf(id) { return graphCommunityOf(id, raw, local); }
    function neighborRows(id) { return graphNeighborRows(id, edges, nodeIndex, edgeMeta); }
    // 考点掌握（既有 T-020 卡片，移到图谱下方；逻辑保持不变）
    const mastery = (stats && stats.mastery) || {};
    // cycle-29（沙箱视觉验证实证）：stats.mastery 真实形状是 { rate, confidence, mastery, answered }
    // ——没有 correct 字段（rate 由服务端按 check 记录预计算），旧 v.correct||0 恒 0 →
    // 显示「0/54 · NaN%」（0/0 未定义率）+ Bar pct=NaN。双形状兼容：correct 缺失时用
    // rate 派生 correct = round(rate×answered/100)；rate 也缺失才走旧本地口径。
    const mRows = entries(mastery)
        .map(([m, v]) => {
        const answered = v.answered || 0;
        const rate = (typeof v.rate === 'number') ? v.rate : (answered ? Math.round(((v.correct || 0) / answered) * 100) : 0);
        const correct = (typeof v.correct === 'number') ? v.correct : Math.round((rate * answered) / 100);
        return { m, answered, correct, rate };
    })
        .filter((r) => r.answered > 0)
        .sort((a, b) => a.rate - b.rate);
    const hasNodes = nodes.length > 0;
    // W2b：加载态（父层 data 未到达）/ 成因提示 / 全类型被过滤 / 连续着色模式判定
    const loading = graphLoading || !graphData;
    const banksNotReady = !!(raw.banks && raw.banks.ready === false);
    const allTypesHidden = hasNodes && typeChips.length > 0 && typeChips.every((c) => hiddenTypes.has(c.type));
    const isContinuous = colorMode === 'pagerank' || colorMode === 'betweenness' || colorMode === 'degree';
    const histMax = hist.reduce((mx, b) => Math.max(mx, b.count || 0), 0) || 1;
    // 画布高度响应式：窄屏 320 / 常规 520 / 宽屏（≥1100px）600
    // 桌面端全屏面板可用高度充裕，460 会让 141 节点图过度拥挤。
    const wide = typeof window !== 'undefined' && window.innerWidth >= 1100;
    const graphH = narrow ? 320 : (wide ? 600 : 520);
    const selectedNode = selected ? nodeIndex[selected] : null;
    const gbtn = (label, on, fn) => h('button', { key: label, style: Object.assign({}, G_BTN, on ? G_BTN_ON : {}), onClick: fn }, label);
    const shortId = (id) => {
        const s = String(id == null ? '' : id);
        return s.length > 22 ? '…' + s.slice(-21) : s;
    };
    /** 详情抽屉（宽屏右栏 / 窄屏底部面板同一份内容） */
    function renderDrawer() {
        const n = selectedNode;
        if (!n)
            return null;
        const m = nodeMeta[n.type] || GRAPH_NODE_META[n.type] || { label: String(n.type || '未知'), color: 'var(--text-faint)', icon: '•' };
        const deg = degreeOf(String(n.id));
        const rows = neighborRows(String(n.id));
        // cycle-22 P1（图谱直达业务）：节点 id 形如 `type:id`——view:/module:/method: 三类
        // 可映射到具体业务视图（view→setView(id)；module→practice?module=；method→专题方法论分区）。
        // 无 onGo（右栏引导页等父层未接线）或类型不可跳 → 按钮不渲染（不臆造入口）。
        const rawId = String(n.id || '');
        const sepAt = rawId.indexOf(':');
        const nType = sepAt > 0 ? rawId.slice(0, sepAt) : String(n.type || '');
        const nKey = sepAt > 0 ? rawId.slice(sepAt + 1) : rawId;
        const goItems = [];
        if (typeof (props && props.onGo) === 'function') {
            if (nType === 'view' && nKey)
                goItems.push({ label: '🖥 打开该视图', v: nKey, p: {} });
            else if (nType === 'module' && nKey)
                goItems.push({ label: '✏️ 去刷该模块', v: 'practice', p: { module: nKey } });
            // cycle-49 修复（B3 死链）：method 节点的 key 来自 CAPABILITIES.methodTopics
            // （行测/申论/职测… 见 manifest.ts:396），语义对应 /api/method?topic=<key>，
            // 而不是 huasheng13 的 section（overview/catalog/search/practice/trace）。
            // 旧实现把 topic 当 section 传给 huasheng13 → sec 落在不存在的分区 → 全部
            // display:none → 空白页（用户可见缺陷）。改跳 method 视图并带 initialTopic。
            else if (nType === 'method' && nKey)
                goItems.push({ label: '📖 读方法论', v: 'method', p: { topic: nKey } });
        }
        return h('div', {
            key: 'g-drawer',
            style: {
                width: narrow ? '100%' : 292, flexShrink: 0, boxSizing: 'border-box',
                background: 'var(--surface-card,#fff)', border: '1px solid rgba(148,163,184,.25)',
                borderRadius: 12, padding: 12, fontSize: 12,
                maxHeight: narrow ? 260 : graphH, overflowY: 'auto',
            },
        }, h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 } }, h('i', { style: { width: 10, height: 10, borderRadius: '50%', background: m.color, display: 'inline-block', flexShrink: 0 } }), h('span', { style: { fontWeight: 700, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, String(n.label == null ? n.id : n.label)), h('button', { style: Object.assign({}, G_BTN, { padding: '0 6px', fontSize: 14, lineHeight: 1.2 }), onClick: () => setSelected(null), 'aria-label': '关闭详情抽屉' }, '×')), h('div', { style: { fontFamily: 'monospace', fontSize: 10, color: 'var(--text-faint)', wordBreak: 'break-all', marginBottom: 8 } }, String(n.id)), h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } }, h('span', { style: Object.assign({}, G_TAG, { background: m.color + '1a', color: m.color }) }, (m.icon || '•') + ' ' + (m.label || n.type)), h('span', { style: G_TAG }, '入 ' + deg.in + ' · 出 ' + deg.out), h('span', { style: G_TAG }, 'PageRank ' + prOf(String(n.id))), h('span', { style: G_TAG }, '社区 ' + communityOf(String(n.id)))), h('div', { style: { fontWeight: 700, fontSize: 11.5, margin: '4px 0 4px' } }, '邻接关系（' + rows.length + (rows.length >= 16 ? '+' : '') + '）'), rows.length
            ? rows.map(r => h('div', {
                key: r.key,
                style: { display: 'flex', gap: 6, padding: '3px 0', borderBottom: '1px solid rgba(148,163,184,.12)', cursor: 'pointer', alignItems: 'baseline' },
                onClick: () => locate(r.other),
                title: r.other,
            }, h('span', { style: { color: 'var(--text-faint)', fontSize: 10, width: 30, flexShrink: 0 } }, r.dir), h('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, r.label), h('span', { style: { fontSize: 10, color: 'var(--text-faint)', flexShrink: 0 } }, r.relLabel)))
            : h('div', { style: { fontSize: 11, color: 'var(--text-faint)' } }, '无邻接边（可能是孤儿节点）'), h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 } }, 
        // cycle-22 P1：直达业务按钮（图谱节点 → 业务视图的连通性闭环）
        goItems.length ? goItems.map(it => h('button', {
            key: it.label,
            style: Object.assign({}, G_BTN, { background: 'rgba(99,102,241,.1)', borderColor: 'rgba(99,102,241,.4)', color: '#4f46e5', fontWeight: 700 }),
            onClick: () => { try {
                props.onGo(it.v, it.p);
            }
            catch { } },
        }, it.label)) : null, h('button', { style: G_BTN, onClick: () => setPathState({ from: String(n.id), to: pathState.to || null, path: null, loading: false, error: null }) }, '设为起点'), h('button', {
            style: G_BTN,
            onClick: () => {
                if (pathState.from && pathState.from !== String(n.id))
                    requestPath(pathState.from, String(n.id));
                else
                    setPathState((s) => Object.assign({}, s, { to: String(n.id), path: null, error: null }));
            },
        }, pathState.from ? '设为终点并分析' : '设为终点'), h('button', { style: G_BTN, onClick: () => locate(String(n.id)) }, '居中'), h('button', { style: G_BTN, onClick: () => setFocusId(focusId ? null : String(n.id)) }, focusId ? '退出聚焦' : '聚焦 1 跳'), 
        // cycle-29 P1：子图按需加载（neighborhood k跳邻域 / impact 影响面——服务端已声明端点的 UI 消费闭环）
        h('button', {
            style: Object.assign({}, G_BTN, { background: 'rgba(16,185,129,.1)', borderColor: 'rgba(16,185,129,.4)', color: '#059669', fontWeight: 700 }),
            disabled: subLoading,
            title: '只渲染该节点 k 跳邻域子图（按需加载，大图提速）',
            onClick: () => { try {
                loadSubgraph('neighborhood', n.id, 1);
            }
            catch { } },
        }, subLoading ? '⏳ 子图加载中' : '🕸 1跳邻域'), h('button', {
            style: Object.assign({}, G_BTN, { background: 'rgba(16,185,129,.1)', borderColor: 'rgba(16,185,129,.4)', color: '#059669', fontWeight: 700 }),
            disabled: subLoading,
            title: '只渲染该节点 2 跳邻域子图',
            onClick: () => { try {
                loadSubgraph('neighborhood', n.id, 2);
            }
            catch { } },
        }, '🕸 2跳邻域'), h('button', {
            style: Object.assign({}, G_BTN, { background: 'rgba(245,158,11,.1)', borderColor: 'rgba(245,158,11,.4)', color: '#b45309', fontWeight: 700 }),
            disabled: subLoading,
            title: '反向可达：谁会因该节点变化受影响（影响面量化）',
            onClick: () => { try {
                loadSubgraph('impact', n.id, null);
            }
            catch { } },
        }, '⚡ 影响面')), h('div', { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 8, lineHeight: 1.6 } }, '提示：Shift+点击另一节点可直接做路径分析'));
    }
    return h('div', {}, 
    // ⓪ 骨架动画 keyframes（零依赖；加载中给脉冲条，绝不 role="alert"）
    h('style', { key: 'g-style' }, '@keyframes kgGraphSk{0%,100%{opacity:.4}50%{opacity:1}}' +
        '@keyframes kgGraphGlow{0%,100%{box-shadow:0 0 0 0 rgba(99,102,241,.18)}50%{box-shadow:0 0 14px 2px rgba(99,102,241,.28)}}'), loading ? h('div', { key: 'g-sk', style: { marginBottom: 8 } }, [92, 74, 84].map((w, i) => h('div', {
        key: 'sk' + i,
        style: {
            height: 10, width: w + '%', borderRadius: 6, marginBottom: 6,
            background: 'linear-gradient(90deg,rgba(148,163,184,.28),rgba(148,163,184,.16))',
            animation: 'kgGraphSk 1.2s ease-in-out ' + (i * 0.15) + 's infinite',
        },
    }))) : null, 
    // ① 工具条（玻璃拟态：半透明底 + backdrop blur + 圆角细边；深浅色随 CSS 变量自适应）
    h('div', {
        style: {
            display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8,
            padding: '6px 10px', borderRadius: 12,
            // 玻璃拟态：先给不透明度兜底色（旧 WebView 不识别 color-mix 时仍可读），
            // 支持时由 backgroundColor 覆盖为「表面色 72% 透明」实现深浅色自适应
            background: 'rgba(255,255,255,.72)',
            backgroundColor: 'color-mix(in srgb, var(--surface-card,#fff) 72%, transparent)',
            backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
            border: '1px solid rgba(148,163,184,.28)', boxShadow: '0 2px 10px rgba(15,23,42,.06)',
        },
    }, h('span', { style: { fontSize: 12.5, fontWeight: 800, marginRight: 2 } }, '🕸️ 交互图谱'), gbtn('重置视图', false, () => { setFocusId(null); try {
        if (engineRef.current && engineRef.current.ok)
            engineRef.current.reset();
    }
    catch { } }), gbtn('适配画布', false, () => { try {
        if (engineRef.current && engineRef.current.ok)
            engineRef.current.fit();
    }
    catch { } }), gbtn(KG_LAYOUT_LABEL[layout] || '布局：力导向', true, () => setLayout((v) => kgNextLayout(v))), gbtn(flowOn ? '流动粒子：开' : '流动粒子：关', !!flowOn, () => setFlowOn((v) => !v)), gbtn(showLabels ? '标签：开' : '标签：关', !!showLabels, () => setShowLabels((v) => !v)), gbtn(focusId ? '退出聚焦' : '聚焦选中', !!focusId, () => { if (selected)
        setFocusId(focusId ? null : selected); }), 
    // W2b：着色模式胶囊组（type 默认 / community / pagerank / betweenness / degree）
    h('span', {
        title: '着色模式：连续指标走五停渐变，社区走 12 色定性循环',
        style: { display: 'inline-flex', gap: 2, alignItems: 'center', background: 'rgba(148,163,184,.14)', borderRadius: 10, padding: 2 },
    }, GRAPH_COLOR_MODES.map((m) => h('button', {
        key: m.id,
        onClick: () => setColorMode(m.id),
        title: m.tip,
        style: Object.assign({}, G_BTN, { border: 'none', padding: '3px 8px', borderRadius: 8 }, colorMode === m.id ? G_BTN_ON : {}),
    }, m.label))), 
    // W2b：连续模式下的半径微调开关（+10%~30%，纯视觉）
    isContinuous
        ? gbtn('半径：随指标', !!radiusBoost, () => setRadiusBoost((v) => !v))
        : null, 
    // W2b：导出 PNG（主 canvas 原生分辨率；失败静默）
    gbtn('⬇ 导出 PNG', false, exportPNG), h('span', { style: { marginLeft: 'auto', fontSize: 10.5, color: 'var(--text-faint)' } }, '滚轮缩放 · 拖空白平移 · 拖节点钉住 · 双击聚焦 · Shift+点击路径 · 快捷键 +/−/0/f/l/Esc')), 
    // cycle-29 P1：子图模式面包屑（engine 装配的是 activeNodes/activeEdges；此处仅状态提示与返回全图）
    subData ? h('div', {
        key: 'g-sub-crumb',
        style: {
            display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8,
            padding: '6px 10px', borderRadius: 10, fontSize: 11.5,
            background: 'rgba(16,185,129,.08)', border: '1px solid rgba(16,185,129,.35)',
        },
    }, h('span', { style: { fontWeight: 800, color: '#059669' } }, '🧩 子图模式'), h('span', { style: { color: 'var(--text-secondary)' } }, subData.label + ' · ' + subData.nodes.length + ' 节点 / ' + subData.edges.length + ' 边' +
        (subData.kind === 'impact' ? '（反向可达 · 含自身）' : '')), h('span', { style: { fontSize: 10, color: 'var(--text-faint)' } }, '统计面板/图例仍按全图口径；分析完成后回到全图继续探索'), h('button', {
        style: Object.assign({}, G_BTN, { marginLeft: 'auto', background: 'rgba(16,185,129,.12)', borderColor: 'rgba(16,185,129,.5)', color: '#059669', fontWeight: 700 }),
        onClick: () => { setSubData(null); setSubErr(null); },
    }, '← 返回全图'))
        : null, subErr ? h('div', { key: 'g-sub-err', style: { marginBottom: 8, fontSize: 10.5, color: '#b45309' } }, '⚠ 子图加载失败（已静默降级，可返回全图继续）：' + subErr) : null, 
    // ② 搜索
    h('div', { style: { position: 'relative', marginBottom: 8, maxWidth: 420 } }, h('input', {
        ref: searchRef,
        value: searchQ,
        placeholder: '🔍 搜索节点标签（回车定位并选中）',
        onChange: (ev) => { setSearchQ(ev.target.value); setSearchHit(0); },
        onKeyDown: onSearchKey,
        style: { width: '100%', boxSizing: 'border-box', border: '1px solid rgba(148,163,184,.35)', borderRadius: 10, padding: '6px 10px', fontSize: 12, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'inherit', outline: 'none' },
    }), searchQ && searchMatches.length
        ? h('div', {
            style: { position: 'absolute', zIndex: 8, top: '100%', left: 0, right: 0, marginTop: 4, background: 'var(--surface-card,#fff)', border: '1px solid rgba(148,163,184,.35)', borderRadius: 10, boxShadow: '0 10px 26px rgba(15,23,42,.14)', maxHeight: 236, overflowY: 'auto' },
        }, searchMatches.map((mm, i) => h('div', {
            key: mm.id,
            style: { padding: '6px 10px', fontSize: 11.5, cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'baseline', background: i === searchHit ? 'rgba(99,102,241,.1)' : 'transparent' },
            onClick: () => pickSearchResult(mm.id),
        }, h('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, mm.label), h('span', { style: { fontFamily: 'monospace', fontSize: 9.5, color: 'var(--text-faint)' } }, shortId(mm.id)))), 
        // R-GRAPH-1 循环提示行：回车循环命中数（≥2 时才显示，避免噪音）
        searchMatches.length > 1
            ? h('div', { style: { padding: '4px 10px', fontSize: 9.5, color: 'var(--text-faint)', borderTop: '1px dashed rgba(148,163,184,.2)' } }, '回车循环定位 ' + (searchHit + 1) + '/' + searchMatches.length + ' · Esc 收起')
            : null)
        : searchQ ? h('div', { style: { fontSize: 11, color: 'var(--text-faint)', marginTop: 4 } }, '无匹配节点') : null), 
    // ③ W2b 图例卡（可折叠）：节点类型（色点+图标+label+计数+点击显隐）+
    //    边类型过滤（色点+label+计数+点击显隐）+ 孤儿开关 + 着色模式图例联动
    h('div', {
        style: {
            marginBottom: 8, borderRadius: 12, padding: legendOpen ? '8px 10px' : '6px 10px',
            background: 'rgba(255,255,255,.72)',
            backgroundColor: 'color-mix(in srgb, var(--surface-card,#fff) 72%, transparent)',
            backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
            border: '1px solid rgba(148,163,184,.28)', boxShadow: '0 2px 10px rgba(15,23,42,.06)',
        },
    }, h('div', {
        style: { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' },
        onClick: () => setLegendOpen((v) => !v),
        title: '点击折叠/展开图例与过滤',
    }, h('span', { style: { fontSize: 11.5, fontWeight: 800 } }, '🎨 图例与过滤'), h('span', { style: { fontSize: 10, color: 'var(--text-faint)' } }, typeChips.length + ' 类节点 · ' + edgeChips.length + ' 类边' + (allTypesHidden ? ' · ⚠ 全部节点类型已被过滤' : '')), h('button', {
        'aria-label': '折叠或展开图例',
        style: Object.assign({}, G_BTN, { marginLeft: 'auto', padding: '1px 8px' }),
        onClick: (ev) => { try {
            ev.stopPropagation();
        }
        catch { } ; setLegendOpen((v) => !v); },
    }, legendOpen ? '▾ 收起' : '▸ 展开')), legendOpen ? h('div', { style: { marginTop: 7 } }, 
    // 节点类型行（保留 button 形态：点击显隐 = 过滤；计数与色点增强）
    // cycle-44b：chips 走 ui-kit 基建 KgChips（icon=色点 ReactNode；显隐态由调用方 style 声明）
    h('div', { style: { fontSize: 10, color: 'var(--text-faint)', marginBottom: 4 } }, '节点类型（点击显隐）'), h(KgChips, {
        gap: 4,
        items: typeChips.map((c) => {
            const hid = hiddenTypes.has(c.type);
            return {
                key: c.type,
                text: (c.meta.icon || '•') + ' ' + (c.meta.label || c.type) + ' ' + (typeCounts[c.type] || 0),
                icon: h('i', { style: { width: 8, height: 8, borderRadius: '50%', background: c.meta.color, display: 'inline-block', flexShrink: 0 } }),
                title: '点击显示/隐藏「' + (c.meta.label || c.type) + '」节点（' + (typeCounts[c.type] || 0) + ' 个）',
                style: {
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    borderColor: c.meta.color + '66',
                    background: hid ? 'transparent' : c.meta.color + '1f',
                    color: hid ? 'var(--text-faint)' : c.meta.color,
                    opacity: hid ? 0.55 : 1,
                    textDecoration: hid ? 'line-through' : 'none',
                },
            };
        }),
        onPick: (k) => toggleType(k),
    }), h(KgChips, {
        gap: 4,
        items: [{ key: '__orphans__', text: '孤儿：' + (showOrphans ? '显示' : '隐藏'),
                title: '孤儿 = 度数为 0 的节点', style: { opacity: showOrphans ? 1 : 0.55 } }],
        onPick: () => setShowOrphans((v) => !v),
    }), 
    // 边类型过滤行（engine setView 的 hiddenEdges 消费端）
    h('div', { style: { fontSize: 10, color: 'var(--text-faint)', margin: '8px 0 4px' } }, '边类型（点击显隐）'), h(KgChips, {
        gap: 4,
        items: edgeChips.map((ec) => {
            const hid = hiddenEdges.has(ec.rel);
            return {
                key: ec.rel,
                text: (ec.meta.label || ec.rel) + ' ' + (edgeCounts[ec.rel] || 0),
                icon: h('i', { style: { width: 12, height: 2, background: ec.meta.color, display: 'inline-block', borderRadius: 2, flexShrink: 0 } }),
                title: '点击显示/隐藏「' + (ec.meta.label || ec.rel) + '」边（' + (edgeCounts[ec.rel] || 0) + ' 条）',
                style: {
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    borderColor: (ec.meta.color || 'var(--text-faint)') + '55',
                    opacity: hid ? 0.45 : 1,
                    textDecoration: hid ? 'line-through' : 'none',
                },
            };
        }),
        onPick: (k) => toggleEdge(k),
    }), 
    // 着色模式图例（连续模式=渐变条+min/max；社区模式=色块+计数）
    renderColorLegend())
        : null), 
    // ⑤ 画布 + 小地图 + 详情抽屉（画布容器 tabIndex=0 承接键盘快捷键）
    h('div', { style: { display: 'flex', gap: 10, flexDirection: 'row', alignItems: 'stretch' } }, h('div', {
        ref: wrapRef,
        tabIndex: 0,
        onKeyDown: onCanvasKey,
        'aria-label': '知识图谱（获得焦点后可用键盘：+ 放大、− 缩小、0 适配、l 切布局、Esc 清除）',
        style: { position: 'relative', flex: '1 1 420px', minWidth: 0, height: graphH, borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(148,163,184,.25)', background: '#f8fafc' },
    }, h('canvas', {
        ref: canvasRef,
        role: 'img',
        'aria-label': '知识图谱交互画布：' + activeNodes.length + ' 个节点、' + activeEdges.length + ' 条边' + (subData ? '（子图模式）' : ''),
        style: { display: 'block', width: '100%', height: '100%', touchAction: 'none', cursor: hasNodes ? 'grab' : 'default' },
    }), 
    // W2b 小地图覆盖层（右下角 150×100；点击/拖拽平移视口，绘制由引擎驱动）
    hasNodes && canvasOk
        ? h('div', {
            title: '小地图：点击/拖拽平移视口',
            style: {
                position: 'absolute', right: 10, bottom: 10, width: 150, height: 100, zIndex: 6,
                borderRadius: 10, overflow: 'hidden',
                border: '1px solid rgba(148,163,184,.4)',
                background: 'rgba(255,255,255,.66)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
                boxShadow: '0 6px 18px rgba(15,23,42,.14)', cursor: 'crosshair',
            },
        }, h('canvas', { ref: miniRef, style: { width: '100%', height: '100%', display: 'block', touchAction: 'none' } }))
        : null, !hasNodes
        ? h('div', { style: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 12.5, textAlign: 'center', padding: 16, pointerEvents: 'none' } }, h('div', { style: { fontSize: 26 } }, loading ? '⏳' : '🕸️'), h('div', { style: { fontWeight: 700 } }, loading ? '图谱数据加载中…' : '图谱数据为空'), h('div', { style: { fontSize: 11, color: 'var(--text-faint)', lineHeight: 1.7 } }, loading
            ? '正在从 /api/graph 拉取图谱快照（骨架条仅过渡展示）'
            : banksNotReady
                ? '成因提示：仓库未就绪（banks.ready=false），数据层就绪后自动恢复'
                : '成因提示：/api/graph 未返回 nodes（数据层降级，非渲染错误，其他视图不受影响）'))
        : allTypesHidden
            ? h('div', { style: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 5 } }, h('div', { style: { fontSize: 11.5, color: 'var(--text-muted)', background: 'rgba(248,250,252,.9)', border: '1px solid rgba(148,163,184,.35)', borderRadius: 10, padding: '8px 14px' } }, '当前所有节点类型都被过滤 —— 点击图例中的节点类型可恢复显示'))
            : null, !canvasOk && hasNodes
        ? h('div', { style: { position: 'absolute', left: 10, top: 10, fontSize: 10.5, color: '#b45309', background: 'rgba(255,255,255,.92)', padding: '3px 8px', borderRadius: 8, zIndex: 6 } }, 'Canvas 2D 不可用 · 已降级为只读统计')
        : null), !narrow && selectedNode
        ? h('div', { style: { flex: '0 0 auto' } }, renderDrawer())
        : null), 
    // ⑥ 窄屏底部抽屉（<520px）
    narrow && selectedNode ? h('div', { style: { marginTop: 8 } }, renderDrawer()) : null, 
    // ⑦ 路径分析状态行（失败只给灰字，不 role=alert）
    pathState.path
        ? h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 11, color: '#b45309' } }, h('span', null, '🛤 路径 ' + shortId(pathState.from) + ' → ' + shortId(pathState.to) + ' · ' + Math.max(0, pathState.path.length - 1) + ' 跳：' + pathState.path.map((x) => shortId(x)).join(' → ')), h('button', { style: G_BTN, onClick: () => setPathState({ from: null, to: null, path: null, loading: false, error: null }) }, '清除路径'))
        : pathState.loading
            ? h('div', { style: { marginTop: 8, fontSize: 11, color: 'var(--text-muted)' } }, '路径分析中…')
            : pathState.error
                ? h('div', { style: { marginTop: 8, fontSize: 10.5, color: 'var(--text-faint)' } }, '⚠ ' + pathState.error)
                : pathState.from
                    ? h('div', { style: { marginTop: 8, fontSize: 10.5, color: 'var(--text-faint)' } }, '路径起点：' + shortId(pathState.from) + ' —— 按住 Shift 点击终点节点，或到详情抽屉点「设为终点并分析」')
                    : null, 
    // ⑧ 指标条（现代卡片风格统一由 Stat 承担；直方图卡片紧随其后）
    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(104px,1fr))', gap: 8, marginTop: 12, marginBottom: 12 } }, h(Stat, { v: metrics.V, l: '节点 |V|', color: '#6366f1' }), h(Stat, { v: metrics.E, l: '边 |E|', color: '#8b5cf6' }), h(Stat, { v: metrics.density, l: '密度 ρ' }), h(Stat, { v: metrics.components, l: '连通分量' }), h(Stat, { v: metrics.orphans, l: '孤儿', color: metrics.orphans ? '#ef4444' : '#10b981' }), h(Stat, { v: metrics.health == null ? '—' : metrics.health, l: '健康度', color: metrics.health == null ? 'var(--text-muted)' : (metrics.health >= 80 ? '#10b981' : '#f59e0b') }), h(Stat, { v: metrics.communities, l: '社区数', color: '#8b5cf6' }), h(Stat, { v: metrics.clustering, l: '平均集聚系数' })), 
    // ⑧b W2b：度分布直方图（迷你条形图；bins 来自服务端 degreeStats 或本地确定性兜底）
    hist.length
        ? h(Card, { title: '📊 度分布（节点度数 → 数量）' }, h('div', { style: { display: 'flex', alignItems: 'flex-end', gap: 2, height: 64, padding: '0 2px' } }, hist.map((b, i) => h('div', {
            key: i,
            title: '度 ' + b.deg + '：' + b.count + ' 个节点',
            style: {
                flex: 1, minWidth: 3, height: Math.max(4, Math.round((b.count / histMax) * 100)) + '%',
                borderRadius: 2, background: 'linear-gradient(180deg,#6366f1,#8b5cf6)', opacity: 0.9,
            },
        }))), h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'var(--text-faint)', marginTop: 4 } }, h('span', null, '度 ' + hist[0].deg), h('span', null, '峰值 ' + histMax + ' 个'), h('span', null, '度 ' + hist[hist.length - 1].deg + (hist.length >= 26 ? '+' : ''))))
        : null, 
    // ⑨ 保留：PageRank 中心节点（服务端 rank 缺失时用本地幂迭代兜底）
    h(Card, { title: '⭐ 中心节点 top8（PageRank 幂迭代 d=0.85）' }, (() => {
        const rk = Array.isArray(raw.rank) && raw.rank.length
            ? raw.rank.slice(0, 8)
            : entries(local.pagerank).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, v]) => ({ id, pr: v }));
        const maxPr = rk.reduce((mx, r) => Math.max(mx, Number(r.pr) || 0), 0) || 1;
        return rk.length
            ? rk.map((r) => h('div', { key: r.id, style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, fontSize: 12 } }, h('span', { title: String(r.id), style: { width: 210, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: 10.5, cursor: 'pointer' }, onClick: () => locate(String(r.id)) }, String(r.id)), h('div', { style: { flex: 1 } }, h(Bar, { pct: Math.min(100, (Number(r.pr) || 0) / maxPr * 100) })), h('span', { style: { width: 62, textAlign: 'right', color: 'var(--text-muted)' } }, Number(r.pr || 0).toFixed(4))))
            : h('div', { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, '暂无中心性数据');
    })()), 
    // ⑩ 既有「我的考点掌握」卡片（数据来自自治 statsData.mastery，逻辑保持原样）
    h(Card, { title: '🔥 我的考点掌握（弱 → 强）' }, mRows.length === 0
        ? h('div', { style: { fontSize: 12, color: 'var(--text-muted)' } }, '暂无作答数据 —— 去「刷题」或「模考」后再看')
        : mRows.map((r) => h('div', { key: r.m, style: { marginBottom: 9 } }, h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 } }, h('span', null, r.m), h('span', { style: { color: 'var(--text-muted)' } }, r.correct + '/' + r.answered + ' · ' + r.rate + '%')), h(Bar, { pct: r.rate, color: r.rate >= 75 ? 'linear-gradient(135deg,#10b981,#34d399)' : r.rate >= 50 ? undefined : 'linear-gradient(135deg,#ef4444,#f87171)' })))));
}
    __kgM('client/views/graph-view', { NativeGraphView })

    /* ════════════ 模块 client/views/obs-view（拓扑序依赖在前） ════════════ */
/**
 * obs-view.ts — NativeObsView 白盒管理/可观测面板
 * （cycle-13 T-025 从 client.ts 拆出；W2c 升级：能力流三列图 · 量化卡 · 三态灯对账 · 生命周期泳道）
 *
 * 设计原则（继承 + W2c 追加）：
 *  ① 所有接口字段都视为「可选」——端点未就绪/字段缺失一律卡片级降级（显示「暂无数据」），
 *     绝不抛错、绝不渲染 alert 角色降级条（render 测试断言任何视图不得出现该角色）；
 *  ② 三态判定口径 = 相对挂载点的逻辑路径（v1.8 假阳性事故教训：凡「声明 vs 运行态」对账，
 *     两侧口径必须同源——遥测记 /api/graph 而非 /kaogong/api/graph，否则对账 100% 失配）；
 *  ③ SVG 全部手绘（h('svg',…)），零运行时依赖；确定性排序（同输入同输出，无 Math.random）；
 *  ④ 事件一律 onClick 驼峰（R6 事故）；hook 全部在组件顶部、数量恒定（R9 事故）；
 *  ⑤ 本模块顶层声明一律 Obs/OBS 前缀——combo 合并后所有模块共享 factory 单作用域，
 *     顶层名与其他模块（graph 系 / study-view / papers-view）撞名会直接重复声明 SyntaxError。
 */
/* ═══════════════ W2c 共享样式：玻璃拟态（与图谱升级风格统一） ═══════════════
   沿用既有 CSS 变量（--surface-card 等）保持深浅色自适应；color-mix 把不透明
   卡面混出 76% 透明度，再叠 backdrop-filter 磨砂——宿主 webview 是 Chromium，
   color-mix/backdrop-filter 均可用（src/ui/app.css 的 .nav 已在用 color-mix）。 */
const OBS_GLASS = {
    position: 'relative',
    background: 'color-mix(in srgb, var(--surface-card,#fff) 76%, transparent)',
    backdropFilter: 'blur(10px) saturate(1.35)',
    WebkitBackdropFilter: 'blur(10px) saturate(1.35)',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    border: '1px solid rgba(148,163,184,.22)',
    boxShadow: '0 2px 12px rgba(15,23,42,.07)',
    overflow: 'hidden',
};
/** 渐变大数字（background-clip:text；Chromium 内渲染为渐变字，不支持时退化看下条） */
const obsGradNum = (from, to) => ({
    fontSize: 26, fontWeight: 800, lineHeight: 1.2,
    background: 'linear-gradient(135deg,' + from + ',' + to + ')',
    WebkitBackgroundClip: 'text', backgroundClip: 'text',
    color: 'transparent',
});
/** 三态灯语义（注册→生产→消费 的判定结论色板，流动图与对账表共用） */
const OBS_STATE_META = {
    ok: { dot: '#10b981', fg: '#059669', bg: 'rgba(16,185,129,.12)', border: '#10b981', label: '正常（已声明 ∧ 已消费）' },
    amber: { dot: '#f59e0b', fg: '#b45309', bg: 'rgba(245,158,11,.14)', border: '#f59e0b', label: '注册未消费（声明 ∧ ¬消费，= reconciliation.unconsumedEndpoints）' },
    red: { dot: '#ef4444', fg: '#dc2626', bg: 'rgba(239,68,68,.14)', border: '#ef4444', label: '未声明/漂移（消费 ∧ ¬声明，= reconciliation.missingProducers）' },
    gray: { dot: 'var(--text-faint)', fg: 'var(--text-muted)', bg: 'rgba(148,163,184,.14)', border: 'var(--text-faint)', label: '未生产（遥测请求数 = 0）' },
};
/** 生命周期阶段兜底顺序（life.stages 缺席时仍可画泳道；与 CAPABILITIES.lifecycle 一致） */
const OBS_STAGE_ORDER = ['load', 'apply', 'server-start', 'tools-register', 'runtime-publish', 'serve', 'cleanup'];
/** cycle-19 R-OBS-1：毫秒人读化（<1s 显示 ms，<60s 显示 s，否则显示 m 分秒）——量化徽章用 */
function obsCumMs(ms) {
    const v = Number(ms);
    if (!isFinite(v) || v < 0)
        return '';
    if (v < 1000)
        return Math.round(v) + 'ms';
    if (v < 60000)
        return (v / 1000).toFixed(1) + 's';
    const m = Math.floor(v / 60000), s = Math.round((v % 60000) / 1000);
    return m + 'm' + (s ? s + 's' : '');
}
/** 事件→阶段映射（客户端镜像 server 的 STAGE_EVENTS 反查表；无法映射归「其他」行）。
 *  注意 server 表里 server-listen 同时喂 server-start 与 runtime-publish 两阶段；
 *  泳道计数取**首个匹配阶段**，避免同一事件在两行被双计。 */
const OBS_EVENT_STAGE = {
    load: 'load', 'plugin-load': 'load',
    apply: 'apply', 'plugin-apply': 'apply',
    'server-listen': 'server-start', 'server-listen-probe': 'server-start', 'server-adopt': 'server-start',
    'tools-register': 'tools-register', 'tool-register': 'tools-register',
    'runtime-publish': 'runtime-publish',
    serve: 'serve',
    cleanup: 'cleanup', 'plugin-cleanup': 'cleanup',
};
const obsEventStage = (name) => OBS_EVENT_STAGE[String(name || '')] || '其他';
/** 本地时区日期桶：ISO ts → 'YYYY-MM-DD'（确定性：同输入同输出；无效 ts → null 丢弃） */
function obsLocalDate(ts) {
    try {
        const d = new Date(ts);
        if (!d || isNaN(d.getTime()))
            return null;
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    catch {
        return null;
    }
}
/** 流动图聚合键：/api/<域> 前缀（如 /api/graph/neighborhood → /api/graph）；非 /api 路径原样成组 */
function obsFlowGroupKey(p) {
    const s = String(p || '');
    const m = /^\/api\/[^/]+/.exec(s);
    return m ? m[0] : (s || '∅');
}
/** 胶囊显示文本：去掉 /api/ 前缀（列头已注明），如 /api/graph/neighborhood → graph/neighborhood */
function obsFlowLabel(p) {
    return String(p || '').replace(/^\/api\//, '') || '∅';
}
/** SVG 文本定长截断（SVG 无自动省略号；9px monospace ≈ 5.4px/字符） */
const obsClip = (s, n) => { const t = String(s || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
/** 玻璃拟态区块卡：左侧色条 + 标题行（可挂 extra 徽章/按钮）+ children */
function ObsGlassCard(props) {
    const accent = props.accent || '#6366f1';
    return h('div', { style: Object.assign({}, OBS_GLASS) }, h('i', { style: { position: 'absolute', left: 0, top: 14, bottom: 14, width: 3, borderRadius: 3, background: 'linear-gradient(180deg,' + accent + ' 10%,transparent 95%)' } }), props.title
        ? h('div', { style: { fontWeight: 800, fontSize: 13.5, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, props.title, props.extra || null)
        : null, props.children);
}
/* ═══════════════ W2c 量化卡片区（面板顶部四指标卡） ═══════════════
   SLO 达成率 = p95<200ms 端点数 / 有样本端点数；
   错误预算   = 1 − 总错误/总请求（剩余预算百分比，截断 0..100）；
   遥测样本   = 总请求数 + 采样端点数；
   能力健康度 = capabilities 无现成 health 字段（healthScore 只挂在 /api/graph），
                由对账四率派生：H=100×(.30×(1−孤儿率)+.30×(1−未消费率)+.20×(1−漂移率)+.20×(1−错误率))。
   数值缺失 → '—' + 降级说明，绝不报错。 */
function ObsQuantCards(props) {
    const tel = props.tel || {};
    const caps = props.caps || {};
    const eps = tel.endpoints || {};
    const list = Object.keys(eps).map(p => Object.assign({ path: p }, eps[p] || {}));
    const telReady = tel.totalRequests !== undefined || list.length > 0;
    const sampled = list.filter(e => (e.count || 0) > 0);
    const sloOk = sampled.filter(e => (e.p95 || 0) < 200);
    const sloPct = telReady && sampled.length ? Math.round((sloOk.length / sampled.length) * 1000) / 10 : null;
    const totReq = sampled.reduce((s, e) => s + (e.count || 0), 0);
    const totErr = sampled.reduce((s, e) => s + (e.errors || 0), 0);
    const budget = telReady && totReq > 0 ? Math.round(Math.max(0, Math.min(100, (1 - totErr / totReq) * 100)) * 10) / 10 : null;
    const recon = caps.reconciliation || {};
    const declaredN = Array.isArray(caps.endpoints) ? caps.endpoints.length : 0;
    const consumedN = list.length;
    const orphanRate = declaredN ? (Array.isArray(recon.orphanEndpoints) ? recon.orphanEndpoints.length : 0) / declaredN : 0;
    const uncRate = declaredN ? (Array.isArray(recon.unconsumedEndpoints) ? recon.unconsumedEndpoints.length : 0) / declaredN : 0;
    const driftRate = consumedN ? (Array.isArray(recon.missingProducers) ? recon.missingProducers.length : 0) / consumedN : 0;
    const errRateAll = totReq ? totErr / totReq : 0;
    const health = declaredN
        ? Math.round(100 * (0.30 * (1 - orphanRate) + 0.30 * (1 - uncRate) + 0.20 * (1 - driftRate) + 0.20 * (1 - errRateAll)) * 10) / 10
        : null;
    const cards = [
        {
            label: 'SLO 达成率', v: sloPct === null ? '—' : sloPct + '%',
            sub: sloPct === null ? '暂无数据（遥测未就绪）' : 'p95<200ms 达标 ' + sloOk.length + ' / 有样本 ' + sampled.length + ' 端点',
            grad: ['#4f46e5', '#8b5cf6'],
        },
        {
            label: '错误预算', v: budget === null ? '—' : budget + '%',
            sub: budget === null ? '暂无数据（遥测未就绪）' : '剩余预算 = 1−错误 ' + totErr + ' / 请求 ' + totReq,
            grad: ['#059669', '#14b8a6'],
        },
        {
            label: '遥测样本', v: !telReady ? '—' : String(tel.totalRequests !== undefined ? tel.totalRequests : totReq),
            sub: !telReady ? '暂无数据（遥测未就绪）' : '采样端点 ' + sampled.length + ' 个 · QPS ' + (tel.qpsWindow || 0),
            grad: ['#0284c7', '#22d3ee'],
        },
        {
            label: '能力健康度', v: health === null ? '—' : String(health),
            sub: health === null ? '暂无数据（/api/capabilities 未就绪）'
                : '孤儿 ' + Math.round(orphanRate * 100) + '% · 未消费 ' + Math.round(uncRate * 100) + '% · 漂移 ' + Math.round(driftRate * 100) + '%',
            grad: ['#c026d3', '#8b5cf6'],
        },
    ];
    return h('div', null, h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(158px,1fr))', gap: 10, marginBottom: 4 } }, cards.map((c, i) => h('div', {
        key: 'q' + i,
        style: Object.assign({}, OBS_GLASS, { padding: '12px 14px', marginBottom: 0 }),
    }, h('div', { style: { fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '.4px' } }, c.label), h('div', { style: obsGradNum(c.grad[0], c.grad[1]) }, c.v), h('div', { style: { fontSize: 9.5, color: 'var(--text-faint)', marginTop: 2, lineHeight: 1.5 } }, c.sub)))), h('div', { style: { fontSize: 9.5, color: 'var(--text-faint)', margin: '2px 2px 12px', lineHeight: 1.6 } }, '算法标注：对账图 V/E（O(V+E)）· 密度 ρ=|E|/(V·(V−1)) · PageRank 幂迭代 d=0.85（O(40·E)）· 孤儿=零入度（Union-Find O(V·α)）· ', '健康度 H=Σwᵢ·mᵢ（连通.25/活跃.2/延迟.2/错误.15/数据.2，/api/graph 输出）· 量化卡健康度由对账四率派生（.30/.30/.20/.20）'));
}
/* ═══════════════ W2c 能力流三列图（注册 → 生产 → 消费） ═══════════════
   左=注册（manifest 声明端点；漂移端点画成红色虚线幽灵胶囊，对齐三列）；
   中=生产（服务端活跃：遥测请求数>0）；右=消费（遥测触达：telemetry.endpoints 有该路径）。
   三态：绿=声明∧消费；琥珀=声明∧¬消费；红=消费∧¬声明。列间三次贝塞尔链接。
   >40 节点自动折叠为按 /api/<域> 前缀聚合（推荐形态，更现代），点胶囊在明细条展开成员。 */
function ObsFlowChart(props) {
    const declared = Array.isArray(props.declared) ? props.declared : [];
    const eps = props.eps || {};
    /* ── 节点模型（声明序 + 漂移按字典序追加 → 确定性） ── */
    const declaredSet = new Set(declared.map(d => String(d.path || '')));
    const consumedPaths = Object.keys(eps).sort();
    const consumedSet = new Set(consumedPaths);
    const nodes = [];
    for (const d of declared) {
        const p = String(d.path || '');
        const consumed = consumedSet.has(p);
        nodes.push({ path: p, label: String(d.label || ''), consumers: Array.isArray(d.consumers) ? d.consumers : [], declared: true, produced: consumed, consumed, state: consumed ? 'ok' : 'amber', r: eps[p] || {} });
    }
    for (const p of consumedPaths) {
        if (declaredSet.has(p))
            continue;
        nodes.push({ path: p, label: '未在 manifest 声明', consumers: [], declared: false, produced: true, consumed: true, state: 'red', r: eps[p] || {} });
    }
    /* ── hooks：全部在顶部、数量恒定（R9）——空数据也先过 hooks 再降级返回 ── */
    const [selKey, setSelKey] = React.useState(null); // 点击钉选（节点 path 或聚合组 key）
    const [hoverKey, setHoverKey] = React.useState(null); // 悬停瞬态高亮
    const [grouped, setGrouped] = React.useState(null); // null=自动（>40 折叠聚合）
    const active = hoverKey || selKey;
    const amberN = nodes.filter(n => n.state === 'amber').length;
    const redN = nodes.filter(n => n.state === 'red').length;
    const producedN = nodes.filter(n => n.produced).length;
    const consumedN = nodes.filter(n => n.consumed).length;
    /* ── 聚合模型（grouped 模式）：/api/<域> 前缀成组，组色取组内最差态 ── */
    const isGrouped = grouped === null ? nodes.length > 40 : grouped;
    const groups = {};
    const gOrder = [];
    for (const n of nodes) {
        const g = obsFlowGroupKey(n.path);
        if (!groups[g]) {
            groups[g] = { key: g, members: [], ok: 0, amber: 0, red: 0, produced: 0, consumed: 0, count: 0, p95: 0 };
            gOrder.push(g);
        }
        const G = groups[g];
        G.members.push(n);
        if (n.state === 'ok')
            G.ok++;
        else if (n.state === 'amber')
            G.amber++;
        else
            G.red++;
        if (n.produced)
            G.produced++;
        if (n.consumed)
            G.consumed++;
        G.count += n.r.count || 0;
        G.p95 = Math.max(G.p95, n.r.p95 || 0);
    }
    gOrder.sort();
    for (const g of gOrder) {
        const G = groups[g];
        G.state = G.red ? 'red' : G.amber ? 'amber' : 'ok';
    }
    const nodeByPath = {};
    for (const n of nodes)
        nodeByPath[n.path] = n;
    /* ── 空数据降级：三列空框架 + 说明文字（不报错） ── */
    if (!nodes.length) {
        return h('div', null, h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 } }, ['注册（manifest）', '生产（服务端活跃）', '消费（遥测触达）'].map((t, i) => h('div', {
            key: 'ef' + i,
            style: { border: '1.5px dashed rgba(148,163,184,.4)', borderRadius: 12, padding: '26px 8px', textAlign: 'center', fontSize: 11, color: 'var(--text-faint)', background: 'rgba(148,163,184,.05)' },
        }, h('div', { style: { fontWeight: 700, marginBottom: 6 } }, t), h('div', null, '—')))), h('div', { style: { fontSize: 11, color: 'var(--text-faint)', marginTop: 10 } }, '能力/遥测数据不可用（/api/capabilities 或 /api/telemetry 未就绪）—— 服务可用，仅该卡片降级'));
    }
    /* ── 几何布局 ── */
    const colX = [10, 262, 514], nodeW = 190, rowH = 24, capH = 18, topPad = 34;
    const leftRows = isGrouped ? gOrder.map(g => groups[g]) : nodes;
    const midRows = leftRows.filter((x) => isGrouped ? x.produced > 0 : x.produced);
    const rightRows = leftRows.filter((x) => isGrouped ? x.consumed > 0 : x.consumed);
    const rowOf = (arr, keyOf) => { const m = {}; arr.forEach((x, i) => { m[keyOf(x)] = i; }); return m; };
    const leftIdx = rowOf(leftRows, (x) => x.key || x.path);
    const midIdx = rowOf(midRows, (x) => x.key || x.path);
    const rightIdx = rowOf(rightRows, (x) => x.key || x.path);
    const yAt = (idx) => topPad + idx * rowH + capH / 2;
    const svgH = topPad + leftRows.length * rowH + 10;
    const midX = colX[1], rightX = colX[2], leftOut = colX[0] + nodeW, midOut = colX[1] + nodeW;
    const meta = (s) => OBS_STATE_META[s] || OBS_STATE_META.gray;
    const isDim = (k) => !!active && active !== k; // 有高亮目标时压暗无关节点
    /* 贝塞尔链接（生产链路：左列→中列→右列；漂移链路红色虚线） */
    const link = (x1, y1, x2, y2, color, dashed, emph, title, lk) => h('path', {
        // cycle-48：links 数组元素补 key（React 警告——vitest render 旅程实测暴露）
        key: lk || ('lk' + x1 + '_' + y1 + '_' + x2 + '_' + y2),
        d: 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + (x2 - x1) * 0.45) + ' ' + y1 + ', ' + (x2 - (x2 - x1) * 0.45) + ' ' + y2 + ', ' + x2 + ' ' + y2,
        fill: 'none', stroke: emph ? '#4f46e5' : color, strokeWidth: emph ? 2.4 : 1.4,
        strokeDasharray: dashed ? '4 3' : undefined, opacity: emph ? 1 : (active ? 0.12 : 0.55),
    }, title ? h('title', null, title) : null);
    /* 胶囊节点（g 包装交互；SVG :hover 描边由注入样式接管） */
    const capsule = (key, x, y, state, main, tail, onClick, ghost) => {
        const m = meta(state);
        return h('g', {
            key, className: 'kgobs-node', onClick: (e) => { try {
                e.stopPropagation();
            }
            catch { } ; onClick(); },
            onMouseEnter: () => setHoverKey(key), onMouseLeave: () => setHoverKey(null),
            opacity: isDim(key) ? 0.3 : 1,
        }, h('rect', {
            x, y, width: nodeW, height: capH, rx: 9,
            fill: m.bg, stroke: m.border, strokeWidth: active === key ? 2.2 : 1.2,
            strokeDasharray: ghost ? '4 3' : undefined,
        }), h('circle', { cx: x + 10, cy: y + capH / 2, r: 3, fill: m.dot }), h('text', { x: x + 18, y: y + 13, fontSize: 9, fontFamily: 'monospace', fill: m.fg }, obsClip(main, 22)), tail ? h('text', { x: x + nodeW - 6, y: y + 13, fontSize: 8.5, fontFamily: 'monospace', fill: 'var(--text-faint)', textAnchor: 'end' }, obsClip(tail, 10)) : null);
    };
    /* 列头（计数徽章 + 漂移/未消费醒目点） */
    const colHead = (x, label, n, warnAmber, warnRed, key) => h('g', { key }, h('text', { x: x + 2, y: 16, fontSize: 10.5, fontWeight: 800, fill: 'var(--text-secondary)' }, label + ' ' + n), warnAmber ? h('circle', { cx: x + label.length * 7 + 24, cy: 12, r: 4, fill: '#f59e0b' }, h('title', null, '注册未消费 ' + warnAmber + ' 个')) : null, warnRed ? h('circle', { cx: x + label.length * 7 + (warnAmber ? 36 : 24), cy: 12, r: 4, fill: '#ef4444' }, h('title', null, '未声明/漂移 ' + warnRed + ' 个')) : null);
    const items = [];
    items.push(h('style', { key: 'flow-style' }, '.kgobs-tb tbody tr:hover td{background:rgba(99,102,241,.055)}' +
        '.kgobs-node{cursor:pointer}.kgobs-node:hover rect{stroke-width:2}'));
    /* 底层透明点击板：点击空白清除高亮（节点 onClick 已 stopPropagation） */
    items.push(h('rect', { key: 'bg', x: 0, y: 0, width: colX[2] + nodeW + 10, height: Math.max(svgH, 120), fill: 'transparent', onClick: () => { setSelKey(null); setHoverKey(null); } }));
    items.push(colHead(colX[0], '注册', declared.length, amberN, redN, 'h0'));
    items.push(colHead(colX[1], '生产', producedN, 0, 0, 'h1'));
    items.push(colHead(colX[2], '消费', consumedN, 0, 0, 'h2'));
    items.push(h('text', { key: 'cap', x: colX[2] + nodeW, y: 16, fontSize: 8, fill: '#cbd5e1', textAnchor: 'end' }, '/api/* 逻辑路径'));
    /* 链接层（先画线，节点后画盖在线上） */
    const links = [];
    for (const n of nodes) {
        if (isGrouped)
            continue;
        if (!n.produced)
            continue;
        const emph = !!active && (active === n.path);
        links.push(link(leftOut, yAt(leftIdx[n.path]), midX, yAt(midIdx[n.path]), meta(n.state).dot, n.state === 'red', emph, n.path + ' · ' + meta(n.state).label, 'p2m-' + n.path));
    }
    for (const n of nodes) {
        if (isGrouped)
            continue;
        if (!n.consumed)
            continue;
        const emph = !!active && (active === n.path);
        links.push(link(midOut, yAt(midIdx[n.path]), rightX, yAt(rightRows.length ? rightIdx[n.path] : 0), meta(n.state).dot, n.state === 'red', emph, n.path + ' · 消费触达', 'm2c-' + n.path));
    }
    for (const g of gOrder) {
        if (!isGrouped)
            continue;
        const G = groups[g];
        if (G.produced > 0) {
            const emph = !!active && (active === g);
            links.push(link(leftOut, yAt(leftIdx[g]), midX, yAt(midIdx[g]), meta(G.state).dot, G.state === 'red', emph, G.key + ' → 生产 · ' + G.produced + '/' + G.members.length + ' 端点活跃', 'gp2m-' + g));
            links.push(link(midOut, yAt(midIdx[g]), rightX, yAt(rightIdx[g]), meta(G.state).dot, G.state === 'red', emph, G.key + ' → 消费 · ' + G.consumed + '/' + G.members.length + ' 端点触达', 'gm2c-' + g));
        }
    }
    items.push(h('g', { key: 'links' }, links));
    /* 节点层：左列（含漂移幽灵）→ 中列（生产）→ 右列（消费） */
    leftRows.forEach((x, i) => {
        if (isGrouped) {
            const G = groups[x.key];
            items.push(capsule('L' + x.key, colX[0], topPad + i * rowH, G.state, obsFlowLabel(x.key) + ' ·' + G.members.length, (G.amber ? '琥珀' + G.amber + ' ' : '') + (G.red ? '漂移' + G.red : ''), () => setSelKey((k) => (k === x.key ? null : x.key)), G.state === 'red' && !G.ok && !G.amber));
        }
        else {
            items.push(capsule('L' + x.path, colX[0], topPad + i * rowH, x.state, obsFlowLabel(x.path), x.label && x.label !== '未在 manifest 声明' ? x.label : '', () => setSelKey((k) => (k === x.path ? null : x.path)), x.state === 'red'));
        }
    });
    midRows.forEach((x, i) => {
        if (isGrouped) {
            const G = groups[x.key];
            items.push(capsule('M' + x.key, colX[1], topPad + i * rowH, G.state, obsFlowLabel(x.key), G.count + '次', () => setSelKey((k) => (k === x.key ? null : x.key)), false));
        }
        else {
            items.push(capsule('M' + x.path, colX[1], topPad + i * rowH, x.state, obsFlowLabel(x.path), (x.r.count || 0) + '次', () => setSelKey((k) => (k === x.path ? null : x.path)), false));
        }
    });
    rightRows.forEach((x, i) => {
        if (isGrouped) {
            const G = groups[x.key];
            items.push(capsule('R' + x.key, colX[2], topPad + i * rowH, G.state, obsFlowLabel(x.key), 'p95 ' + G.p95 + 'ms', () => setSelKey((k) => (k === x.key ? null : x.key)), false));
        }
        else {
            items.push(capsule('R' + x.path, colX[2], topPad + i * rowH, x.state, obsFlowLabel(x.path), 'p95 ' + (x.r.p95 || 0) + 'ms', () => setSelKey((k) => (k === x.path ? null : x.path)), false));
        }
    });
    /* ── 底部明细条：激活节点/聚合组的端点明细（缺失字段显示 '—'） ── */
    const activeNode = active ? nodeByPath[active] : null;
    const activeGroup = !activeNode && active && groups[active] ? groups[active] : null;
    const detail = [];
    if (activeNode) {
        const m = meta(activeNode.state);
        const r = activeNode.r || {};
        detail.push(h('div', { key: 'd0', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 11 } }, h('span', { style: { background: m.bg, color: m.fg, padding: '2px 8px', borderRadius: 20, fontSize: 9.5, fontWeight: 700 } }, m.label.split('（')[0]), h('span', { style: { fontFamily: 'monospace', fontSize: 10.5, color: 'var(--text-primary)' } }, activeNode.path), h('span', { style: G_TAG }, '请求 ' + (r.count || 0)), h('span', { style: G_TAG }, 'p50 ' + (r.p50 !== undefined ? r.p50 : '—') + 'ms'), h('span', { style: G_TAG }, 'p95 ' + (r.p95 !== undefined ? r.p95 : '—') + 'ms'), h('span', { style: G_TAG }, '错误率 ' + (r.errRate !== undefined ? (r.errRate * 100).toFixed(1) + '%' : '—')), activeNode.consumers.length ? h('span', { style: G_TAG }, '消费者 ' + activeNode.consumers.join(' · ')) : null));
    }
    else if (activeGroup) {
        const G = activeGroup;
        detail.push(h('div', { key: 'g0', style: { fontSize: 10.5, color: 'var(--text-secondary)', marginBottom: 4 } }, h('span', { style: { fontFamily: 'monospace', fontWeight: 700 } }, G.key + '/*'), '　' + G.members.length + ' 端点 · 正常 ' + G.ok + ' · 未消费 ' + G.amber + ' · 漂移 ' + G.red));
        detail.push(h('div', { key: 'g1', style: { display: 'flex', flexDirection: 'column', gap: 2 } }, G.members.slice(0, 10).map((n) => {
            const m = meta(n.state);
            return h('div', { key: n.path, style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 10.5, fontFamily: 'monospace' } }, h('i', { style: { width: 7, height: 7, borderRadius: '50%', background: m.dot, flex: '0 0 auto' }, title: m.label }), h('span', { style: { color: 'var(--text-primary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, n.path), h('span', { style: { color: 'var(--text-faint)' } }, (n.r.count || 0) + '次 · p95 ' + (n.r.p95 || 0) + 'ms'));
        }), G.members.length > 10 ? h('div', { key: 'more', style: { fontSize: 10, color: 'var(--text-faint)' } }, '… 其余 ' + (G.members.length - 10) + ' 个见下方对账表') : null));
    }
    return h('div', null, h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 } }, h('button', {
        onClick: () => setGrouped((v) => (v === null ? !(nodes.length > 40) : !v)),
        style: Object.assign({}, G_BTN, (grouped === null ? nodes.length > 40 : grouped) ? G_BTN_ON : {}),
        title: '按 /api/<域> 前缀聚合端点（>40 节点自动启用；点胶囊展开成员）',
    }, '聚合', (grouped === null ? nodes.length > 40 : grouped) ? ' ✓' : ''), h('span', { style: { fontSize: 10, color: 'var(--text-faint)' } }, '悬停/点击节点高亮链路并看明细 · 点击空白清除')), h('div', { style: { maxHeight: 330, overflowY: 'auto', overflowX: 'auto', borderRadius: 10, background: 'rgba(148,163,184,.05)', border: '1px solid rgba(148,163,184,.14)' } }, h('svg', { width: '100%', viewBox: '0 0 ' + (colX[2] + nodeW + 10) + ' ' + Math.max(svgH, 120), style: { display: 'block', minWidth: 620 } }, items)), detail.length
        ? h('div', { style: { marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'rgba(99,102,241,.06)', border: '1px solid rgba(99,102,241,.18)' } }, detail)
        : null, h('div', { style: { fontSize: 9.5, color: 'var(--text-faint)', marginTop: 6 } }, '● 正常（声明∧已消费）　● 注册未消费　● 未声明/漂移　· 三态=声明集×遥测集集合运算（口径=相对挂载点逻辑路径）'));
}
/* ═══════════════ W2c 生命周期事件泳道（阶段 × 近 14 天热力） ═══════════════
   行=阶段（无法映射的事件归「其他」行），列=最近 14 天（本地时区 YYYY-MM-DD），
   色深=事件数；当前阶段行高亮描边；hover 经 SVG <title> 显示 阶段+日期+次数。
   events 为空 → 整块隐藏（降级）。纯组件零 hook。 */
function ObsLaneHeat(props) {
    const life = props && props.life;
    const events = Array.isArray(life && life.events) ? life.events : [];
    if (!events.length)
        return null;
    const stageOrder = (Array.isArray(life && life.stages) ? life.stages : [])
        .map((s) => String(s.stage || '')).filter(Boolean);
    if (!stageOrder.length)
        stageOrder.push(...OBS_STAGE_ORDER);
    /* 14 天日期桶：今天为最后一天，向前 13 天（本地时区，确定性） */
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = [];
    for (let i = 13; i >= 0; i--) {
        const d = new Date(today.getTime() - i * 86400000);
        days.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    }
    const dayIdx = {};
    days.forEach((d, i) => { dayIdx[d] = i; });
    const counts = {};
    let hasOther = false;
    for (const ev of events) {
        const st = obsEventStage(ev && ev.event);
        if (st === '其他')
            hasOther = true;
        const d = obsLocalDate(ev && ev.ts);
        if (!d || dayIdx[d] === undefined)
            continue;
        const k = st + '|' + d;
        counts[k] = (counts[k] || 0) + 1;
    }
    const rows = stageOrder.slice();
    if (hasOther && rows.indexOf('其他') < 0)
        rows.push('其他');
    const maxC = Math.max.apply(null, [1].concat(Object.keys(counts).map(k => counts[k])));
    const currentStage = String((life && life.current) || '');
    const cell = 16, gap = 3, labelW = 96, topH = 16;
    const gridW = labelW + 14 * (cell + gap) + 12;
    const gridH = topH + rows.length * (cell + gap) + 8;
    const cells = [];
    rows.forEach((st, r) => {
        const isCur = st === currentStage;
        cells.push(h('text', {
            key: 'lb' + st, x: 4, y: topH + r * (cell + gap) + 12,
            fontSize: 9.5, fontWeight: isCur ? 800 : 500, fill: isCur ? '#4f46e5' : 'var(--text-muted)',
        }, obsClip(st, 11) + (isCur ? ' ●' : '')));
        if (isCur)
            cells.push(h('rect', { key: 'cur' + st, x: 0, y: topH + r * (cell + gap) - 2, width: gridW - 6, height: cell + 4, rx: 5, fill: 'none', stroke: 'rgba(99,102,241,.4)', strokeWidth: 1 }));
        days.forEach((d, c) => {
            const n = counts[st + '|' + d] || 0;
            cells.push(h('rect', {
                key: st + '|' + d, x: labelW + c * (cell + gap), y: topH + r * (cell + gap),
                width: cell, height: cell, rx: 3.5,
                fill: n ? 'rgba(99,102,241,' + (0.24 + 0.66 * (n / maxC)).toFixed(3) + ')' : 'rgba(148,163,184,.10)',
                stroke: n ? 'rgba(99,102,241,.35)' : 'rgba(148,163,184,.14)', strokeWidth: 0.8,
            }, h('title', null, st + ' · ' + d + ' · ' + n + ' 次')));
        });
    });
    return h('div', { style: { marginTop: 4, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,.25)' } }, h('div', { style: { fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 } }, '🔥 事件泳道 · 阶段 × 近 14 天', h('span', { style: { fontWeight: 400, fontSize: 9.5, color: 'var(--text-faint)', marginLeft: 8 } }, days[0] + ' ~ ' + days[13] + '（本地时区，色深=事件数）')), h('svg', { width: '100%', viewBox: '0 0 ' + gridW + ' ' + gridH, style: { display: 'block', maxWidth: gridW } }, cells));
}
/* ═══════════════ cycle-15 可观测性升级三件套（零依赖手绘 SVG，全部确定性） ═══════════════
   ① ObsQuantLadder 延迟分位阶梯图：tel.histogram {p50,p90,p95,p99,max} 有序统计量 → 水平
      阶梯条 + 200ms SLO / 500ms 硬顶两条竖直阈值虚线（与 server 告警契约同阈值）；
   ② ObsLifeRing 生命周期完成度环：done/total 阶段 → SVG 圆环（stroke-dasharray 圆周占比）
      + 中心百分比（完成度 = 已完成阶段数 / 总阶段数，round）；
   ③ ObsScatter 吞吐×延迟四象限散点：每端点 x=log10(1+count)（对数轴压缩长尾）、y=p95
      （1200ms 截断到可视域）、泡径 ∝ √(1+errors)（面积∝错误量级）；横线=200ms SLO、
      竖线=活跃端点中位吞吐 → 「高吞吐 ∧ 慢」右上象限即治理优先级（四象限分析）。 */
/** ① 延迟分位阶梯（无 hook 纯组件；hist 缺失/为空 → null 整块隐藏，卡片级降级） */
function ObsQuantLadder(props) {
    const hist = (props && props.hist) || {};
    const rows = [['p50', hist.p50], ['p90', hist.p90], ['p95', hist.p95], ['p99', hist.p99], ['max', hist.max]]
        .filter((r) => typeof r[1] === 'number' && isFinite(r[1]));
    if (!rows.length)
        return null;
    const cap = Math.max(400, hist.max || 0, hist.p99 || 0); // 条长上限（保证 500ms 阈值线有头部空间）
    const W = 560, barH = 16, gap = 7, labelW = 34, topPad = 6;
    const Hh = topPad + rows.length * (barH + gap) + 4;
    const xOf = (v) => labelW + (Math.min(Number(v), cap) / cap) * (W - labelW - 8);
    const items = [];
    for (const th of [[200, '#f59e0b', 'SLO 200ms'], [500, '#ef4444', '500ms']]) {
        if (th[0] > cap)
            continue;
        items.push(h('line', { key: 'th' + th[0], x1: xOf(th[0]), y1: 2, x2: xOf(th[0]), y2: Hh - 2, stroke: th[1], strokeWidth: 1, strokeDasharray: '3 3', opacity: .75 }));
        items.push(h('text', { key: 'thl' + th[0], x: xOf(th[0]) + 3, y: 10, fontSize: 8, fill: th[1] }, th[2]));
    }
    rows.forEach((r, i) => {
        const y = topPad + i * (barH + gap);
        const col = r[1] > 500 ? '#ef4444' : r[1] > 200 ? '#f59e0b' : '#10b981';
        items.push(h('text', { key: 'k' + i, x: 2, y: y + 12, fontSize: 9.5, fontFamily: 'monospace', fill: 'var(--text-muted)' }, r[0]));
        items.push(h('rect', { key: 'b' + i, x: labelW, y, width: Math.max(2, xOf(r[1]) - labelW), height: barH, rx: 4, fill: col, opacity: .82 }));
        items.push(h('text', { key: 'v' + i, x: xOf(r[1]) + 5, y: y + 12, fontSize: 9, fontFamily: 'monospace', fill: 'var(--text-secondary)' }, r[1] + 'ms'));
    });
    return h('div', null, h('div', { style: { fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 } }, '⏱ 延迟分位阶梯（全局合并样本）'), h('svg', { width: '100%', viewBox: '0 0 ' + W + ' ' + Hh, style: { display: 'block', maxWidth: W }, role: 'img', 'aria-label': '延迟分位阶梯图' }, items), h('div', { style: { fontSize: 9.5, color: 'var(--text-faint)', marginTop: 4 } }, 'p50/p90/p95/p99/max = 各端点环形样本合并后的有序统计量 · 绿<200ms ≤ 琥珀<500ms ≤ 红'));
}
/** ② 生命周期完成度环（无 hook；stages 缺失 → null） */
function ObsLifeRing(props) {
    const life = (props && props.life) || null;
    const stages = Array.isArray(life && life.stages) ? life.stages : [];
    if (!stages.length)
        return null;
    const done = stages.filter((s) => s && s.state === 'done').length;
    const total = stages.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const R = 15, C = 2 * Math.PI * R;
    const col = pct >= 100 ? '#10b981' : pct >= 50 ? '#0ea5e9' : '#f59e0b';
    return h('span', {
        title: '生命周期完成度：' + done + '/' + total + ' 阶段已完成（' + pct + '%）',
        style: { display: 'inline-flex', alignItems: 'center', gap: 5 },
    }, h('svg', { width: 38, height: 38, viewBox: '0 0 38 38', role: 'img', 'aria-label': '生命周期完成度环' }, h('circle', { cx: 19, cy: 19, r: R, fill: 'none', stroke: 'rgba(148,163,184,.25)', strokeWidth: 4 }), h('circle', { cx: 19, cy: 19, r: R, fill: 'none', stroke: col, strokeWidth: 4, strokeLinecap: 'round',
        strokeDasharray: (C * pct / 100).toFixed(2) + ' ' + C.toFixed(2),
        transform: 'rotate(-90 19 19)' }), h('text', { x: 19, y: 23, textAnchor: 'middle', fontSize: 9.5, fontWeight: 800, fill: 'var(--text-secondary)' }, pct + '%')), h('span', { style: { fontSize: 10, color: 'var(--text-muted)' } }, done + '/' + total + ' 阶段'));
}
/* ═══ cycle-18 方法论链路卡（消费 /api/huasheng13/* 三源；无 hook、纯渲染） ═══
   数据形状由 client.ts 的 obs 分支透传：data.hs13 = { trace, coverage, catalog }，
   三者**各自可独立为 null**（父层每个请求单独 .catch）→ 本卡按块级降级，
   任一缺失只让对应子块显示「未就绪」，绝不整卡消失、绝不 role="alert"。

   为什么不在本组件内自己 fetch：obs-view 拿不到 api 闭包里的 channel.base 与 wsKey，
   自取只能落 default 命名空间 → 会把「default 的检索命中率」当成当前工作区展示，
   正是 cycle-17 ㉙ 跨项目污染事故的同族错误（见 client.ts L166-170 注释）。
   ⚠ 顶层命名一律 Obs13* 前缀（combo 单作用域，教训⑨）。 */
/** 覆盖率热力条配色：绿≥95% / 琥珀≥85% / 橙≥60% / 红<60%（与全站 SLO 语义一致） */
const OBS13_HEAT = (cov) => {
    const v = typeof cov === 'number' && isFinite(cov) ? cov : 0;
    return v >= 0.95 ? '#10b981' : v >= 0.85 ? '#f59e0b' : v >= 0.6 ? '#f97316' : '#ef4444';
};
/** 数值兜底（接口字段全部可选，绝不把 NaN 带进 style） */
const obs13Num = (v) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v));
    return isFinite(n) ? n : 0;
};
/** 覆盖率百分比文案：0.9756 → 97.6% */
const obs13Pct = (v) => (obs13Num(v) * 100).toFixed(1) + '%';
/** 毫秒文案：保留 1 位小数，0 → '0.0' */
const obs13Ms = (v) => obs13Num(v).toFixed(1);
/** 六模块覆盖率热力条：横排等宽格，色阶取 OBS13_HEAT，缺失模块显示灰色占位 */
function Obs13HeatBar(props) {
    const mods = Array.isArray(props && props.modules) ? props.modules : [];
    // 六模块契约（顺序固定，避免接口少给模块时布局塌陷）
    const IDS = ['ziliao', 'shuliang', 'yanyu', 'panduan', 'changshi', 'shenlun'];
    const byId = new Map();
    for (const m of mods)
        if (m && m.id)
            byId.set(String(m.id), m);
    return h('div', { style: { display: 'flex', gap: 5, flexWrap: 'wrap' } }, IDS.map(id => {
        const m = byId.get(id) || null;
        const cov = m ? obs13Num(m.coverage) : 0;
        const col = m ? OBS13_HEAT(cov) : '#cbd5e1';
        return h('div', {
            key: 'obs13h' + id,
            title: m ? `${m.label || id}：覆盖 ${obs13Pct(cov)}（文档 ${obs13Num(m.docCount)} 篇）` : `${id}：覆盖数据未就绪`,
            style: {
                flex: '1 1 72px', minWidth: 64, borderRadius: 8, padding: '6px 7px',
                background: 'color-mix(in srgb, ' + col + ' 14%, transparent)',
                border: '1px solid color-mix(in srgb, ' + col + ' 38%, transparent)',
            },
        }, h('div', { style: { fontSize: 10, color: 'var(--text-secondary)', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, String((m && m.label) || id)), h('div', { style: { height: 5, background: 'rgba(148,163,184,.25)', borderRadius: 3, overflow: 'hidden', marginTop: 4 } }, h('i', { style: { display: 'block', height: '100%', width: Math.round(Math.max(0, Math.min(1, cov)) * 100) + '%', background: col, borderRadius: 3 } })), h('div', { style: { fontSize: 10, color: col, fontWeight: 800, marginTop: 3 } }, m ? obs13Pct(cov) : '—'));
    }));
}
/** 顶部三枚量化指标（覆盖率 / 检索命中率 / p95）——缺失即 '—'，不臆造 0 值 */
function Obs13Stat(props) {
    return h('div', {
        style: {
            background: 'var(--surface-card,#fff)', borderRadius: 10, padding: '9px 11px',
            border: '1px solid rgba(148,163,184,.18)', minWidth: 78,
        },
    }, h('div', { style: { fontSize: 17, fontWeight: 800, color: props.color || 'var(--text-primary,#0f172a)', lineHeight: 1.2 } }, props.v == null ? '—' : props.v), h('div', { style: { fontSize: 10, color: 'var(--text-muted)', marginTop: 2 } }, props.l));
}
/**
 * 「📖 方法论链路」卡：六模块覆盖热力条 + 检索命中率 + 端点 p50/p95。
 * @param props.hs13 { trace, coverage, catalog } —— 三者可各自为 null
 */
function ObsMethodologyCard(props) {
    const hs = (props && props.hs13) || {};
    const trace = hs.trace || null;
    const covRaw = hs.coverage || null;
    const cat = hs.catalog || null;
    const mods = covRaw && Array.isArray(covRaw.modules) ? covRaw.modules : [];
    const overall = covRaw && typeof covRaw.overall === 'number' ? covRaw.overall : null;
    const s = (trace && trace.searches) || null;
    const hitRate = s && typeof s.hitRate === 'number' ? s.hitRate : null;
    const eps = (trace && trace.endpoints) || {};
    // 方法论域平均 p50/p95：只统计「真实被调用过」的端点（hits>0），否则 0 值会把均值拉平到失真
    const called = Object.keys(eps).map(k => eps[k]).filter(e => e && (e.hits || 0) > 0);
    const avg = (pick) => called.length
        ? called.reduce((acc, e) => acc + obs13Num(e[pick]), 0) / called.length
        : null;
    const p50 = avg('p50'), p95 = avg('p95');
    const docCount = cat && cat.meta && typeof cat.meta.docCount === 'number' ? cat.meta.docCount : null;
    const avail = cat && cat.meta && typeof cat.meta.available === 'number' ? cat.meta.available : null;
    const degraded = !!(cat && cat.meta && cat.meta.degraded);
    // 三块独立降级提示（各自只影响自己那行）
    const miss = (what) => h('div', { style: { fontSize: 11, color: 'var(--text-faint)', padding: '6px 0' } }, what + '未就绪（/api/huasheng13/' + (what === '覆盖矩阵' ? 'coverage' : what === '链路追踪' ? 'trace' : 'catalog') + ' 未返回）—— 服务可用，仅该块降级');
    return h('div', { style: OBS_GLASS }, h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 } }, h('div', { style: { fontWeight: 800, fontSize: 13.5 } }, '📖 方法论链路'), h('span', { style: { ...G_TAG, fontSize: 10 } }, '消费端 /api/huasheng13/*'), docCount != null
        ? h('span', { style: { ...G_TAG, fontSize: 10 } }, `语料 ${avail == null ? docCount : avail}/${docCount} 篇`)
        : null, degraded ? h('span', { style: { ...G_TAG, fontSize: 10, background: 'rgba(245,158,11,.16)', color: '#b45309' } }, '语料降级') : null), 
    // ① 量化三指标
    h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 11 } }, h(Obs13Stat, { v: overall == null ? null : obs13Pct(overall), l: '六模块覆盖率', color: overall == null ? undefined : OBS13_HEAT(overall) }), h(Obs13Stat, { v: hitRate == null ? null : obs13Pct(hitRate), l: '检索命中率', color: hitRate == null ? undefined : OBS13_HEAT(hitRate) }), h(Obs13Stat, { v: p95 == null ? null : obs13Ms(p95) + 'ms', l: '端点 p95 均值' }), h(Obs13Stat, { v: p50 == null ? null : obs13Ms(p50) + 'ms', l: '端点 p50 均值' }), h(Obs13Stat, { v: s ? String(obs13Num(s.total)) : null, l: '检索次数' })), 
    // ② 六模块覆盖率热力条
    mods.length
        ? Obs13HeatBar({ modules: mods })
        : miss('覆盖矩阵'), 
    // ③ 口径说明 + 缺口清单（真实缺口如实展示，不粉饰）
    (covRaw && Array.isArray(covRaw.gaps) && covRaw.gaps.length)
        ? h('div', { style: { fontSize: 10.5, color: '#b45309', marginTop: 8, lineHeight: 1.7 } }, '缺口 ' + covRaw.gaps.length + ' 项：' +
            covRaw.gaps.slice(0, 3).map((g) => String(g.label || g.module) + '·' + String(g.detail || '')).join('；'))
        : null, !mods.length && !trace ? h('div', {}, miss('链路追踪')) : null, h('div', { style: { fontSize: 10, color: 'var(--text-faint)', marginTop: 8, lineHeight: 1.7 } }, '覆盖率 = presentDims / expectedDims（常识/申论不考公式，不把不考公式的模块判缺失）· ' +
        '命中率 = hit/total（空查询不进分母）· p50/p95 仅统计真实被调用过的端点。'));
}
/** ③ 吞吐×延迟四象限散点（无 hook；rows=NativeObsView 对账行，按 path 字典序确定性渲染） */
function ObsScatter(props) {
    const rows = Array.isArray(props && props.rows) ? props.rows : [];
    const pts = rows
        .filter((r) => r && (r.count || 0) > 0 && typeof r.p95 === 'number')
        .map((r) => ({
        path: String(r.path), count: r.count || 0, p95: r.p95 || 0, errors: r.errors || 0,
        x: Math.log10(1 + (r.count || 0)),
        color: (r.undeclared || r.orphan) ? '#ef4444' : (r.p95 || 0) > 200 ? '#f59e0b' : '#10b981',
    }))
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    if (!pts.length)
        return null;
    const W = 560, Hh = 168, padL = 40, padB = 22, padT = 10;
    const xMax = Math.max.apply(null, [1].concat(pts.map((p) => p.x)));
    const yMax = Math.min(1200, Math.max.apply(null, [240].concat(pts.map((p) => Math.min(p.p95, 1200)))));
    const xOf = (v) => padL + (v / xMax) * (W - padL - 10);
    const yOf = (v) => padT + (1 - Math.min(v, yMax) / yMax) * (Hh - padT - padB);
    // 象限线：竖=活跃端点中位吞吐（对数域），横=200ms SLO（与告警契约同阈值）
    const counts = pts.map((p) => p.count).sort((a, b) => a - b);
    const med = counts.length % 2 ? counts[(counts.length - 1) / 2] : (counts[counts.length / 2 - 1] + counts[counts.length / 2]) / 2;
    const medX = Math.log10(1 + med);
    const items = [];
    items.push(h('line', { key: 'ax1', x1: padL, y1: padT - 4, x2: padL, y2: Hh - padB, stroke: 'rgba(148,163,184,.5)', strokeWidth: 1 }));
    items.push(h('line', { key: 'ax2', x1: padL, y1: Hh - padB, x2: W - 8, y2: Hh - padB, stroke: 'rgba(148,163,184,.5)', strokeWidth: 1 }));
    // y 轴刻度（0 / 200 / yMax）+ x 轴刻度（1/10/100/… 数量级）
    for (const yv of [0, 200, yMax]) {
        if (yv > yMax)
            continue;
        items.push(h('text', { key: 'yt' + yv, x: padL - 4, y: yOf(yv) + 3, fontSize: 8.5, fontFamily: 'monospace', fill: 'var(--text-faint)', textAnchor: 'end' }, String(yv)));
    }
    // x 轴数量级刻度：count=10^dec → 精确位置 log10(1+10^dec)（dec=0 即 count=1）
    for (let dec = 0; dec <= 6; dec++) {
        const xv = Math.log10(1 + Math.pow(10, dec));
        if (xv > xMax)
            break;
        items.push(h('text', { key: 'xt' + dec, x: xOf(xv), y: Hh - padB + 12, fontSize: 8.5, fontFamily: 'monospace', fill: 'var(--text-faint)', textAnchor: 'middle' }, '10' + (dec ? supDigits(String(dec)) : '')));
    }
    items.push(h('line', { key: 'slo', x1: padL, y1: yOf(200), x2: W - 8, y2: yOf(200), stroke: '#f59e0b', strokeWidth: 1, strokeDasharray: '4 3', opacity: .8 }));
    items.push(h('text', { key: 'slol', x: W - 12, y: yOf(200) - 3, fontSize: 8, fill: '#b45309', textAnchor: 'end' }, 'SLO 200ms'));
    items.push(h('line', { key: 'med', x1: xOf(medX), y1: padT - 2, x2: xOf(medX), y2: Hh - padB, stroke: 'var(--text-faint)', strokeWidth: 1, strokeDasharray: '2 3', opacity: .7 }));
    items.push(h('text', { key: 'medl', x: xOf(medX) + 3, y: padT + 8, fontSize: 8, fill: 'var(--text-muted)' }, '中位吞吐'));
    pts.forEach((p, i) => {
        const r2 = 2.5 + Math.sqrt(Math.min(p.errors, 50)) * 1.1;
        items.push(h('circle', {
            key: 'p' + i, cx: xOf(p.x), cy: yOf(p.p95), r: Math.min(10, r2),
            fill: p.color, opacity: .78, stroke: '#fff', strokeWidth: .8,
        }, h('title', null, p.path + ' · ' + p.count + ' 次 · p95 ' + p.p95 + 'ms · 错 ' + p.errors)));
    });
    items.push(h('text', { key: 'xl', x: W - 8, y: Hh - 4, fontSize: 8.5, fill: 'var(--text-faint)', textAnchor: 'end' }, '请求数（log₁₀）'));
    items.push(h('text', { key: 'yl', x: padL - 26, y: padT + 2, fontSize: 8.5, fill: 'var(--text-faint)' }, 'p95 ms'));
    return h('div', null, h('div', { style: { fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 } }, '🔵 吞吐 × 延迟四象限（治理优先级直读）'), h('svg', { width: '100%', viewBox: '0 0 ' + W + ' ' + Hh, style: { display: 'block', maxWidth: W }, role: 'img', 'aria-label': '吞吐延迟四象限散点图' }, items), h('div', { style: { fontSize: 9.5, color: 'var(--text-faint)', marginTop: 4 } }, 'x=log₁₀(1+请求数) · y=p95（1200ms 截断）· 泡径∝√错误数 · 右上（高吞吐∧慢）= 治理优先 · 红=漂移/孤儿'));
}
/** 上标数字（x 轴数量级 10¹ 10² 用；确定性小工具） */
function supDigits(s) {
    const M = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    return String(s).split('').map((c) => M[c] || c).join('');
}
function NativeObsView({ api, onReload }) {
    /* ── hooks：全部在顶部声明，跨渲染数量恒定（R9） ── */
    const [data, setData] = React.useState(null);
    const [ins, setIns] = React.useState(null);
    const [hs, setHs] = React.useState({});
    const [fetchErr, setFetchErr] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    const [sortKey, setSortKey] = React.useState('p95'); // p95 | count | p50 | errRate | path
    const [sortAsc, setSortAsc] = React.useState(false);
    const [filter, setFilter] = React.useState('');
    const [onlyProblems, setOnlyProblems] = React.useState(false);
    const [triFilter, setTriFilter] = React.useState('all'); // W2c 三态筛选：all | abnormal | unconsumed
    const [busy, setBusy] = React.useState(false);
    const [lastAt, setLastAt] = React.useState(null);
    /* ── 自治取数：主面板十源并行 + 方法论三源独立分组（卡片级降级） ── */
    React.useEffect(() => {
        let cancelled = false;
        setLoading(true);
        (async () => {
            try {
                const [tel, caps, eh, xh, life, wss] = await Promise.all([
                    api('/telemetry'),
                    api('/capabilities'),
                    api('/essay/history').catch(() => null),
                    api('/paper/exam/history').catch(() => null),
                    api('/lifecycle').catch(() => null),
                    api('/workspaces').catch(() => null),
                ]);
                // 方法论链路三源独立分组：任一 null 即该块卡片级降级，绝不拖垮面板（cycle-18 契约）
                const [hs13Trace, hs13Coverage, hs13Catalog] = await Promise.all([
                    api('/huasheng13/trace').catch(() => null),
                    api('/huasheng13/coverage').catch(() => null),
                    api('/huasheng13/catalog').catch(() => null),
                ]);
                /**
                 * cycle-61 v9：统一数据层与缓存白盒两源。
                 * 卡片级降级——两者任一不可用不影响既有十源面板（与 hs13 三源同纪律）。
                 */
                const [domains, cache] = await Promise.all([
                    api('/data-domains').catch(() => null),
                    api('/cache').catch(() => null),
                ]);
                if (cancelled)
                    return;
                setData({
                    tel: tel || {}, caps: caps || {},
                    life: life || (caps && caps.lifecycle) || null,
                    workspaces: (wss && wss.workspaces) || [],
                    domains: domains || null,
                    cache: cache || null,
                });
                setIns({ essay: eh, exam: xh });
                setHs({ trace: hs13Trace, coverage: hs13Coverage, catalog: hs13Catalog });
                setFetchErr(null);
            }
            catch (e) {
                if (!cancelled)
                    setFetchErr(String((e && e.message) || e));
            }
            finally {
                if (!cancelled)
                    setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [api]);
    const eps = (data && data.tel && data.tel.endpoints) || {};
    const tel = (data && data.tel) || {};
    const caps = (data && data.caps) || {};
    const life = (data && data.life) || null;
    const wsList = data && Array.isArray(data.workspaces) ? data.workspaces : (data && Array.isArray(data.wsList) ? data.wsList : []);
    const consumed = new Set(Object.keys(eps));
    const declared = Array.isArray(caps.endpoints) ? caps.endpoints : [];
    const recon = caps.reconciliation || {};
    const orphanEndpoints = new Set(Array.isArray(recon.orphanEndpoints) ? recon.orphanEndpoints : []);
    const unconsumedEndpoints = new Set(Array.isArray(recon.unconsumedEndpoints) ? recon.unconsumedEndpoints : []);
    const missingProducers = Array.isArray(recon.missingProducers) ? recon.missingProducers : [];
    /* ── 行数据：声明端点 ∪ 运行态端点（并集，暴露「未声明」影子端点） ── */
    const rows = React.useMemo(() => {
        const out = [];
        for (const d of declared) {
            const p = String(d.path || '');
            const r = eps[p] || {};
            out.push({
                path: p, label: String(d.label || ''), consumers: Array.isArray(d.consumers) ? d.consumers : [],
                count: r.count || 0, errors: r.errors || 0,
                errRate: typeof r.errRate === 'number' ? r.errRate : 0,
                p50: r.p50 || 0, p95: r.p95 || 0, series: r.series || [],
                active: consumed.has(p), orphan: orphanEndpoints.has(p), undeclared: false,
            });
        }
        // 运行态出现但 manifest 未登记的端点 = 绕过单一事实源的调用（白盒断裂证据）
        for (const p of Object.keys(eps)) {
            if (declared.some(d => String(d.path) === p))
                continue;
            const r = eps[p] || {};
            out.push({
                path: p, label: '未在 manifest 声明', consumers: [],
                count: r.count || 0, errors: r.errors || 0, errRate: r.errRate || 0,
                p50: r.p50 || 0, p95: r.p95 || 0, series: r.series || [],
                active: true, orphan: false, undeclared: true,
            });
        }
        return out;
    }, [declared, eps, orphanEndpoints, consumed]);
    /* ── 过滤（文本 + 仅问题 + W2c 三态）+ 排序（表格视图） ── */
    const viewRows = React.useMemo(() => {
        let list = rows;
        const q = String(filter || '').trim().toLowerCase();
        if (q)
            list = list.filter(r => (r.path + ' ' + r.label).toLowerCase().includes(q));
        // 「问题」= 真实被调用过且慢/有错误，或绕过 manifest 的未声明端点。
        // 从未被调用的端点 p95=0 属于「未触达」，不是性能问题（否则 40+ 端点全算问题）。
        if (onlyProblems)
            list = list.filter(r => r.undeclared || (r.count > 0 && (r.p95 > 200 || r.errRate > 0.01)));
        // W2c 三态筛选：异常（漂移/孤儿/慢/错误）· 未消费（声明∧¬消费 的琥珀灯行）
        if (triFilter === 'abnormal')
            list = list.filter(r => r.undeclared || r.orphan || (r.count > 0 && (r.p95 > 200 || r.errRate > 0.01)));
        else if (triFilter === 'unconsumed')
            list = list.filter(r => !r.undeclared && !r.active);
        const dir = sortAsc ? 1 : -1;
        const copy = [...list];
        copy.sort((a, b) => {
            if (sortKey === 'path')
                return (sortAsc ? 1 : 1) * (a.path < b.path ? 1 : a.path > b.path ? -1 : 0);
            return dir * (((a[sortKey] || 0) - (b[sortKey] || 0)) || 0);
        });
        return copy;
    }, [rows, filter, onlyProblems, triFilter, sortKey, sortAsc]);
    const hist = tel.histogram || {};
    const alertsRows = Array.isArray(tel.alerts) ? tel.alerts : [];
    const topSlow = Array.isArray(tel.topSlow) ? tel.topSlow : [];
    const stages = Array.isArray(life && life.stages) ? life.stages : [];
    const lifeEvents = Array.isArray(life && life.events) ? life.events.slice(0, 12) : [];
    // cycle-24：ins 在取数完成前为 null，派生计算一律防御式读取（早退守卫在 hooks 之后才生效）
    const insSafe = ins || {};
    const essayAvg = (insSafe.essay && insSafe.essay.avgRatio) || 0;
    const examAvg = (insSafe.exam && insSafe.exam.avgRate) || 0;
    const essayN = (insSafe.essay && insSafe.essay.total) || 0;
    const examN = (insSafe.exam && insSafe.exam.total) || 0;
    const coverage = typeof tel.coverage === 'number' ? tel.coverage : (declared.length ? Object.keys(eps).length / declared.length : 0);
    const problemCount = rows.filter(r => r.undeclared || (r.count > 0 && (r.p95 > 200 || r.errRate > 0.01))).length;
    const maxP95 = Math.max.apply(null, [1].concat(rows.map(r => r.p95 || 0)));
    const th = { textAlign: 'left', padding: '7px 8px', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, whiteSpace: 'nowrap', borderBottom: '1px solid rgba(148,163,184,.3)' };
    const thSort = { ...th, cursor: 'pointer', userSelect: 'none' };
    const td = { padding: '6px 8px', fontSize: 11.5, borderBottom: '1px solid rgba(148,163,184,.12)', verticalAlign: 'middle' };
    const doSort = (key) => {
        if (sortKey === key)
            setSortAsc((a) => !a);
        else {
            setSortKey(key);
            setSortAsc(false);
        }
    };
    const sortHead = (key, label) => h('th', {
        style: Object.assign({}, thSort, { color: sortKey === key ? '#4f46e5' : 'var(--text-muted)' }),
        onClick: () => doSort(key),
        title: '点击按「' + label + '」排序',
    }, label + (sortKey === key ? (sortAsc ? ' ↑' : ' ↓') : ''));
    /* ── W2c 三态灯：单行三枚判定点（注册 / 生产 / 消费），title 携带判定依据 ── */
    const lamp = (color, title, key) => h('span', { key, title, style: { color, fontSize: 10, lineHeight: 1 } }, '●');
    const lamps = (r) => h('span', { style: { display: 'inline-flex', gap: 5, alignItems: 'center' } }, lamp(r.undeclared ? '#ef4444' : '#10b981', r.undeclared ? '注册：漂移——遥测出现但 manifest 未声明（绕过单一事实源）' : '注册：manifest 已声明', 'lp'), lamp(r.count > 0 ? '#10b981' : 'var(--text-faint)', r.count > 0 ? '生产：遥测请求数 ' + r.count + ' > 0' : '生产：零请求（从未被调用）', 'pp'), lamp(r.active ? '#10b981' : (r.undeclared ? '#10b981' : '#f59e0b'), r.active ? '消费：telemetry.endpoints 已触达' : (r.undeclared ? '消费：已触达（但未声明）' : '消费：注册未消费——遥测无样本'), 'cp'));
    /* ── 管理动作：刷新 / 导出诊断 / 复制摘要 ── */
    const doRefresh = () => {
        if (busy)
            return;
        setBusy(true);
        try {
            if (typeof onReload === 'function')
                onReload();
        }
        catch { }
        setTimeout(() => { setBusy(false); setLastAt(new Date()); }, 500);
    };
    const doExport = () => {
        try {
            const payload = {
                exportedAt: new Date().toISOString(),
                plugin: { id: (caps.plugin && caps.plugin.id) || 'kg', version: (caps.plugin && caps.plugin.version) || '?' },
                telemetry: {
                    uptimeSec: tel.uptimeSec || 0, totalRequests: tel.totalRequests || 0,
                    qpsWindow: tel.qpsWindow || 0, coverage, histogram: hist, alerts: alertsRows,
                },
                endpoints: rows.map(r => ({
                    path: r.path, label: r.label, count: r.count, errors: r.errors,
                    errRate: r.errRate, p50: r.p50, p95: r.p95, active: r.active, orphan: r.orphan, undeclared: r.undeclared,
                })),
                reconciliation: recon,
                lifecycle: life,
                workspaces: wsList,
                insight: ins,
            };
            const text = JSON.stringify(payload, null, 2);
            if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof document !== 'undefined') {
                const blob = new Blob([text], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'dsh-kg-diagnostics-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => { try {
                    URL.revokeObjectURL(url);
                }
                catch { } }, 800);
            }
        }
        catch { }
    };
    const doCopy = () => {
        try {
            const summary = rows
                .map(r => [r.path, r.count, 'p50=' + r.p50 + 'ms', 'p95=' + r.p95 + 'ms', 'err=' + (r.errRate * 100).toFixed(1) + '%', r.undeclared ? '未声明' : r.orphan ? '孤儿' : r.active ? '活跃' : '未触达'].join('\t'))
                .join('\n');
            if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText)
                navigator.clipboard.writeText(summary);
        }
        catch { }
    };
    const mgBtn = (label, fn, title) => h('button', {
        key: label, onClick: fn, title: title || label,
        style: { border: '1px solid rgba(148,163,184,.4)', background: 'rgba(255,255,255,.7)', color: 'var(--text-secondary)', borderRadius: 9, padding: '5px 11px', fontSize: 11.5, cursor: 'pointer', fontFamily: 'inherit' },
    }, label);
    /* ── R9 早退守卫：必须放在全部 hooks（含两个 useMemo）之后 —— 渲染期 hook 数量跨渲染恒定 ── */
    /* cycle-44：三态走 ui-kit 基建组件（样式口径单一事实源；早退位置不变，hook 数不变） */
    if (loading)
        return h(KgLoad, { flex: true });
    if (fetchErr || !data)
        return h(KgErr, { msg: fetchErr || '无数据', label: '白盒面板加载失败' });
    return h('div', {}, 
    /* ── 行 hover 高亮样式（React 内联样式写不了 :hover，注入一次作用域样式） ── */
    h('style', { key: 'obs-tb-style' }, '.kgobs-tb tbody tr:hover td{background:rgba(99,102,241,.055)}.kgobs-node{cursor:pointer}.kgobs-node:hover rect{stroke-width:2}'), 
    /* ── H 管理动作条 ── */
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12, padding: '8px 12px', borderRadius: 12, background: 'rgba(148,163,184,.08)', border: '1px solid rgba(148,163,184,.2)' } }, h('span', { style: { fontWeight: 800, fontSize: 12.5, color: 'var(--text-primary)' } }, '📡 白盒管理面板'), h('span', { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, '覆盖 ' + (coverage * 100).toFixed(0) + '% · ' + (lastAt ? '刷新于 ' + lastAt.toLocaleTimeString() : '实时')), h('div', { style: { marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' } }, mgBtn(busy ? '刷新中…' : '↻ 刷新', doRefresh, '重新拉取遥测/能力/生命周期'), mgBtn('⤓ 导出诊断', doExport, '下载完整诊断 JSON（仅本机数据，无凭据）'), mgBtn('⧉ 复制摘要', doCopy, '复制端点性能表为 TSV，便于贴给模型分析'))), 
    /* ── W2c 量化卡片区（面板顶部四指标卡，渐变数字） ── */
    h(ObsQuantCards, { tel, caps }), 
    /* ── cycle-15：延迟分位阶梯 × 吞吐四象限（可观测性量化升级；任一无数据自动隐藏该半区） ── */
    h(ObsGlassCard, { title: '📊 延迟分布 × 吞吐象限', accent: '#0ea5e9' }, h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 } }, h(ObsQuantLadder, { hist }), h(ObsScatter, { rows }))), 
    /* ── F 告警区（有告警才出现，避免视觉噪音）── */
    alertsRows.length
        ? h(ObsGlassCard, { title: '🚨 运行告警 · ' + alertsRows.length + ' 条', accent: '#ef4444' }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } }, alertsRows.slice(0, 8).map((a, i) => {
            const c = alertColor(a.level);
            return h('div', { key: 'al' + i, style: { display: 'flex', gap: 8, alignItems: 'flex-start', padding: '7px 10px', borderRadius: 9, background: c.bg, border: '1px solid ' + c.border } }, h('span', null, c.icon), h('span', { style: { fontSize: 11.5, color: c.fg, lineHeight: 1.6 } }, String(a.msg || '')));
        })))
        : null, 
    /* ── W2c 能力流三列图（注册→生产→消费 流动可视化） ── */
    h(ObsGlassCard, {
        title: '🔀 能力流 · 注册→生产→消费',
        accent: '#6366f1',
        extra: h('span', { style: { display: 'inline-flex', gap: 6, alignItems: 'center' } }, h('span', { style: G_TAG }, '注册 ' + declared.length), h('span', { style: G_TAG }, '生产 ' + nodesFilteredCount(eps)), h('span', { style: G_TAG }, '消费 ' + Object.keys(eps).length), unconsumedEndpoints.size ? h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(245,158,11,.12)', color: '#b45309' }) }, '● 未消费 ' + unconsumedEndpoints.size) : null, missingProducers.length ? h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(239,68,68,.12)', color: '#dc2626' }) }, '● 漂移 ' + missingProducers.length) : null),
    }, h(ObsFlowChart, { declared, eps })), 
    /* ── A 学习质量 ── */
    h(ObsGlassCard, { title: '📈 我的学习质量', accent: '#10b981' }, h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 10 } }, h(Stat, { v: essayN ? essayAvg + '%' : '—', l: '申论均分率 · ' + essayN + ' 次', color: essayAvg >= 60 ? '#10b981' : '#f59e0b' }), h(Stat, { v: examN ? examAvg + '%' : '—', l: '模考均分率 · ' + examN + ' 场', color: examAvg >= 60 ? '#10b981' : '#f59e0b' }), h(Stat, { v: (insSafe.essay && insSafe.essay.recent && insSafe.essay.recent.length) || 0, l: '近期申论记录' }), h(Stat, { v: (insSafe.exam && insSafe.exam.recent && insSafe.exam.recent.length) || 0, l: '近期模考记录' }))), 
    /* ── B 运行态 ── */
    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(104px,1fr))', gap: 8, marginBottom: 14 } }, h(Stat, { v: (tel.uptimeSec || 0) + 's', l: '运行时长' }), h(Stat, { v: tel.totalRequests || 0, l: '总请求' }), h(Stat, { v: tel.qpsWindow || 0, l: 'QPS(60s)' }), h(Stat, { v: (coverage * 100).toFixed(0) + '%', l: '端点覆盖', color: coverage > .7 ? '#10b981' : '#f59e0b' }), h(Stat, { v: (tel.activeEndpoints || Object.keys(eps).length) + '/' + (tel.declaredEndpoints || declared.length), l: '活跃/声明' }), h(Stat, { v: problemCount, l: '问题端点', color: problemCount ? '#ef4444' : '#10b981' }), h(Stat, { v: (hist.p95 || 0) + 'ms', l: '全局 p95', color: (hist.p95 || 0) > 200 ? '#f59e0b' : '#10b981' }), h(Stat, { v: (hist.max || 0) + 'ms', l: '最慢样本' })), 
    /* ── C 生命周期状态机 + W2c 事件泳道 + cycle-15 完成度环 + cycle-19 启动耗时量化 ── */
    h(ObsGlassCard, {
        title: '🔁 生命周期状态机',
        accent: '#0ea5e9',
        extra: h('span', { style: { display: 'inline-flex', gap: 6, alignItems: 'center' } }, typeof life.bootMs === 'number'
            ? h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(14,165,233,.12)', color: '#0369a1', fontFamily: 'monospace' }) }, '启动 ' + obsCumMs(life.bootMs))
            : null, h(ObsLifeRing, { life })),
    }, stages.length
        ? h('div', null, h('div', { style: { display: 'flex', alignItems: 'center', gap: 0, flexWrap: 'wrap', marginBottom: 12 } }, stages.map((s, i) => {
            const c = stageColor(s.state);
            const cum = obsCumMs(s.cumMs); // cycle-19 R-OBS-1：阶段到达耗时徽章（缺字段即空串降级）
            return h('div', { key: String(s.stage), style: { display: 'flex', alignItems: 'center' } }, h('div', {
                title: String(s.desc || '') + (s.at ? ' · ' + new Date(s.at).toLocaleTimeString() : '') + (cum ? ' · 启动后 ' + cum : ''),
                style: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 11px', borderRadius: 20, background: c.bg, color: c.fg, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' },
            }, h('i', { style: { width: 7, height: 7, borderRadius: '50%', background: c.dot, display: 'inline-block' } }), String(s.stage), s.state === 'done' ? ' ✓' : s.state === 'current' ? ' ●' : '', cum ? h('span', { style: { fontWeight: 500, fontSize: 9.5, opacity: .75, fontFamily: 'monospace' } }, cum) : null), i < stages.length - 1 ? h('span', { key: 'ar' + i, style: { color: '#cbd5e1', margin: '0 3px', fontSize: 11 } }, '→') : null);
        })), h(ObsLaneHeat, { life }), lifeEvents.length
            ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 190, overflowY: 'auto', marginTop: 8 } }, lifeEvents.map((e, i) => h('div', { key: 'ev' + i, style: { display: 'flex', gap: 8, fontSize: 10.5, color: 'var(--text-muted)', padding: '2px 0', borderBottom: '1px dashed rgba(148,163,184,.15)' } }, h('span', { style: { fontFamily: 'monospace', color: 'var(--text-faint)', flex: '0 0 62px' } }, String(e.ts || '').slice(11, 19)), h('span', { style: { fontWeight: 700, color: 'var(--text-secondary)' } }, String(e.event || '')), e.port ? h('span', null, ':' + e.port) : null, e.pid ? h('span', null, 'pid ' + e.pid) : null)))
            : null)
        : h('div', { style: { fontSize: 12, color: 'var(--text-faint)' } }, '生命周期端点未就绪（/api/lifecycle 未返回 stages）—— 服务可用，仅该卡片降级')), 
    /* ── C2 cycle-18 方法论链路（六模块覆盖热力条 + 检索命中率 + p50/p95） ── */
    h(ObsMethodologyCard, { hs13: hs }), 
    /* ── D 能力对账 + E 端点性能表（共用一张表，一屏看全；W2c 三态灯列） ── */
    h(ObsGlassCard, { title: '🧩 能力对账 × 端点性能（注册 → 生产 → 消费）', accent: '#6366f1' }, h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, fontSize: 10.5 } }, h('span', { style: G_TAG }, '声明 ' + declared.length), h('span', { style: G_TAG }, '活跃 ' + consumed.size), h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(239,68,68,.12)', color: '#dc2626' }) }, '孤儿 ' + orphanEndpoints.size), h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(245,158,11,.12)', color: '#b45309' }) }, '未触达 ' + unconsumedEndpoints.size), h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(239,68,68,.12)', color: '#dc2626' }) }, '漂移 ' + missingProducers.length), h('span', { style: Object.assign({}, G_TAG, { background: 'rgba(16,185,129,.12)', color: '#059669' }) }, '无问题 ' + Math.max(0, declared.length - orphanEndpoints.size))), rows.length
        ? h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 9, alignItems: 'center' } }, h('input', {
            value: filter, placeholder: '过滤端点路径 / 名称…',
            onChange: (e) => setFilter(e && e.target ? e.target.value : ''),
            'aria-label': '过滤端点',
            style: { flex: '1 1 180px', minWidth: 130, padding: '5px 10px', borderRadius: 8, border: '1px solid rgba(148,163,184,.35)', fontSize: 11.5, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'inherit' },
        }), h('button', { onClick: () => setOnlyProblems((v) => !v), style: Object.assign({}, G_BTN, onlyProblems ? G_BTN_ON : {}) }, onlyProblems ? '✓ 仅问题端点' : '仅问题端点'), 
        /* W2c 三态筛选 chips（与三态灯列联动） */
        ['all', 'abnormal', 'unconsumed'].map(k => h('button', {
            key: 'tf' + k, onClick: () => setTriFilter(k),
            style: Object.assign({}, G_BTN, triFilter === k ? G_BTN_ON : {}),
            title: k === 'all' ? '显示全部端点' : k === 'abnormal' ? '漂移/孤儿/慢/错误 端点' : '注册未消费（琥珀灯）端点',
        }, (triFilter === k ? '✓ ' : '') + (k === 'all' ? '全部' : k === 'abnormal' ? '异常' : '未消费'))), h('span', { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, viewRows.length + ' / ' + rows.length + ' 行'))
        : null, rows.length
        ? h('div', { style: { overflowX: 'auto' } }, h('table', { className: 'kgobs-tb', style: { width: '100%', borderCollapse: 'collapse', minWidth: 700 } }, h('thead', null, h('tr', null, sortHead('path', '端点'), h('th', { key: 'lamp', style: th, title: '三态灯：绿=通过 · 琥珀=注册未消费 · 红=漂移/未声明 · 灰=零请求未生产（悬停看点看判定依据）' }, '注册·生产·消费'), sortHead('count', '次数'), sortHead('p50', 'p50'), sortHead('p95', 'p95'), sortHead('errRate', '错误率'), h('th', { key: 'spark', style: th }, '延迟趋势'), h('th', { key: 'st', style: th }, '状态'))), h('tbody', null, viewRows.slice(0, 60).map(r => {
            const bad = r.p95 > 200 || r.errRate > 0.01;
            const statusBg = r.undeclared ? 'rgba(245,158,11,.15)' : r.orphan ? 'rgba(239,68,68,.15)' : r.active ? 'rgba(16,185,129,.15)' : 'rgba(148,163,184,.15)';
            const statusFg = r.undeclared ? '#b45309' : r.orphan ? '#dc2626' : r.active ? '#059669' : 'var(--text-muted)';
            const statusText = r.undeclared ? '未声明' : r.orphan ? '孤儿' : r.active ? '活跃' : '未触达';
            return h('tr', { key: r.path, style: { background: bad ? 'rgba(245,158,11,.045)' : 'transparent' } }, h('td', { style: Object.assign({}, td, { fontFamily: 'monospace', fontSize: 10.5 }) }, h('div', null, r.path), (r.label && r.label !== '未在 manifest 声明')
                ? h('div', { style: { fontSize: 9.5, color: 'var(--text-faint)', marginTop: 1, fontFamily: 'inherit' } }, r.label + ' · ' + r.consumers.length + ' 消费者')
                : null), h('td', { style: td }, lamps(r)), h('td', { style: td }, r.count), h('td', { style: Object.assign({}, td, { color: r.p50 > 100 ? '#b45309' : 'inherit' }) }, r.p50 ? r.p50 + 'ms' : '—'), h('td', { style: Object.assign({}, td, { fontWeight: bad ? 800 : 400, color: bad ? '#dc2626' : 'inherit' }) }, r.p95 ? r.p95 + 'ms' : '—'), h('td', { style: Object.assign({}, td, { color: r.errRate > 0.01 ? '#dc2626' : 'var(--text-faint)' }) }, r.errRate ? (r.errRate * 100).toFixed(1) + '%' : '0%'), h('td', { style: td }, h(Sparkline, { series: r.series, color: bad ? '#ef4444' : '#6366f1' })), h('td', { style: td }, h('span', { style: { background: statusBg, color: statusFg, padding: '2px 8px', borderRadius: 20, fontSize: 9.5, fontWeight: 700, whiteSpace: 'nowrap' } }, statusText)));
        }))))
        : h('div', { style: { fontSize: 12, color: 'var(--text-faint)' } }, '能力矩阵未就绪（/api/capabilities 未返回 endpoints）—— 服务可用，仅该卡片降级')), 
    /* ── E 慢端点 TOP（性能优先级直读） ── */
    topSlow.length
        ? h(ObsGlassCard, { title: '🐌 慢端点 TOP（p95 降序）', accent: '#f59e0b' }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } }, topSlow.slice(0, 6).map(r => h('div', { key: String(r.path), style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 } }, h('span', { style: { flex: '0 0 auto', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: 10.5 } }, String(r.path)), h('div', { style: { flex: 1 } }, h(Bar, { pct: Math.min(100, Math.round(((r.p95 || 0) / maxP95) * 100)), color: (r.p95 || 0) > 200 ? 'linear-gradient(135deg,#ef4444,#f87171)' : undefined })), h('span', { style: { flex: '0 0 66px', textAlign: 'right', color: 'var(--text-muted)', fontSize: 10.5 } }, (r.p95 || 0) + 'ms · ' + (r.count || 0) + '次')))))
        : null, 
    /* ── G 命名空间清单 ── */
    h(ObsGlassCard, { title: '🗂 工作区命名空间 · ' + wsList.length + ' 个', accent: '#8b5cf6' }, wsList.length
        ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 170, overflowY: 'auto' } }, wsList.slice(0, 40).map((w, i) => h('span', {
            key: String(w.ns || w.label || i),
            title: '答题 ' + (w.answered || 0) + ' · 正确率 ' + (w.rate || 0) + '%',
            style: Object.assign({}, G_TAG, { fontFamily: 'monospace', fontSize: 10 }),
        }, String(w.ns || w.label || '?') + ' · D' + (w.day || 1) + ' · ' + (w.answered || 0) + '题')))
        : h('div', { style: { fontSize: 12, color: 'var(--text-faint)' } }, '命名空间端点未就绪（/api/workspaces）—— 服务可用，仅该卡片降级')), 
    /* ── H 数据域就绪矩阵（cycle-61 v9：统一数据层的可见面） ── */
    (() => {
        const dd = (data && data.domains) || null;
        if (!dd || !Array.isArray(dd.domains) || !dd.domains.length) {
            return h(ObsGlassCard, { title: '🗄 数据域就绪矩阵', accent: '#0ea5e9' }, h('div', { style: { fontSize: 12, color: 'var(--text-faint)' } }, '数据域端点未就绪（/api/data-domains）—— 服务可用，仅该卡片降级'));
        }
        const readyN = dd.domains.filter((d) => d.ready).length;
        return h(ObsGlassCard, { title: '🗄 数据域就绪矩阵 · ' + readyN + '/' + dd.domains.length + ' 就绪（单一 .kaogong.db）', accent: '#0ea5e9' }, h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8, marginBottom: 10 } }, dd.domains.map((d) => h('div', {
            key: String(d.id),
            style: {
                background: 'rgba(148,163,184,.08)', borderRadius: 10, padding: '8px 10px',
                border: '1px solid ' + (d.ready ? 'rgba(16,185,129,.35)' : (d.ingesting ? 'rgba(245,158,11,.4)' : 'rgba(148,163,184,.2)')),
            },
        }, h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } }, h('span', { style: { fontWeight: 700, fontSize: 12 } }, String(d.label || d.id)), h('span', {
            style: {
                marginLeft: 'auto', fontSize: 9.5, fontWeight: 700, padding: '1px 6px', borderRadius: 10,
                background: d.ready ? 'rgba(16,185,129,.15)' : (d.ingesting ? 'rgba(245,158,11,.18)' : 'rgba(148,163,184,.18)'),
                color: d.ready ? '#047857' : (d.ingesting ? '#b45309' : 'var(--text-muted)'),
            },
        }, d.ready ? '就绪' : (d.ingesting ? '入库中' : '未入库'))), h('div', { style: { fontSize: 10, color: 'var(--text-faint)', marginTop: 4, lineHeight: 1.6 } }, String(d.desc || '')), (d.details || []).length
            ? h('div', { style: { fontSize: 9.5, color: 'var(--text-muted)', marginTop: 3, fontFamily: 'monospace' } }, d.details.map((x) => `${x.table}=${x.rows}`).join(' · '))
            : null))), dd.pending && dd.pending.length
            ? h('div', { style: { fontSize: 10.5, color: '#b45309', lineHeight: 1.7 } }, '待装/待建：' + dd.pending.map((p) => `${p.label}（${(p.sources || []).join('/')}）`).join('；') +
                ' —— 到「📦 题库管理」安装后在「🗄️ 统一题库」重建即可')
            : null, dd.quality && dd.quality.hint
            ? h('div', { style: { fontSize: 10.5, color: 'var(--text-muted)', marginTop: 6 } }, String(dd.quality.hint))
            : null);
    })(), 
    /* ── I 缓存白盒（cycle-61 v9：命中率/快照/失效图） ── */
    (() => {
        const ck = (data && data.cache) || null;
        if (!ck || !Array.isArray(ck.domains)) {
            return h(ObsGlassCard, { title: '⚡ 统一缓存', accent: '#6366f1' }, h('div', { style: { fontSize: 12, color: 'var(--text-faint)' } }, '缓存端点未就绪（/api/cache）—— 服务可用，仅该卡片降级'));
        }
        const active = ck.domains.filter((d) => (d.hits + d.misses) > 0);
        return h(ObsGlassCard, { title: '⚡ 统一缓存 · ' + active.length + ' 域活跃 / ' + ck.slots + ' 槽', accent: '#6366f1' }, active.length
            ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5 } }, active.slice(0, 10).map((d) => h('div', { key: String(d.domain), style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 } }, h('span', { style: { flex: '0 0 92px', fontFamily: 'monospace', fontSize: 10.5 } }, String(d.domain)), h('div', { style: { flex: 1 } }, h(Bar, { pct: d.hitRate == null ? 0 : d.hitRate })), h('span', { style: { flex: '0 0 128px', textAlign: 'right', color: 'var(--text-muted)', fontSize: 10 } }, (d.hitRate == null ? '—' : d.hitRate + '%') + ' · ' + d.hits + '/' + (d.hits + d.misses) +
                (d.snapshot ? ' · 快照' : '') + ' · ' + d.entries + ' 槽'))))
            : h('div', { style: { fontSize: 11.5, color: 'var(--text-faint)' } }, '尚无缓存访问（未访问过的域不臆造命中率——hits/misses 均为 0）'), h('div', { style: { fontSize: 10, color: 'var(--text-faint)', marginTop: 8, lineHeight: 1.7 } }, '失效图：' + Object.keys(ck.invalidationGraph || {}).map(k => k + '→' + (ck.invalidationGraph[k] || []).join('/')).join('；')), h('div', { style: { fontSize: 10, color: 'var(--text-faint)', marginTop: 2, lineHeight: 1.7 } }, '本地快照订阅者：' + ((ck.subscribers || []).join(' · ') || '无')));
    })(), 
    /* ── 白盒口径说明 ── */
    h('div', { style: { fontSize: 10.5, color: 'var(--text-faint)', lineHeight: 1.8, marginTop: 4 } }, '口径：p50/p95 = 每端点最近 100 次请求的环形样本百分位；覆盖 = 运行态被触达端点数 / 声明端点数；', '孤儿 = 声明了但能力图上无人消费（矩阵断裂点）；「未声明」= 运行态出现但 manifest 未登记（绕过单一事实源的证据）；', '三态 = 声明集 × 遥测集 的集合运算（绿=声明∧消费 · 琥珀=声明∧¬消费 · 红=消费∧¬声明），与 reconciliation 口径一致；', '量化卡：SLO=p95<200ms 占比 · 错误预算=1−Σerr/Σreq · 健康度=对账四率加权派生（cap 无现成 health 字段时不读 /api/graph，保持单端点数据源）。'));
}
/** 生产列计数徽章辅助：遥测请求数 >0 的端点数（W2c「生产」判定口径） */
function nodesFilteredCount(eps) {
    let n = 0;
    for (const p of Object.keys(eps || {})) {
        const e = (eps || {})[p];
        if (e && (e.count || 0) > 0)
            n++;
    }
    return n;
}
    __kgM('client/views/obs-view', { NativeObsView })

    /* ════════════ 模块 client/views/repos-view（拓扑序依赖在前） ════════════ */
/**
 * repos-view.ts — NativeReposView 原始题库管理面板（cycle-16 一键式安装）
 *
 * 背景：npm/GitHub 单独发布时插件不含题库数据（15 仓库 GB 级）。本视图把
 * 「装数据」变成宿主内一键操作：必选/推荐/可选分级卡片 + 克隆/更新/删除 +
 * 实时作业日志 + 目录浏览 + 数据根与镜像代理自定义。
 * 设计纪律（继承 obs-view）：
 *  ① 所有接口字段视为可选，缺失即卡片级降级，绝不 role="alert"；
 *  ② hook 全部在组件顶部、数量恒定（R9）；事件一律 onClick 驼峰（R6）；
 *  ③ 顶层名全部 Rp* 前缀（combo 单作用域防重名，教训⑨）；
 *  ④ 作业轮询：有 running 作业时 2s 一次，无作业自动停表（省电停帧同构理念）。
 */
/** tier 元数据（颜色/文案/排序；与 server REPOS_META.tier 词表同源） */
const RP_TIERS = {
    required: { label: '必选', color: '#ef4444', tip: '核心视图硬依赖：行测刷题/方法论/图形推理（约 363MB）' },
    recommended: { label: '推荐', color: '#f59e0b', tip: '真题卷/整卷模考/申论评改/深度题库依赖（约 746MB）' },
    optional: { label: '可选', color: '#6366f1', tip: '增强素材，按需拉取避免一次下载过大' },
};
const RP_TIER_ORDER = ['required', 'recommended', 'optional'];
/** cycle-20 G6：健康巡检徽章（与 server repoState.health 词表同源；字段缺失降级为「未知」） */
const RP2_HEALTH = {
    ok: { text: '健康', color: '#059669', bg: 'rgba(16,185,129,.12)' },
    empty: { text: '空仓库', color: '#b45309', bg: 'rgba(245,158,11,.14)' },
    'half-clone': { text: '半成品', color: '#b45309', bg: 'rgba(245,158,11,.14)' },
    'no-git': { text: '缺 .git', color: '#dc2626', bg: 'rgba(239,68,68,.12)' },
    absent: { text: '未安装', color: 'var(--text-muted)', bg: 'rgba(148,163,184,.12)' },
};
/** 最近更新时间人读化（lastCommitAt 毫秒；缺失/无效 → 空串由调用方降级） */
function rp2Ago(ms) {
    const v = Number(ms);
    if (!isFinite(v) || v <= 0)
        return '';
    const d = Math.floor((Date.now() - v) / 86400000);
    if (d <= 0)
        return '今天更新';
    if (d === 1)
        return '昨天更新';
    if (d < 30)
        return d + ' 天前更新';
    if (d < 365)
        return Math.floor(d / 30) + ' 个月前更新';
    return Math.floor(d / 365) + ' 年前更新';
}
/** 字节数人读化（磁盘可用空间；null 降级） */
function rp2Size(mb) {
    const v = Number(mb);
    if (!isFinite(v) || v < 0)
        return '';
    return v >= 1024 ? (v / 1024).toFixed(1) + ' GB' : Math.round(v) + ' MB';
}
/** 状态徽章（present/isGit/job 三源合成） */
function rpBadge(r) {
    if (r.job && r.job.state === 'running')
        return { text: r.job.action === 'clone' ? '⬇ 下载中…' : '🔄 更新中…', bg: 'rgba(99,102,241,.14)', fg: '#4f46e5' };
    if (r.job && r.job.state === 'failed')
        return { text: '❌ 失败', bg: 'rgba(239,68,68,.12)', fg: '#dc2626' };
    if (r.job && r.job.state === 'canceled')
        return { text: '⏹ 已取消', bg: 'rgba(148,163,184,.15)', fg: 'var(--text-muted)' };
    if (r.present && r.isGit)
        return { text: '✅ 已安装', bg: 'rgba(16,185,129,.12)', fg: '#059669' };
    if (r.present && !r.isGit)
        return { text: '⚠ 非 git 目录', bg: 'rgba(245,158,11,.14)', fg: '#b45309' };
    return { text: '○ 未安装', bg: 'rgba(148,163,184,.12)', fg: 'var(--text-muted)' };
}
/** 作业日志尾部折叠块 */
function RpJobLog({ job }) {
    const [open, setOpen] = React.useState(false);
    if (!job || (!job.log || !job.log.length) && !job.error)
        return null;
    return (React.createElement("div", { style: { marginTop: 6 } },
        React.createElement("button", { style: KV_BTN, onClick: () => setOpen((v) => !v) }, open ? '▾ 收起日志' : '▸ 查看日志'),
        open ? React.createElement("div", { style: { marginTop: 4, maxHeight: 140, overflowY: 'auto', background: 'rgba(15,23,42,.05)', borderRadius: 8, padding: '6px 9px', fontFamily: 'monospace', fontSize: 10, lineHeight: 1.6, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' } },
            job.error ? '错误: ' + job.error + '\n' : '',
            (job.log || []).join('\n')) : null));
}
/** 外链小按钮（target=_blank + rel 安全；字段缺失即不渲染该项） */
function rpLinkBtn(url, label, title) {
    if (!url || typeof url !== 'string')
        return null;
    return (React.createElement("a", { href: url, target: "_blank", rel: "noreferrer noopener", title: title || url, style: { ...KV_BTN, display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' } }, label + ' ↗'));
}
/** 「关于本项目」卡：本插件 GitHub 仓库/Release/Issue/npm 跳转 + 版本徽章（self 元数据缺失整卡隐藏） */
function RpAboutProject({ self }) {
    if (!self || typeof self !== 'object' || !self.repo)
        return null;
    return (React.createElement("div", { style: {
            display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap',
            marginBottom: 14, padding: '10px 14px', borderRadius: 12,
            background: 'linear-gradient(135deg,rgba(99,102,241,.08),rgba(20,184,166,.06))',
            border: '1px solid rgba(99,102,241,.22)',
        } },
        React.createElement("span", { style: { fontWeight: 800, fontSize: 12.5, color: 'var(--text-primary)' } }, '🧭 关于本项目 · ' + (self.name || 'dsh-kg')),
        self.version ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#059669' } }, 'v' + self.version) : null,
        self.desc ? React.createElement("span", { style: { fontSize: 11, color: 'var(--text-muted)', flex: '1 1 200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: self.desc }, self.desc) : null,
        React.createElement("span", { style: { marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' } },
            rpLinkBtn(self.repo, 'GitHub 仓库', '项目主页与源码'),
            rpLinkBtn(self.releases, 'Release', '版本发布记录（含更新说明）'),
            rpLinkBtn(self.issues, '反馈 Issue', '问题反馈与功能建议'),
            rpLinkBtn(self.npm, 'npm', 'npm 包页面'),
            rpLinkBtn(self.repo ? self.repo + '#-致敬上游全部数据与成果归原作者' : '', '上游致谢', '15 个数据仓库与原作者列表'))));
}
function NativeReposView({ api }) {
    /* ── hooks 顶部恒定：state×5 + effect×2 + callback×4 ── */
    const [dl, setDl] = React.useState(null); // cycle-21 W1：数据位置白盒（/api/data-location）
    const [data, setData] = React.useState(null);
    const [err, setErr] = React.useState('');
    const [busyKey, setBusyKey] = React.useState('');
    const [browse, setBrowse] = React.useState(null); // { key, sub, items, total, truncated, error? }
    const [cfgDraft, setCfgDraft] = React.useState({ root: '', mirror: '' });
    const [batch, setBatch] = React.useState(null); // cycle-20 G2：一键批量安装进度 { id,state,items,done,total }
    const [jobsOpen, setJobsOpen] = React.useState(false); // cycle-20 G3：最近作业折叠开关
    const aliveRef = React.useRef(true);
    const pollRef = React.useRef(null);
    const batchRef = React.useRef(null);
    const load = React.useCallback(async () => {
        try {
            const d = await api('/repos');
            if (!aliveRef.current)
                return;
            setData(d);
            setErr('');
            setCfgDraft({ root: (d && d.root) || '', mirror: (d && d.mirror) || '' });
        }
        catch (e) {
            if (aliveRef.current)
                setErr(String((e && e.message) || e));
        }
    }, [api]);
    React.useEffect(() => {
        aliveRef.current = true;
        load();
        // cycle-21 W1：数据位置白盒卡数据（一次性；迁移状态/包内残留透出）
        api('/data-location').then((d) => { if (aliveRef.current)
            setDl(d); }).catch(() => { });
        return () => { aliveRef.current = false; try {
            if (pollRef.current)
                clearInterval(pollRef.current);
        }
        catch { } };
    }, [load]);
    /** cycle-20 G2：批次进度轮询（仅批次运行时；读到 done 即停） */
    const pollBatch = React.useCallback(async (id) => {
        try {
            const d = await api('/repos/batch?id=' + encodeURIComponent(id));
            if (!aliveRef.current || !d || !d.batch)
                return;
            setBatch(d.batch);
            if (d.batch.state !== 'running') {
                batchRef.current = null;
                load();
            }
        }
        catch { /* 批次查询失败不打断主面板 */ }
    }, [api, load]);
    // 轮询：存在 running 作业或未完成批次 → 2s 刷新一次；全部结束自动清表（省电）
    React.useEffect(() => {
        const running = (data && data.summary && data.summary.running > 0) || (batch && batch.state === 'running');
        if (!running) {
            if (pollRef.current) {
                clearInterval(pollRef.current);
                pollRef.current = null;
            }
            return;
        }
        if (pollRef.current)
            return;
        pollRef.current = setInterval(() => { load(); if (batchRef.current)
            pollBatch(batchRef.current); }, 2000);
        return () => { if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
        } };
    }, [data, batch, load]);
    const post = React.useCallback(async (path, body) => {
        setBusyKey('');
        try {
            const r = await api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            if (r && r.error)
                setErr(r.error);
            await load();
            return r;
        }
        catch (e) {
            setErr(String((e && e.message) || e));
            return null;
        }
    }, [api, load]);
    const doInstall = (key) => { setBusyKey(key); post('/repos/install', { key }); };
    /** cycle-20 G2：一键批量安装必选——单次请求交给服务端队列，UI 只跟踪 batchId 进度 */
    const doInstallBatch = async () => {
        setErr('');
        try {
            const r = await api('/repos/install-batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
            if (r && r.error) {
                setErr(r.error);
                return;
            }
            if (r && r.batch) {
                setBatch(r.batch);
                batchRef.current = r.batchId;
            }
            await load();
        }
        catch (e) {
            setErr(String((e && e.message) || e));
        }
    };
    const doCancel = (key) => post('/repos/cancel', { key });
    /** cycle-20 G4：一键切回旧数据根（消解「换根后数据消失」恐慌） */
    const doSwitchBack = (root) => post('/repos/config', { root });
    const doRemove = (key) => {
        if (!window.confirm('确定删除本地目录 ' + key + '？（仅删除已下载数据，不影响学习进度）'))
            return;
        post('/repos/remove', { key });
    };
    const doBrowse = async (key, sub) => {
        try {
            const d = await api('/repos/browse?key=' + encodeURIComponent(key) + (sub ? '&sub=' + encodeURIComponent(sub) : ''));
            setBrowse(Object.assign({ key, sub }, d));
        }
        catch (e) {
            setBrowse({ key, sub, error: String((e && e.message) || e), items: [] });
        }
    };
    /* ── 数据未达/空态骨架（先过完全部 hooks 再降级返回） ── */
    if (!data) {
        return (React.createElement("div", null, err
            ? React.createElement(Card, { title: "\uD83D\uDCE6 \u539F\u59CB\u9898\u5E93\u7BA1\u7406" },
                React.createElement("div", { style: { fontSize: 12, color: '#b45309' } }, '状态端点未就绪：' + err + '（服务可用时自动恢复）'))
            : React.createElement(KgLoad, { label: "\u8BFB\u53D6\u9898\u5E93\u72B6\u6001\u2026", pad: 40 })));
    }
    const repos = Array.isArray(data.repos) ? data.repos : [];
    const sum = data.summary || {};
    const grouped = {};
    for (const t of RP_TIER_ORDER)
        grouped[t] = repos.filter(r => r.tier === t);
    const requiredReady = (sum.requiredMissing || []).length === 0;
    const btn = (label, on, fn, style) => (React.createElement("button", { key: String(label), onClick: fn, style: Object.assign({}, KV_BTN, style || {}) }, label));
    return (React.createElement("div", null,
        err ? React.createElement("div", { style: { fontSize: 11.5, color: '#b45309', marginBottom: 8 } }, '⚠ ' + err) : null,
        React.createElement(RpAboutProject, { self: data.self }),
        dl ? React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12, padding: '8px 12px', borderRadius: 10, background: 'rgba(16,185,129,.06)', border: '1px solid rgba(16,185,129,.2)' } },
            React.createElement("span", { style: { fontWeight: 700, fontSize: 11.5, color: '#065f46' } }, "\uD83D\uDEE1 \u6570\u636E\u5B89\u5168"),
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '用户数据根: ' + String(dl.userDataRoot || '—')),
            React.createElement("span", { style: { ...KV_TAG, fontSize: 10 } }, '来源: ' + String(dl.source || '—')),
            dl.migration && dl.migration.status
                ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: dl.migration.status === 'failed' ? 'rgba(239,68,68,.12)' : 'rgba(16,185,129,.12)', color: dl.migration.status === 'failed' ? '#dc2626' : '#059669' } }, '迁移: ' + dl.migration.status + (dl.migration.movedCount ? '（' + dl.migration.movedCount + ' 项）' : ''))
                : null,
            dl.migration && dl.migration.status === 'failed' && dl.migration.failedItem
                ? React.createElement("span", { style: { fontSize: 10.5, color: '#b45309' }, title: dl.migration.failedItem }, '⚠ ' + String(dl.migration.failedItem).slice(0, 50))
                : null,
            Array.isArray(dl.pkgResidual) && dl.pkgResidual.length
                ? React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(245,158,11,.12)', color: '#b45309' }, title: "\u5305\u5185\u4ECD\u5B58\u6709\u65E7\u6570\u636E\uFF08\u8FC1\u79FB\u5931\u8D25\u964D\u7EA7\uFF0C\u6E90\u6570\u636E\u5DF2\u4FDD\u7559\uFF09" }, '包内残留: ' + dl.pkgResidual.join('、'))
                : React.createElement("span", { style: { ...KV_TAG, fontSize: 10, background: 'rgba(16,185,129,.12)', color: '#059669' } }, "\u5305\u5185\u65E0\u7528\u6237\u6570\u636E \u2713")) : null,
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginBottom: 14 } },
            React.createElement(Stat, { v: (sum.present || 0) + '/' + (sum.total || 0), l: "\u4ED3\u5E93\u5C31\u7EEA", color: requiredReady ? '#10b981' : '#ef4444' }),
            React.createElement(Stat, { v: sum.requiredMissing && sum.requiredMissing.length ? sum.requiredMissing.length : 0, l: "\u5FC5\u9009\u7F3A\u5931", color: sum.requiredMissing && sum.requiredMissing.length ? '#ef4444' : '#10b981' }),
            React.createElement(Stat, { v: sum.running || 0, l: "\u8FDB\u884C\u4E2D\u4F5C\u4E1A", color: (sum.running || 0) ? '#6366f1' : undefined }),
            sum.health ? React.createElement(Stat, { v: (sum.health.ok || 0) + '/' + (sum.present || 0), l: "\u5065\u5EB7\u4ED3\u5E93", color: (sum.health['no-git'] || sum.health['half-clone'] || sum.health.empty) ? '#f59e0b' : '#10b981' }) : null,
            data.diskFreeMB != null ? React.createElement(Stat, { v: rp2Size(data.diskFreeMB), l: "\u53EF\u7528\u7A7A\u95F4", color: data.diskFreeMB < 1024 ? '#f59e0b' : undefined }) : null,
            data.git === false ? React.createElement(Stat, { v: "\u2717", l: "git \u4E0D\u53EF\u7528", color: "#ef4444" }) : React.createElement(Stat, { v: "\u2713", l: "git \u53EF\u7528", color: "#10b981" })),
        data.previousRoot && data.previousRootRepos > 0
            ? React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12, padding: '8px 12px', borderRadius: 10, background: 'rgba(245,158,11,.08)', border: '1px solid rgba(245,158,11,.25)' } },
                React.createElement("span", { style: { fontSize: 11.5, color: '#92400e' } }, 'ℹ 上一个数据根 ' + String(data.previousRoot) + ' 仍有 ' + data.previousRootRepos + ' 个仓库（数据未删除，只是当前根不指向它）'),
                btn('↩ 切回旧根', false, () => doSwitchBack(String(data.previousRoot))))
            : null,
        React.createElement(Card, { title: "\uD83D\uDDC2 \u6570\u636E\u6839\u4E0E\u955C\u50CF\u4EE3\u7406" },
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 } },
                React.createElement("span", { style: KV_TAG }, '生效根: ' + String(data.root || '—')),
                data.rootSource ? React.createElement("span", { style: KV_TAG }, '来源: ' + data.rootSource) : null),
            React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 } },
                React.createElement("input", { value: cfgDraft.root, placeholder: "\u81EA\u5B9A\u4E49\u6570\u636E\u6839\u76EE\u5F55\uFF08\u7EDD\u5BF9\u8DEF\u5F84\uFF0C\u7559\u7A7A=\u81EA\u52A8\uFF09", onChange: (e) => setCfgDraft((c) => Object.assign({}, c, { root: e.target.value })), style: { flex: '1 1 240px', padding: '6px 10px', borderRadius: 8, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 12, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }),
                btn('保存根目录', false, () => post('/repos/config', { root: cfgDraft.root }))),
            React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                React.createElement("input", { value: cfgDraft.mirror, placeholder: "\u955C\u50CF\u524D\u7F00\uFF08\u5982 https://gh-proxy.com/\uFF09\uFF0C\u7559\u7A7A=\u76F4\u8FDE", onChange: (e) => setCfgDraft((c) => Object.assign({}, c, { mirror: e.target.value })), style: { flex: '1 1 240px', padding: '6px 10px', borderRadius: 8, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 12, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'var(--text-primary,#0f172a)' } }),
                btn('保存镜像', false, () => post('/repos/config', { mirror: cfgDraft.mirror }))),
            React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 6 } }, "\u955C\u50CF\u524D\u7F00\u5BF9 clone/pull \u540C\u65F6\u751F\u6548\uFF1B\u56FD\u5185\u7F51\u7EDC\u5EFA\u8BAE https://gh-proxy.com/")),
        !requiredReady
            ? React.createElement(Card, { title: "\uD83D\uDE80 \u4E00\u952E\u5B89\u88C5\u5FC5\u9009\u5305" },
                React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 } }, '缺失必选：' + (sum.requiredMissing || []).join('、') + ' —— 装完即可用刷题 / 方法论 / 图推三大核心视图'),
                React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginBottom: 8 } }, "\u56FD\u5185\u7F51\u7EDC\u5EFA\u8BAE\u5148\u5728\u4E0A\u65B9\u300C\u955C\u50CF\u4EE3\u7406\u300D\u586B https://gh-proxy.com/ \u518D\u5B89\u88C5\uFF1B\u5404\u4ED3\u5E93\u4F53\u79EF\u89C1\u4E0B\u65B9\u5206\u7EA7\u5217\u8868\u3002"),
                React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
                    btn('🚀 一键安装全部必选', false, doInstallBatch, { background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, padding: '7px 16px', fontWeight: 700 }),
                    React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, "\u670D\u52A1\u7AEF\u961F\u5217\u5316\uFF08\u5E76\u53D1 2\uFF09\uFF0C\u65E0\u9700\u9010\u4E2A\u70B9\u51FB")),
                batch ? React.createElement("div", { style: { marginTop: 10, padding: '8px 10px', borderRadius: 9, background: 'rgba(99,102,241,.06)', border: '1px solid rgba(99,102,241,.18)' } },
                    React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 11.5, fontWeight: 700, color: '#4338ca', marginBottom: 6 } }, '📦 批次 ' + String(batch.id || '').slice(0, 12) + ' · ' + (batch.state === 'running' ? '进行中' : '已结束') + ' · ' + (batch.done || 0) + '/' + (batch.total || 0)),
                    React.createElement("div", { style: { height: 6, borderRadius: 3, background: 'rgba(148,163,184,.25)', overflow: 'hidden' } },
                        React.createElement("i", { style: { display: 'block', height: '100%', width: (batch.total ? Math.round((batch.done || 0) / batch.total * 100) : 0) + '%', background: 'linear-gradient(90deg,#6366f1,#8b5cf6)', borderRadius: 3 } })),
                    React.createElement("div", { style: { display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 } }, (batch.items || []).map((it) => React.createElement("span", { key: it.key, style: { ...KV_TAG, fontSize: 9.5, background: it.state === 'done' ? 'rgba(16,185,129,.12)' : it.state === 'failed' || it.state === 'skipped' ? 'rgba(239,68,68,.12)' : 'rgba(148,163,184,.14)', color: it.state === 'done' ? '#059669' : it.state === 'failed' || it.state === 'skipped' ? '#dc2626' : 'var(--text-secondary)' }, title: it.error || '' }, it.key + ' ' + it.state)))) : null)
            : null,
        Array.isArray(data.recentJobs) && data.recentJobs.length
            ? React.createElement(Card, { title: '🕘 最近作业 · ' + data.recentJobs.length + ' 条' },
                React.createElement("button", { style: KV_BTN, onClick: () => setJobsOpen((v) => !v) }, jobsOpen ? '▾ 收起' : '▸ 展开历史'),
                jobsOpen ? React.createElement("div", { style: { marginTop: 6 } }, data.recentJobs.map((j, i) => React.createElement("div", { key: 'rj' + i, style: { display: 'flex', gap: 8, flexWrap: 'wrap', padding: '4px 0', borderBottom: '1px dashed rgba(148,163,184,.15)', fontSize: 10.5, color: 'var(--text-muted)' } },
                    React.createElement("span", { style: { fontFamily: 'monospace', minWidth: 130 } }, String(j.key || '?')),
                    React.createElement("span", { style: { color: j.state === 'done' ? '#059669' : j.state === 'failed' ? '#dc2626' : 'var(--text-secondary)', fontWeight: 700 } }, j.state + ' · ' + String(j.action || '')),
                    React.createElement("span", null, (j.elapsedSec || 0) + 's'),
                    j.error ? React.createElement("span", { style: { color: '#b45309' }, title: j.error }, '⚠ ' + String(j.error).slice(0, 60)) : null))) : null)
            : null,
        RP_TIER_ORDER.map(tier => {
            const CardEl = Card;
            return React.createElement(CardEl, { key: 'tier-' + tier, title: (RP_TIERS[tier].label) + ' · ' + grouped[tier].length + ' 个（' + tier + '）' },
                React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginBottom: 8 } }, RP_TIERS[tier].tip),
                grouped[tier].map((r) => {
                    const b = rpBadge(r);
                    const running = r.job && r.job.state === 'running';
                    return (React.createElement("div", { key: r.key, style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '7px 0', borderBottom: '1px dashed rgba(148,163,184,.18)' } },
                        React.createElement("span", { style: { width: 8, height: 8, borderRadius: '50%', background: RP_TIERS[tier].color, flexShrink: 0 } }),
                        React.createElement("span", { title: r.desc, style: { fontWeight: 700, fontSize: 12, minWidth: 150 } }, r.key),
                        React.createElement("span", { style: { ...KV_TAG, background: b.bg, color: b.fg } }, b.text),
                        r.size ? React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, r.size) : null,
                        r.present ? React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, r.files + ' 项') : null,
                        r.health && r.health !== 'ok' && r.present
                            ? React.createElement("span", { style: { ...KV_TAG, fontSize: 9.5, background: (RP2_HEALTH[r.health] || RP2_HEALTH.absent).bg, color: (RP2_HEALTH[r.health] || RP2_HEALTH.absent).color } }, (RP2_HEALTH[r.health] || RP2_HEALTH.absent).text)
                            : null,
                        rp2Ago(r.lastCommitAt) ? React.createElement("span", { style: { fontSize: 9.5, color: 'var(--text-faint)' } }, rp2Ago(r.lastCommitAt)) : null,
                        React.createElement("span", { style: { marginLeft: 'auto', display: 'flex', gap: 5, flexWrap: 'wrap' } },
                            running ? btn('⏹ 取消', false, () => doCancel(r.key)) : null,
                            !running ? btn(busyKey === r.key ? '…' : (r.present && r.isGit ? '🔄 更新' : '⬇ 安装'), false, () => doInstall(r.key), r.present && r.isGit ? {} : { background: 'rgba(99,102,241,.1)', color: '#4f46e5', borderColor: 'rgba(99,102,241,.4)', fontWeight: 700 }) : null,
                            r.present ? btn('👁 浏览', false, () => doBrowse(r.key, '')) : null,
                            r.present ? btn('🗑 删除', false, () => doRemove(r.key)) : null,
                            r.upstream ? React.createElement("a", { href: r.upstream, target: "_blank", rel: "noreferrer", title: "\u4E0A\u6E38\u4ED3\u5E93\uFF08\u81F4\u656C\u539F\u4F5C\u8005\uFF09", style: { fontSize: 11, color: '#6366f1', textDecoration: 'none', alignSelf: 'center' } }, "\u2197") : null),
                        React.createElement(RpJobLog, { job: r.job })));
                }));
        }),
        browse
            ? React.createElement(Card, { title: '👁 浏览 · ' + browse.key + (browse.sub ? ' / ' + browse.sub : '') },
                browse.error ? React.createElement("div", { style: { fontSize: 12, color: '#b45309' } }, browse.error) : null,
                browse.sub ? React.createElement("div", { style: { marginBottom: 6 } }, btn('← 上级', false, () => doBrowse(browse.key, browse.sub.split('/').slice(0, -1).join('/')))) : null,
                (browse.items || []).map((it) => React.createElement("div", { key: it.name, style: { display: 'flex', gap: 8, alignItems: 'center', padding: '3px 2px', borderBottom: '1px solid rgba(148,163,184,.1)', fontSize: 11.5, cursor: it.dir ? 'pointer' : 'default' }, onClick: it.dir ? () => doBrowse(browse.key, (browse.sub ? browse.sub + '/' : '') + it.name) : undefined },
                    React.createElement("span", { style: { width: 18, textAlign: 'center' } }, it.dir ? '📁' : '·'),
                    React.createElement("span", { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, it.name),
                    !it.dir && it.size != null ? React.createElement("span", { style: { color: 'var(--text-faint)', fontSize: 10 } }, it.size > 1048576 ? (it.size / 1048576).toFixed(1) + 'MB' : it.size > 1024 ? (it.size / 1024).toFixed(1) + 'KB' : it.size + 'B') : null)),
                browse.truncated ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 4 } }, '仅显示 ' + (browse.items || []).length + ' / ' + (browse.total || 0) + ' 项（服务端上限 ' + (browse.limit || (browse.items || []).length) + '）') : null,
                React.createElement("div", { style: { marginTop: 6 } }, btn('✕ 关闭', false, () => setBrowse(null))))
            : null,
        React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', lineHeight: 1.8 } },
            '口径：安装=git clone --depth 1（浅克隆省流量）· 已装仓库再点=git pull --ff-only 更新 · 一键必选走服务端队列（并发 2）· ',
            '删除仅清本地数据目录（学习进度/错题本在用户数据根 progress/，升级卸载均不受影响）· clone 失败的半成品自动清理可重装 · ',
            '健康巡检：空仓库/缺 .git/半成品显式标记 · 非 git 的用户数据目录受保护拒绝覆盖 · ',
            '全部数据归上游仓库作者所有（点 ↗ 致敬原作者）。')));
}
    __kgM('client/views/repos-view', { NativeReposView })

    /* ════════════ 模块 client/views/pool-view（拓扑序依赖在前） ════════════ */

/**
 * pool-view.tsx — NativePoolView 统一题库视图（cycle-34 阶段 1 · K-4）
 *
 * 定位（研究 13/14/15 阶段 1）：把「散落各源的题库」收敛成「一张可查询的知识库」的
 * **可见面**。用户在这里看到：库状态（白盒）· 跨源检索（去重聚合）· 分层抽题 · 关系图。
 *
 * ── 三性设计（cycle-34 用户要求：扩展性 / 观测性 / 维护性）──
 * ① **扩展性**：视图只消费 `/api/pool/*` 的**通用契约**，不硬编码任何源名/字段名；
 *     新增源/新增端点时**本文件零改动**（源清单在服务端注册表，关系词表在服务端词表）。
 * ② **观测性**：所有字段视为可选，缺失即**卡片级降级**（绝不 role="alert"）；
 *     数字口径一律服务端给（面板不二次裁剪、不自报数字——cycle-20 教训㊼）。
 * ③ **维护性**：顶层名统一 `Pool*` 前缀（combo 单作用域防重名——教训⑨）；
 *     组件拆分清晰（本文件只做视图，不含算法）；hook 全部在顶部、早退在最后（cycle-24 C24-2）。
 *
 * ── 组件规范（cycle-24 纪律）──
 *   · 视图自治 fetch（父层不下发 data）
 *   · props 窄口径：`{ api, initialModule? }`
 *   · 所有接口字段缺失即降级，绝不抛错进 ErrorBoundary
 */
/** 关系类型标签（服务端 REL_TYPE_META 的**降级副本**——服务端缺失时用它兜底；
 *  服务端给了就以服务端为准（单一事实源在服务端，客户端只做兜底不造事实）） */
const POOL_REL_FALLBACK = {
    SAME_AS: '同题', APPEARS_IN: '出处', BELONGS_TO: '知识点', IN_MODULE: '模块',
    HAS_MATERIAL: '材料', RELATED_TO: '相关', HAS_DOUBT: '疑点', DERIVED_FROM: '母题',
    SAME_REGION: '地域', REVIEWED: '已校验',
};
/** 字节数人读化（null 降级为 ''——不臆造 0） */
function poolSize(bytes) {
    const v = Number(bytes);
    if (!isFinite(v) || v <= 0)
        return '';
    return v >= 1024 * 1024 * 1024 ? (v / 1024 / 1024 / 1024).toFixed(2) + ' GB'
        : v >= 1024 * 1024 ? (v / 1024 / 1024).toFixed(1) + ' MB'
            : Math.round(v) + ' B';
}
/** 时间戳人读化（ISO → 本地；无效 → ''） */
function poolTime(iso) {
    if (!iso)
        return '';
    try {
        const d = new Date(iso);
        if (isNaN(d.getTime()))
            return '';
        return d.toLocaleString('zh-CN', { hour12: false });
    }
    catch {
        return '';
    }
}
/** 指标条（value/total；total 缺失时只显 value） */
function PoolMetric({ label, value, total, ok, desc }) {
    const pct = (Number(total) > 0) ? Math.round((Number(value) / Number(total)) * 100) : null;
    const color = ok === false ? '#dc2626' : '#059669';
    return (React.createElement("div", { style: { minWidth: 132 } },
        React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)' } }, label),
        React.createElement("div", { style: { fontSize: 15, fontWeight: 700, color: ok === false ? '#dc2626' : 'var(--text-primary)' } },
            String(value ?? '—'),
            Number(total) > 0 ? React.createElement("span", { style: { fontSize: 10, color: 'var(--text-faint,#94a3b8)', fontWeight: 400 } },
                " / ",
                String(total)) : null),
        pct !== null ? (React.createElement("div", { style: { height: 3, background: 'rgba(148,163,184,.25)', borderRadius: 2, marginTop: 3, overflow: 'hidden' } },
            React.createElement("div", { style: { width: Math.min(100, pct) + '%', height: '100%', background: color } }))) : null,
        desc ? React.createElement("div", { style: { fontSize: 9, color: 'var(--text-faint,#94a3b8)', marginTop: 2 } }, desc) : null));
}
/** 库状态卡（观测性核心：状态 + 健康指标 + 源注册表） */
function PoolStatusCard({ st, onRebuild, busy, onGo }) {
    if (!st)
        return null;
    const health = st.health || null;
    const stats = st.stats || null;
    const registry = st.registry || [];
    return (React.createElement(Card, { title: "\uD83D\uDDC4\uFE0F \u7EDF\u4E00\u5E93\u72B6\u6001" }, !st.ready ? (React.createElement("div", { style: { fontSize: 11, color: '#b45309', lineHeight: 1.7 } },
        st.hint || '统一池未就绪',
        React.createElement("div", { style: { marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' } },
            React.createElement("button", { style: KV_BTN, disabled: busy, onClick: onRebuild }, busy ? '⏳ 重建中…' : '🔨 立即重建'),
            onGo ? React.createElement("button", { style: KV_BTN, onClick: () => onGo('repos') }, "\uD83D\uDCE6 \u53BB\u9898\u5E93\u7BA1\u7406\u5B89\u88C5\u6570\u636E \u203A") : null))) : (React.createElement(React.Fragment, null,
        React.createElement("div", { style: { display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 8 } },
            React.createElement(Stat, { l: "\u9898\u76EE", v: stats ? stats.questions : '—' }),
            React.createElement(Stat, { l: "\u5173\u7CFB\u8FB9", v: stats ? stats.relations : '—' }),
            React.createElement(Stat, { l: "\u51FA\u5904", v: stats ? stats.questionSources : '—' }),
            React.createElement(Stat, { l: "\u77E5\u8BC6\u70B9\u8986\u76D6", v: stats ? stats.withKadian : '—' }),
            React.createElement(Stat, { l: "\u5E93\u4F53\u79EF", v: poolSize(st.bytes) || '—' })),
        React.createElement("div", { style: { fontSize: 10, color: 'var(--text-faint,#94a3b8)', marginBottom: 8 } },
            "\u6784\u5EFA\u4E8E ",
            poolTime(st.builtAt) || '—',
            " \u00B7 schema v",
            st.schemaVersion ?? '—',
            " \u00B7 \u5FEB\u7167 ",
            health && health.snapshotMs != null ? health.snapshotMs + 'ms' : '—',
            React.createElement("button", { style: { ...KV_BTN, marginLeft: 8 }, disabled: busy, onClick: onRebuild }, busy ? '⏳ 重建中…' : '🔨 重建')),
        registry.length ? (React.createElement("div", { style: { marginBottom: 8 } },
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 4 } }, "\u5DF2\u6CE8\u518C\u6E90\uFF08\u65B0\u589E\u6E90\u81EA\u52A8\u51FA\u73B0\u5728\u6B64\uFF0C\u65E0\u9700\u6539\u524D\u7AEF\uFF09"),
            React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } }, registry.map((r) => (React.createElement("span", { key: r.id, style: { ...KV_TAG, background: r.available ? 'rgba(16,185,129,.12)' : 'rgba(148,163,184,.14)', color: r.available ? '#059669' : 'var(--text-muted)' } },
                r.available ? '●' : '○',
                " ",
                r.label || r.id)))))) : null,
        health && health.quality && health.quality.length ? (React.createElement("div", null,
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 5 } }, "\u6570\u636E\u8D28\u91CF\uFF08\u5224\u636E\u6765\u81EA\u670D\u52A1\u7AEF SQL\uFF0C\u53E3\u5F84\u552F\u4E00\uFF09"),
            React.createElement("div", { style: { display: 'flex', gap: 14, flexWrap: 'wrap' } }, health.quality.map((q) => (React.createElement(PoolMetric, { key: q.key, label: q.label, value: q.value, total: q.total, ok: q.ok, desc: q.desc })))))) : null,
        health && health.relTypes && health.relTypes.length ? (React.createElement("div", { style: { marginTop: 10 } },
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 4 } }, "\u5173\u7CFB\u7C7B\u578B\u5206\u5E03"),
            React.createElement("div", { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } }, health.relTypes.map((r) => (React.createElement("span", { key: r.type, style: { ...KV_TAG, background: (r.color || 'var(--text-faint)') + '18', color: r.color || 'var(--text-muted)' }, title: r.desc + (r.known ? '' : '（未在词表登记——新增关系类型请先在服务端 REL_TYPE_META 登记）') },
                r.label || r.type,
                " ",
                r.count,
                r.known ? '' : ' ⚠')))))) : null))));
}
/** 搜索结果行（跨源聚合：一条 canonical_id 一行，出处列全） */
function PoolSearchRow({ r, onPick }) {
    const sources = r.sources || [];
    return (React.createElement("div", { style: { padding: '7px 0', borderBottom: '1px solid rgba(148,163,184,.16)' } },
        React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'flex-start' } },
            React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.12)', color: '#4f46e5', flexShrink: 0 } }, r.module || '未分类'),
            React.createElement("span", { style: { fontSize: 11, lineHeight: 1.6, flex: 1, cursor: 'pointer' }, onClick: () => onPick && onPick(r.canonicalId) }, String(r.stem || '').slice(0, 140)),
            React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#059669', flexShrink: 0 }, title: "\u540C\u4E00\u9053\u9898\u5728\u591A\u4E2A\u6E90/\u591A\u5957\u5377\u51FA\u73B0" },
                sources.length,
                " \u5904\u51FA\u5904")),
        r.kadian ? React.createElement("div", { style: { fontSize: 9.5, color: 'var(--text-faint,#94a3b8)', marginTop: 2, marginLeft: 4 } },
            "\u77E5\u8BC6\u70B9\uFF1A",
            r.kadian) : null,
        sources.length ? (React.createElement("div", { style: { fontSize: 9, color: 'var(--text-faint,#94a3b8)', marginTop: 2, marginLeft: 4 } },
            sources.slice(0, 4).map((s, i) => (React.createElement("span", { key: i, style: { marginRight: 8 } },
                s.source,
                s.paper ? ' · ' + String(s.paper).slice(0, 26) : '',
                s.year ? ' · ' + s.year : ''))),
            sources.length > 4 ? React.createElement("span", null,
                "\u2026\u5171 ",
                sources.length,
                " \u5904") : null)) : null));
}
/**
 * 🖼 图片搜题子区（并入「跨源统一检索」卡，不设独立视图——用户 2026-11-28 反馈）。
 *
 * 一等控件：**是否使用模型开关** + **provider/model 切换入口**。
 * · 未启用模型 / 未选模型 → 不假装用了 AI：给出明确提示，检索按钮不可用；
 * · 启用并选好模型 → 上传图片 → analyze（结构化抽取）→ match → onHits 回调喂给统一检索结果区。
 * 全部字段视为可选、失败结构化降级（卡片级，绝不 role="alert"）。
 */
function PoolImageSearch({ api, onHits }) {
    const [useModel, setUseModel] = React.useState(false); // 是否使用模型（默认关，纯离线优先）
    const [providers, setProviders] = React.useState([]);
    const [provider, setProvider] = React.useState('');
    const [models, setModels] = React.useState([]);
    const [model, setModel] = React.useState('');
    const [kind, setKind] = React.useState('auto'); // ziliao | tuxing | auto
    const [image, setImage] = React.useState(''); // base64（仅内存态）
    const [mediaType, setMediaType] = React.useState('');
    const [extraction, setExtraction] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [msg, setMsg] = React.useState('');
    const alive = React.useRef(true);
    React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    // provider 清单（挂载即取；无模型服务时诚实降级）
    React.useEffect(() => {
        ;
        (async () => {
            try {
                const d = await api('/img-search/models');
                if (!alive.current)
                    return;
                setProviders(Array.isArray(d && d.providers) ? d.providers : []);
                if (d && d.ok === false)
                    setMsg(String(d.hint || '宿主未配置模型服务'));
            }
            catch (e) {
                if (alive.current)
                    setMsg(String((e && e.message) || e));
            }
        })();
    }, [api]);
    // 选 provider 后拉该 provider 的模型（优先自动选一个 vision 模型）
    const pickProvider = React.useCallback(async (p) => {
        setProvider(p);
        setModel('');
        setModels([]);
        if (!p)
            return;
        try {
            const d = await api('/img-search/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: p }) });
            if (!alive.current)
                return;
            const ms = Array.isArray(d && d.models) ? d.models : [];
            setModels(ms);
            const vision = ms.find((m) => m.vision) || ms[0];
            if (vision)
                setModel(String(vision.id));
        }
        catch (e) {
            if (alive.current)
                setMsg(String((e && e.message) || e));
        }
    }, [api]);
    const onFile = React.useCallback((e) => {
        const f = e && e.target && e.target.files && e.target.files[0];
        if (!f)
            return;
        setMsg('');
        const reader = new FileReader();
        reader.onload = () => {
            const full = String(reader.result || '');
            const comma = full.indexOf(',');
            setMediaType((f.type && /^image\/(png|jpe?g|webp|gif)$/.test(f.type)) ? f.type : 'image/png');
            setImage(comma >= 0 ? full.slice(comma + 1) : full);
            setExtraction(null);
        };
        reader.onerror = () => setMsg('图片读取失败，请重试');
        reader.readAsDataURL(f);
    }, []);
    const run = React.useCallback(async () => {
        if (!useModel) {
            setMsg('请先打开「使用模型」开关');
            return;
        }
        if (!provider || !model) {
            setMsg('请先选择 provider 与模型');
            return;
        }
        if (!image) {
            setMsg('请先上传题目图片');
            return;
        }
        setBusy(true);
        setMsg('');
        setExtraction(null);
        try {
            const a = await api('/img-search/analyze', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image, mediaType, kind, provider, model }),
            });
            if (!alive.current)
                return;
            if (!a || !a.ok) {
                setMsg(String((a && a.error) || '识别失败'));
                return;
            }
            setExtraction(a.extraction);
            const m = await api('/img-search/match', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ extraction: a.extraction, limit: 10 }),
            });
            if (!alive.current)
                return;
            if (!m || !m.ok) {
                setMsg(String((m && m.error) || '匹配失败'));
                return;
            }
            // 命中映射成统一检索结果形状（canonicalId 优先，复用 PoolSearchRow + PoolDetail）
            const rows = Array.isArray(m.hits) ? m.hits : [];
            const mapped = rows.map((h) => ({
                canonicalId: h.canonicalId || h.id,
                stem: h.title || h.snippet || String(h.stem || ''),
                module: h.module || '', kadian: h.kadian || '',
                sources: Array.isArray(h.sources) ? h.sources : [{ source: h.provider || h.source || 'pool' }],
            })).filter((r) => !!r.canonicalId);
            if (!mapped.length) {
                setMsg('未匹配到原题——换一张更清晰的题面试试，或用文字检索');
                return;
            }
            onHits && onHits({ results: mapped, query: String(m.query || '图片搜题'), engine: '模型读图 · ' + model, tookMs: a.tookMs });
        }
        catch (e) {
            if (alive.current)
                setMsg(String((e && e.message) || e));
        }
        finally {
            if (alive.current)
                setBusy(false);
        }
    }, [api, useModel, provider, model, image, mediaType, kind, onHits]);
    return (React.createElement("div", { style: { marginTop: 10, padding: '9px 10px', border: '1px dashed rgba(99,102,241,.35)', borderRadius: 8, background: 'rgba(99,102,241,.03)' } },
        React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 7 } },
            React.createElement("label", { style: { fontSize: 11, display: 'flex', gap: 5, alignItems: 'center', cursor: 'pointer' } },
                React.createElement("input", { type: "checkbox", checked: useModel, onChange: (e) => setUseModel(!!e.target.checked) }),
                "\u4F7F\u7528\u6A21\u578B\uFF08\u56FE\u7247\u8BFB\u9898\uFF09"),
            React.createElement("select", { value: provider, disabled: !useModel, onChange: (e) => pickProvider(String(e.target.value)), style: { fontSize: 11, padding: '4px 6px', borderRadius: 6, opacity: useModel ? 1 : .5 } },
                React.createElement("option", { value: "" }, "\u9009\u62E9 provider\u2026"),
                providers.map((p) => React.createElement("option", { key: p.id, value: p.id }, p.name || p.id))),
            React.createElement("select", { value: model, disabled: !useModel || !provider, onChange: (e) => setModel(String(e.target.value)), style: { fontSize: 11, padding: '4px 6px', borderRadius: 6, opacity: (useModel && provider) ? 1 : .5 } },
                React.createElement("option", { value: "" }, "\u9009\u62E9\u6A21\u578B\u2026"),
                models.map((m) => React.createElement("option", { key: m.id, value: m.id },
                    m.name || m.id,
                    m.vision ? ' (视觉)' : '')))),
        React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            React.createElement("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", onChange: onFile, disabled: !useModel, style: { fontSize: 11, maxWidth: 260 } }),
            image ? React.createElement("img", { src: 'data:' + (mediaType || 'image/png') + ';base64,' + image, alt: "\u9898\u56FE\u9884\u89C8", style: { width: 46, height: 46, objectFit: 'cover', borderRadius: 6, border: '1px solid rgba(148,163,184,.3)' } }) : null,
            React.createElement("div", { style: { display: 'flex', gap: 4 } }, ['auto', 'ziliao', 'tuxing'].map((k) => (React.createElement("button", { key: k, style: { ...KV_TAG, cursor: 'pointer', opacity: kind === k ? 1 : .6 }, onClick: () => setKind(k) }, k === 'auto' ? '自动判断' : k === 'ziliao' ? '资料分析' : '图形推理')))),
            React.createElement("button", { style: KV_BTN, disabled: busy || !useModel, onClick: run }, busy ? '⏳ 识别中…' : '🖼 识别并搜图')),
        extraction ? (React.createElement("div", { style: { marginTop: 7, fontSize: 10.5, lineHeight: 1.7, background: 'rgba(16,185,129,.07)', borderRadius: 6, padding: '6px 8px' } },
            React.createElement("div", null,
                "\uD83D\uDCDD \u9898\u5E72\uFF1A",
                String(extraction.stem || '—').slice(0, 160)),
            extraction.chartData ? React.createElement("div", null,
                "\uD83D\uDCCA \u56FE\u8868\u6570\u636E\uFF1A",
                String(extraction.chartData).slice(0, 160)) : null,
            extraction.figureFeatures ? React.createElement("div", null,
                "\uD83D\uDD37 \u56FE\u5F62\u7279\u5F81\uFF1A",
                String(extraction.figureFeatures).slice(0, 160)) : null,
            React.createElement("div", null,
                "\uD83C\uDFF7 \u5224\u65AD\uFF1A",
                extraction.module || '—',
                " \u00B7 ",
                extraction.kind || '—'))) : null,
        msg ? React.createElement("div", { style: { marginTop: 6, fontSize: 10.5, color: '#b45309' } },
            "\u26A0 ",
            msg) : null,
        !useModel ? React.createElement("div", { style: { marginTop: 6, fontSize: 9.5, color: 'var(--text-faint,#94a3b8)' } }, "\u9ED8\u8BA4\u5173\u95ED\u6A21\u578B\uFF1A\u7EAF\u79BB\u7EBF\u68C0\u7D22\u4E0D\u53D7\u5F71\u54CD\uFF1B\u5F00\u542F\u540E\u53EF\u4E0A\u4F20\u9898\u76EE\u56FE\u7247\uFF0C\u7531\u5BBF\u4E3B\u6A21\u578B\u8BFB\u56FE\u5E76\u5728\u7EDF\u4E00\u9898\u5E93\u4E2D\u5339\u914D\u539F\u9898\u3002") : null));
}
/** 选项防御式归一：d.options 可能是对象 / JSON 字符串 / 数组，统一成 {A:文本,...} */
function poolOptionsOf(raw) {
    if (!raw)
        return {};
    let o = raw;
    if (typeof raw === 'string') {
        try {
            o = JSON.parse(raw);
        }
        catch {
            return { raw: String(raw).slice(0, 600) };
        }
    }
    if (Array.isArray(o)) {
        const out = {};
        o.forEach((x, i) => {
            const k = String((x && (x.key || x.label)) || String.fromCharCode(65 + i));
            out[k] = String((x && (x.text || x.label || x.html)) || '');
        });
        return out;
    }
    if (typeof o === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(o))
            out[k] = String(v ?? '');
        return out;
    }
    return {};
}
/** 加入错题本按钮（真组件化：hook 在本组件内，走 /api/history/entries 真实补录契约） */
function PoolAddWrongBtn({ d, api }) {
    const [state, setState] = React.useState('idle');
    const [msg, setMsg] = React.useState('');
    const add = React.useCallback(async () => {
        if (!d || !d.stem) {
            setState('err');
            setMsg('缺少题干，无法加入错题本');
            return;
        }
        setState('busy');
        try {
            const question = {
                stem: d.stem, module: d.module || '', type: d.type || d.qtype || '',
                options: poolOptionsOf(d.options), correctAnswer: d.answer || d.correctAnswer || '',
                analysis: d.analysis || '', kadian: d.kadian || '', canonicalId: d.canonicalId || '',
                groupMaterial: d.groupMaterial || '', no: d.no || d.number || 0,
            };
            const out = await api('/history/entries', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ entries: [{ question, result: 'wrong', source: '统一检索' }], source: '统一检索' }),
            });
            // 幂等冲突也算已加入；accepted 兼容数字（ historyApi 实际形状）与数组两种口径
            const acceptedN = out && (typeof out.accepted === 'number' ? out.accepted : (Array.isArray(out.accepted) ? out.accepted.length : 0));
            const conflictsN = out && (typeof out.conflicts === 'number' ? out.conflicts : (Array.isArray(out.conflicts) ? out.conflicts.length : 0));
            if (out && (acceptedN > 0 || conflictsN > 0)) {
                setState('done');
                setMsg('已加入错题本');
            }
            else {
                setState('err');
                setMsg(String((out && (out.error || out.rejected?.[0]?.reason)) || '加入失败'));
            }
        }
        catch (e) {
            setState('err');
            setMsg(String((e && e.message) || e));
        }
    }, [api, d]);
    if (state === 'done')
        return React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.12)', color: '#059669' } },
            "\uD83D\uDCD5 ",
            msg);
    return (React.createElement("span", null,
        React.createElement("button", { style: KV_BTN, disabled: state === 'busy', onClick: add },
            "\uD83D\uDCD5 ",
            state === 'busy' ? '加入中…' : '加入错题本'),
        state === 'err' ? React.createElement("span", { style: { fontSize: 9.5, color: '#b45309', marginLeft: 6 } }, msg) : null));
}
/** 单题聚合详情（七段渲染：来源/题型/题号 → 材料 → 题干 → 选项 → 答案 → 解析 → 五维/出处/关系） */
function PoolDetail({ d, onClose, onGo, api }) {
    if (!d)
        return null;
    const dims = d.dims || {};
    const dimRows = [
        ['解题思路', qwSplitReasoningFastest(dims.reasoning, dims.fastest).steps], ['最快解法', qwSplitReasoningFastest(dims.reasoning, dims.fastest).fastest], ['易错陷阱', dims.pitfalls],
        ['母题规律', dims.mother], ['模型提示', dims.askModel], ['疑点', dims.doubt],
    ].filter((x) => x[1]);
    const optEntries = Object.entries(poolOptionsOf(d.options));
    const answer = String(d.answer || d.correctAnswer || '').trim();
    const no = d.no || d.number || '';
    return (React.createElement(Card, { title: "\uD83D\uDD0E \u5355\u9898\u805A\u5408\u89C6\u56FE" },
        React.createElement("div", { style: { textAlign: 'right', marginTop: -6, marginBottom: 6, display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' } },
            onGo && d.kadian ? React.createElement("button", { style: KV_BTN, onClick: () => onGo('practice', { kadian: d.kadian }) }, "\u270F\uFE0F \u7EC3\u6B64\u77E5\u8BC6\u70B9 \u203A") : null,
            onGo && d.module ? React.createElement("button", { style: KV_BTN, onClick: () => onGo('practice', { module: d.module }) }, "\uD83C\uDFAF \u7EC3\u6B64\u6A21\u5757 \u203A") : null,
            onGo && (d.canonicalId || d.id) ? React.createElement("button", { style: { ...KV_BTN, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0, fontWeight: 700 }, onClick: () => onGo('practice', { questionId: d.canonicalId || d.id }) }, "🎯 练这道题 ›") : null,
            api ? React.createElement(PoolAddWrongBtn, { d: d, api: api }) : null,
            React.createElement("button", { style: KV_BTN, onClick: onClose }, "\u5173\u95ED")),
        React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 4 } },
            d.module || '未分类',
            " \u00B7 ",
            d.category || '—',
            " \u00B7 ",
            d.qtype || '—',
            " \u00B7 ",
            no ? '第 ' + no + ' 题 · ' : '',
            d.sourceCount,
            " \u5904\u51FA\u5904 \u00B7 ",
            d.year || '',
            d.region || ''),
        d.kadian ? React.createElement("div", { style: { fontSize: 10, color: '#6366f1', marginBottom: 6 } },
            "\u77E5\u8BC6\u70B9\uFF1A",
            d.kadian) : null,
        d.groupMaterial ? (React.createElement("details", { style: { marginBottom: 8 } },
            React.createElement("summary", { style: { fontSize: 10.5, color: '#7c3aed', cursor: 'pointer' } },
                "\u7ED9\u5B9A\u6750\u6599",
                d.groupMaterialNo ? ' ' + d.groupMaterialNo : ''),
            React.createElement("div", { style: { fontSize: 11, lineHeight: 1.8, marginTop: 5, maxHeight: 300, overflowY: 'auto' } },
                React.createElement(RichText, { text: String(d.groupMaterial) })))) : null,
        React.createElement("div", { style: { fontSize: 11.5, lineHeight: 1.75, marginBottom: 8 } },
            React.createElement(RichText, { text: String(d.stem || '') })),
        optEntries.length ? (React.createElement("div", { style: { marginBottom: 8 } }, optEntries.map(([k, v]) => (React.createElement("div", { key: k, style: { fontSize: 11, lineHeight: 1.7, marginBottom: 3, display: 'flex', gap: 8 } },
            React.createElement("span", { style: { ...KV_TAG, flexShrink: 0, background: 'rgba(99,102,241,.1)', color: '#4f46e5' } }, k),
            React.createElement("span", { style: { flex: 1 } },
                React.createElement(RichText, { text: v }))))))) : null,
        answer ? React.createElement("div", { style: { fontSize: 11, marginBottom: 8, padding: '5px 9px', background: 'rgba(16,185,129,.09)', borderRadius: 8, color: '#047857' } },
            "\u2705 \u6B63\u786E\u7B54\u6848\uFF1A",
            answer) : null,
        d.analysis ? (React.createElement("details", { style: { marginBottom: 8 } },
            React.createElement("summary", { style: { fontSize: 10.5, color: '#4f46e5', cursor: 'pointer' } }, "\u5B98\u65B9\u89E3\u6790"),
            React.createElement("div", { style: { fontSize: 11, lineHeight: 1.7, marginTop: 5 } },
                React.createElement(RichText, { text: String(d.analysis).slice(0, 3000) })))) : null,
        dimRows.length ? (React.createElement("div", { style: { marginBottom: 8 } },
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 3 } }, "\u4E94\u7EF4\u6807\u6CE8"),
            dimRows.map((r, i) => (React.createElement("details", { key: i, style: { marginBottom: 3 } },
                React.createElement("summary", { style: { fontSize: 10.5, color: '#059669', cursor: 'pointer' } }, r[0]),
                React.createElement("div", { style: { fontSize: 10.5, lineHeight: 1.7, marginTop: 3, whiteSpace: 'pre-wrap', color: 'var(--text-secondary,#475569)' } }, String(r[1]).slice(0, 1500))))))) : null,
        d.sources && d.sources.length ? (React.createElement("div", { style: { marginBottom: 8 } },
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 3 } },
                "\u51FA\u5904\uFF08",
                d.sources.length,
                " \u5904\uFF09"),
            d.sources.map((s, i) => (React.createElement("div", { key: i, style: { fontSize: 10, color: 'var(--text-secondary,#475569)', lineHeight: 1.7 } },
                "\u00B7 ",
                s.source_id,
                s.paper ? ' · ' + s.paper : '',
                s.region ? ' · ' + s.region : '',
                s.year ? ' · ' + s.year : ''))))) : null,
        d.relations && d.relations.length ? (React.createElement("div", null,
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-muted,#64748b)', marginBottom: 3 } },
                "\u5173\u7CFB\u90BB\u5C45\uFF08",
                d.relations.length,
                "\uFF09"),
            React.createElement("div", { style: { display: 'flex', gap: 5, flexWrap: 'wrap' } }, d.relations.slice(0, 24).map((r, i) => (React.createElement("span", { key: i, style: KV_TAG, title: String(r.src_id).slice(0, 40) }, POOL_REL_FALLBACK[r.rel_type] || r.rel_type)))))) : null));
}
/**
 * 主视图。
 *
 * ⚠️ hook 纪律（cycle-24 C24-2）：全部 hook 在顶部，**早退 return 必须在最后一个 hook 之后**。
 * ⚠️ 早退守卫用 `st === null`（未加载）而不是 `!st`（未就绪）——未就绪是**合法状态**，
 *    必须在视图内降级展示（卡片级），不能提前 return 把整个视图清空。
 */
function NativePoolView({ api, initialModule, initialCategory = '', initialQuery = '', initialOpenId = '', onGo }) {
    /* ── hooks 顶部恒定 ── */
    const [st, setSt] = React.useState(null); // /api/pool/status
    const [q, setQ] = React.useState(''); // 检索词
    const [results, setResults] = React.useState(null); // 检索结果
    const [searching, setSearching] = React.useState(false);
    const [detail, setDetail] = React.useState(null); // 单题详情
    const [sampled, setSampled] = React.useState(null); // 抽题结果
    const [module, setModule] = React.useState(initialModule || '');
    const [busy, setBusy] = React.useState(false); // 重建中
    const [err, setErr] = React.useState('');
    const [imgOpen, setImgOpen] = React.useState(false); // 🖼 图片搜题子区展开态（并入跨源统一检索区）
    const aliveRef = React.useRef(true);
    const load = React.useCallback(async () => {
        try {
            const d = await api('/pool/status');
            if (!aliveRef.current)
                return;
            setSt(d);
            setErr('');
        }
        catch (e) {
            if (aliveRef.current)
                setErr(String((e && e.message) || e));
        }
    }, [api]);
    React.useEffect(() => {
        aliveRef.current = true;
        load();
        return () => { aliveRef.current = false; };
    }, [load]);
    /**
     * cycle-65：`initialQuery` 深链——从「🎯 专题 → 🧭 总览 → 行测频道」点某个**题型**
     * （片段阅读/逻辑填空/图形推理…）时，直接带该题型名进统一题库并**立即检索出该题型的题**。
     *
     * 背景：行测频道的题型 entry 原指向已删除的 `deepbank` 视图（点进去路由不到）。
     * 落点改为统一题库后，仅传参不自动检索的话用户还得自己再敲一次关键词——
     * 那是「能进去但要手动再操作一遍」的半成品体验。故此处挂载即搜。
     */
    /**
     * cycle-65：`initialCategory` 深链——从「🎯 专题 → 🧭 总览 → 行测频道」点某个**细分题型**
     * （逻辑判断/定义判断/片段阅读…）时，挂载即按该题型**精确过滤**取题并展示。
     *
     * ⚠️ 为什么不用 `pool/search?q=题型名`（我上一版的做法，已证伪）：
     * search 是**全文检索**，不是按题型字段过滤。实测「定义判断」命中 5 条里仅 1 条真属该题型
     * （其余是解析里恰好出现了这几个字）→ 用户点题型看到一堆杂题。
     * 正解 = `pool/questions?category=<题型>` 按 `question.category` **等值**过滤。
     */
    const bootOpenRef = React.useRef(false);
    React.useEffect(() => {
        const id0 = String(initialOpenId || '').trim();
        if (bootOpenRef.current || !id0) return;
        bootOpenRef.current = true;
        pick(id0).catch((e) => { if (aliveRef.current) setErr(String((e && e.message) || e)); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialOpenId]);
    const bootCatRef = React.useRef(false);
    React.useEffect(() => {
        const cat0 = String(initialCategory || '').trim();
        if (bootCatRef.current || !cat0)
            return;
        bootCatRef.current = true;
        (async () => {
            setBusy(true);
            try {
                const d = await api('/pool/questions?category=' + encodeURIComponent(cat0) + '&count=10');
                if (!aliveRef.current)
                    return;
                setSampled(d);
                setErr('');
            }
            catch (e) {
                if (aliveRef.current)
                    setErr(String((e && e.message) || e));
            }
            finally {
                if (aliveRef.current)
                    setBusy(false);
            }
        })();
    }, [initialCategory, api]);
    const bootQueryRef = React.useRef(false);
    React.useEffect(() => {
        const kw0 = String(initialQuery || '').trim();
        if (bootQueryRef.current || !kw0)
            return;
        bootQueryRef.current = true;
        setQ(kw0);
        (async () => {
            setSearching(true);
            try {
                const d = await api('/pool/search?q=' + encodeURIComponent(kw0) + '&limit=20');
                if (!aliveRef.current)
                    return;
                setResults(d);
            }
            catch (e) {
                if (aliveRef.current)
                    setErr(String((e && e.message) || e));
            }
            finally {
                if (aliveRef.current)
                    setSearching(false);
            }
        })();
    }, [initialQuery, api]);
    const doSearch = React.useCallback(async () => {
        const kw = String(q || '').trim();
        if (!kw) {
            setResults(null);
            return;
        }
        setSearching(true);
        try {
            const d = await api('/pool/search?q=' + encodeURIComponent(kw) + '&limit=20');
            if (!aliveRef.current)
                return;
            setResults(d);
            setErr('');
        }
        catch (e) {
            if (aliveRef.current)
                setErr(String((e && e.message) || e));
        }
        finally {
            if (aliveRef.current)
                setSearching(false);
        }
    }, [api, q]);
    const doSample = React.useCallback(async () => {
        setBusy(true);
        try {
            const d = await api('/pool/questions?count=5' + (module ? '&module=' + encodeURIComponent(module) : ''));
            if (!aliveRef.current)
                return;
            setSampled(d);
            setErr('');
        }
        catch (e) {
            if (aliveRef.current)
                setErr(String((e && e.message) || e));
        }
        finally {
            if (aliveRef.current)
                setBusy(false);
        }
    }, [api, module]);
    // cycle-37 T-032：重建改**异步作业**——立即返回 jobId，轮询至终态再刷新。
    // 旧同步模式会阻塞 HTTP 220-326s（研究 17 O4）；服务端保留 {async:false} 兼容路径，
    // 客户端默认走异步（长任务不站柜台）。
    const doRebuild = React.useCallback(async () => {
        setBusy(true);
        try {
            const d = await api('/pool/rebuild', { method: 'POST', body: JSON.stringify({ mode: 'full' }) });
            if (!aliveRef.current)
                return;
            // 兼容：若服务端直接返回同步结果（旧构建），按旧路径处理
            if (d && d.jobId) {
                const jobId = String(d.jobId);
                // 轮询（2s 间隔；终态 done/failed 退出；上限 15 分钟防泄漏）
                for (let i = 0; i < 450; i++) {
                    await new Promise(r => setTimeout(r, 2000));
                    if (!aliveRef.current)
                        return;
                    const st = await api('/pool/rebuild/status?jobId=' + encodeURIComponent(jobId)).catch(() => null);
                    if (!st)
                        continue;
                    if (st.state === 'done' || st.state === 'failed') {
                        if (st.state === 'failed')
                            setErr('重建失败: ' + (st.error || '未知错误'));
                        break;
                    }
                }
                await load();
            }
            else if (d && (d.ok !== undefined)) {
                setSt((prev) => ({ ...(prev || {}), ...d, health: d.health, stats: d.stats }));
                await load();
            }
            else if (d && d.error) {
                setErr(String(d.error));
            }
        }
        catch (e) {
            if (aliveRef.current)
                setErr(String((e && e.message) || e));
        }
        finally {
            if (aliveRef.current)
                setBusy(false);
        }
    }, [api, load]);
    const detailWrapRef = React.useRef(null);
    const scrollDetailRef = React.useRef(false);
    React.useEffect(() => {
        if (detail && scrollDetailRef.current) {
            scrollDetailRef.current = false;
            const el = detailWrapRef.current;
            if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [detail]);
    const pick = React.useCallback(async (canonicalId) => {
        try {
            scrollDetailRef.current = true;
            const d = await api('/pool/question?id=' + encodeURIComponent(canonicalId));
            if (!aliveRef.current)
                return;
            if (d && d.error) setErr(String(d.error));
            setDetail(d);
        }
        catch { /* 详情失败不打断主面板 */ }
    }, [api]);
    // ⚠️ 早退在所有 hook 之后（cycle-24 C24-2）
    // cycle-44：加载态走 ui-kit 基建组件（早退位置/条件零变化）
    if (st === null && !err) {
        return h(KgLoad, { flex: true });
    }
    const modules = (st && st.health && st.health.modules) ? st.health.modules : [];
    return (React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
        err ? React.createElement("div", { style: { fontSize: 11, color: '#b45309', background: 'rgba(245,158,11,.1)', borderRadius: 8, padding: '7px 10px' } },
            "\u26A0 ",
            err) : null,
        React.createElement(PoolStatusCard, { st: st, onRebuild: doRebuild, busy: busy, onGo: onGo }),
        React.createElement(Card, { title: "\uD83D\uDD0D \u8DE8\u6E90\u7EDF\u4E00\u68C0\u7D22" },
            results && results.tookMs != null ? React.createElement("div", { style: { textAlign: 'right', marginTop: -6, marginBottom: 6 } },
                React.createElement("span", { style: KV_TAG },
                    results.tookMs,
                    "ms \u00B7 ",
                    results.engine || '—')) : null,
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                React.createElement("input", { value: q, onChange: (e) => setQ(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter')
                        doSearch(); }, placeholder: "\u8F93\u5165\u5173\u952E\u8BCD\uFF08\u22653 \u5B57\u8D70 FTS5 trigram\uFF0C\u77ED\u8BCD\u81EA\u52A8\u964D\u7EA7\uFF09", style: { flex: 1, minWidth: 200, fontSize: 11.5, padding: '6px 9px', borderRadius: 8, border: '1px solid rgba(148,163,184,.35)' } }),
                React.createElement("button", { style: KV_BTN, disabled: searching, onClick: doSearch }, searching ? '⏳ 检索中…' : '检索'),
                React.createElement("button", { style: KV_BTN, disabled: busy, onClick: doSample }, "\uD83C\uDFB2 \u5206\u5C42\u62BD\u9898"),
                React.createElement("button", { style: { ...KV_BTN, opacity: imgOpen ? 1 : .75 }, onClick: () => setImgOpen((v) => !v) },
                    "\uD83D\uDDBC \u56FE\u7247\u641C\u9898",
                    imgOpen ? ' ▲' : ' ▼')),
            imgOpen ? React.createElement(PoolImageSearch, { api: api, onHits: (r) => { if (aliveRef.current)
                    setResults(r); } }) : null,
            modules.length ? (React.createElement("div", { style: { display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 } },
                React.createElement("button", { style: { ...KV_TAG, cursor: 'pointer', opacity: module ? 1 : 0.6 }, onClick: () => setModule('') }, "\u5168\u90E8\u6A21\u5757"),
                modules.slice(0, 12).map((m) => (React.createElement("button", { key: m.module, style: { ...KV_TAG, cursor: 'pointer', opacity: module === m.module ? 1 : 0.6 }, onClick: () => setModule(m.module) },
                    m.module,
                    " ",
                    React.createElement("span", { style: { opacity: .7 } }, m.count)))))) : null,
            results && results.results && results.results.length ? (React.createElement("div", { style: { marginTop: 8, maxHeight: 320, overflowY: 'auto' } }, results.results.map((r) => React.createElement(PoolSearchRow, { key: r.canonicalId, r: r, onPick: pick })))) : results && results.results && !results.results.length ? (React.createElement("div", { style: { fontSize: 11, color: 'var(--text-faint,#94a3b8)', marginTop: 8 } },
                "\u672A\u547D\u4E2D\u300C",
                results.query,
                "\u300D\u2014\u2014\u6362\u7528\u66F4\u957F\u7684\u5173\u952E\u8BCD\u6216\u5148\u91CD\u5EFA\u7EDF\u4E00\u5E93\u3002")) : null),
        sampled && sampled.questions && sampled.questions.length ? (React.createElement(Card, { title: "\uD83C\uDFB2 \u5206\u5C42\u62BD\u9898" },
            React.createElement("div", { style: { textAlign: 'right', marginTop: -6, marginBottom: 6 } },
                React.createElement("span", { style: KV_TAG }, sampled.strategy || '—')),
            React.createElement("div", { style: { fontSize: 10, color: 'var(--text-faint,#94a3b8)', marginBottom: 6 } },
                "\u5019\u9009 ",
                sampled.candidates ?? '—',
                " \u9898 \u00B7 \u7B56\u7565\uFF1A",
                sampled.strategy || '—',
                "\uFF08\u6743\u91CD\u590D\u7528 SRS \u7684 1/(rate+0.15)\uFF0C\u4E0E\u9519\u9898\u672C\u540C\u6E90\uFF09"),
            sampled.questions.map((qq) => (React.createElement("div", { key: qq.canonicalId, style: { padding: '6px 0', borderBottom: '1px solid rgba(148,163,184,.16)' } },
                React.createElement("div", { style: { display: 'flex', gap: 8, alignItems: 'flex-start' } },
                    React.createElement("div", { style: { fontSize: 11, lineHeight: 1.6, cursor: 'pointer', flex: 1 }, onClick: () => pick(qq.canonicalId) }, String(qq.stem || '').slice(0, 130)),
                    onGo && qq.canonicalId ? React.createElement("button", { style: { ...KV_BTN, padding: '1px 8px', fontSize: 10.5, flexShrink: 0 }, onClick: () => onGo('practice', { questionId: qq.canonicalId }) }, '练此题') : null),
                React.createElement("div", { style: { fontSize: 9.5, color: 'var(--text-faint,#94a3b8)', marginTop: 2 } },
                    qq.module || '—', " · ", qq.sourceCount || '—', " 处出处 · 答案 ", qq.answer || qq.correctAnswer || '—')))))) : null,
        detail ? React.createElement("div", { ref: detailWrapRef }, React.createElement(PoolDetail, { d: detail, onClose: () => setDetail(null), onGo: onGo, api: api })) : null,
        React.createElement("div", { style: { fontSize: 9.5, color: 'var(--text-faint,#94a3b8)', lineHeight: 1.7 } }, "\u7EDF\u4E00\u9898\u5E93\u662F**\u6D3E\u751F\u5C42**\uFF1A\u5168\u90E8\u5185\u5BB9\u53EF\u4ECE\u4E0A\u6E38\u91CD\u5EFA\uFF08\u4E0A\u6E38\u4ED3\u5E93\u53EA\u8BFB\uFF0C\u6C38\u4E0D\u4FEE\u6539\uFF09\u3002 \u7EDF\u4E00\u8EAB\u4EFD = qid \u4F18\u5148 \u2192 fp \u6B21\u4E4B \u2192 \u5185\u5BB9\u54C8\u5E0C\u515C\u5E95\uFF1B\u540C\u4E00\u9053\u9898\u5728\u591A\u6E90\u51FA\u73B0\u65F6\u5408\u5E76\u4E3A\u4E00\u6761\u5E76\u5217\u51FA N \u5904\u51FA\u5904\u3002")));
}

    __kgM('client/views/pool-view', { NativePoolView })

    /* ════════════ 模块 client/hooks/useApiData（拓扑序依赖在前） ════════════ */
/**
 * client/hooks/useApiData.ts — 自定义 hooks（cycle-48 阶段 2 · 取数模式复用抽取）
 *
 * 背景：10 处「cancelled + try/catch + setLoading(false)」取数模式散在 5 个视图，
 * 形态一致但各自手写——useApiData：单端点取数（cancelled 防御 + {error} 收敛）。
 * 取数语义（错误收敛 {error} / cancelled 防御 / 早退在 hooks 后）。
 *
 * ⚠️ React 纪律（C24-06）：全组合唯一 require('react') 在 ui-kit——本模块经
 * `import { React } from '../ui-kit.js'` 获取（combo factory 闭包可见）。
 * ⚠️ 兼容纪律：现有视图保持手写形态不动（工作正常），本 hooks 供**新增代码与新拆
 * 子组件**使用；迁移逐视图进行（每批走 npm run test:all 全量兜底）。
 */
/**
 * 单端点取数 hook（cancelled 防御 + error 收敛）。
 *
 * @param fetcher 视图标准接口 api（视图自治取数纪律——api 由宿主注入）
 * @param path    请求路径（含查询串；为 null 时不取数——条件取数场景）
 * @param deps    依赖数组（路径变化/刷新令牌参与依赖——教训「永久 spinner」）
 * @param opt     label（错误消息前缀）/ fallbackNull（请求失败时 data 置 null 而非进 err）
 */
function useApiData(fetcher, path, deps, opt) {
    const [data, setData] = React.useState(null);
    const [loading, setLoading] = React.useState(!!path);
    const [err, setErr] = React.useState('');
    React.useEffect(() => {
        if (!path) {
            setData(null);
            setErr('');
            setLoading(false);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setErr('');
        (async () => {
            try {
                const d = await fetcher(path);
                if (cancelled)
                    return;
                if (d && d.error) {
                    setErr(String(d.error));
                    setData(null);
                }
                else {
                    setData(d);
                    setErr('');
                }
            }
            catch (e) {
                if (!cancelled) {
                    setData(null);
                    setErr(opt?.fallbackNull ? '' : String((e && e.message) || e));
                }
            }
            finally {
                if (!cancelled)
                    setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [path, ...(Array.isArray(deps) ? deps : [])]);
    return { data, loading, err, setErr };
}
    __kgM('client/hooks/useApiData', { useApiData })

    /* ════════════ 模块 client/hooks/useApiMany（拓扑序依赖在前） ════════════ */
/**
 * client/hooks/useApiMany.ts — 自定义 hooks（cycle-48 阶段 2 · 取数模式复用抽取）
 *
 * 背景：10 处「cancelled + try/catch + setLoading(false)」取数模式散在 5 个视图，
 * 形态一致但各自手写——useApiMany：多端点并行取数（Promise.all + 条目级 fallbackNull 弱依赖降级）。
 * 取数语义（错误收敛 {error} / cancelled 防御 / 早退在 hooks 后）。
 *
 * ⚠️ React 纪律（C24-06）：全组合唯一 require('react') 在 ui-kit——本模块经
 * `import { React } from '../ui-kit.js'` 获取（combo factory 闭包可见）。
 * ⚠️ 兼容纪律：现有视图保持手写形态不动（工作正常），本 hooks 供**新增代码与新拆
 * 子组件**使用；迁移逐视图进行（每批走 npm run test:all 全量兜底）。
 */
/**
 * 单端点取数 hook（cancelled 防御 + error 收敛）。
 *
 * @param fetcher 视图标准接口 api（视图自治取数纪律——api 由宿主注入）
 * @param path    请求路径（含查询串；为 null 时不取数——条件取数场景）
 * @param deps    依赖数组（路径变化/刷新令牌参与依赖——教训「永久 spinner」）
 * @param opt     label（错误消息前缀）/ fallbackNull（请求失败时 data 置 null 而非进 err）
 */
function useApiMany(fetcher, paths, deps) {
    const [data, setData] = React.useState(null);
    const [loading, setLoading] = React.useState((paths || []).some(p => p && p.path));
    const [err, setErr] = React.useState('');
    /**
     * cycle-54 修复（状态管理基建正确性）：原 effect 依赖仅 [deps]，paths 内容变化时
     * 不重取——调用方内联构造 paths（每次渲染新数组）时若 path 含动态参数（wsKey/刷新令牌/
     * 筛选条件），会得到 stale data（「永久 spinner」家族：依赖未覆盖全部取数输入）。
     * 对 paths 做**纯内容序列化**（只读 key/path/fallbackNull，忽略函数/引用差异）作为稳定依赖，
     * 既覆盖内容变化，又不会因内联新数组每次渲染触发无限重取（引用比较的陷阱）。
     */
    const list = Array.isArray(paths) ? paths.filter(p => p && p.key) : [];
    const pathsKey = JSON.stringify(list.map(p => [p.key, p.path, !!p.fallbackNull]));
    React.useEffect(() => {
        let cancelled = false;
        setErr('');
        if (!list.length) {
            setData({});
            setLoading(false);
            return;
        }
        setLoading(true);
        (async () => {
            try {
                const results = await Promise.all(list.map(p => (p.path ? fetcher(p.path).catch(() => null) : Promise.resolve(null))));
                if (cancelled)
                    return;
                const next = {};
                let firstErr = '';
                list.forEach((p, i) => {
                    const d = results[i];
                    if (d && d.error) {
                        next[p.key] = null;
                        if (!firstErr && !p.fallbackNull)
                            firstErr = String(d.error);
                        return;
                    }
                    if (!d) {
                        next[p.key] = null;
                        if (!firstErr && !p.fallbackNull)
                            firstErr = p.key + ' 请求失败';
                        return;
                    }
                    next[p.key] = d;
                });
                setData(next);
                setErr(firstErr);
            }
            catch (e) {
                if (!cancelled) {
                    setData(null);
                    setErr(String((e && e.message) || e));
                }
            }
            finally {
                if (!cancelled)
                    setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [...(Array.isArray(deps) ? deps : []), pathsKey]);
    return { data, loading, err };
}
    __kgM('client/hooks/useApiMany', { useApiMany })

    /* ════════════ 模块 client/hooks/index（拓扑序依赖在前） ════════════ */
/**
 * client/hooks/index.ts — 自定义 hooks barrel 出口（cycle-48 阶段 2）
 *
 * 一 hook 一文件（useApiData.ts / useApiMany.ts）+ barrel 统一出口——视图只
 * import { useXxx } from '../hooks/index.js'。React 经 ui-kit 导入链获取
 * （C24-06 单 require 纪律）；hooks/ 属 client/ 基建层。
 *
 * ⚠️ bundler 形态纪律（C29 教训复现）：**禁用 `export { x } from '...'`（export-from
 * 带源形态）**——bundler 的 collectExports 只认 `function|class|const|let|var` 声明，
 * export-from 被剥成孤立 `from '...';` 残行且重导出的函数体不进依赖图（本轮实测
 * render 旅程全 skipped 的根因）。正解 = import + 独立 export（ui-kit `export { React }`
 * 同款已验证形态）。
 */
    __kgM('client/hooks/index', { useApiData, useApiMany })

    /* ════════════ 模块 client/views/plan-view（拓扑序依赖在前） ════════════ */

/**
 * client/views/plan-view.tsx — cycle-46 幽灵视图补齐（用户确认项①）
 *
 * manifest 声明了 plan/search/method 三个视图、服务端端点全部存活
 * （/api/plan + /api/plan/schedule · /api/search · /api/method + /api/methods），
 * 但无路由无页面——「声明漂移第四形态」。本文件补齐三个轻量页面：
 *   · NativePlanView  学习计划：30 天静态日历 + 智能排程侧重（cycle-30b 域首获页面）
 *   · NativeSearchView 知识检索：sakib/kaogong-skill 全文搜索（DFS 限深 3）
 *   · NativeMethodView 方法参考：kaogong-skill 十主题参考文档
 *
 * 组件规范（cycle-24/C44）：自治 fetch · 早退在全部 hooks 后 · KgLoad/KgErr/KgEmpty 三态基建 ·
 * Props 类型化 · 全中文注释 · R9 零直调。
 */
/** 阶段配色（phase 序号 → 色板；确定性无随机） */
function planPhaseColor(i) {
    const palette = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b'];
    return palette[i % palette.length];
}
/** 画像侧重卡片字段兼容：服务端可能给 focus[] 或 modules[]，正确率可能是 0..1 数字或 '45%' 字符串 */
function profileRateText(f) {
    const r = f.primaryRate != null ? f.primaryRate : f.rate;
    if (r == null)
        return '无作答数据';
    if (typeof r === 'number')
        return '正确率 ' + Math.round(r * 100) + '%';
    return '正确率 ' + String(r);
}
/** 固定做题顺序（用户 2026-12-11 定）：时政/常识 → 资料分析 → 判断推理 → 言语理解 → 数量关系 */
const KG_FIXED_ORDER = ['政治理论', '常识判断', '资料分析', '判断推理', '言语理解与表达', '数量关系'];
/** 按固定顺序排当日侧重（题量仍由服务端弱点×积压模型给，只固定做题次序） */
function kgSortFixed(list) {
    const arr = Array.isArray(list) ? list.slice() : [];
    const idx = (m) => { const i = KG_FIXED_ORDER.indexOf(String((m && m.module) || '')); return i < 0 ? 99 : i; };
    return arr.sort((a, b) => idx(a) - idx(b));
}
/**
 * 行测估分（目标 75 对齐）：/api/stats.mastery 的模块正确率 → 国考 135 题分布加权 → 百分制估分。
 * 权重（135 题版）：资料 20 / 判断 35（含图推）/ 言语 40 / 常识+政治 20 / 数量 15（余 5 题≈放弃不计）。
 * 口径自洽：目标线（资料90/判断85/言语78/常识55/数量50）加权后 ≈ 75 分。
 */
const KG_EXAM_WEIGHTS = { '资料分析': 20, '判断推理': 35, '言语理解与表达': 40, '常识判断': 10, '政治理论': 10, '数量关系': 15 };
function kgEstimateScore(mastery) {
    const rows = KG_FIXED_ORDER.map((m) => {
        const w = KG_EXAM_WEIGHTS[m] || 0;
        const s = (mastery && mastery[m]) || null;
        const answered = s ? (s.answered || 0) : 0;
        const rate = s && answered > 0 ? (s.rate || 0) : null;
        return { module: m, weight: w, answered, rate };
    }).filter((r) => r.weight > 0);
    const totalW = rows.reduce((t, r) => t + r.weight, 0);
    const scored = rows.filter((r) => r.rate != null);
    const est = scored.length
        ? (scored.reduce((t, r) => t + r.rate * r.weight, 0) / scored.reduce((t, r) => t + r.weight, 0)) * 100
        : null;
    return { rows, totalW, est: est == null ? null : Math.round(est * 10) / 10, coveredW: scored.reduce((t, r) => t + r.weight, 0) };
}
const KG_TARGET_RATE = { '资料分析': 90, '判断推理': 85, '言语理解与表达': 78, '常识判断': 55, '政治理论': 55, '数量关系': 50 };
/** Client-side Hamilton apportionment (mirrors server allocateByWeights; deterministic tie-break by order). */
function kgAllocateByWeights(weights, total) {
    const list = (Array.isArray(weights) ? weights : []).map((w, i) => ({ key: w.key, weight: Math.max(0, Number(w.weight) || 0), order: i }));
    const N = Math.max(0, Math.round(Number(total) || 0));
    const sumW = list.reduce((s, x) => s + x.weight, 0);
    if (!list.length)
        return [];
    if (sumW <= 0) {
        const base = Math.floor(N / list.length);
        let rem = N - base * list.length;
        return list.map((x) => ({ key: x.key, count: base + (rem-- > 0 ? 1 : 0) }));
    }
    const rows = list.map((x) => {
        const exact = (N * x.weight) / sumW;
        const base = Math.floor(exact);
        return { key: x.key, order: x.order, base, frac: exact - base, count: base };
    });
    let left = N - rows.reduce((s, r) => s + r.base, 0);
    const byFrac = rows.slice().sort((a, b) => b.frac - a.frac || a.order - b.order);
    for (let i = 0; i < byFrac.length && left > 0; i++, left--)
        byFrac[i].count += 1;
    return rows.map((r) => ({ key: r.key, count: r.count }));
}
const KG_WARMUP_WEIGHTS = { '政治理论': 6, '常识判断': 6, '资料分析': 12, '判断推理': 11, '言语理解与表达': 10, '数量关系': 5 };
const KG_MOD_SHORT = { '政治理论': '政治', '常识判断': '常识', '资料分析': '资料', '判断推理': '判断', '言语理解与表达': '言语', '数量关系': '数量' };
/** Warmup mix (ordered by KG_FIXED_ORDER, sum = budget). */
function kgWarmupAllocation(budget) {
    const raw = Number(budget);
    const b = (Number.isFinite(raw) && raw >= 0) ? Math.min(500, Math.round(raw)) : 50;
    const rows = kgAllocateByWeights(KG_FIXED_ORDER.map((m) => ({ key: m, weight: KG_WARMUP_WEIGHTS[m] || 5 })), b);
    return KG_FIXED_ORDER.map((m) => {
        const hit = rows.find((r) => r.key === m);
        return { module: m, count: hit ? hit.count : 0 };
    });
}
function kgWarmupMix(budget) {
    return kgWarmupAllocation(budget).map((x) => x.module + ':' + x.count).join(',');
}
function kgWarmupSummary(budget) {
    const arr = kgWarmupAllocation(budget);
    const sum = arr.reduce((s, x) => s + x.count, 0);
    return arr.map((x) => KG_MOD_SHORT[x.module] + ' ' + x.count).join(' + ') + '（共 ' + sum + ' 题）';
}
/** Snack/extra allocation: weights = weakness*backlog W from /plan/schedule profile.modules, ordered by KG_FIXED_ORDER. */
function kgSnackAllocation(profileModules, total) {
    const list = Array.isArray(profileModules) ? profileModules : [];
    const wByMod = new Map(list.map((m) => [String(m.module), Math.max(0, Number(m.W) || 0)]));
    const weights = KG_FIXED_ORDER.map((m) => ({ key: m, weight: wByMod.get(m) || 0 }));
    const alloc = kgAllocateByWeights(weights, total);
    return KG_FIXED_ORDER.map((m) => {
        const hit = alloc.find((r) => r.key === m);
        const src = list.find((x) => String(x.module) === m) || {};
        return { module: m, count: hit ? hit.count : 0, rate: src.rate || null, backlog: Number(src.backlog) || 0, W: Number(src.W) || 0 };
    });
}

function kgWeekdayWarmBudgets(weekdayBudget) {
    const w = Math.max(30, Math.min(200, Math.round(Number(weekdayBudget) || 70)));
    return [w, w, w, w, w, 0, 0];
}
function cycWb(cycle) {
    const v = (cycle && cycle.spec && cycle.spec.weekdayBudget != null) ? cycle.spec.weekdayBudget
        : ((cycle && cycle.plan && cycle.plan.weekdayBudget != null) ? cycle.plan.weekdayBudget
        : ((cycle && cycle.spec && cycle.spec.dailyBudget != null) ? Math.round(Number(cycle.spec.dailyBudget) * 7 / 5) : 70));
    return Math.max(30, Math.min(200, Math.round(Number(v) || 70)));
}
function cplanWarmupMix(cycle) {
    if (cycle && cycle.plan && typeof cycle.plan.warmupMix === 'string' && cycle.plan.warmupMix) {
        const parsedB = cycle.plan.warmupMix.split(',').reduce((acc, part) => acc + (parseInt(part.split(':')[1], 10) || 0), 0);
        const b = cycWb(cycle);
        if (parsedB === b)
            return cycle.plan.warmupMix;
    }
    const b = cycWb(cycle);
    return kgWarmupMix(b);
}
function NativePlanView({ api, onGo }) {
    const [tick, setTick] = React.useState(0);
    // cycle-48：取数迁 useApiMany（语义逐字等价——plan 主源 err 收敛 + sched 弱依赖 fallbackNull）
    // tick in deps: after daily budget save, smart schedule refetches with the new dailyBudget.
    const { data: dApi, loading, err: schedErr } = useApiMany(api, [
        { key: 'plan', path: '/plan' },
        { key: 'sched', path: '/plan/schedule', fallbackNull: true },
    ], [api, tick]);
    // 交互补丁（日卡片可点击）：选中当天 → 展开详情面板（全部任务 + 侧重题量）→ 一键跳刷题
    const [selDay, setSelDay] = React.useState(null);
    const [hoverDay, setHoverDay] = React.useState(null);
    const panelRef = React.useRef(null);
    // ── 补丁：今天跟随真实进度 ──
    // 服务端 /progress.day = planStart 锚点（D1 日历日）+ 已过天数，上限＝模板天数；
    // 客户端负责取回真实值，并提供手动推进/回退（POST /progress {day} → 服务端重锚）。
    const [prog, setProg] = React.useState(null);
    const [dayBusy, setDayBusy] = React.useState(false);
    const anchoredRef = React.useRef(false);
    // ── 补丁：周期（周）计划 + 一键重建（换年份重开一轮不用再手工捣鼓）──
    const [cycle, setCycle] = React.useState(null);
    const [rbOpen, setRbOpen] = React.useState(false);
    const [rb, setRb] = React.useState({ startDate: '', examDate: '', weeks: '', reset: false });
    const [rbBusy, setRbBusy] = React.useState(false);
    const [rbMsg, setRbMsg] = React.useState('');
    const [rbErr, setRbErr] = React.useState('');
    // Daily budget controls (persisted to cycle-plan.json dailyBudget via /plan/cycle/budget).
    const [budgetInput, setBudgetInput] = React.useState('70');
    const [budgetBusy, setBudgetBusy] = React.useState(false);
    const [budgetMsg, setBudgetMsg] = React.useState('');
    const [budgetErr, setBudgetErr] = React.useState('');
    const [doneDates, setDoneDates] = React.useState({});
    React.useEffect(() => {
        let cancelled = false;
        Promise.resolve(api('/pool/done-by-date?summary=1')).then((r) => {
            if (!cancelled && r && r.dates) setDoneDates(r.dates || {});
        }).catch(() => { });
        return () => { cancelled = true; };
    }, [api, tick]);
    React.useEffect(() => {
        let cancelled = false;
        Promise.resolve(api('/progress')).then((d) => {
            if (!cancelled && d && !d.error)
                setProg(d);
        }).catch(() => { });
        return () => { cancelled = true; };
    }, [api, tick]);
    // 首次进入计划页：锚定起点（今天 = D1），之后「今天」随日历自然前进
    React.useEffect(() => {
        if (!prog || prog.planStart || anchoredRef.current)
            return;
        anchoredRef.current = true;
        const n = new Date();
        const iso = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
        Promise.resolve(api('/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planStart: iso }) }))
            .then(() => { setTick((t) => t + 1); })
            .catch(() => { anchoredRef.current = false; });
    }, [prog, api]);
    // ── 补丁：估分卡（目标行测 75）── 取 /stats 模块正确率 → 135 题分布加权估分
    const [stats, setStats] = React.useState(null);
    React.useEffect(() => {
        let cancelled = false;
        Promise.resolve(api('/stats')).then((d) => {
            if (!cancelled && d && !d.error)
                setStats(d);
        }).catch(() => { });
        return () => { cancelled = true; };
    }, [api, tick]);
    // 周期计划（周）：独立取数（弱依赖，失败不阻断计划页）
    React.useEffect(() => {
        let cancelled = false;
        Promise.resolve(api('/plan/cycle')).then((d) => {
            if (!cancelled && d && !d.error)
                setCycle(d);
        }).catch(() => { });
        return () => { cancelled = true; };
    }, [api, tick]);
    const cycleWeekdayBudget = cycWb(cycle);
    React.useEffect(() => {
        setBudgetInput(String(cycleWeekdayBudget));
    }, [cycleWeekdayBudget]);
    React.useEffect(() => {
        if (selDay == null || !panelRef.current)
            return;
        try {
            panelRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        catch {
            /* 环境不支持滚动定位时忽略（不影响选中态） */
        }
    }, [selDay]);
    const plan = dApi && dApi.plan;
    const sched = dApi && dApi.sched;
    const err = schedErr || (!plan && loading ? '' : (!plan ? '计划数据不可用' : ''));
    if (loading)
        return React.createElement(KgLoad, { flex: true });
    if (err || !plan)
        return React.createElement(KgErr, { msg: err || '无数据', label: '学习计划加载失败' });
    const days = Array.isArray(plan.days) ? plan.days : [];
    const phases = Array.isArray(plan.phases) ? plan.phases : [];
    const schedDays = (sched && Array.isArray(sched.schedule)) ? sched.schedule : [];
    const schedByDay = new Map();
    for (const d of schedDays)
        schedByDay.set(Number(d.day), d);
    const profile = sched && sched.profile;
    const maxDay = Math.max(1, days.length || 30);
    const curDay = Math.max(1, Math.min(maxDay, Math.round(Number(prog && prog.day) || 1)));
    // 手动推进/回退：服务端按 day 重锚 planStart（「今天」= 该日），随后随日历继续前进
    const setDay = (target) => {
        const t = Math.max(1, Math.min(maxDay, Math.round(Number(target) || 1)));
        setDayBusy(true);
        Promise.resolve(api('/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ day: t }) }))
            .catch(() => { })
            .then(() => { setDayBusy(false); setTick((x) => x + 1); });
    };
    const sel = (selDay == null) ? null : (days.find((d) => Number(d.day) === Number(selDay)) || null);
    const selSched = sel ? (schedByDay.get(Number(sel.day)) || null) : null;
    const goPractice = (module) => { if (onGo && module)
        onGo('practice', { module }); };
    const goReviewDate = (dateStr, target, mix) => {
        if (!onGo || !dateStr) return;
        const params = { reviewDate: dateStr };
        const t = Number(target) || 0;
        if (t > 0) params.reviewTarget = String(Math.round(t));
        if (mix) params.reviewMix = String(mix);
        onGo('practice', params);
    };
    const dayPlanTarget = (dateStr) => {
        const wd = ((cycle && cycle.plan && cycle.plan.weekDays) || []).find((d) => d.date === dateStr);
        if (wd) {
            if (Number(wd.warmBudget) > 0) return { target: Number(wd.warmBudget), mix: wd.warmMix || '' };
            if (wd.go === 'essay' || wd.essayOnly) { const dn = (doneDates && doneDates[dateStr]) || 0; return { target: dn, mix: '' }; }
        }
        return { target: cycleWeekdayBudget, mix: kgWarmupMix(cycleWeekdayBudget) };
    };
    // 周期节奏跳转：practice 走模块刷题；exam=整卷答题模式；essay=申论
    // v1.0.6：essay 带 auto='1' —— 申论改为「自动挑一道没写过的题直入作答」
    // （用户诉求「申论也自动选题」；用户不必再自己在申论列表里挑题）。
    // 其余入口保持 onGo(r.go, {}) 把参数决定权留给路由层。
    // kg-PLAN-05：计划卡两个练习入口与文案题量严格对齐（不再跳「错题回炉 10 题」导致只出 5 题）：
    // · 保温入口：全模块混合 50 题（政治 6 + 常识 6 + 资料 12 + 判断 11 + 言语 10 + 数量 5），题库抽题、固定顺序；
    // · 主攻加深：当天主攻模块额外 +N 题（周一政治 5+常识 5、周二资料 12…），单独成卷。
    const warmupMix = cplanWarmupMix(cycle);
    const warmupSummary = kgWarmupSummary(cycleWeekdayBudget);
    const wbArr = kgWeekdayWarmBudgets(cycleWeekdayBudget);
    const wbByDate = (cycle && cycle.plan && Array.isArray(cycle.plan.weekDays))
        ? cycle.plan.weekDays.reduce((m, d, i) => { m[d.date] = d.warmBudget != null ? Number(d.warmBudget) : wbArr[i]; return m; }, {})
        : {};
    const saveBudget = (val) => {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n) || n < 30 || n > 200) {
            setBudgetErr('请输入 30–200 之间的整数（工作日每天保温题量）');
            setBudgetMsg('');
            return;
        }
        setBudgetBusy(true);
        setBudgetErr('');
        setBudgetMsg('');
        Promise.resolve(api('/plan/cycle/budget', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ weekdayBudget: n }) }))
            .then((r) => {
                setBudgetBusy(false);
                if (!r || r.error || r.ok === false) {
                    setBudgetErr((r && r.error) ? String(r.error) : '保存失败');
                    return;
                }
                const savedB = Math.max(30, Math.min(200, Math.round(Number(r.weekdayBudget != null ? r.weekdayBudget : n) || n)));
                const sumB = kgWarmupSummary(savedB);
                const mixB = kgWarmupMix(savedB);
                setCycle((c) => c ? Object.assign({}, c, {
                    spec: Object.assign({}, c.spec || {}, { weekdayBudget: savedB, dailyBudget: Math.max(1, Math.round(savedB * 5 / 7)) }),
                    plan: c.plan ? Object.assign({}, c.plan, {
                        weekdayBudget: savedB,
                        weekdayWarmBudgets: [savedB, savedB, savedB, savedB, savedB, 0, 0],
                        warmupSummary: sumB,
                        weekDays: (c.plan.weekDays || []).map((d) => (d.go === 'practice' || d.contentKey === 'warm') ? Object.assign({}, d, { warmBudget: savedB, warmMix: mixB, warmSummary: sumB, content: '全模块保温（含周末分摊）：' + sumB + '；主攻加深：' + (d.boostLabel || '') }) : d),
                    }) : c.plan,
                }) : c);
                setBudgetInput(String(savedB));
                setBudgetMsg('已保存并生效：周一～周五每天保温 ' + savedB + ' 题（' + sumB + '），周六、周日只做申论。刷新或重进计划页也会保留。');
                setTick((t) => t + 1);
            })
            .catch((e) => {
                setBudgetBusy(false);
                setBudgetErr('保存失败：' + ((e && e.message) ? e.message : String(e)));
            });
    };
    const goSnack = (n) => {
        if (!onGo)
            return;
        const alloc = kgSnackAllocation(profile && profile.modules, n);
        const mix = alloc.filter((x) => x.count > 0).map((x) => x.module + ':' + x.count).join(',');
        if (mix)
            onGo('practice', { mix, mixLabel: '今日加餐 +' + n + ' 题' });
    };
    const goCycle = (r, kind) => {
        if (!onGo || !r || !r.go)
            return;
        if (r.go === 'practice') {
            if (kind === 'boost') {
                const b = r.boost && typeof r.boost === 'object' ? r.boost : {};
                const mix = Object.entries(b).filter(([, n]) => Number(n) > 0).map(([m, n]) => m + ':' + Number(n)).join(',');
                if (mix)
                    onGo('practice', { mix, mixLabel: '主攻加深' });
                else if (r.module)
                    onGo('practice', { module: r.module, srs: '0' });
                return;
            }
            const wb = r.warmBudget != null ? Number(r.warmBudget) : (wbByDate[r.date] != null ? wbByDate[r.date] : cycleWeekdayBudget);
            if (wb <= 0)
                return;
            const mix = r.warmMix || kgWarmupMix(wb);
            onGo('practice', { mix, mixLabel: '每日保温（含周末分摊）' });
            return;
        }
        if (r.go === 'essay') {
            onGo('essay', { mode: 'paper', region: '浙江', paperType: r.paperType || 'A类', auto: '1' });
            return;
        }
        onGo(r.go, {});
    };
    // kg-UI-13：保底卡从「六个去练按钮」改为纯信息卡 —— 今日题量直接取当天排程（schedSchedule.focus），
    // 与「📆 每周计划」卡的分工是：这张卡说「全部模块各练几题」（题量口径），那张卡说「52 周哪天整卷/申论」
    // （时间口径）。跳转入口只保留周计划格子里的「🎯 主攻 … 去练 ›」一处，避免两个按钮落到同一处。
    const todaySched = schedByDay.get(curDay) || null;
    const todayFocus = Array.isArray(todaySched && todaySched.focus) ? todaySched.focus : [];
    const todayQty = new Map();
    let todayTotal = 0;
    for (const f of todayFocus) {
        const n = Number(f && f.suggested);
        if (!Number.isFinite(n) || n <= 0)
            continue;
        todayQty.set(String(f.module), n);
        todayTotal += n;
    }
    // 打开重建表单：预填当前规格（阶段/节奏/规则沿用，只改日期与总周数）
    const openRebuild = () => {
        const sp = (cycle && cycle.spec) ? cycle.spec : {};
        setRb({ startDate: sp.startDate || '', examDate: sp.examDate || '', weeks: sp.totalWeeks ? String(sp.totalWeeks) : '', reset: false });
        setRbMsg('');
        setRbErr('');
        setRbOpen(true);
    };
    const doRebuild = () => {
        if (rbBusy)
            return;
        setRbBusy(true);
        setRbErr('');
        setRbMsg('');
        const payload = { startDate: rb.startDate, examDate: rb.examDate, resetProgress: !!rb.reset };
        if (rb.weeks !== '' && rb.weeks != null)
            payload.weeks = Number(rb.weeks);
        Promise.resolve(api('/plan/cycle/rebuild', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }))
            .then((r) => {
                setRbBusy(false);
                if (!r || r.error || r.ok === false) {
                    setRbErr((r && r.error) ? r.error : '重建失败');
                    return;
                }
                const f = r.files || {};
                setRbMsg('已重建：' + (f.md || '') + (f.backup ? '（旧版备份 ' + f.backup + '）' : ''));
                setTick((t) => t + 1);
            })
            .catch((e) => {
                setRbBusy(false);
                setRbErr('重建失败：' + ((e && e.message) ? e.message : String(e)));
            });
    };
    const cplan = (cycle && cycle.plan) ? cycle.plan : null;
    // kg-PLAN-04：「今天」以真实日期 + 真实星期为准 —— 与「📆 每周计划」同源（sched.schedule[i].cycle），
    // 周六/周日是整卷日时，本卡直接说「今天整卷」，不再假装今天排 50 题保温。
    const todayCycle = (todaySched && todaySched.cycle) ? todaySched.cycle : ((cplan && cplan.todayRhythm) ? cplan.todayRhythm : null);
    const todayExam = !!(todaySched ? todaySched.examDay : (todayCycle && todayCycle.go === 'exam'));
    const todayEssay = !!(todaySched && (todaySched.essayDay || (todaySched.cycle && todaySched.cycle.go === 'essay'))) || (!todaySched && todayCycle && todayCycle.go === 'essay');
    const todayDateText = (todayCycle && todayCycle.date) ? (todayCycle.date + ' ' + (todayCycle.weekday || '')) : '';
    const todayHead = todayDateText ? ('今天 ' + todayDateText) : ('今天 D' + curDay);
    const todayPrimary = (todaySched && todaySched.primary) ? String(todaySched.primary) : '';
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8, flexWrap: 'wrap' } },
            React.createElement("span", { style: { fontWeight: 800, fontSize: 15 } }, '🗓 学习计划'),
            React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } },
                phases.length + ' 阶段 · ' + days.length + ' 天冲刺模板（study-plan.md 事实源）',
                sched ? ' · 智能排程已按画像重排侧重' : ''),
            React.createElement("span", { style: { fontSize: 11, color: '#6366f1', fontWeight: 600 } }, '· 点卡片看当天安排，可直接开练')),
        React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' } },
            React.createElement("span", { style: { fontSize: 11.5, fontWeight: 800, color: '#4338ca' } }, '今天 D' + curDay + ' / ' + maxDay + ' 天' + (todayDateText ? ' · ' + todayDateText : '')),
            React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '3px 10px' }, disabled: dayBusy || curDay <= 1, onClick: () => setDay(curDay - 1) }, '◀ 前一天'),
            React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '3px 10px' }, disabled: dayBusy || curDay >= maxDay, onClick: () => setDay(curDay + 1) }, '下一天 ▶'),
            React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '3px 10px' }, disabled: dayBusy, onClick: () => setDay(1) }, '今天为 D1'),
            prog && prog.planStart ? React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-muted)' } }, '起点 ' + prog.planStart) : null,
            React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-muted)' } }, '· 「今天」随日期自动前进，可手动推进/回退')),
        cplan ? (React.createElement(Card, { title: '📆 每周计划（周期主线 · 换年份一键重建）' },
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 } },
                React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.14)', color: '#047857' } }, cplan.startDate + ' → ' + cplan.examDate),
                React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700 } }, '共 ' + cplan.totalWeeks + ' 周'),
                React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700, color: '#4338ca' } }, cplan.started ? ('当前 W' + cplan.currentWeek) : ('距开始 ' + cplan.daysToStart + ' 天')),
                React.createElement("span", { style: { fontSize: 11.5 } }, '距考试 ' + cplan.daysToExam + ' 天'),
                cplan.phase ? React.createElement("span", { style: { fontSize: 11.5, fontWeight: 700 } }, '阶段：' + cplan.phase.key + ' ' + cplan.phase.name) : null),
            cplan.phase ? React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginBottom: 8 } },
                '目标：' + cplan.phase.goal + '　验收线：' + cplan.phase.accept) : null,
            React.createElement("div", { style: { fontSize: 11.5, fontWeight: 700, marginBottom: 6 } },
                (cplan.started ? '本周' : '第 1 周') + '节奏（W' + cplan.focusWeek + '）'),
            React.createElement("div", { "data-kg-week-grid": "2rows-5-2", style: { display: 'grid', gridTemplateColumns: 'repeat(10,minmax(0,1fr))', gap: 8 } },
                (cplan.weekDays || []).map((d, i) => (React.createElement("div", { key: 'wd' + i, "data-kg-week-cell": i < 5 ? 'weekday' : 'weekend', style: { gridColumn: (i < 5 ? 'span 2' : 'span 5'), background: d.isToday ? 'rgba(99,102,241,.08)' : 'var(--surface-card,#fff)', border: '1px solid rgba(148,163,184,.15)', borderRadius: 10, padding: '8px 10px' } },
                    React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                        React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.10)', color: '#4338ca' } }, d.weekday),
                        React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-muted)' } }, d.date),
                        d.isToday ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(16,185,129,.14)', color: '#047857' } }, '今天') : null),
                    React.createElement("div", { style: { fontWeight: 700, fontSize: 12, marginTop: 4 } }, d.theme),
                    React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 2 } },
                        (d.content && d.content.includes('全模块保温'))
                            ? ('全模块保温（含周末分摊）：' + (d.warmSummary || warmupSummary) + (d.content.includes('；主攻加深') ? d.content.slice(d.content.indexOf('；主攻加深')) : ''))
                            : d.content),
                    onGo && d.go
                        ? (d.go === 'practice'
                            ? (doneDates && doneDates[d.date] > 0
                                ? React.createElement("div", { style: { marginTop: 6, display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' } },
                                    (() => { const pt = dayPlanTarget(d.date); return React.createElement("button", { className: "kg-navbtn", "data-kg-review-day": d.date, style: { fontSize: 10.5, padding: '3px 9px', fontWeight: 700, background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff', border: 0 }, onClick: () => goReviewDate(d.date, pt.target, pt.mix), title: '计划题量 ' + pt.target + ' 题：当天已做过的 ' + doneDates[d.date] + ' 题保留原答案与解析，差额补齐新题继续作答' }, (pt.target > 0 ? ('📋 继续完成 ' + pt.target + ' 题计划 ›') : ('📖 查看当天做过的 ' + doneDates[d.date] + ' 题 ›'))); })(),
                                    React.createElement("button", { className: "kg-navbtn", style: { fontSize: 10.5, padding: '2px 8px' }, onClick: () => goCycle(d, 'warmup'), title: '重新抽一套新题（不覆盖当天记录）' }, '🎲 再练一套新题 ' + (d.warmBudget != null ? d.warmBudget : cycleWeekdayBudget) + ' 题 ›'))
                                : React.createElement("div", { style: { marginTop: 6, display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' } },
                                React.createElement("button", { className: "kg-navbtn", style: { fontSize: 10.5, padding: '3px 9px', fontWeight: 700, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 }, 'data-kg-warmup-btn': String(d.warmBudget != null ? d.warmBudget : cycleWeekdayBudget), onClick: () => goCycle(d, 'warmup'), title: '全模块保温 ' + (d.warmBudget != null ? d.warmBudget : cycleWeekdayBudget) + ' 题：' + (d.warmSummary || warmupSummary) + '（题库抽题，按固定顺序 政治→常识→资料→判断→言语→数量）' }, '🔥 全模块保温 ' + (d.warmBudget != null ? d.warmBudget : cycleWeekdayBudget) + ' 题 ›'),
                                d.boost && Object.keys(d.boost).length
                                    ? React.createElement("button", { className: "kg-navbtn", style: { fontSize: 10.5, padding: '3px 9px', fontWeight: 700 }, onClick: () => goCycle(d, 'boost'), title: '主攻加深（额外题量，单独成卷）：' + (d.boostLabel || '') }, '🎯 主攻加深 ' + (d.boostLabel || '') + ' ›')
                                    : null,
                                React.createElement("div", { style: { fontSize: 10, color: 'var(--text-faint)', lineHeight: 1.5 } }, '题库抽题 · 不走错题回炉')))
                            : React.createElement("button", { className: "kg-navbtn", "data-kg-essay-btn": d.date, style: d.go === 'essay' ? { fontSize: 11, padding: '4px 11px', marginTop: 6, fontWeight: 700, background: 'linear-gradient(135deg,#8b5cf6,#6366f1)', color: '#fff', border: 0 } : { fontSize: 10.5, padding: '2px 8px', marginTop: 6 }, onClick: () => goCycle(d) }, d.go === 'essay' ? '✍️ ' + (d.goLabel || '写申论 ›') : d.goLabel)) : null)))),
            React.createElement("div", { "data-kg-weekend-note": "1", style: { fontSize: 11, color: '#6d28d9', background: 'rgba(139,92,246,.08)', borderRadius: 8, padding: '7px 10px', marginTop: 10, lineHeight: 1.6 } }, '📌 周末只做申论：周六、周日行测 0 题；工作日每天固定保温 ' + cycleWeekdayBudget + ' 题（全周行测保温共 ' + (cycleWeekdayBudget * 5) + ' 题）。'),
            React.createElement("div", { 'data-kg-budget-box': '1', style: { marginTop: 12, padding: '10px 12px', border: '1px solid rgba(99,102,241,.22)', borderRadius: 10, background: 'rgba(99,102,241,.05)' } },
                React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                    React.createElement("span", { style: { fontSize: 12.5, fontWeight: 800, color: '#4338ca' } }, '工作日每天保温题量（周一～周五）'),
                    [50, 60, 70, 80, 100].map((v) => React.createElement("button", {
                        key: 'qb' + v,
                        className: "kg-navbtn",
                        'data-kg-budget-preset': String(v),
                        style: { fontSize: 11, padding: '3px 10px', fontWeight: 700, background: cycleWeekdayBudget === v ? 'rgba(99,102,241,.22)' : undefined },
                        disabled: budgetBusy,
                        title: '点一下直接保存为每天 ' + v + ' 题',
                        onClick: () => { setBudgetInput(String(v)); saveBudget(v); },
                    }, v + ' 题')),
                    React.createElement("input", {
                        type: 'number', min: 30, max: 200, step: 1,
                        value: budgetInput,
                        'aria-label': '工作日每天保温题量（30-200）',
                        'data-kg-budget-input': '1',
                        style: { width: 76, fontSize: 12, padding: '3px 6px', borderRadius: 6, border: '1px solid rgba(148,163,184,.4)' },
                        onChange: (e) => setBudgetInput(e.target.value),
                        onKeyDown: (e) => { if (e.key === 'Enter') saveBudget(budgetInput); },
                    }),
                    React.createElement("button", { className: "kg-navbtn", 'data-kg-budget-save': '1', style: { fontSize: 11, padding: '4px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 }, disabled: budgetBusy, onClick: () => saveBudget(budgetInput) }, budgetBusy ? '保存中…' : '保存')),
                React.createElement("div", { style: { fontSize: 11, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 } },
                    '点上方数字直接保存，或在框里输入后点「保存」（也可按回车）。保存后立即写入计划并更新上面所有卡片，重进页面依然生效；填的是实际每天做的题数，不再二次换算。'),
                React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 } },
                    '当前分配：周一～周五每天各 ' + cycleWeekdayBudget + ' 题（' + kgWarmupSummary(cycleWeekdayBudget) + '）；周六 / 周日 0 道行测、只做申论。'),
                budgetErr ? React.createElement("div", { style: { fontSize: 11, color: '#dc2626', marginTop: 4 } }, budgetErr) : null,
                budgetMsg ? React.createElement("div", { 'data-kg-budget-msg': '1', style: { fontSize: 11, color: '#047857', marginTop: 4, fontWeight: 600 } }, '✅ ' + budgetMsg) : null),
            React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' } },
                React.createElement("button", { className: "kg-navbtn", style: { padding: '6px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#10b981,#0ea5e9)', color: '#fff', border: 0 }, onClick: openRebuild }, '🔁 重建每周计划'),
                React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-muted)' } }, '换年份重开一轮：只改起始日与目标考试日，阶段 / 节奏 / 规则沿用现有规格'),
                cycle && cycle.files ? React.createElement("span", { style: { fontSize: 10, color: 'var(--text-muted)' } }, '规格 ' + cycle.files.spec) : null),
            rbOpen ? (React.createElement("div", { style: { marginTop: 10, padding: 10, border: '1px dashed rgba(148,163,184,.35)', borderRadius: 10, background: 'rgba(148,163,184,.06)' } },
                React.createElement("div", { style: { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' } },
                    React.createElement("label", { style: { fontSize: 11, display: 'flex', flexDirection: 'column', gap: 3 } }, '起始日期',
                        React.createElement("input", { type: 'date', value: rb.startDate, onChange: (e) => setRb({ ...rb, startDate: e.target.value }) })),
                    React.createElement("label", { style: { fontSize: 11, display: 'flex', flexDirection: 'column', gap: 3 } }, '目标考试日',
                        React.createElement("input", { type: 'date', value: rb.examDate, onChange: (e) => setRb({ ...rb, examDate: e.target.value }) })),
                    React.createElement("label", { style: { fontSize: 11, display: 'flex', flexDirection: 'column', gap: 3 } }, '总周数',
                        React.createElement("input", { type: 'number', min: 1, max: 520, value: rb.weeks, onChange: (e) => setRb({ ...rb, weeks: e.target.value }) })),
                    React.createElement("label", { style: { fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 } },
                        React.createElement("input", { type: 'checkbox', checked: rb.reset, onChange: (e) => setRb({ ...rb, reset: e.target.checked }) }),
                        '清空作答记录（保留错题本）'),
                    React.createElement("button", { className: "kg-navbtn", style: { padding: '6px 14px', fontWeight: 700 }, disabled: rbBusy, onClick: doRebuild }, rbBusy ? '重建中…' : '确认重建'),
                    React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '6px 12px' }, onClick: () => setRbOpen(false) }, '取消')),
                rbErr ? React.createElement("div", { style: { fontSize: 11, color: '#dc2626', marginTop: 6 } }, rbErr) : null,
                rbMsg ? React.createElement("div", { style: { fontSize: 11, color: '#047857', marginTop: 6, wordBreak: 'break-all' } }, rbMsg) : null)) : null)) : null,
        profile ? (React.createElement(Card, { title: '🎯 保底练哪几块（今日题量分配 · 弱点 × 积压模型）' },
            React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginBottom: 8 } },
                todayEssay
                    ? (todayHead + ' · 「' + ((todayCycle && todayCycle.theme) || '申论日') + '」——周末只做申论：今天行测 0 题（周末行测量已分摊到周一至周五），下面六块今日均为 0 题；安心写申论、做好批改复盘。')
                    : todayExam
                    ? (todayHead + ' · 周期节奏「' + ((todayCycle && todayCycle.theme) || '整卷') + '」——整卷日：先做整套限时卷（行测 120 分钟，交卷看逐题解析与错题回炉），下面六块题量只作整卷后的补给参考。')
                    : todayTotal > 0
                        ? (todayHead + (todayPrimary ? ' · 主攻「' + todayPrimary + '」' : '') + ' —— 共 ' + todayTotal + ' 题，按下面比例分到六块：弱点越重、错题积压越多，分到的题越多；六块每天都要练到。')
                        : '当天排程数据不可用，下面只列各模块当前正确率与错题积压。'),
            React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 8 } }, kgSortFixed(profile.focus || profile.modules || []).slice(0, 6).map((f, i) => {
                const qty = todayQty.get(String(f.module)) || 0;
                return React.createElement("div", { key: String(f.module) + i, style: { background: 'var(--surface-card,#fff)', border: '1px solid rgba(148,163,184,.15)', borderRadius: 10, padding: '8px 10px' } },
                    React.createElement("div", { style: { fontWeight: 700, fontSize: 12 } }, f.module),
                    React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 } },
                        profileRateText(f),
                        typeof f.backlog === 'number' && f.backlog > 0 ? ' · 积压 ' + f.backlog : ''),
                    React.createElement("div", { style: { fontSize: 11.5, fontWeight: 700, marginTop: 4, color: qty > 0 ? '#4338ca' : 'var(--text-faint)' } }, qty > 0 ? ('今日 ' + qty + ' 题') : '今日 0 题'));
            })),
            React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 6 } },
                todayEssay
                    ? '要写申论就点上面「📆 每周计划」今天格子里的「✍️ 写申论 ›」（自动挑一道没写过的题直入作答）。'
                    : todayExam
                    ? '要开练就点下一张卡「📆 每周计划」里今天格子的「开整卷 ›」；本卡只说明今天是不是整卷日、补给题量怎么分，不放跳转按钮（否则与周计划重复）。'
                    : '要开练就点下一张卡「📆 每周计划」里当天格子的「🎯 主攻 … 去练 ›」；本卡只说明今天题量怎么分，不放跳转按钮（否则与周计划重复）。'))) : null,
        React.createElement(Card, { title: '🍱 今日加餐（薄弱模块 + 错题积压权重 · 单独成卷）' },
            React.createElement("div", { 'data-kg-snack-card': '1', style: { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, marginBottom: 8 } },
                '状态好或想把节假日进度提前？在保温之外点一份加餐：按当前画像「弱点 × 积压」权重分配到六个模块（不是平均分配），直接从题库抽题、不走错题回炉，单独成卷。'),
            React.createElement("div", { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                [20, 30, 50].map((n) => React.createElement("button", {
                    key: 'snack' + n,
                    className: "kg-navbtn",
                    'data-kg-snack-btn': String(n),
                    style: { fontSize: 12, padding: '6px 14px', fontWeight: 700, background: n === 30 ? 'linear-gradient(135deg,#6366f1,#8b5cf6)' : undefined, color: n === 30 ? '#fff' : undefined, border: n === 30 ? 0 : undefined },
                    onClick: () => goSnack(n),
                    title: '加餐 +' + n + ' 题（' + kgSnackAllocation(profile && profile.modules, n).filter(x => x.count > 0).map(x => (KG_MOD_SHORT[x.module] || x.module) + ' ' + x.count).join(' + ') + '）',
                }, n === 30 ? '🍱 今日加餐 +30 题（默认）›' : '加餐 +' + n + ' 题 ›'))),
            React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-muted)', marginTop: 8 } },
                '默认 +30 题分配预览：' + kgSnackAllocation(profile && profile.modules, 30).filter(x => x.count > 0).map(x => (KG_MOD_SHORT[x.module] || x.module) + ' ' + x.count + ' 题').join(' · ')),),
        stats ? (React.createElement(Card, { title: '🎯 目标差距 · 行测估分（目标 75）· 差哪块补哪块' },
            (() => {
                const est = kgEstimateScore(stats.mastery);
                const hasData = est.rows.some((r) => r.answered > 0);
                if (!hasData)
                    return React.createElement("div", { style: { fontSize: 12, color: 'var(--text-muted)' } },
                        '还没有作答数据 — 做完第一张卷后这里会显示估分、与 75 分线的差距、每个模块离目标正确率的距离。');
                const estColor = est.est >= 75 ? '#10b981' : est.est >= 60 ? '#6366f1' : '#f59e0b';
                const gap = est.est - 75;
                const gapText = gap >= 0 ? ('超目标 +' + gap.toFixed(1)) : ('差 ' + Math.abs(gap).toFixed(1) + ' 分');
                return React.createElement("div", null,
                    React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 8 } },
                        React.createElement("span", { style: { fontSize: 34, fontWeight: 800, color: estColor } }, String(est.est)),
                        React.createElement("span", { style: { fontSize: 13, color: 'var(--text-muted)' } }, gapText + ' · 已练模块覆盖 ' + est.coveredW + '/' + est.totalW + ' 分值权重'),
                        React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-faint)' } }, '按国考 135 题分值分布加权（资料20/判断35/言语40/常识+政治20/数量15）')),
                    est.rows.map((r, i) => {
                        const tr = KG_TARGET_RATE[r.module] || 0;
                        const cur = r.rate == null ? null : Math.round(r.rate * 100);
                        const gap2 = cur == null ? null : cur - tr;
                        return React.createElement("div", { key: 'er' + i, style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 } },
                            React.createElement("span", { style: { fontSize: 11.5, flex: '0 0 110px', fontWeight: 700 } }, r.module),
                            React.createElement("span", { style: { fontSize: 11, width: 150, color: 'var(--text-muted)' } },
                                (cur == null ? '— 未开练' : (cur + '%')) + ' / 目标 ' + tr + '%' + (r.answered ? '（' + r.answered + ' 题）' : '')),
                            cur == null ? null
                                : React.createElement("span", { style: { ...KV_TAG, background: gap2 >= 0 ? 'rgba(16,185,129,.14)' : 'rgba(245,158,11,.14)', color: gap2 >= 0 ? '#047857' : '#b45309' } },
                                    gap2 > 0 ? '达标 +' + gap2 : gap2 === 0 ? '达标' : '差 ' + Math.abs(gap2) + ' 个点'),
                            onGo ? React.createElement("button", { className: "kg-navbtn", style: { fontSize: 10.5, padding: '2px 8px' }, onClick: () => goPractice(r.module) }, '去练 ›') : null);
                    }),
                    React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 6 } },
                        '估分随每次判分自动更新；目标线口径：资料≥90% 判断≥85% 言语≥78% 常识≥55% 数量做8对6。',
                        React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginTop: 2 } },
                            '分工：上一张卡管「今天保底练哪几块」（全部模块都练，弱点加权），这张卡管「哪块在拖分」（按 135 题分值）。差 5 个点以上的模块，当天主攻就换成它。')));
            })())) : null,
        sel ? (React.createElement("div", { ref: panelRef, style: { marginBottom: 12 } },
            React.createElement(Card, { title: 'D' + sel.day + ' · ' + sel.title + (selSched && selSched.cycle && selSched.cycle.date ? ' · ' + selSched.cycle.date + ' ' + (selSched.cycle.weekday || '') : '') + (Number(sel.day) === curDay ? '（今天）' : '') },
                React.createElement("div", { style: { fontSize: 12, lineHeight: 1.8 } },
                    (sel.tasks || []).length
                        ? (sel.tasks || []).map((t, ti) => (React.createElement("div", { key: 't' + ti, style: { marginBottom: 2 } }, '· ' + t)))
                        : React.createElement("div", { style: { color: 'var(--text-muted)' } }, '（模板未写当天任务）'),
                    selSched && selSched.essayDay
                        ? React.createElement("div", { style: { marginTop: 10, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,.25)' } },
                            React.createElement("div", { style: { fontWeight: 700, fontSize: 12, color: '#6d28d9', marginBottom: 4 } }, '✍️ 申论日 · 只做申论（行测 0 题）'),
                            React.createElement("div", { style: { fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 } }, ((selSched.cycle && selSched.cycle.theme) || '申论专项') + '：原周末行测量已分摊到周一至周五，今天不用刷行测，专心把申论写完、对照采分点复盘。'))
                        : null,
                    selSched && !selSched.essayDay && Array.isArray(selSched.focus) && selSched.focus.length
                        ? (React.createElement("div", { style: { marginTop: 10, paddingTop: 10, borderTop: '1px dashed rgba(148,163,184,.25)' } },
                            React.createElement("div", { style: { fontWeight: 700, fontSize: 12, marginBottom: 2 } }, selSched.examDay ? '整卷日 · 六块补给题量' : '当日侧重 · 建议题量'),
                            React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 6 } }, selSched.examDay
                                ? '按周期节奏今天是整卷日：先做整套限时卷（行测 120 分钟，交卷看逐题解析与错题回炉）；下面六块题量只作整卷后的补给参考，不必按顺序刷完。'
                                : '做题顺序：时政/常识 → 资料分析 → 判断推理 → 言语理解 → 数量关系（题量按弱点自动，顺序固定）｜保温层：每模块点「去练 ›」各抽一卷（每卷 10 题，做建议题量即可停），主攻模块连抽到建议量'),
                            kgSortFixed(selSched.focus).map((f, fi) => (React.createElement("div", { key: 'f' + fi, style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 } },
                                React.createElement("span", { style: { fontSize: 11.5, flex: 1, minWidth: 0, fontWeight: f.primary ? 700 : 400 } }, f.module + (f.primary ? '（主攻）' : '')),
                                React.createElement("span", { style: { fontSize: 11, fontWeight: 700, color: f.primary ? '#4338ca' : 'var(--text-muted)' } }, (f.suggested || 0) + ' 题'),
                                onGo ? React.createElement("button", { className: "kg-navbtn", style: { fontSize: 10.5, padding: '2px 8px' }, onClick: () => goPractice(f.module) }, '去练 ›') : null)))))
                        : null,
                    (() => { const sd = (selSched && selSched.cycle && selSched.cycle.date) || (sel.cycle && sel.cycle.date) || ''; const n = sd && doneDates ? (doneDates[sd] || 0) : 0; return n > 0 ? React.createElement("div", { style: { marginTop: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(245,158,11,.10)', border: '1px solid rgba(245,158,11,.3)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                        (() => { const pt = dayPlanTarget(sd); return React.createElement(React.Fragment, null,
                            React.createElement("span", { style: { fontSize: 12, color: '#92400e', fontWeight: 600, flex: 1 } }, pt.target > 0 ? ('📅 ' + sd + ' 计划 ' + pt.target + ' 题（已做过 ' + n + ' 题）：点这里按 ' + pt.target + ' 题整卷打开，已做题保留原答案、补新题继续做') : ('📅 ' + sd + ' 已做过 ' + n + ' 道题，点这里回看原题与解析')),
                            React.createElement("button", { className: "kg-navbtn", "data-kg-review-detail": sd, style: { padding: '6px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff', border: 0 }, onClick: () => goReviewDate(sd, pt.target, pt.mix) }, pt.target > 0 ? ('📋 打开 ' + pt.target + ' 题计划 ›') : ('📖 查看 ' + n + ' 题 ›'))); })()) : null; })(),
                    React.createElement("div", { style: { display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' } },
                        selSched && selSched.essayDay
                            ? React.createElement("button", { className: "kg-navbtn", "data-kg-sel-essay-btn": '1', style: { padding: '6px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#8b5cf6,#6366f1)', color: '#fff', border: 0 }, onClick: () => goCycle({ go: 'essay', essayType: (selSched.cycle && selSched.cycle.essayType) || '' }) }, '✍️ 申论日 · 写申论 ›')
                            : null,
                        selSched && selSched.examDay
                            ? React.createElement("button", { className: "kg-navbtn", style: { padding: '6px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#f59e0b,#ef4444)', color: '#fff', border: 0 }, onClick: () => goCycle((selSched.cycle && selSched.cycle.go) ? selSched.cycle : { go: 'exam' }) }, '📝 整卷日 · 开整卷 ›')
                            : null,
                        /**
                         * v1.0.6 申论入口（用户诉求「申论也自动选题」）：
                         * 周日节奏是「整卷 #2 + 申论 + 校准」，必须给出写申论的直达按钮——
                         * 点击走 goCycle({go:'essay'}) → onGo('essay',{auto:'1'}) → 申论视图自动挑一道
                         * 没写过的题直入作答。判断口径用 cycle.theme 含「申论」或 cycle.go==='essay'，
                         * 两条都命中才显示（不在纯整卷日堆无关按钮）。
                         */
                        selSched && (selSched.examDay || (selSched.cycle && selSched.cycle.go === 'essay')) && (() => {
                            const cy = selSched.cycle || {};
                            const hasEssay = cy.go === 'essay' || /申论/.test(String(cy.theme || ''));
                            if (!hasEssay)
                                return null;
                            return React.createElement("button", { className: "kg-navbtn", style: { padding: '6px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#8b5cf6,#6366f1)', color: '#fff', border: 0 }, onClick: () => goCycle({ go: 'essay' }) }, '✍️ 申论 · 自动挑题 ›');
                        })(),
                        // 非整卷日才给「主攻加深」（整卷日已由上面的整卷按钮占位，避免两个入口抢同一格）
                        selSched && !selSched.examDay && selSched.primary
                            ? React.createElement("button", { className: "kg-navbtn", style: { padding: '6px 14px', fontWeight: 700, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', border: 0 }, onClick: () => goPractice(selSched.primary) }, '🎯 主攻加深：' + selSched.primary + '（10 题一卷，可连抽）')
                            : null,
                        React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '6px 12px' }, onClick: () => setDay(sel.day) }, '📌 设为今天（D' + sel.day + '）'),
                        React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '6px 12px' }, onClick: () => setSelDay(curDay) }, '跳到今天（D' + curDay + '）'),
                        React.createElement("button", { className: "kg-navbtn", style: { fontSize: 11, padding: '6px 12px' }, onClick: () => setSelDay(null) }, '收起')))))) : null,
        React.createElement("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 10 } }, days.map((d, i) => {
            const s = schedByDay.get(Number(d.day));
            const phaseIdx = phases.findIndex((p) => Number(d.day) >= p.startDay && Number(d.day) <= p.endDay);
            const c = planPhaseColor(phaseIdx >= 0 ? phaseIdx : i);
            const isToday = Number(d.day) === curDay;
            const isSel = selDay != null && Number(selDay) === Number(d.day);
            const isHover = hoverDay === Number(d.day);
            return (React.createElement("div", {
                key: String(d.day),
                role: "button",
                tabIndex: 0,
                "aria-pressed": isSel,
                title: '点击查看当天安排',
                onClick: () => setSelDay(isSel ? null : Number(d.day)),
                onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelDay(isSel ? null : Number(d.day));
                } },
                onMouseEnter: () => setHoverDay(Number(d.day)),
                onMouseLeave: () => setHoverDay(null),
                style: {
                    background: 'var(--surface-card,#fff)', borderRadius: 12, padding: 12,
                    border: isSel ? '2px solid #4338ca' : isToday ? '2px solid #6366f1' : '1px solid rgba(148,163,184,.15)',
                    boxShadow: isSel ? '0 0 0 3px rgba(99,102,241,.18)' : isToday ? '0 0 0 3px rgba(99,102,241,.12)' : undefined,
                    cursor: 'pointer',
                    transform: (isHover && !isSel) ? 'translateY(-1px)' : undefined,
                    transition: 'transform .12s ease, box-shadow .12s ease',
                } },
                React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 } },
                    React.createElement("span", { style: { ...KV_TAG, background: c + '18', color: c } }, 'D' + d.day),
                    React.createElement("span", { style: { fontWeight: 700, fontSize: 12.5, flex: 1, minWidth: 0 } }, d.title),
                    s && s.essayDay ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(139,92,246,.16)', color: '#6d28d9' } }, '申论日') : null,
                    s && !s.essayDay && s.examDay ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(245,158,11,.16)', color: '#b45309' } }, '整卷') : null,
                    isToday ? React.createElement("span", { style: { ...KV_TAG, background: 'rgba(99,102,241,.14)', color: '#4338ca' } }, '今天') : null),
                s && s.cycle && s.cycle.date
                    ? React.createElement("div", { style: { fontSize: 10.5, color: 'var(--text-faint)', marginBottom: 4 } }, s.cycle.date + ' ' + (s.cycle.weekday || '') + (s.cycle.theme ? ' · ' + s.cycle.theme : ''))
                    : null,
                (() => { const cd = s && s.cycle && s.cycle.date; const n = cd && doneDates ? (doneDates[cd] || 0) : 0; if (!n) return null; const pt = dayPlanTarget(cd); return React.createElement("button", { className: "kg-navbtn", "data-kg-review-day": cd, style: { fontSize: 10.5, padding: '3px 8px', marginBottom: 6, fontWeight: 700, background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff', border: 0 }, onClick: (e) => { e.stopPropagation(); goReviewDate(cd, pt.target, pt.mix); }, onKeyDown: (e) => e.stopPropagation(), title: cd + ' 计划 ' + pt.target + ' 题，已做 ' + n + ' 题，点击按计划整卷打开' }, pt.target > 0 ? ('📋 计划 ' + pt.target + ' 题（已做 ' + n + '） ›') : ('📖 已做 ' + n + ' 题 · 看原题 ›')); })(),
                (s && s.essayDay ? ['只做申论（行测 0 题，周末行测量已摊到工作日）'] : (d.tasks || []).slice(0, 3)).map((t, ti) => (React.createElement("div", { key: ti, style: { fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 2 } }, '· ' + t))),
                s && Array.isArray(s.focus) && s.focus.length ? (React.createElement("div", { style: { marginTop: 8, paddingTop: 8, borderTop: '1px dashed rgba(148,163,184,.25)' } },
                    s.focus.slice(0, 3).map((f, fi) => (React.createElement("div", { key: fi, style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 } },
                        React.createElement("span", { style: { fontSize: 10.5, color: 'var(--text-secondary)', flex: 1, minWidth: 0 } }, f.module),
                        React.createElement("span", { style: { fontSize: 10.5, fontWeight: 700, color: fi === 0 ? '#4338ca' : 'var(--text-muted)' } }, (f.suggested || 0) + ' 题')))),
                    React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 } },
                        React.createElement(Bar, { pct: (s.focus.reduce((t, f) => t + (f.weight || 0), 0) * 100) || 0 })))) : null));
        }))));
}

function NativeSearchView({ api, onGo }) {
    const [q, setQ] = React.useState('');
    // React 经 combo 为 any 形态，泛型调用会触发 TS2347——用类型断言代替 useState<T>
    const [source, setSource] = React.useState('md');
    const [results, setResults] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [err, setErr] = React.useState('');
    const [openKey, setOpenKey] = React.useState('');
    const [detailMap, setDetailMap] = React.useState({});
    const toggleResult = React.useCallback(async (k, r) => {
        if (openKey === k) { setOpenKey(''); return; }
        setOpenKey(k);
        if (!r || !r.refId || (r.kind !== 'pool' && r.kind !== 'hs13')) return;
        if (detailMap[k]) return;
        setDetailMap((m) => ({ ...m, [k]: { loading: true } }));
        try {
            const d = r.kind === 'pool'
                ? await api('/pool/question?id=' + encodeURIComponent(r.refId))
                : await api('/huasheng13/doc?file=' + encodeURIComponent(r.refId));
            if (d && d.error) setDetailMap((m) => ({ ...m, [k]: { error: String(d.error) } }));
            else setDetailMap((m) => ({ ...m, [k]: { kind: r.kind, data: d || {} } }));
        } catch (e) { setDetailMap((m) => ({ ...m, [k]: { error: String((e && e.message) || e) } })); }
    }, [api, openKey, detailMap]);
    const run = React.useCallback(async (kw) => {
        const k = String(kw || '').trim();
        if (!k)
            return;
        setBusy(true);
        setErr('');
        try {
            if (source === 'hs13') {
                // cycle-49：落地 manifest 声明的 ui:search 消费 /api/huasheng13/search
                //（此前仅 /api/search 三库全文，方法论语料检索页查不到 → 声明漂移）。
                const r = await api('/huasheng13/search?q=' + encodeURIComponent(k) + '&limit=15');
                const rows = Array.isArray(r.results) ? r.results.map((x) => ({
                    kind: 'hs13', refId: x.file || '', title: x.title || '',
                    file: x.file || x.moduleId || '方法论语料',
                    snippet: Array.isArray(x.snippets) && x.snippets.length ? x.snippets.join('\n---\n') : String(x.highlight || x.title || ''),
                })) : [];
                setResults(rows);
            }
            else if (source === 'pool') {
                // cycle-58：统一池 FTS5 trigram 跨源检索（跨源去重 + 源多样性轮转）——
                // 知识检索页成为「三源统一入口」，落地 manifest ui:search 消费 /api/pool/search。
                const r = await api('/pool/search?q=' + encodeURIComponent(k) + '&limit=20');
                const rows = Array.isArray(r.results) ? r.results.map((x) => ({
                    kind: 'pool', refId: x.canonicalId || x.qid || '',
                    file: [x.module, x.kadian].filter(Boolean).join(' · ') || '统一题库',
                    snippet: String(x.stem || '').slice(0, 300) + (Array.isArray(x.sources) && x.sources.length ? '\n〔出处 ' + x.sources.length + ' 处〕' : ''),
                })) : [];
                setResults(rows);
            }
            else {
                const r = await api('/search?q=' + encodeURIComponent(k));
                setResults((Array.isArray(r.results) ? r.results : []).map((x) => Object.assign({ kind: 'md', refId: x.file || '' }, x)));
            }
        }
        catch (e) {
            setErr(String((e && e.message) || e));
            setResults([]);
        }
        finally {
            setBusy(false);
        }
    }, [api, source]);
    return (React.createElement("div", null,
        React.createElement("div", { style: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 12, flexWrap: 'wrap' } },
            React.createElement("span", { style: { fontWeight: 800, fontSize: 15 } }, "\uD83D\uDD0E \u77E5\u8BC6\u68C0\u7D22"),
            React.createElement("span", { style: { fontSize: 11.5, color: 'var(--text-muted)' } }, source === 'md' ? 'sakib / kaogong-skill / developer2gwy 三库全文（DFS 限深 3 · 命中上限 15）'
                : source === 'hs13' ? '花生十三体系 25 篇语料全文（BM25 · 只裁尾留首）'
                    : '统一题库 .kaogong.db 跨源检索（FTS5 trigram · 去重聚合 + 源轮转）'),
            React.createElement("span", { style: { marginLeft: 'auto', display: 'flex', gap: 4 }, role: "group", "aria-label": "\u68C0\u7D22\u8BED\u6599\u6E90" }, [['md', '三库全文'], ['hs13', '方法论语料'], ['pool', '统一题库']].map(([s, label]) => (React.createElement("button", { key: s, className: "kg-navbtn", "aria-pressed": source === s, style: { fontSize: 11, padding: '4px 10px', ...(source === s ? { background: 'rgba(99,102,241,.14)', borderColor: '#6366f1', color: '#4338ca', fontWeight: 700 } : {}) }, onClick: () => { if (source !== s) {
                    setSource(s);
                    setResults(null);
                } } }, label))))),
        React.createElement("div", { style: { display: 'flex', gap: 8, marginBottom: 14 } },
            React.createElement("input", { value: q, onChange: (e) => setQ(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter')
                    run(q); }, placeholder: "\u8F93\u5165\u5173\u952E\u8BCD\uFF0C\u5982\uFF1A\u56FE\u5F62\u63A8\u7406 / \u622A\u4F4D\u76F4\u9664 / \u5E38\u8BC6\u5224\u65AD\u2026", style: { flex: 1, minWidth: 0, padding: '9px 13px', borderRadius: 10, border: '1.5px solid rgba(148,163,184,.35)', fontSize: 13, fontFamily: 'inherit', background: 'var(--surface-card,#fff)', color: 'inherit' } }),
            React.createElement("button", { className: "kg-navbtn", style: { padding: '9px 18px', fontWeight: 700 }, disabled: busy || !q.trim(), onClick: () => run(q) }, busy ? '检索中…' : '检索')),
        busy ? React.createElement(KgLoad, { label: "\u5168\u6587\u626B\u63CF\u4E2D\u2026" }) : null,
        !busy && err ? React.createElement(KgErr, { msg: err, label: "\u68C0\u7D22\u5931\u8D25" }) : null,
        !busy && results !== null && !err ? (results.length
            ? React.createElement("div", null, results.map((r, i) => {
                const k = 'sr:' + source + ':' + (r.refId || i);
                const isOpen = openKey === k;
                const detail = detailMap[k];
                let body = null;
                if (isOpen && detail) {
                    if (detail.loading) body = React.createElement(KgLoad, { label: "加载详情…" });
                    else if (detail.error) body = React.createElement("div", { style: { fontSize: 12, color: "#dc2626", marginTop: 8 } }, detail.error);
                    else if (detail.kind === "pool" && detail.data) {
                        const opts = kgOptionsOf(detail.data.options);
                        body = React.createElement("div", { style: { marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(148,163,184,.25)" } },
                            React.createElement(RichText, { text: detail.data.stem || r.snippet }),
                            Object.keys(opts).length ? React.createElement("div", { style: { margin: "8px 0", fontSize: 12.5, lineHeight: 1.8 } }, Object.entries(opts).map(([L, txt]) => React.createElement("div", { key: L }, L + ". " + txt))) : null,
                            (detail.data.correctAnswer || detail.data.answer) ? React.createElement("div", { style: { fontSize: 12.5, fontWeight: 700, color: "#059669", marginBottom: 6 } }, "答案：" + (detail.data.correctAnswer || detail.data.answer)) : null,
                            detail.data.analysis ? React.createElement(RichText, { text: detail.data.analysis, maxHeight: 260 }) : null);
                    }
                    else if (detail.kind === "hs13" && detail.data) {
                        body = React.createElement("div", { style: { marginTop: 10, maxHeight: 420, overflowY: "auto", borderTop: "1px solid rgba(148,163,184,.25)", paddingTop: 8 } },
                            React.createElement(RichText, { text: detail.data.markdown || "" }));
                    }
                }
                return React.createElement("div", { key: k },
                    React.createElement(Card, null,
                        React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", marginBottom: 6 } },
                            React.createElement("div", { style: { fontSize: 11, color: "#6366f1", fontWeight: 600, flex: 1, cursor: r.refId ? "pointer" : "default" }, onClick: () => toggleResult(k, r) }, (isOpen ? "▾ " : "▸ ") + r.file + (r.title ? " · " + r.title : "")),
                            r.kind === "pool" && r.refId && onGo ? React.createElement("button", { style: KV_BTN, onClick: () => onGo("practice", { questionId: r.refId }) }, "✏️ 练这道题") : null),
                        React.createElement("div", { style: { fontSize: 12.5, lineHeight: 1.75, whiteSpace: "pre-wrap", color: "var(--text-secondary,#334155)" } }, r.snippet),
                        body));
            }))
            : React.createElement(KgEmpty, { text: '「' + q + '」无命中 —— 换个关键词试试（' + (source === 'md' ? '仅匹配 md/txt 文件内容' : source === 'hs13' ? '检索方法论语料，未安装时请先到题库管理下载' : '统一池未就绪时先到题库管理重建') + '）', pad: 30 })) : null,
        !busy && results === null && !err ? React.createElement(KgEmpty, { text: "\u8F93\u5165\u5173\u952E\u8BCD\u540E\u56DE\u8F66\u6216\u70B9\u300C\u68C0\u7D22\u300D", pad: 30 }) : null));
}
function NativeMethodView({ api, initialTopic, onGo }) {
    const [topics, setTopics] = React.useState(null);
    const [cur, setCur] = React.useState(null);
    const [err, setErr] = React.useState('');
    const [loading, setLoading] = React.useState(true);
    const [bodyLoading, setBodyLoading] = React.useState(false);
    const cacheRef = React.useRef({});
    const aliveRef = React.useRef(true);
    React.useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);

    const loadTopic = React.useCallback(async (topicId) => {
        if (!topicId) return;
        setErr('');
        if (cacheRef.current[topicId] && cacheRef.current[topicId].content) {
            setCur(cacheRef.current[topicId]);
            return;
        }
        setBodyLoading(true);
        try {
            const d = await api('/method?topic=' + encodeURIComponent(topicId));
            if (!aliveRef.current) return;
            if (d && d.content) {
                cacheRef.current[topicId] = d;
                setCur(d);
            } else {
                setErr((d && d.error) || '该主题暂无正文');
            }
        } catch (e) {
            if (aliveRef.current) setErr(String((e && e.message) || e));
        } finally {
            if (aliveRef.current) setBodyLoading(false);
        }
    }, [api]);

    React.useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api('/methods').then((r) => {
            if (cancelled) return;
            const list = (r && Array.isArray(r.topics) ? r.topics : []).filter((t) => t && t.exists !== false);
            setTopics(list);
            setLoading(false);
            // Auto-open: deep-link topic (supports both label & file base like xingce) or first topic.
            const seed = String(initialTopic || '').trim().replace(/^skill:/, '').replace(/\.md$/, '');
            const hit = (seed && list.find((t) => String(t.id) === seed || String(t.label) === seed || String(t.file || '').replace(/\.md$/, '') === seed)) || list[0];
            if (hit) loadTopic(hit.id);
            else if (!list.length) setErr('参考文档尚未入库，请到「📦 题库管理」确认 kaogong-skill 已安装。');
        }).catch((e) => {
            if (!cancelled) { setErr(String((e && e.message) || e)); setLoading(false); }
        });
        return () => { cancelled = true; };
    }, [api, initialTopic, loadTopic]);

    const activeId = cur ? String(cur.topic || '') : '';
    const activeMeta = (topics || []).find((t) => String(t.id) === activeId) || null;
    const displayTitle = activeMeta ? activeMeta.label : (cur ? String(cur.topic || '') : '');

    if (loading)
        return React.createElement(KgLoad, { flex: true });

    const navCard = React.createElement('div', { style: { width: 168, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 5, position: 'sticky', top: 0 } },
        (topics || []).map((t) => {
            const on = activeId && (String(t.id) === activeId || (cur && String(t.id) === String(cur.topic)));
            return React.createElement('button', {
                key: t.id,
                'data-kg-method-tab': t.id,
                className: 'kg-navbtn' + (on ? ' on' : ''),
                style: { textAlign: 'left', padding: '9px 12px', fontSize: 13, borderRadius: 9 },
                onClick: () => loadTopic(t.id),
            }, '📖 ' + t.label);
        }),
        onGo ? React.createElement('button', {
            style: { marginTop: 8, fontSize: 11.5, padding: '8px 10px', borderRadius: 9, border: '1px dashed rgba(99,102,241,.4)', background: 'rgba(99,102,241,.06)', color: '#4338ca', cursor: 'pointer' },
            onClick: () => onGo('topics', { tab: 'method' }),
        }, '🎯 花生十三方法论 ›') : null);

    const body = cur && cur.content
        ? React.createElement('div', { 'data-kg-method-doc': displayTitle || activeId },
            cur.title && cur.title !== displayTitle ? React.createElement('div', { style: { fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 } }, cur.title) : null,
            React.createElement(KgMarkdownDoc, { text: cur.content, fontSize: 13.5 }))
        : React.createElement(KgEmpty, { text: bodyLoading ? '正在加载正文…' : (err || '请选择左侧主题阅读') , pad: 30 });

    return React.createElement('div', { 'data-kg-method-view': 'ready' },
        React.createElement('div', { style: { marginBottom: 12, fontSize: 12, color: 'var(--text-muted)' } },
            '行测 / 申论 / 职测 / 综应 / 公基 / 公文 / 面试 / 时政 / 报考 / 复盘 · 十主题备考参考，点击左侧直接切换'),
        React.createElement('div', { style: { display: 'flex', gap: 16, alignItems: 'flex-start' } },
            navCard,
            React.createElement('div', { style: { flex: 1, minWidth: 0 } },
                err && !cur ? React.createElement(KgErr, { msg: err, label: '读取失败' }) : null,
                cur ? React.createElement(Card, { title: '📖 ' + (displayTitle || '') + ' · 参考全文' + (bodyLoading ? '（加载中…）' : '') }, body) : body)));
}

    __kgM('client/views/plan-view', { kgAllocateByWeights, kgWarmupAllocation, kgWarmupMix, kgWarmupSummary, kgSnackAllocation, NativePlanView, NativeSearchView, NativeMethodView })

    /* ════════════ 模块 client/view-registry（拓扑序依赖在前） ════════════ */

/** 导航分组 id（顺序即渲染顺序） */
const NAV_GROUPS_META = [
    { id: 'learn', label: '学习' },
    { id: 'bank', label: '题库' },
    { id: 'review', label: '复盘' },
    { id: 'ref', label: '查阅' },
];
const VIEW_META = [
    // ── 学习 ──
    { id: 'dashboard', label: '仪表盘', icon: '📊', group: 'learn', order: 10, domain: 'question', desc: '学习概览：累计答题/正确率/计划进度/待消灭错题/近期趋势' },
    { id: 'plan', label: '计划', icon: '🗓', group: 'learn', order: 20, domain: 'question', desc: '30 天学习计划日历 + 智能排程侧重（弱点×积压画像）' },
    { id: 'exam', label: '模考', icon: '⏱', group: 'learn', order: 30, domain: 'paper', desc: '整卷模考（papers 的 answer 深链别名：选卷→计时→交卷→报告）' },
    // ── 题库 ──
    { id: 'papers', label: '真题卷', icon: '📚', group: 'bank', order: 10, domain: 'paper', desc: '1683 套真题卷：三模式（答题/学习/全卷）+ 材料 + 参考答案' },
    { id: 'topics', label: '专题', icon: '🎯', group: 'bank', order: 20, domain: 'paper', desc: '趋势枢纽：行测/申论专题 + 练习/图推/深度题库/方法论分区入口' },
    { id: 'pool', label: '统一题库', icon: '🗄', group: 'bank', order: 30, domain: 'pool', desc: '跨源统一库：健康快照 + 检索 + 重建（数据层的可见面）' },
    // ── 复盘 ──
    { id: 'wrongbook', label: '错题本', icon: '📕', group: 'review', order: 10, domain: 'pool', desc: '错题工作台：筛选/SRS 回炉/补录/诊断分桶' },
    { id: 'graph', label: '图谱', icon: '🕸', group: 'review', order: 20, domain: 'pool', desc: '知识图谱：考点关系力导向布局 + 子图下钻 + 最短路' },
    { id: 'observability', label: '可观测', icon: '📡', group: 'review', order: 30, domain: 'pool', desc: '白盒：能力对账/遥测/数据域矩阵/缓存命中率/生命周期' },
    // ── 查阅 ──
    { id: 'search', label: '检索', icon: '🔎', group: 'ref', order: 10, domain: 'method', desc: '跨语料检索：md 三库 / 花生十三 BM25 / 统一池 FTS5' },
    { id: 'method', label: '方法参考', icon: '📖', group: 'ref', order: 20, domain: 'method', desc: 'kaogong-skill 十主题参考文档（主方法论入口在专题·方法论分区）' },
    { id: 'repos', label: '题库管理', icon: '📦', group: 'ref', order: 30, domain: 'pool', desc: '一键式题库管理：必选/推荐/可选分级 + 镜像 + 数据根 + 作业队列' },
    // ── 经专题枢纽进入（不进一级导航，纪律㉛）──
    { id: 'practice', label: '刷题', icon: '✏️', group: null, order: 10, domain: 'question', desc: '模块练习（SRS 回炉 / 弱点加权抽题）', viaHub: true },
    { id: 'tuxing', label: '图形推理', icon: '🔷', group: null, order: 30, domain: 'tuxing', desc: '354 题图形推理专项（13 类规律 + 配图 + 原创思路）', viaHub: true },
    { id: 'essay', label: '申论', icon: '✍️', group: null, order: 40, domain: 'paper', desc: '申论小题采分点评分 + 大作文分档评估', viaHub: true },
    { id: 'huasheng13', label: '方法论', icon: '📐', group: null, order: 50, domain: 'method', desc: '花生十三六模块体系（目录/检索/练习/覆盖/链路五分区）', viaHub: true },
];
/** 视图 id → 元数据（O(1) 查询；构建一次） */
const VIEW_META_MAP = new Map(VIEW_META.map(v => [v.id, v]));
/** 取单个视图元数据（未知视图返回 null——调用方按缺省降级，不崩） */
function viewMeta(id) {
    return VIEW_META_MAP.get(String(id || '')) || null;
}
/** 全部视图 id（路由表登记完整性由守卫据此对账） */
function viewIds() {
    return VIEW_META.map(v => v.id);
}
/** 派生导航分组（顺序：NAV_GROUPS_META 声明序 → 组内 order 升序） */
function buildNavGroups() {
    return NAV_GROUPS_META.map(g => ({
        id: g.id,
        label: g.label,
        items: VIEW_META
            .filter(v => v.group === g.id && v.id !== 'graph' && v.id !== 'observability')
            .sort((a, b) => a.order - b.order)
            .map(v => [v.id, v.icon + ' ' + v.label]),
    })).filter(g => g.items.length > 0);
}
/** 视图 → 数据域（白盒「这个视图的数据域就绪了吗」） */
function domainOfViewMeta(id) {
    const m = VIEW_META_MAP.get(String(id || ''));
    return m ? m.domain : null;
}
/**
 * 注册表自检（守卫 + 白盒共用）：返回结构性问题清单（空 = 健康）。
 * 判据：id 唯一、group 必须是已声明分组、order 组内不重复（重复会让排序不稳定）。
 */
function auditViewMeta() {
    const problems = [];
    const ids = new Set();
    const groups = new Set(NAV_GROUPS_META.map(g => g.id));
    const orderKeys = new Set();
    for (const v of VIEW_META) {
        if (ids.has(v.id))
            problems.push(`视图 id 重复: ${v.id}`);
        ids.add(v.id);
        if (v.group && !groups.has(v.group))
            problems.push(`视图 ${v.id} 归属未声明分组 ${v.group}`);
        if (!v.label || !v.desc)
            problems.push(`视图 ${v.id} 缺 label/desc（文案必须单一事实源）`);
        if (v.group) {
            const key = v.group + '#' + v.order;
            if (orderKeys.has(key))
                problems.push(`分组 ${v.group} 内 order 重复: ${v.order}（排序不稳定）`);
            orderKeys.add(key);
        }
    }
    return problems;
}

    __kgM('client/view-registry', { NAV_GROUPS_META, VIEW_META, viewMeta, viewIds, buildNavGroups, domainOfViewMeta, auditViewMeta })

    /* ════════════ 模块 client/client（entry，factory 体原样内联） ════════════ */
        const PANEL_ID = 'dsh-kg';
        const TAB_KIND = 'kg';
        let lastWsKey = 'default';
        const DICTS = {
            zh: { title: '考公学习', guideDesc: '离线题库 · 30天计划 · SRS错题本 · 知识图谱 · 可观测仪表盘（多源离线题库）', loading: '正在连接学习服务…', down: '本地学习服务未运行', downHint: 'Host 插件加载时自动启动；若刚崩溃请执行热重载', openExternal: '↗ 浏览器标签', retry: '↻', probe: '项目', native: '宿主原生', fallback: 'iframe 兜底' },
            en: { title: 'Exam Study', guideDesc: 'Offline bank · 30-day plan · SRS wrong-book · knowledge graph · observability', loading: 'Connecting to study service…', down: 'Local study service not running', downHint: 'It starts when the Host plugin loads; hot-reload if it crashed', openExternal: '↗ Browser tab', retry: '↻', probe: 'project', native: 'native', fallback: 'iframe fallback' },
        };
            /* AI tutor floating widget (entry scope; survives rebundle + license-gate injection) */
    function kgAiMarkdownLite(text) {
        const lines = String(text || '').split(/\n/);
        const out = [];
        const inline = (s) => {
            const parts = [];
            const rest = String(s || '');
            const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
            let last = 0, m;
            while ((m = re.exec(rest)) !== null) {
                if (m.index > last) parts.push(rest.slice(last, m.index));
                if (m[1]) parts.push(h('strong', { key: parts.length, style: { color: '#4338ca' } }, m[1]));
                else parts.push(h('code', { key: parts.length, style: { background: '#eef2ff', padding: '0 4px', borderRadius: 4, fontSize: '0.92em' } }, m[2]));
                last = m.index + m[0].length;
            }
            if (last < rest.length) parts.push(rest.slice(last));
            return parts.length ? parts : [rest];
        };
        lines.forEach((ln, i) => {
            const t = ln.replace(/\s+$/, '');
            if (!t.trim()) { out.push(h('div', { key: i, style: { height: 5 } })); return; }
            const isList = /^\s*(?:[-*•]|\d+[.、)）])\s+/.test(t);
            const isHead = /^#{1,4}\s*/.test(t);
            const clean = t.replace(/^#{1,4}\s*/, '');
            out.push(h('div', { key: i, style: isHead ? { fontWeight: 700, color: '#1e293b', marginTop: i ? 6 : 0, marginBottom: 2 } : isList ? { paddingLeft: 12, marginBottom: 3 } : { marginBottom: 4 } }, inline(clean)));
        });
        return out;
    }

    function AiTutorWidget({ base }) {
        const [open, setOpen] = React.useState(false);
        const [providers, setProviders] = React.useState([]);
        const [models, setModels] = React.useState([]);
        const [provider, setProvider] = React.useState(() => { try { return localStorage.getItem('kg-ai-provider') || ''; } catch { return ''; } });
        const [model, setModel] = React.useState(() => { try { return localStorage.getItem('kg-ai-model') || ''; } catch { return ''; } });
        const [modelErr, setModelErr] = React.useState('');
        const [ctxQ, setCtxQ] = React.useState(() => (typeof window !== 'undefined' && window.__kgCurrentQuestion) || null);
        const [useCtx, setUseCtx] = React.useState(true);
        const [ctxPreview, setCtxPreview] = React.useState(false);
        const [msgs, setMsgs] = React.useState([]);
        const [input, setInput] = React.useState('');
        const [busy, setBusy] = React.useState(false);
        const [pos, setPos] = React.useState(null);
        const [minimized, setMinimized] = React.useState(false);
        const listRef = React.useRef(null);
        const dragRef = React.useRef(null);
        const fabDragRef = React.useRef(null);
        const suppressFabClickRef = React.useRef(false);
        const [fabPos, setFabPos] = React.useState(() => {
            try {
                const saved = JSON.parse(localStorage.getItem('kg-ai-fab-pos') || 'null');
                if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
                    return { x: Math.max(4, Math.min(window.innerWidth - 120, saved.x)), y: Math.max(4, Math.min(window.innerHeight - 48, saved.y)) };
                }
            } catch {}
            return null;
        });
        React.useEffect(() => {
            const onResize = () => setFabPos((prev) => prev ? { x: Math.max(4, Math.min(window.innerWidth - 120, prev.x)), y: Math.max(4, Math.min(window.innerHeight - 48, prev.y)) } : prev);
            window.addEventListener('resize', onResize);
            return () => window.removeEventListener('resize', onResize);
        }, []);
        const baseRef = React.useRef(base);
        React.useEffect(() => { baseRef.current = base; }, [base]);

        const candidates = React.useCallback(() => {
            const list = [];
            if (baseRef.current) list.push(baseRef.current);
            if (typeof MOUNT_PATH !== 'undefined' && MOUNT_PATH) list.push(MOUNT_PATH);
            list.push('');
            return Array.from(new Set(list));
        }, []);

        const callApi = React.useCallback(async (sub, method, body) => {
            let lastErr = null;
            for (const b of candidates()) {
                try {
                    const r = await fetch(`${b}/api/ai-tutor/${sub}`, {
                        method: method || 'GET',
                        headers: body ? { 'Content-Type': 'application/json' } : undefined,
                        body: body ? JSON.stringify(body) : undefined,
                    });
                    if (!r.ok && r.status === 404) { lastErr = new Error('接口不存在(404)'); continue; }
                    return await r.json();
                } catch (e) { lastErr = e; }
            }
            throw lastErr || new Error('连接插件服务失败');
        }, [candidates]);

        React.useEffect(() => {
            const onCtx = () => setCtxQ((typeof window !== 'undefined' && window.__kgCurrentQuestion) || null);
            window.addEventListener('kg-context-change', onCtx);
            window.addEventListener('focus', onCtx);
            return () => { window.removeEventListener('kg-context-change', onCtx); window.removeEventListener('focus', onCtx); };
        }, []);

        React.useEffect(() => {
            const onOpen = () => { setOpen(true); setMinimized(false); };
            window.addEventListener('kg-ai-tutor-open', onOpen);
            return () => window.removeEventListener('kg-ai-tutor-open', onOpen);
        }, []);

        React.useEffect(() => {
            if (!open) return undefined;
            let cancelled = false;
            (async () => {
                try {
                    const r = await callApi('models', 'GET');
                    if (cancelled) return;
                    if (r && r.ok && Array.isArray(r.providers) && r.providers.length) {
                        setProviders(r.providers); setModelErr('');
                        // Auto-pick the first provider that actually exposes models (prefer saved provider).
                        const savedP = (() => { try { return localStorage.getItem('kg-ai-provider') || ''; } catch { return ''; } })();
                        const savedM = (() => { try { return localStorage.getItem('kg-ai-model') || ''; } catch { return ''; } })();
                        const ordered = [...r.providers].sort((a, b) => (a.id === savedP ? -1 : 0) - (b.id === savedP ? -1 : 0));
                        for (const pr of ordered.slice(0, 6)) {
                            try {
                                const mr = await callApi('models', 'POST', { provider: pr.id });
                                const ms = (mr && mr.ok && Array.isArray(mr.models)) ? mr.models : [];
                                if (cancelled) return;
                                if (ms.length) {
                                    setProvider(pr.id); setModels(ms);
                                    const chosenM = (savedM && ms.some((m) => m.id === savedM)) ? savedM : ms[0].id;
                                    setModel(chosenM);
                                    try { localStorage.setItem('kg-ai-provider', pr.id); localStorage.setItem('kg-ai-model', chosenM); } catch {}
                                    break;
                                }
                            } catch {}
                        }
                    } else {
                        setModelErr((r && r.error) || '未发现可用模型 provider，请先在 DSH 设置里启用模型');
                    }
                } catch (e) { if (!cancelled) setModelErr('加载模型清单失败：' + (e.message || e)); }
            })();
            return () => { cancelled = true; };
        }, [open, callApi]);

        const effProvider = (providers.some((p) => p.id === provider) ? provider : (providers[0] && providers[0].id)) || '';

        React.useEffect(() => {
            if (!effProvider || !open) return undefined;
            let cancelled = false;
            (async () => {
                try {
                    const r = await callApi('models', 'POST', { provider: effProvider });
                    if (cancelled) return;
                    const ms = (r && r.ok && Array.isArray(r.models)) ? r.models : [];
                    setModels(ms);
                    setModel((cur) => {
                        if (ms.some((m) => m.id === cur)) return cur;
                        const next = (ms[0] && ms[0].id) || '';
                        try { localStorage.setItem('kg-ai-model', next); } catch {}
                        return next;
                    });
                    try { localStorage.setItem('kg-ai-provider', effProvider); } catch {}
                } catch { if (!cancelled) setModels([]); }
            })();
            return () => { cancelled = true; };
        }, [effProvider, open, callApi]);

        React.useEffect(() => {
            if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
        }, [msgs, busy, open]);

        const send = async (text) => {
            const qText = String(text != null ? text : input).trim();
            if (!qText || busy) return;
            if (!effProvider || !model) { setModelErr('请先选择可用的模型'); return; }
            setInput('');
            const nextMsgs = [...msgs, { role: 'user', content: qText }];
            setMsgs(nextMsgs);
            setBusy(true); setModelErr('');
            try {
                const r = await callApi('chat', 'POST', {
                    provider: effProvider,
                    model,
                    messages: nextMsgs.slice(-20),
                    context: useCtx && ctxQ ? ctxQ : null,
                });
                if (r && r.ok) setMsgs((prev) => [...prev, { role: 'assistant', content: r.reply }]);
                else setMsgs((prev) => [...prev, { role: 'assistant', content: '⚠️ ' + ((r && r.error) || 'AI 暂时没回应，请重试'), isErr: true }]);
            } catch (e) {
                setMsgs((prev) => [...prev, { role: 'assistant', content: '⚠️ 请求失败：' + (e.message || e), isErr: true }]);
            } finally { setBusy(false); }
        };

        const onHeaderDown = (e) => {
            if (e.target && e.target.closest && e.target.closest('button,select')) return;
            const panel = e.currentTarget.parentElement;
            const rect = panel.getBoundingClientRect();
            dragRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, w: rect.width, h: rect.height };
            const mv = (ev) => {
                const d = dragRef.current;
                if (!d) return;
                const x = Math.max(8, Math.min(window.innerWidth - d.w - 8, ev.clientX - d.dx));
                const y = Math.max(8, Math.min(window.innerHeight - 60, ev.clientY - d.dy));
                setPos({ left: x, top: y, right: 'auto', bottom: 'auto' });
            };
            const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); dragRef.current = null; if (pos) setPos((p) => p); };
            window.addEventListener('mousemove', mv);
            window.addEventListener('mouseup', up);
        };

        const onFabDown = (e) => {
            if (e.button !== 0) return;
            const btn = e.currentTarget;
            const r = btn.getBoundingClientRect();
            fabDragRef.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, x0: e.clientX, y0: e.clientY, moved: false, left: r.left, top: r.top };
            const mv = (ev) => {
                const d = fabDragRef.current;
                if (!d) return;
                if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 5) return;
                d.moved = true;
                const left = Math.max(4, Math.min(window.innerWidth - d.w - 4, ev.clientX - d.dx));
                const top = Math.max(4, Math.min(window.innerHeight - d.h - 4, ev.clientY - d.dy));
                d.left = left; d.top = top;
                setFabPos({ x: left, y: top });
            };
            const up = () => {
                window.removeEventListener('mousemove', mv);
                window.removeEventListener('mouseup', up);
                const d = fabDragRef.current;
                fabDragRef.current = null;
                if (d && d.moved) {
                    suppressFabClickRef.current = true;
                    setTimeout(() => { suppressFabClickRef.current = false; }, 120);
                    try { localStorage.setItem('kg-ai-fab-pos', JSON.stringify({ x: d.left, y: d.top })); } catch {}
                }
            };
            window.addEventListener('mousemove', mv);
            window.addEventListener('mouseup', up);
        };

        if (!open || minimized) {
            return h('button', {
                'data-kg-ai-tutor-fab': '1',
                onMouseDown: onFabDown,
                onClick: () => { if (suppressFabClickRef.current) return; setOpen(true); setMinimized(false); },
                title: 'AI 答疑（按住可拖动到任意位置，单击打开）',
                style: { position: 'fixed', ...(fabPos ? { left: fabPos.x, top: fabPos.y } : { right: 26, bottom: 64 }), zIndex: 9990, display: 'flex', alignItems: 'center', gap: 6, padding: '11px 16px', borderRadius: 999, border: 'none', background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', fontWeight: 700, fontSize: 13.5, cursor: 'grab', userSelect: 'none', touchAction: 'none', boxShadow: '0 8px 24px rgba(99,102,241,0.38)' },
            }, '🤖 AI 答疑', msgs.length ? h('span', { style: { background: 'rgba(255,255,255,0.25)', borderRadius: 10, padding: '0 6px', fontSize: 11 } }, msgs.filter((m) => m.role === 'assistant').length) : null);
        }

        const panelStyle = {
            position: 'fixed', width: 440, maxWidth: 'calc(100vw - 24px)', height: Math.min(620, (typeof window !== 'undefined' ? window.innerHeight : 800) - 100),
            display: 'flex', flexDirection: 'column', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, zIndex: 9991,
            boxShadow: '0 20px 50px rgba(15,23,42,0.22)', overflow: 'hidden',
            ...(pos || (fabPos ? { left: Math.max(12, Math.min(window.innerWidth - 452, fabPos.x - 280)), top: Math.max(12, Math.min(window.innerHeight - 640, fabPos.y - 560)), right: 'auto', bottom: 'auto' } : { right: 24, bottom: 76 })),
        };
        const iconBtn = { border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, color: '#64748b', padding: '2px 5px' };
        const chips = ctxQ && useCtx
            ? ['这道题为什么选这个答案？', '解析太简略了，帮我掰开揉碎讲', '我容易在哪个地方掉坑？给我个避坑口诀', '出个类似的题让我练一下']
            : ['帮我总结一下这个考点', '给我讲讲常见解题技巧'];

        return h('div', { 'data-kg-ai-tutor-panel': '1', style: panelStyle },
            h('div', { onMouseDown: onHeaderDown, style: { display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', cursor: 'move', userSelect: 'none', flexShrink: 0 } },
                h('span', { style: { fontWeight: 700, fontSize: 13.5, flex: 1 } }, '🤖 AI 答疑 · 看不懂直接问'),
                h('button', { title: '清空对话', style: { ...iconBtn, color: '#fff' }, onClick: () => setMsgs([]) }, '↺'),
                h('button', { title: '最小化', style: { ...iconBtn, color: '#fff' }, onClick: () => setMinimized(true) }, '—'),
                h('button', { title: '收起', style: { ...iconBtn, color: '#fff' }, onClick: () => setOpen(false) }, '✕'),
            ),
            h('div', { style: { display: 'flex', gap: 6, padding: '7px 10px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc', alignItems: 'center', flexShrink: 0 } },
                h('select', {
                    'data-kg-ai-provider': '1', value: effProvider,
                    onChange: (e) => { setProvider(e.target.value); setModel(''); try { localStorage.setItem('kg-ai-provider', e.target.value); } catch {} },
                    style: { fontSize: 11.5, maxWidth: 150, padding: '3px 5px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' },
                }, providers.length ? providers.map((p) => h('option', { key: p.id, value: p.id }, p.name || p.id)) : h('option', { value: '' }, '未检测到 provider')),
                h('select', {
                    'data-kg-ai-model': '1', value: model,
                    onChange: (e) => { setModel(e.target.value); try { localStorage.setItem('kg-ai-model', e.target.value); } catch {} },
                    style: { fontSize: 11.5, flex: 1, minWidth: 0, padding: '3px 5px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' },
                }, models.length ? models.map((m) => h('option', { key: m.id, value: m.id }, m.name || m.id)) : h('option', { value: model }, model || '加载模型…')),
            ),
            h('div', { style: { padding: '6px 10px', borderBottom: '1px solid #f1f5f9', fontSize: 11.5, flexShrink: 0, background: useCtx && ctxQ ? '#eef2ff' : '#fff' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    h('label', { style: { display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', flex: 1, minWidth: 0, color: '#334155' } },
                        h('input', { type: 'checkbox', checked: !!(useCtx && ctxQ), disabled: !ctxQ, onChange: (e) => setUseCtx(e.target.checked) }),
                        h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, ctxQ ? `📎 已关联当前题${ctxQ.index ? ' 第' + ctxQ.index + '题' : ''}（AI 能看到题干/选项/答案/解析）` : '未在刷题页检测到当前题（也可直接提问）'),
                    ),
                    ctxQ ? h('button', { style: { ...iconBtn, fontSize: 11, color: '#6366f1' }, onClick: () => setCtxPreview((v) => !v) }, ctxPreview ? '收起' : '预览') : null,
                ),
                ctxPreview && ctxQ ? h('div', { style: { marginTop: 6, padding: 7, background: '#fff', borderRadius: 6, border: '1px solid #e0e7ff', maxHeight: 120, overflowY: 'auto', fontSize: 11, color: '#475569', lineHeight: 1.5, whiteSpace: 'pre-wrap' } },
                    (ctxQ.material ? '【材料】' + ctxQ.material.slice(0, 300) + '\n' : '') + (ctxQ.stem || '') + (ctxQ.options && ctxQ.options.length ? '\n' + ctxQ.options.join('\n') : '') + (ctxQ.answer ? '\n答案：' + ctxQ.answer : '') + (ctxQ.userAnswer ? ' · 你选：' + ctxQ.userAnswer : '')) : null,
            ),
            h('div', { ref: listRef, style: { flex: 1, overflowY: 'auto', padding: '10px 12px', background: '#fafbff', fontSize: 12.8, lineHeight: 1.65 } },
                !msgs.length ? h('div', { style: { color: '#64748b', fontSize: 12, padding: '6px 2px 10px' } },
                    '👋 解析哪里看不懂，直接打字问我就行。我会自动带上你当前这道题（题干、选项、正确答案和你的选择、解析）来讲。也可以点下面快捷问题：') : null,
                msgs.map((m, i) => h('div', { key: i, style: { display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', marginBottom: 10 } },
                    h('div', { style: m.role === 'user'
                        ? { maxWidth: '88%', background: '#6366f1', color: '#fff', padding: '8px 11px', borderRadius: '12px 12px 2px 12px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }
                        : { maxWidth: '94%', background: m.isErr ? '#fef2f2' : '#fff', color: m.isErr ? '#b91c1c' : '#1e293b', border: '1px solid ' + (m.isErr ? '#fecaca' : '#e2e8f0'), padding: '8px 11px', borderRadius: '12px 12px 12px 2px', wordBreak: 'break-word' } },
                        m.role === 'user' ? m.content : kgAiMarkdownLite(m.content))),
                ),
                busy ? h('div', { style: { color: '#6366f1', fontSize: 12, marginBottom: 8 } }, '🤖 AI 正在思考…') : null,
                modelErr ? h('div', { style: { color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 8px', fontSize: 11.5, marginBottom: 8 } }, modelErr) : null,
            ),
            h('div', { style: { display: 'flex', gap: 5, padding: '6px 10px', overflowX: 'auto', borderTop: '1px solid #f1f5f9', background: '#fff', flexShrink: 0 } },
                chips.map((c) => h('button', {
                    key: c, disabled: busy, onClick: () => send(c),
                    style: { whiteSpace: 'nowrap', fontSize: 11, padding: '4px 9px', borderRadius: 999, border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca', cursor: busy ? 'wait' : 'pointer' },
                }, c)),
            ),
            h('div', { style: { display: 'flex', gap: 6, padding: '8px 10px', borderTop: '1px solid #e2e8f0', background: '#fff', flexShrink: 0 } },
                h('textarea', {
                    'data-kg-ai-input': '1', value: input, rows: 2,
                    onChange: (e) => setInput(e.target.value),
                    onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } },
                    placeholder: '输入你的疑问，Enter 发送（Shift+Enter 换行）',
                    style: { flex: 1, resize: 'none', border: '1px solid #cbd5e1', borderRadius: 8, padding: '7px 9px', fontSize: 12.5, fontFamily: 'inherit', outline: 'none' },
                }),
                h('button', {
                    'data-kg-ai-send': '1', disabled: busy || !input.trim(), onClick: () => send(),
                    style: { alignSelf: 'flex-end', padding: '8px 14px', borderRadius: 8, border: 'none', background: (busy || !input.trim()) ? '#c7d2fe' : '#6366f1', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer' },
                }, busy ? '…' : '发送'),
            ),
        );
    }


    // === KG_LICENSE_GATE_BEGIN ===
    /**
     * client/license-gate.js — Activation paywall overlay & license status context.
     * Note: real enforcement is server-side (dist/server/license.js). This component
     * only renders the UI and reacts to server rejection responses.
     */

    const KgLicenseCtx = React.createContext({ status: null, refresh: () => {} });

    let _listeners = new Set();
    let _sharedStatus = null;
    function notifyStatus(st) {
      _sharedStatus = st;
      for (const fn of _listeners) { try { fn(st); } catch {} }
    }

    // Intercept fetch once so any backend response with licenseRequired / trialExhausted refreshes the lock overlay
    if (typeof window !== 'undefined' && !window.__kgLicenseFetchWrapped) {
      window.__kgLicenseFetchWrapped = true;
      const of = window.fetch.bind(window);
      window.fetch = async function (...args) {
        const r = await of(...args);
        try {
          const url = String((args[0] && args[0].url) || args[0] || '');
          if (url.includes('/api/') && !url.includes('/api/license/')) {
            const ct = r.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              const clone = r.clone();
              clone.json().then(j => {
                if (j && (j.licenseRequired || j.code === 'LICENSE_REQUIRED' || j.code === 'TRIAL_EXHAUSTED')) {
                  if (_sharedStatus && !_sharedStatus.activated) {
                    notifyStatus({ ..._sharedStatus, showLockModal: true, lastBlock: j });
                  }
                }
              }).catch(() => {});
            }
          }
        } catch {}
        return r;
      };
    }

    function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text); return true; }
      } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
        return true;
      } catch { return false; }
    }

    function goBuy(url) {
      if (!url) return false;
      try {
        const a = document.createElement('a');
        a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        return true;
      } catch { try { window.open(url, '_blank', 'noopener'); return true; } catch { return false; } }
    }

    function KgLicenseProvider({ base, wsKey, children }) {
      const [status, setStatus] = React.useState(null);
      const [modalOpen, setModalOpen] = React.useState(false);
      const [input, setInput] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [msg, setMsg] = React.useState('');
      const [err, setErr] = React.useState('');
      const [copied, setCopied] = React.useState(false);
      const [copiedWx, setCopiedWx] = React.useState(false);
      const baseRef = React.useRef(base);

      React.useEffect(() => { baseRef.current = base; }, [base]);

      const refresh = React.useCallback(async () => {
        const candidates = [baseRef.current, '', window.location.origin + '/dsh-kg', 'http://127.0.0.1:8410', 'http://127.0.0.1:8411'].filter((v, i, a) => a.indexOf(v) === i);
        for (const b of candidates) {
          try {
            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), 2500);
            const probeUrl = b ? ((/^https?:/.test(b) ? b : window.location.origin + b) + '/api/license/status') : (window.location.origin + '/api/license/status');
            const r = await window.fetch(probeUrl, { signal: ctl.signal });
            clearTimeout(timer);
            if (!r.ok) continue;
            const j = await r.json();
            if (j && typeof j.activated === 'boolean') {
              baseRef.current = b || '';
              setStatus(prev => ({ ...j, showLockModal: j.activated ? false : (prev ? prev.showLockModal : false) }));
              notifyStatus(j);
              return;
            }
          } catch {}
        }
      }, []);

      React.useEffect(() => { refresh(); const t = setInterval(refresh, 20000); return () => clearInterval(t); }, [refresh]);
      // Auto-open unlock modal once when 20-question trial is exhausted
      const autoShownRef = React.useRef(false);
      React.useEffect(() => {
        if (status && !status.activated && status.trial && status.trial.remaining <= 0 && !autoShownRef.current) {
          autoShownRef.current = true;
          setModalOpen(true);
        }
      }, [status && status.activated, status && status.trial && status.trial.remaining]);

      React.useEffect(() => {
        const fn = (st) => { setStatus(st); if (st && st.showLockModal && !st.activated) setModalOpen(true); };
        _listeners.add(fn);
        return () => { _listeners.delete(fn); };
      }, []);

      const submit = async () => {
        if (!input.trim() || busy) return;
        setBusy(true); setErr(''); setMsg('');
        try {
          const apiBase = baseRef.current || window.location.origin + '/dsh-kg';
          const r = await window.fetch(apiBase + '/api/license/activate', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: input.trim() }),
          });
          const j = await r.json();
          if (j && j.ok) {
            setMsg(j.message || '解锁成功');
            setInput('');
            setModalOpen(false);
            await refresh();
          } else {
            setErr((j && j.error) || '激活失败');
          }
        } catch {
          setErr('网络异常，请稍后重试');
        } finally { setBusy(false); }
      };

      const ctxVal = React.useMemo(() => ({ status, refresh, openUnlock: () => setModalOpen(true) }), [status, refresh]);
      React.useEffect(() => {
        const onOpen = () => setModalOpen(true);
        window.addEventListener('kg:open-unlock', onOpen);
        window.__kgOpenUnlock = () => setModalOpen(true);
        return () => window.removeEventListener('kg:open-unlock', onOpen);
      }, []);
      const showTrialBanner = status && !status.activated && !modalOpen;

      return h(KgLicenseCtx.Provider, { value: ctxVal },
        children,
        showTrialBanner ? h('div', {
          style: {
            position: 'fixed', right: 16, bottom: 16, zIndex: 9998, maxWidth: 380,
            background: 'linear-gradient(135deg,#4f46e5,#7c3aed)', color: '#fff', borderRadius: 12,
            padding: '10px 14px', boxShadow: '0 8px 24px rgba(79,70,229,.28)', fontSize: 12.5,
            display: 'flex', alignItems: 'center', gap: 10,
          },
        },
          h('span', null, '🔓 试用模式：已体验 ' + (status.trial ? status.trial.used : 0) + '/' + (status.trial ? status.trial.limit : 20) + ' 题（套卷/错题本/计划/题库未解锁）'),
          h('button', {
            onClick: () => setModalOpen(true),
            style: { background: '#fff', color: '#4f46e5', border: 'none', borderRadius: 8, padding: '5px 10px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' },
          }, '¥' + (status.priceYuan || 100) + ' 解锁')
        ) : null,
        modalOpen ? h('div', {
          onClick: (e) => { if (e.target === e.currentTarget) setModalOpen(false); },
          style: {
            position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15,23,42,.55)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
          },
        },
          h('div', {
            style: {
              width: 520, maxWidth: '96vw', maxHeight: '92vh', overflowY: 'auto', background: '#fff', color: '#0f172a',
              borderRadius: 16, padding: '24px 26px', boxShadow: '0 24px 60px rgba(0,0,0,.3)', fontFamily: 'system-ui, sans-serif',
            },
          },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } },
              h('div', null,
                h('div', { style: { fontSize: 20, fontWeight: 800, color: '#0f172a' } }, '🔐 解锁考公学习完整版'),
                h('div', { style: { fontSize: 13, color: '#64748b', marginTop: 4 } }, '一次性买断 ¥' + ((status && status.priceYuan) || 100) + ' · 永久使用全部功能')
              ),
              true ? h('button', { onClick: () => setModalOpen(false), style: { border: 'none', background: '#f1f5f9', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' } }, '✕') : null
            ),
            h('div', { style: { display: 'flex', gap: 20, marginTop: 16, flexWrap: 'wrap' } },
              h('div', { style: { textAlign: 'center', width: 210, flexShrink: 0 } },
                h('div', { style: { border: '1px solid #e2e8f0', borderRadius: 12, padding: 8, background: '#f8fafc' } },
                  h('img', { src: (baseRef.current || '/dsh-kg') + '/api/license/qr', alt: '微信收款码', style: { width: 190, height: 'auto', display: 'block', borderRadius: 6 } })
                ),
                h('div', { style: { fontSize: 12, color: '#64748b', marginTop: 6, lineHeight: 1.5 } }, '微信扫码支付 ¥' + ((status && status.priceYuan) || 100) + '，备注你的微信号方便核对')
              ),
              h('div', { style: { flex: 1, minWidth: 230 } },
                h('div', { style: { background: 'linear-gradient(135deg,#f0fdf4,#ecfdf5)', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 12px', fontSize: 12.5, color: '#166534', lineHeight: 1.7 } },
                  h('div', { style: { fontWeight: 800, fontSize: 13.5, color: '#15803d' } }, '微信扫码付款 → 发机器码给卖家 → 粘贴专属解锁码'),
                  '① 微信扫码支付 ¥' + ((status && status.priceYuan) || 100) + '，添加卖家微信 ',
                  h('b', { style: { color: '#0f172a', fontFamily: 'monospace', fontSize: 13 } }, (status && status.wechatId) || 's130283'),
                  h('button', {
                    onClick: () => { copyText((status && status.wechatId) || 's130283'); setCopiedWx(true); setTimeout(() => setCopiedWx(false), 1800); },
                    style: { marginLeft: 6, border: '1px solid #86efac', background: '#fff', borderRadius: 5, padding: '1px 7px', fontSize: 11.5, color: '#15803d', cursor: 'pointer' },
                  }, copiedWx ? '已复制✓' : '复制微信号'),
                  h('br'),
                  '② 把下方「本机机器码」复制发给卖家，卖家给你生成【本机专属解锁码】（一机一码，离线可用）',
                  h('br'),
                  '③ 把解锁码粘贴到下方输入框，点「立即解锁」'
                ),
                h('div', { style: { fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 12 } }, '本机机器码（复制后发给卖家微信）'),
                h('div', { style: { display: 'flex', gap: 6, marginTop: 6 } },
                  h('input', { readOnly: true, value: (status && status.machineId) || '', style: { flex: 1, fontSize: 11.5, fontFamily: 'monospace', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#f8fafc' } }),
                  h('button', {
                    onClick: () => { copyText((status && status.machineId) || ''); setCopied(true); setTimeout(() => setCopied(false), 1800); },
                    style: { border: '1px solid #cbd5e1', background: '#fff', borderRadius: 6, padding: '6px 9px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' },
                  }, copied ? '已复制✓' : '复制')
                ),
                h('div', { style: { fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 12 } }, '粘贴卖家发给你的专属解锁码'),
                h('textarea', {
                  value: input, onChange: (e) => setInput(e.target.value), rows: 3,
                  placeholder: '粘贴以 KGL1. 开头的本机专属解锁码',
                  style: { width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '8px 10px', fontSize: 12, fontFamily: 'monospace', border: '1px solid #94a3b8', borderRadius: 8, outline: 'none', resize: 'vertical' },
                }),
                err ? h('div', { style: { color: '#dc2626', fontSize: 12, marginTop: 6 } }, err) : null,
                msg ? h('div', { style: { color: '#059669', fontSize: 12, marginTop: 6 } }, msg) : null,
                h('button', {
                  disabled: busy || !input.trim(), onClick: submit,
                  style: { width: '100%', marginTop: 12, border: 'none', borderRadius: 8, padding: '10px 14px', fontWeight: 700, fontSize: 14, cursor: busy ? 'wait' : 'pointer', background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', opacity: (busy || !input.trim()) ? 0.6 : 1 },
                }, busy ? '验证中…' : '立即解锁')
              )
            ),
            h('div', { style: { marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', fontSize: 11.5, color: '#94a3b8', lineHeight: 1.6 } },
              (status && status.trial) ? ('未激活可试用刷题（' + status.trial.limit + ' 题额度，已用 ' + status.trial.used + ' 题）。解锁后开放：真题套卷、模考、错题本、学习计划、图谱、题库管理、全部解析与方法论。') : '正在连接激活服务…'
            )
          )
        ) : null
      );
    }

    // === KG_LICENSE_GATE_END ===
function KaogongMainBounded(props) { return h(KgLicenseProvider, { base: (typeof MOUNT_PATH !== 'undefined' ? MOUNT_PATH : '/dsh-kg') }, h(KaogongErrorBoundary, null, h(KaogongMainPanel, props))); }
        function KaogongTabBounded(props) { return h(KgLicenseProvider, { base: (typeof MOUNT_PATH !== 'undefined' ? MOUNT_PATH : '/dsh-kg') }, h(KaogongErrorBoundary, null, h(KaogongTabBody, props))); }
        /** 会话 → 工作区路径（隔离 key）；逐级兜底且永不崩 */
        function resolveWorkspaceKey(ctx, sessionId) {
            try {
                if (!sessionId)
                    return 'default';
                const sessions = ctx.get('sessions');
                const scope = sessions && sessions.scope && sessions.scope(sessionId);
                const wp = scope && (scope.workspacePath || scope.workspace || (scope.binding && scope.binding.workspacePath));
                if (wp && typeof wp === 'string')
                    return wp;
                return 'session/' + sessionId;
            }
            catch {
                return 'session/' + (sessionId || 'default');
            }
        }
        /** 通道探测：同源 /kaogong/api/status 优先，独立端口兜底 */
        function useChannel() {
            const [channel, setChannel] = React.useState(null);
            React.useEffect(() => {
                if (channel)
                    return;
                let cancelled = false;
                (async () => {
                    while (!cancelled) {
                        try {
                            const r = await fetch(`${MOUNT_PATH}/api/status`, { signal: AbortSignal.timeout(1200) });
                            const j = await r.json();
                            if (j && j.app === APP_NAME) {
                                if (!cancelled)
                                    setChannel({ kind: 'same-origin', base: MOUNT_PATH });
                                return;
                            }
                        }
                        catch { }
                        for (const port of PORTS) {
                            try {
                                const r = await fetch(`http://127.0.0.1:${port}/api/status`, { signal: AbortSignal.timeout(900) });
                                const j = await r.json();
                                if (j && j.app === APP_NAME) {
                                    if (!cancelled)
                                        setChannel({ kind: 'port', base: `http://127.0.0.1:${port}` });
                                    return;
                                }
                            }
                            catch { }
                        }
                        await new Promise(r2 => setTimeout(r2, 3000));
                    }
                })();
                return () => { cancelled = true; };
            }, [channel]);
            return channel;
        }
        /** 宿主原生面板：同源 fetch + React 渲染（左栏 main 席位，全屏沉浸） */
        function KaogongMainPanel({ wsKey, t }) {
            const channel = useChannel();
            const [view, setViewRaw] = React.useState(() => kgStorage.get('kg-native-view', 'dashboard'));
            const [viewParams, setViewParams] = React.useState({}); // v1.7.1：专题 entry 传参（模块/题型/科目）
            const [tick, setTick] = React.useState(0);
            /**
             * 视图切换（v1.8.0 修复「重复点击同一视图永久 loading」，cycle-24 保留语义）：
             * tick 参与挂载 key —— 命中同一视图时自增 tick（key 变化 → 自治视图干净重挂载并重新取数）。
             * cycle-24 P0-1：父层不再拉取/下发 data —— 全部视图自治 fetch（窄 props），err 下沉到各视图。
             */
            const setView = React.useCallback((v, params) => {
                const norm = v === 'obs' ? 'observability' : v;
                kgStorage.set('kg-native-view', norm);
                if (params) setViewParams(params);
                setViewRaw((prev) => {
                    if (prev === norm && !params) return prev; // 重重点当前 tab 保留现场与未交试卷
                    if (prev === norm && params) { setTick((t) => t + 1); return prev; } // 带新深链参数 → 重挂载接参
                    return norm;
                });
            }, []);
            React.useEffect(() => {
                const onViewEvt = (e) => {
                    const v = e && e.detail && e.detail.view;
                    if (typeof v === 'string' && v) setView(v);
                };
                window.addEventListener('kg-view-change', onViewEvt);
                return () => window.removeEventListener('kg-view-change', onViewEvt);
            }, [setView]);
            const api = React.useCallback(async (p, opts) => {
                const sep = p.includes('?') ? '&' : '?';
                const r = await fetch(`${channel.base}/api${p}${sep}ws=${encodeURIComponent(wsKey)}`, opts);
                return r.json();
            }, [channel, wsKey]);
            // cycle-24 P0-1：取数下沉段整体移除 —— dashboard/wrongbook/graph/obs 四视图改为自治 fetch
            //（原 90 行 data.kind 分发 + Promise.all 整包下传删除；各视图错误各自就地降级）
            /** 自管视图名单（组件内自行 fetch，不经父层）：cycle-24 起为全部视图（cycle-48 全部收敛进 VIEW_ROUTES，本名单留作契约存档） */
            /**
             * cycle-24 P0-2：视图路由注册表（唯一分发事实源）。
             * 每项：组件（稳定函数引用，模块/壳作用域声明）+ 挂载 key + 窄 props 工厂。
             * 新增视图 = 一行登记（替代原 17 行三元分发链 + 重复布尔排除串两处）。
             */
            /**
             * cycle-49 统一跳转契约：onGo(view, params?) → setView。
             * 全部视图注入同一出口，消灭「只有入口没有出口」的死胡同视图
             * （调研实证：dashboard/tuxing/plan/search/method/pool/repos/exam/essay
             * 此前零跨视图出口）。params 形状约定 { module?, kadian?, srs?, topic?, paperId?, section?, tab? }。
             */
            const go = (v, params) => setView(v, params || {});
            const VIEW_ROUTES = {
                dashboard: { comp: NativeDashboardView, key: t => 'd' + t, props: () => ({ api, onGo: go }) },
                wrongbook: { comp: NativeWrongbookView, key: t => 'w' + t, props: () => ({ api, onGo: go, onGoPractice: (p) => setView('practice', Object.assign({ srs: 1 }, p && typeof p === 'object' ? p : {})) }) },
                graph: { comp: NativeGraphView, key: t => 'g' + t, props: () => ({ api, wsKey, statsApi: api, onGo: go }) },
                // cycle-46（用户确认项①·路由对齐）：manifest 声明 id 是 observability，路由键曾用 obs
                //（三方对账假漂移第三形态：同名异键）——统一为 manifest 口径；旧 'obs' 键保留一行
                // 别名分发（localStorage kg-native-view 可能存着旧键，读到了也能渲染）。
                observability: { comp: NativeObsView, key: t => 'o' + t, props: () => ({ api, onGo: go, onReload: () => setTick((t) => t + 1) }) },
                papers: { comp: NativePapersView, key: t => 'pp' + t + JSON.stringify(viewParams), props: () => ({ api, onGo: go, initialSubject: viewParams.subject || '', initialMode: viewParams.mode || undefined, initialPaperId: viewParams.paperId || '' }) },
                // cycle-深链融合：exam 改为 papers + mode 深链的别名路由（消灭重复实现）。
                // 保留 exam 键兼容 localStorage 旧键、导航入口、onGo 出口；无 paperId 时进入卷列表，
                // 点卷即直入 answer 模式（组件内 initialMode 驱动）；带 paperId 深链命中卷即自动开考。
                exam: { comp: NativePapersView, key: t => 'ex' + t, props: () => ({ api, onGo: go, initialMode: 'answer', initialPaperId: viewParams.paperId || '' }) },
                // cycle-49：initialSrs 消费错题本 {srs:1} 深链（修复死参——回炉跳转真正生效）
                practice: { comp: NativePracticeView, key: t => 'pr' + t + JSON.stringify(viewParams), props: () => ({ api, onGo: go, initialModule: viewParams.module || '', initialSrs: viewParams.srs === undefined ? undefined : !!viewParams.srs, initialKadian: viewParams.kadian || '', initialCategory: viewParams.category || '', initialQuestionId: viewParams.questionId || '', initialMix: viewParams.mix || '', initialMixLabel: viewParams.mixLabel || '', initialReviewDate: viewParams.reviewDate || '', initialReviewTarget: Number(viewParams.reviewTarget) || 0, initialReviewMix: viewParams.reviewMix || '', onGoWrongbook: () => setView('wrongbook') }) },
                tuxing: { comp: NativeTuxingView, key: t => 'tx' + t, props: () => ({ api, onGo: go }) },
                repos: { comp: NativeReposView, key: t => 'rp' + t, props: () => ({ api, onGo: go }) },
                // cycle-34 阶段 1：统一题库（不进一级导航——收敛进「题库」组，与 discipline㉛ 一致）
                pool: { comp: NativePoolView, key: t => 'pl' + t + JSON.stringify(viewParams), props: () => ({ api, onGo: go, initialModule: viewParams.module || '', initialCategory: viewParams.category || '', initialQuery: viewParams.q || '', initialOpenId: viewParams.openId || viewParams.id || '' }) },
                huasheng13: { comp: NativeHuasheng13View, key: t => 'hs13' + t + String(viewParams.section || ''), props: () => ({ api, initialSection: viewParams.section || '', onGo: go }) },
                topics: { comp: NativeTopicsView, key: t => 'tp' + t + JSON.stringify(viewParams), props: () => ({ api, onGo: go, initialModule: viewParams.module || '', initialTab: viewParams.tab || '' }) },
                // v1.0.6：initialAuto —— 「开申论」类入口（周计划 rhythm / 整卷日衔接）带 auto=1 时
                // 自动挑一道没写过的申论题直入作答，不再让用户在列表里自己挑。
                essay: { comp: NativeEssayView, key: t => 'es' + t + JSON.stringify(viewParams), props: () => ({ api, onGo: go, initialType: viewParams.type || '', initialAuto: viewParams.auto === '1' || viewParams.auto === true, initialMode: viewParams.mode || '', initialRegion: viewParams.region || '', initialPaperType: viewParams.paperType || '', initialPaperId: viewParams.paperId || '' }) },
                // cycle-46（用户确认项①·幽灵视图补齐）：plan/search/method 在 manifest 声明、
                // 服务端端点全部存活，但无路由无页面（声明漂移第四形态）。补齐为真页面，
                // 视图组件在 views/plan-view.tsx（懒 import 经 bundler 静态编译）。
                plan: { comp: NativePlanView, key: t => 'pn' + t, props: () => ({ api, onGo: go }) },
                search: { comp: NativeSearchView, key: t => 'se' + t, props: () => ({ api, onGo: go, initialQuery: viewParams.q || '' }) },
                // cycle-49：initialTopic 深链——图谱 method 节点「读方法论」直达对应主题正文
                method: { comp: NativeMethodView, key: t => 'me' + t + String(viewParams.topic || ''), props: () => ({ api, onGo: go, initialTopic: viewParams.topic || '' }) },
                // issue #4 阶段 4：图片搜题（viaHub，经专题枢纽/深链进入，不占一级导航——纪律㉛）
            };
            const activeView = VIEW_ROUTES[view] ? view : (view === 'obs' ? 'observability' : 'dashboard');
            const route = VIEW_ROUTES[activeView];
            const routeEl = route ? h(route.comp, { key: route.key(tick), ...route.props() }) : null;
            // 通道未就绪守卫（cycle-24 取数下沉时曾误删 → channel.kind 崩溃进 ErrorBoundary，render 实测抓住）
            if (!channel) {
                return h('div', { className: 'kg-page', role: 'main', 'aria-label': t('title') }, h('div', { className: 'kg-load', style: { flex: 1 } }, h('div', { className: 'kg-spin', role: 'status' }), t('loading')));
            }
            // cycle-13 导航精简（用户明确要求）：移除「刷题 / 深度题库 / 图形推理 / 申论」四个一级入口，
            // 这四项全部收敛进「专题」页的练习枢纽分区（papers-view.ts NativeTopicsView）；
            // 路由可达性保留：setView('practice'/'deepbank'/'tuxing'/'essay') 仍有效（下方视图分发未删）。
            // cycle-18：花生十三体系同理不外挂一级入口（用户明确要求「不要单独弄导航入口，
            // 放在专题下的方法论下即可」）——它的入口在专题枢纽「📖 方法论」分区内；
            // view==='huasheng13' 的分发保留，用于深链与枢纽内跳转。
            //
            // cycle-61 v9：导航分组来自 **view-registry.ts 单一事实源**（buildNavGroups 派生），
            // 不再在组件内手写 NAV_GROUPS 数组——此前「图标/标签/分组」在这里、能力声明在
            // manifest、组件映射在 VIEW_ROUTES 三处各一份，新增视图必漏一处（声明漂移）。
            // 现在：新增视图 = view-registry 一条 + VIEW_ROUTES 一行。
            const NAV_GROUPS = buildNavGroups().map((g) => Object.assign({}, g, { items: g.items.filter(([id]) => id !== 'graph' && id !== 'observability') })).filter((g) => g.items.length > 0);
            return h(React.Fragment, null, h('div', { className: 'kg-page', role: 'main', 'aria-label': t('title') }, h('div', { className: 'kg-page-head' }, h('span', { className: 'kg-page-title' }, '📚 ' + t('title')), 
            // v9：当前视图的职责文案来自 view-registry（单一事实源）——用户一眼知道「这页负责什么」，
            // 也让「视图元数据」有真实消费面（否则它只是一份无人读的清单）。
            (() => {
                const vm = viewMeta(activeView);
                return vm ? h('span', { className: 'kg-view-desc', 'data-kg-view': vm.id, title: vm.desc }, vm.icon + ' ' + vm.label) : null;
            })(), h('span', { style: { fontSize: 11, color: '#64748b' } }, `${channel.kind === 'same-origin' ? '🏠 ' + t('native') : '🔌 ' + t('fallback')} · ${String(wsKey).split(/[\\/]/).pop() || 'default'}`), h('nav', { style: { marginLeft: 'auto', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }, role: 'tablist' }, NAV_GROUPS.map((g, gi) => h('div', {
                key: g.id,
                style: { display: 'flex', alignItems: 'center', gap: 2, paddingRight: 10, borderRight: gi < NAV_GROUPS.length - 1 ? '1px solid rgba(148,163,184,.25)' : 'none' },
            }, h('span', { style: { fontSize: 9.5, color: '#94a3b8', letterSpacing: 1, marginRight: 3, textTransform: 'uppercase' } }, g.label), g.items.map(([id, label]) => h('button', {
                key: id, role: 'tab', 'aria-selected': activeView === id, className: 'kg-navbtn' + (activeView === id ? ' on' : ''),
                onClick: () => setView(id),
            }, label)))))), h('div', { className: 'kg-page-body', style: { overflowY: 'auto', padding: '16px 20px' } }, 
            // cycle-24 P0-2：唯一分发点 —— 注册表驱动，未知视图渲染 null（导航只暴露已登记 id）
            // R9 保留：routeEl 经 h(Comp, props) 挂载（key 含 tick → 切换/重入干净重挂载）
            routeEl)), h(AiTutorWidget, { base: channel && channel.base }));
        }
        /** 左栏面板图标（shell 事件委托接管点击/选中） */
        function KaogongPanelIcon({ size }) {
            return h('svg', {
                'data-dsh-panel-entry': PANEL_ID,
                viewBox: '0 0 16 16', width: size, height: size,
                fill: 'none', stroke: 'currentColor', strokeWidth: '1.3',
                strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
            }, h('path', { d: 'M2 3.2A1.2 1.2 0 0 1 3.2 2H7v12.4H3.2A1.2 1.2 0 0 1 2 13.2z' }), h('path', { d: 'M14 3.2A1.2 1.2 0 0 0 12.8 2H9v12.4h3.8A1.2 1.2 0 0 0 14 13.2z' }), h('path', { d: 'M5.5 5.5h1M10.5 5.5h1' }));
        }
        /**
         * cycle-13 对话窗口瘦身：右侧 tab 精简正文（引导卡 + 学习摘要 + 快捷入口）。
         * 此前同源通道直接把完整 KaogongMainPanel（七视图全家桶）塞进右侧 tab，
         * 空间局促且与左栏面板功能重复。现在：完整功能收敛到左栏「考公学习」沉浸面板，
         * 右侧只做轻量摘要 —— /api/stats 单端点取数，字段全部可选降级（缺什么藏什么）。
         * R9：真组件 + h() 挂载，hook 数恒定（useState×2 + useEffect×1）。
         */
        function KaogongTabHome({ wsKey, t, channel, reloadKey }) {
            const [stats, setStats] = React.useState(null);
            const [goHint, setGoHint] = React.useState('');
            React.useEffect(() => {
                let cancelled = false;
                setStats(null);
                (async () => {
                    try {
                        const r = await fetch(`${channel.base}/api/stats?ws=${encodeURIComponent(wsKey)}`, { signal: AbortSignal.timeout(4000) });
                        const j = await r.json();
                        if (!cancelled)
                            setStats(j && typeof j === 'object' ? j : null);
                    }
                    catch {
                        if (!cancelled)
                            setStats(null);
                    }
                })();
                return () => { cancelled = true; };
            }, [channel, wsKey, reloadKey]);
            // 快捷入口：写入视图偏好（左栏面板挂载时读取同一 localStorage 键）+ 提示语
            const go = (view, label) => {
                kgStorage.set('kg-native-view', view);
                try { window.dispatchEvent(new CustomEvent('kg-view-change', { detail: { view } })); } catch { }
                setGoHint('已切换到左栏「' + label + '」（若面板未展开，点击左侧图标打开）');
            };
            const wrongOpen = stats && stats.wrong && typeof stats.wrong.open === 'number' ? stats.wrong.open : null;
            const SUMMARY = [
                stats && typeof stats.answered === 'number' ? [stats.answered, '累计答题', '#10b981'] : null,
                stats && typeof stats.rate === 'number' ? [stats.rate + '%', '总体正确率', '#6366f1'] : null,
                stats && typeof stats.day === 'number' ? ['D' + stats.day, '计划进度', '#f59e0b'] : null,
                wrongOpen !== null ? [wrongOpen, '待消灭错题', '#ef4444'] : null,
            ].filter(Boolean);
            const QUICK = [
                ['topics', '🎯 专题练习', '专题'],
                ['papers', '📚 真题卷', '真题卷'],
                ['exam', '⏱ 整卷模考', '模考'],
                ['wrongbook', '📕 错题本', '错题本'],
                ['graph', '🕸️ 知识图谱', '图谱'],
            ];
            return h('div', { className: 'kg-tabhome' }, 
            // 引导卡
            h('div', { style: { background: 'linear-gradient(135deg,rgba(99,102,241,.10),rgba(139,92,246,.08))', border: '1px solid rgba(99,102,241,.25)', borderRadius: 12, padding: '14px 16px', margin: 12 } }, h('div', { style: { fontWeight: 800, fontSize: 14.5 } }, '📚 ' + t('title')), h('div', { style: { fontSize: 11.5, color: '#64748b', marginTop: 5, lineHeight: 1.7 } }, t('guideDesc')), h('div', { style: { fontSize: 11, color: '#4f46e5', marginTop: 8, fontWeight: 600 } }, '完整功能（刷题 · 深度题库 · 申论评改 · 方法论 · 可观测）请打开左栏「考公学习」面板')), 
            // 学习摘要（字段可选降级：无数据时整块隐藏）
            SUMMARY.length ? h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(72px,1fr))', gap: 8, margin: '0 12px 12px' } }, SUMMARY.map(([v, l, c], i) => h('div', { key: i, style: { background: 'var(--surface-card,#fff)', border: '1px solid rgba(148,163,184,.15)', borderRadius: 10, padding: '10px 4px', textAlign: 'center' } }, h('div', { style: { fontSize: 17, fontWeight: 800, color: c } }, String(v)), h('div', { style: { fontSize: 10, color: '#64748b', marginTop: 2 } }, l))))
                : h('div', { style: { fontSize: 11.5, color: '#94a3b8', margin: '0 12px 12px' } }, '学习摘要暂不可用（服务未就绪或暂无数据）'), 
            // 快捷入口
            h('div', { style: { margin: '0 12px 12px' } }, h('div', { style: { fontSize: 11, color: '#94a3b8', marginBottom: 6, fontWeight: 600 } }, '快捷入口'), h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } }, QUICK.map(([view, label, short]) => h('button', {
                key: view, className: 'kg-navbtn', onClick: () => go(view, short),
            }, label))), goHint ? h('div', { style: { fontSize: 11, color: '#10b981', marginTop: 8 } }, goHint) : null));
        }
        /** 右侧 tab 正文：同源优先原生精简体，端口兜底 iframe */
        function KaogongTabBody({ wsKey, sidebarRight, t }) {
            const channel = useChannel();
            const [reloadKey, setReloadKey] = React.useState(0);
            if (!channel) {
                return h('div', { className: 'kg-shell', role: 'region', 'aria-label': t('title') }, h('div', { className: 'kg-load' }, h('div', { className: 'kg-spin', role: 'status' }), t('loading')));
            }
            if (channel.kind === 'same-origin') {
                return h('div', { className: 'kg-shell', role: 'region', 'aria-label': t('title') }, h('div', { className: 'kg-bar' }, h('span', { className: 'kg-dot', 'aria-hidden': 'true' }), h('span', null, '🏠 ' + t('native') + ' · ' + channel.base), h('span', { style: { opacity: .6, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, `${t('probe')} ${String(wsKey).split(/[\\/]/).pop()}`), h('button', { 'aria-label': t('retry'), style: { marginLeft: 'auto' }, onClick: () => setReloadKey((k) => k + 1) }, t('retry'))), 
                // cycle-13 对话窗口瘦身：不再内嵌完整面板，改为引导卡 + 摘要 + 快捷入口
                h('div', { className: 'kg-frame', style: { overflowY: 'auto' } }, h(KaogongTabHome, { wsKey, t, channel, reloadKey, key: reloadKey })));
            }
            const url = `${channel.base}/?ws=${encodeURIComponent(wsKey)}&embed=1&_r=${reloadKey}`;
            return h('div', { className: 'kg-shell', role: 'region', 'aria-label': t('title') }, h('div', { className: 'kg-bar' }, h('span', { className: 'kg-dot', 'aria-hidden': 'true' }), h('span', null, '🔌 ' + t('fallback') + ' · ' + channel.base.replace('http://', '')), h('button', {
                'aria-label': t('openExternal'), style: { marginLeft: 'auto' },
                onClick: () => { try {
                    sidebarRight && sidebarRight.openTab && sidebarRight.openTab('browser', { params: { url } });
                }
                catch {
                    window.open(url, '_blank');
                } },
            }, t('openExternal')), h('button', { 'aria-label': t('retry'), onClick: () => setReloadKey((k) => k + 1) }, t('retry'))), h('div', { className: 'kg-frame' }, h('iframe', { src: url, title: t('title'), 'aria-label': t('title'), allow: 'clipboard-write' })));
        }
        /* ══ 插件本体：combo factory 必须返回 {inject, apply}（R11 二次取证：
           缺失 return → 加载器收到 undefined → "invalid plugin"）══ */
        return {
            inject: ['slots', 'locale'],
            apply(ctx) {
                try {
                    ctx.locale.register('dsh-kg', { zh: DICTS.zh, en: DICTS.en });
                }
                catch { /* locale 缺席不影响核心 */ }
                const t = (k) => {
                    try {
                        const tt = ctx.locale.bind('dsh-kg');
                        const v = tt && tt(k);
                        return v && v !== k ? v : DICTS.zh[k] || k;
                    }
                    catch {
                        return DICTS.zh[k] || k;
                    }
                };
                // ══ 主题适配层（cycle-39 · 研究 20 §2）══
                // 取证（沙箱 GUI + emulateMedia）：宿主**从不定义** kaogong 用的
                // --surface-card/--text-primary 等变量——暗色模式下全部视图靠 fallback
                // 白底黑字渲染（暗色适配从未真正生效）。宿主的真机制 = prefers-color-scheme
                // + color-scheme + --dsw-alias-* 令牌（暗色实测 bg-layer-1=#232324）。
                // 正解 = 本插件**自注入映射层**：宿主 dsw 令牌 → kaogong 变量；
                // dsw 缺席（独立端口兜底页）时按 color-scheme 推导。
                // 铺底纪律：kaogong 面板自带半透明语义底（rgba），暗色下天然融合，
                // 这里只映射「面板底 + 四级文本」五个核心变量。
                // ⚠️ DOM 守卫：render.test 走 TestRenderer（无 document）——
                // 主题层只在实际浏览器挂载时注入（教训 R4/R9 同族：环境探测先于环境 API 调用）。
                const HAS_DOM = typeof document !== 'undefined' && !!document.head;
                const theme = HAS_DOM ? (() => {
                    const style = document.createElement('style');
                    style.id = 'kg-theme-adapter';
                    document.head.appendChild(style);
                    let mq = null;
                    // 「当前是否暗色」的判据要**三通道**：宿主在 html.style 上写 color-scheme
                    // （JS 强制），系统偏好走 matchMedia——两者可能不一致（宿主初始化时序竞态，
                    // cycle-39 亮色回归实证：apply 时 dsw 尚未加载/被取到 #fff 残值）。
                    const isDark = () => {
                        try {
                            const csDoc = getComputedStyle(document.documentElement).colorScheme;
                            if (csDoc)
                                return csDoc.includes('dark');
                        }
                        catch { /* colorScheme 属性缺失（旧浏览器） */ }
                        return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
                    };
                    const apply = () => {
                        const cs = getComputedStyle(document.body);
                        const dark = isDark();
                        const read = (v, darkFallback, lightFallback) => {
                            const dsw = cs.getPropertyValue(v).trim();
                            // ⚠️ dsw 值必须与当前 scheme 明暗**方向**一致才可用（亮度守卫，双向判）：
                            //   · 暗色下拒收「暗文本」（实测 label-primary-foreground=#0f1115 未跟随 → 暗底暗字）
                            //   · 亮色下拒收「亮文本」（实测同令牌=#fff 残值 → 白底白字）
                            // 空值/非 6-hex 一律走推算。拒收即推算，不猜令牌语义。
                            if (dsw) {
                                const m = dsw.match(/^#([0-9a-f]{6})$/i);
                                if (m) {
                                    const n = parseInt(m[1], 16);
                                    const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
                                    if (dark && lum < 0.5)
                                        return darkFallback; // 暗底配暗字 → 推算
                                    if (!dark && lum >= 0.5)
                                        return lightFallback; // 亮底配亮字 → 推算
                                    return dsw; // 方向一致 → 采纳
                                }
                                return dark ? darkFallback : lightFallback; // 非 hex（空/异常）→ 推算
                            }
                            return dark ? darkFallback : lightFallback;
                        };
                        // 面板底：亮 #fff / 暗 #232324（dsw bg-layer-1 同值域）
                        // 文本四级：主 primary（亮白）> secondary > muted > faint——**暗色下层级翻转**
                        //（faint 最接近底色）。全部经亮度判据防「暗底暗字」。
                        style.textContent = `
              :root{
                --surface-card:${read('--dsw-alias-bg-layer-1', '#232324', '#fff')};
                --text-primary:${read('--dsw-alias-label-primary-foreground', dark ? '#e2e8f0' : '#0f172a', '#0f172a')};
                --text-secondary:${dark ? '#cbd5e1' : '#475569'};
                --text-muted:${dark ? '#94a3b8' : '#64748b'};
                --text-faint:${dark ? '#64748b' : '#94a3b8'};
              }`;
                    };
                    apply();
                    try {
                        mq = window.matchMedia('(prefers-color-scheme: dark)');
                        const onChange = () => apply();
                        if (mq.addEventListener)
                            mq.addEventListener('change', onChange);
                        else if (mq.addListener)
                            mq.addListener(onChange);
                        // 宿主 JS 强制主题走 html.style（color-scheme: light/dark）——MutationObserver 补通道
                        // （cycle-39 实证：宿主初始化晚于插件 apply → 首次 apply 拿到残值，必须重算）
                        const mo = new MutationObserver(() => apply());
                        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
                        // 初始化竞态兜底：宿主样式晚加载时 dsw 残值会在几百 ms 内变化 → 延迟重算两次
                        setTimeout(apply, 300);
                        setTimeout(apply, 1200);
                    }
                    catch { /* matchMedia/MutationObserver 缺席 → 首次 apply 已兜底 */ }
                    return { apply };
                })() : { apply: () => { } };
                void theme; // cycle-48：副作用层（监听器挂载在 apply 内）——返回值 {apply} 仅供热重载扩展
                // 样式注入双保险（R11 取证：combo 环境 `styles` 内置全局可能不存在，
                // 直接 styles.insert 抛 ReferenceError → 条目激活失败）
                const CSS = `
          .kg-shell{width:100%;height:100%;display:flex;flex-direction:column}
          .kg-frame{flex:1;min-height:0;display:flex;position:relative}
          .kg-frame iframe{border:0;width:100%;height:100%;background:#fff}
          .kg-bar{display:flex;align-items:center;gap:8px;padding:5px 10px;font-size:11.5px;color:var(--text-muted,#64748b);background:rgba(148,163,184,.08);border-bottom:1px solid rgba(148,163,184,.18);flex-shrink:0}
          .kg-bar button{border:0;background:none;cursor:pointer;font-size:11.5px;color:#6366f1;padding:2px 6px;border-radius:5px}
          .kg-bar button:hover{background:rgba(99,102,241,.1)}
          .kg-dot{width:7px;height:7px;border-radius:50%;background:#10b981;flex-shrink:0}
          .kg-load{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#64748b;font-size:13px}
          .kg-spin{width:26px;height:26px;border:3px solid #e2e8f0;border-top-color:#6366f1;border-radius:50%;animation:kgspin .8s linear infinite}
          @keyframes kgspin{to{transform:rotate(360deg)}}
          .kg-page{display:flex;flex-direction:column;height:100%;overflow:hidden}
          .kg-page-head{display:flex;align-items:center;gap:10px;padding:10px 18px;border-bottom:1px solid rgba(148,163,184,.25);flex-shrink:0;flex-wrap:wrap}
          .kg-page-title{font-size:15px;font-weight:800;background:linear-gradient(135deg,#6366f1,#8b5cf6);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
          .kg-page-body{flex:1;min-height:0}
          .kg-navbtn{border:0;cursor:pointer;font-size:12px;font-weight:600;padding:5px 10px;border-radius:8px;font-family:inherit;background:transparent;color:var(--text-muted,#64748b)}
          .kg-navbtn:hover{background:rgba(99,102,241,.08)}
          /* cycle-48 全局可点反馈：cursor:pointer 元素统一 hover 提示（内联样式体系无法用 :hover 的兜底） */
          [style*="cursor: pointer"]:hover,[style*="cursor:pointer"]:hover{filter:brightness(1.06)}
          [style*="cursor: pointer"]:active,[style*="cursor:pointer"]:active{filter:brightness(.94)}
          .kg-navbtn.on{background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff}
          .kg-tabhome{flex:1;min-height:0;display:block;width:100%}
          @media (max-width:420px){.kg-bar{font-size:10.5px;gap:5px}}
        `;
                ctx.effect(() => {
                    if (typeof globalThis.styles !== 'undefined' && globalThis.styles && globalThis.styles.insert) {
                        return globalThis.styles.insert(CSS) || (() => { });
                    }
                    try {
                        const el = document.createElement('style');
                        el.textContent = CSS;
                        document.head.appendChild(el);
                        return () => { try {
                            el.remove();
                        }
                        catch { } };
                    }
                    catch {
                        return () => { };
                    }
                }, 'kaogong styles');
                // ── 左栏双席位：面板图标 + main 全屏原生面板 ──
                ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 120, label: () => t('title') }, KaogongPanelIcon)), 'kaogong panel icon');
                // ── cycle-13 对话窗口瘦身：会话输入区「练题」控件（conversation.input.left）已随
                // 对应组件一并下线 —— 对话窗口回归纯对话，练题全部收敛到左栏面板 ──
                ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, inject: () => ({ wsKey: lastWsKey, t }) }, KaogongMainBounded)), 'kaogong main panel');
                // ── 右侧边栏 tab（双注册同 id + guide 入口）──
                ctx.inject(['sidebarRightTabs'], (injected) => {
                    const tabs = injected.get('sidebarRightTabs');
                    if (!tabs) {
                        console.error('sidebarRightTabs 服务缺失，标签注册跳过');
                        return;
                    }
                    const disposers = [];
                    disposers.push(tabs.register({
                        id: PANEL_ID, kind: TAB_KIND, priority: 'extension', keepMounted: true,
                        title: () => t('title'),
                        guide: [{ order: 200, title: () => t('title'), description: () => t('guideDesc') }],
                    }));
                    disposers.push(ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
                        name: 'sidebar.right.pane.tab', key: PANEL_ID,
                        inject: (sessionId) => {
                            lastWsKey = resolveWorkspaceKey(ctx, sessionId);
                            return { wsKey: lastWsKey, sidebarRight: ctx.get('sidebarRight') || null, t };
                        },
                    }, KaogongTabBounded)));
                    console.log('kaogong 双入口已注册 (left=panel, right=tab, 宿主原生面板优先)');
                    return () => { for (const d of disposers) {
                        try {
                            d();
                        }
                        catch { }
                    } };
                });
            },
        };
    },
});

