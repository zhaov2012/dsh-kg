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
import { React, Stat, Card, KV_TAG, KV_BTN, KgLoad } from '../ui-kit.js';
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
export function NativeReposView({ api }) {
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
