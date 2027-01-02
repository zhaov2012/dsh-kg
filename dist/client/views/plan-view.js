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
import { React, Card, KV_TAG, KgLoad, KgErr, KgEmpty, Bar, KgMarkdownDoc } from '../ui-kit.js';
import { useApiMany } from '../hooks/index.js';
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
export function kgAllocateByWeights(weights, total) {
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
export function kgWarmupAllocation(budget) {
    const raw = Number(budget);
    const b = (Number.isFinite(raw) && raw >= 0) ? Math.min(500, Math.round(raw)) : 50;
    const rows = kgAllocateByWeights(KG_FIXED_ORDER.map((m) => ({ key: m, weight: KG_WARMUP_WEIGHTS[m] || 5 })), b);
    return KG_FIXED_ORDER.map((m) => {
        const hit = rows.find((r) => r.key === m);
        return { module: m, count: hit ? hit.count : 0 };
    });
}
export function kgWarmupMix(budget) {
    return kgWarmupAllocation(budget).map((x) => x.module + ':' + x.count).join(',');
}
export function kgWarmupSummary(budget) {
    const arr = kgWarmupAllocation(budget);
    const sum = arr.reduce((s, x) => s + x.count, 0);
    return arr.map((x) => KG_MOD_SHORT[x.module] + ' ' + x.count).join(' + ') + '（共 ' + sum + ' 题）';
}
/** Snack/extra allocation: weights = weakness*backlog W from /plan/schedule profile.modules, ordered by KG_FIXED_ORDER. */
export function kgSnackAllocation(profileModules, total) {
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
export function NativePlanView({ api, onGo }) {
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

export function NativeSearchView({ api, onGo }) {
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
export function NativeMethodView({ api, initialTopic, onGo }) {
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
