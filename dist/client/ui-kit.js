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
// Decode common HTML entities left in source stems/analyses (&lt; &gt; &amp; etc.)
// in ONE pass so "&amp;lt;" never double-decodes. Rendered as React text nodes (never innerHTML).
export function kgDecodeEntities(raw) {
    return String(raw == null ? '' : raw).replace(/&(?:lt|#60);/gi, '<').replace(/&(?:gt|#62);/gi, '>').replace(/&(?:quot|#34);/gi, '"').replace(/&(?:apos|#39);/gi, "'").replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&');
}
export function kgCleanRichTextSpaces(raw) {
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
export function splitStemItems(raw) {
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
export function RichText({ text: rawText, fontSize, maxHeight, splitItems }) {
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
export function KgMarkdownDoc({ text, fontSize = 13 }) {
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
    const body = h(RichText, { text: kgDecodeEntities(text), fontSize: 13 });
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
export function splitAnalysisOptions(text) {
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
export function AnalysisRichText({ text, fontSize = 13 }) {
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
export function DimBlock({ kind, text }) {
    const m = DIM_META[kind];
    if (!m || !text)
        return null;
    return h('div', { style: { marginBottom: 10, padding: 12, background: 'rgba(148,163,184,.07)', borderRadius: 10, borderLeft: '3px solid ' + m.border } }, h('div', { style: { fontWeight: 700, fontSize: 12.5, marginBottom: 5, color: m.color } }, m.icon + ' ' + m.title), kind === 'analysis' ? h(AnalysisRichText, { text, fontSize: 13 }) : h(RichText, { text }));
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
