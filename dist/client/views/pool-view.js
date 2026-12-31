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
import { h, React, Stat, Card, RichText, KV_TAG, KV_BTN, KgLoad } from '../ui-kit.js';
import { qwSplitReasoningFastest } from '../question/question-kit.js';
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
export function NativePoolView({ api, initialModule, initialCategory = '', initialQuery = '', initialOpenId = '', onGo }) {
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
