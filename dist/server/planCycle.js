/**
 * planCycle.js — 周期（周）计划事实源 + 重建端点（本地补丁）
 *
 * 插件自带的 study-plan.md 是「考前 30 天冲刺模板」；长周期备考（半年～一年）由本模块负责：
 *   cycle-plan.json = 规格（起始日 / 目标考试日 / 阶段 / 每周节奏 / 模块顺序 / 风险规则）
 *   cycle-plan.md   = 由规格渲染出的可读计划（每次重建自动留 .bak-<时间戳> 备份）
 *
 * 换年份重开一轮（如 2028 未上岸 → 2029 再来）只需改起始日与目标考试日，
 * 点一下「重建每周计划」即可重算阶段周次、逐周日期并重锚进度起点。
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const DAY_MS = 86400000;
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

/** 规格里的模块名 → 题库真实模块名（题库叫「言语理解与表达」，规格里写「言语理解」） */
const MODULE_CANON = {
    '言语理解': '言语理解与表达',
    '言语': '言语理解与表达',
    '资料': '资料分析',
    '判断': '判断推理',
    '数量': '数量关系',
    '常识': '常识判断',
    '政治': '政治理论',
};
export function canonModule(m) {
    const t = String(m || '').trim();
    if (!t)
        return '';
    return MODULE_CANON[t] || t;
}

function pad2(n) {
    return String(n).padStart(2, '0');
}
/** 'YYYY-MM-DD' → UTC 毫秒（非法日期返回 null） */
export function parseDate(s) {
    if (!s)
        return null;
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s).trim());
    if (!m)
        return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31)
        return null;
    const ms = Date.UTC(y, mo - 1, d);
    const dt = new Date(ms);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d)
        return null;
    return ms;
}
export function fmtDate(ms) {
    const d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
export function addDays(ms, n) {
    return ms + n * DAY_MS;
}
export function diffDays(a, b) {
    return Math.round((b - a) / DAY_MS);
}
/** 0=周一 … 6=周日 */
export function weekdayIndex(ms) {
    return (new Date(ms).getUTCDay() + 6) % 7;
}
export function weekdayName(ms) {
    return WEEKDAYS[weekdayIndex(ms)];
}

/** 每日保温层目标分布（对齐行测 75 分线：资料/判断权重最高，数量只保温）：单位=题 */
export const DEFAULT_WARMUP = { '常识判断': 6, '政治理论': 6, '资料分析': 12, '判断推理': 11, '言语理解与表达': 10, '数量关系': 5 };

/** Daily warmup budget bounds: default 50, user-adjustable 30..150 (persisted in cycle-plan.json). */
export const DAILY_BUDGET_MIN = 30;
export const DAILY_BUDGET_MAX = 150;
export const DAILY_BUDGET_DEFAULT = 50;
export function normalizeDailyBudget(v, fallback = DAILY_BUDGET_DEFAULT) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0)
        return fallback;
    return Math.max(DAILY_BUDGET_MIN, Math.min(DAILY_BUDGET_MAX, Math.round(n)));
}

/** 默认规格：2028 备考周期（阶段/节奏/规则与《2028备考分周计划表》一致） */
export const DEFAULT_SPEC = {
    version: 1,
    dailyBudget: 50,
    title: '备考周期计划（每周计划）',
    goal: '目标：国考行测 75 / 申论 70 —— 主线：行测做题速度与顺序（限时套题 + 每题最快解法）',
    startDate: '2026-12-14',
    examDate: '2027-11-28',
    totalWeeks: 52,
    phases: [
        { key: 'P0', name: '摸底建档', weeks: 1, goal: '测基线、定顺序', accept: '2 套真题整卷摸底：总分 / 模块正确率 / 每题耗时 / 放弃点全部入档', notes: ['2 套 2021–2027 真题整卷（全真时段），记录总分、模块正确率、每题耗时、最先崩的模块', '固定做题顺序：时政 / 常识 → 资料分析 → 判断推理 → 言语理解 → 数量关系（数量关系放最后），并定「数量关系只做几题、常识何时蒙」的放弃表'] },
        { key: 'P1', name: '基础重建', weeks: 8, goal: '知识点回炉，先追正确率（对齐 75 分线）', accept: '资料 ≥85%、判断 ≥80%、言语 ≥75%、常识 ≥55%、数量做 8 对 6；单题均耗：资料 ≤90s、判断 ≤75s、言语 ≤60s', notes: ['先追正确率不追速度，但每题都记耗时', '模块顺序：时政 / 常识 → 资料分析 → 判断推理 → 言语理解 → 数量关系', '每周六改单模块限时（资料 / 判断各 45 分钟），暂不做整卷', '申论同步起步：每周小题 2 篇 + 大作文 1 篇，按 70 分采分线批改（概括 14+/20 · 应用文 13+/20 · 大作文 24+/40）'] },
        { key: 'P2', name: '专项提速', weeks: 10, goal: '每题最快解法 + 单模块限时', accept: '资料 15 题 ≤12 分钟（≤48s/题）；图推 ≤60s/题；言语 ≤45s/题；正确率不回落：资料 ≥90%、判断 ≥85%、言语 ≥78%', notes: ['每道错题问一句「有没有更快的路」（资料比重类一律百化分秒杀，不硬除）', '单模块限时逐步收紧；周六恢复整卷 120 分钟'] },
        { key: 'P3', name: '顺序定型', weeks: 12, goal: '固定做题顺序 + 放弃策略', accept: '连续 4 套整卷 120 分钟内做完、涂卡 ≥5 分钟，正确率波动 ≤5%', notes: ['固定顺序：时政 / 常识(10min/20题) → 资料分析(20min/15题) → 判断推理(30min/30题) → 言语理解(25min/25题) → 数量关系(15min/10题)，涂卡留 ≥5 分钟', '每周 2 套整卷（周六 + 周日晚），练「连续 120 分钟不崩」', '错因四分类：知识不会 / 时间不够 / 顺序错 / 粗心'] },
        { key: 'P4', name: '真题冲刺', weeks: 10, goal: '2021–2027 真题两轮', accept: '真题整卷稳定 ≥75 分（135 题错题预算 ≤33：资料 ≤2 错、判断 ≤6、言语 ≤9、常识 ≤9、数量 ≤10）；错因四分类可统计', notes: ['按年份整套连做，每套复盘到「同类题下次怎么做」', '约两周一轮；第二轮只做第一轮错题 + 标记过难的题', '每周 3 套（含 1 套限时 + 2 套分块限时）', '申论升级为每周 1 篇大作文 + 1 篇小题'] },
        { key: 'P5', name: '考前收口', weeks: 8, goal: '模板成型、状态调峰', accept: '每周 2 套保持 ≤110 分钟；申论大作文 40 分钟成文（3 套模板可默写）', notes: ['大作文 3 套模板定稿并背到能默写；小题格式（要点分条 + 术语规范）固化', '时政 / 常识每天 30 分钟保温；错题只刷 3 遍以内的高价值题', '考前 2 周只做半套热身，不再加新题'] },
        { key: 'P6', name: '省考延续', weeks: 3, goal: '浙江省考适配', accept: '按当年公告校准模块权重；常识 / 公文 / 时政每天 20 分钟保温', notes: ['国考结束到省考之间不松懈：每天 50 题保温，隔天 1 套', '提前 2 周专项补短板（综合类 A 卷差异集中在常识、公文、时政）'] },
    ],
    rhythm: [
        // 固定做题顺序（用户 2026-12-11 定）：时政/常识 → 资料分析 → 判断推理 → 言语理解 → 数量关系
        { day: '周一', theme: '时政 · 常识（主攻）', content: '全模块保温：时政/常识 12 + 资料 12 + 判断 11 + 言语 10 + 数量 5（共 50 题，按固定顺序作答）；主攻加深：政治 5 + 常识 5（共 10 题）', module: '政治理论', modules: ['政治理论', '常识判断'], boost: { '政治理论': 5, '常识判断': 5 }, boostLabel: '政治 5 + 常识 5（共 10 题）', go: 'practice', goLabel: '去练 ›', view: '刷题 ＋ 计划' },
        { day: '周二', theme: '资料分析（主攻）', content: '全模块保温：时政/常识 12 + 资料 12 + 判断 11 + 言语 10 + 数量 5（共 50 题）；主攻加深：资料 +12 题限时 ≤48s/题（百化分 / 截位 / 比重反推，错题当天归因）', module: '资料分析', boost: { '资料分析': 12 }, boostLabel: '资料 +12 题', go: 'practice', goLabel: '去练 ›', view: '刷题 ＋ 计划' },
        { day: '周三', theme: '判断推理（主攻）', content: '全模块保温：时政/常识 12 + 资料 12 + 判断 11 + 言语 10 + 数量 5（共 50 题）；主攻加深：判断 +11 题（图推 13 类规律 / 定义 / 类比 / 逻辑轮换）', module: '判断推理', boost: { '判断推理': 11 }, boostLabel: '判断 +11 题', go: 'practice', goLabel: '去练 ›', view: '刷题 ＋ 计划' },
        { day: '周四', theme: '言语理解（主攻）', content: '全模块保温：时政/常识 12 + 资料 12 + 判断 11 + 言语 10 + 数量 5（共 50 题）；主攻加深：言语 +10 题（逻辑填空成语辨析 / 片段阅读隔天轮换）', module: '言语理解与表达', boost: { '言语理解与表达': 10 }, boostLabel: '言语 +10 题', go: 'practice', goLabel: '去练 ›', view: '刷题 ＋ 计划' },
        { day: '周五', theme: '数量关系（主攻）', content: '全模块保温：时政/常识 12 + 资料 12 + 判断 11 + 言语 10 + 数量 5（共 50 题）；主攻加深：数量 +5 题只攻高频题型（工程 / 行程 / 利润 / 排列组合 / 概率），难题直接跳过', module: '数量关系', boost: { '数量关系': 5 }, boostLabel: '数量 +5 题', go: 'practice', goLabel: '去练 ›', view: '刷题 ＋ 计划' },
        { day: '周六', theme: '整卷 #1', content: '行测整卷 120 分钟（9:00–11:00 对齐考试时段，按 时政/常识 → 资料 → 判断 → 言语 → 数量 作答）+ 复盘 60 分钟；目标 ≤120 分钟做完、错题 ≤33', module: '', go: 'exam', goLabel: '开整卷 ›', view: '真题卷（📝 答题模式）' },
        { day: '周日', theme: '整卷 #2 + 申论 + 校准', content: '整卷 #2：行测 120 分钟（或时间紧改 60 题 90 分钟半套）+ 快复盘 30 分钟；申论 90 分钟（小题与大作文隔周交替，按 70 分采分线批改）+ 本周错题全部回炉 + 下周排程校准（每月首个周日加做月度体检）', module: '', go: 'exam', goLabel: '开整卷 ›', view: '真题卷 ＋ 申论 ＋ 错题本' },
    ],
    moduleOrder: ['政治理论', '常识判断', '资料分析', '判断推理', '言语理解与表达', '数量关系'],
    rules: [
        '每天 50 题由插件「计划」页按弱点 × 积压自动排程（题量自动、顺序固定）：时政/常识 → 资料分析 → 判断推理 → 言语理解 → 数量关系；每个模块每天都碰（保温不欠账），当天主攻模块见周期节奏；做错的题当天即进错题本，周日统一回炉清零。',
        '整卷只在「真题卷」用 📝 答题模式做；🎓 学习 / 📖 全卷用于复盘和查解析，不能计时。',
        '整卷每周 2 套雷打不动（做题速度慢是第一痛点，只有整卷能练混合切换与时间分配）；某周整卷连续 2 次没做完 → 下一周第 2 套减为 60 题 90 分钟半套，差额不加回专项。',
        '某模块正确率低于阶段线 10 个点 → 该模块连续 3 周每天加 30 分钟专项，其余模块量不变。',
        '连续两周工作量没做完 → 先砍常识 / 政治（保底 15 分钟碎片），再砍数量关系难题，资料 / 判断 / 言语保温量与每周 2 套整卷绝不动。',
        '生病 / 出差 → 只保「每天 50 题保温 + 每周第 1 套整卷」，其余全部顺延，不补量。',
    ],
};

/** Fixed answering order for warmup mix (politics -> common sense -> data -> judgment -> verbal -> quantity). */
export const WARMUP_ORDER = ['政治理论', '常识判断', '资料分析', '判断推理', '言语理解与表达', '数量关系'];
const WARMUP_SHORT = { '政治理论': '政治', '常识判断': '常识', '资料分析': '资料', '判断推理': '判断', '言语理解与表达': '言语', '数量关系': '数量' };

/** Largest remainder (Hamilton) apportionment of integer weights into exact total N. */
export function allocateByWeights(weights, total) {
    const list = (Array.isArray(weights) ? weights : []).map((w, i) => ({
        key: (w && typeof w === 'object') ? w.key : i,
        weight: Math.max(0, Number((w && typeof w === 'object') ? w.weight : w) || 0),
        order: i,
    }));
    const N = Math.max(0, Math.round(Number(total) || 0));
    const sumW = list.reduce((s, x) => s + x.weight, 0);
    if (sumW <= 0) {
        const base = Math.floor(N / (list.length || 1));
        let rem = N - base * list.length;
        return list.map((x) => ({ key: x.key, count: base + (rem-- > 0 ? 1 : 0) }));
    }
    const rows = list.map((x) => {
        const exact = (N * x.weight) / sumW;
        return { key: x.key, order: x.order, base: Math.floor(exact), frac: exact - Math.floor(exact), count: 0 };
    });
    let left = N - rows.reduce((s, r) => s + r.base, 0);
    for (const r of rows)
        r.count = r.base;
    const byFrac = rows.slice().sort((a, b) => b.frac - a.frac || a.order - b.order);
    for (let i = 0; i < byFrac.length && left > 0; i++, left--)
        byFrac[i].count += 1;
    return rows.map((r) => ({ key: r.key, count: r.count }));
}

/** Warmup module allocation for a daily budget, ordered by WARMUP_ORDER; sum always equals budget. */
export function warmupAllocation(budget) {
    const b = normalizeDailyBudget(budget, DAILY_BUDGET_DEFAULT);
    const alloc = allocateByWeights(WARMUP_ORDER.map((m) => ({ key: m, weight: DEFAULT_WARMUP[m] || 5 })), b);
    return WARMUP_ORDER.map((m) => {
        const hit = alloc.find((x) => x.key === m);
        return { module: m, count: hit ? hit.count : 0 };
    });
}
export function warmupMixString(budget) {
    return warmupAllocation(budget).map((x) => x.module + ':' + x.count).join(',');
}
export function warmupSummaryText(budget) {
    const alloc = warmupAllocation(budget);
    const b = alloc.reduce((s, x) => s + x.count, 0);
    return alloc.map((x) => WARMUP_SHORT[x.module] + ' ' + x.count).join(' + ') + '（共 ' + b + ' 题）';
}
function warmupContentText(item, budget) {
    const raw = String((item && item.content) || '');
    if (!raw.includes('全模块保温'))
        return raw;
    const tailIdx = raw.indexOf('；主攻加深');
    const tail = tailIdx >= 0 ? raw.slice(tailIdx) : '';
    return '全模块保温：' + warmupSummaryText(budget) + tail;
}

/** 阶段周数按目标总周数等比缩放（返回实际周数数组；总和即有效总周数） */
export function scalePhaseWeeks(phases, totalWeeks) {
    const list = Array.isArray(phases) ? phases : [];
    if (!list.length)
        return [];
    const want = Math.max(1, Math.round(Number(totalWeeks) || 1));
    const raw = list.map((p) => Math.max(1, Number(p.weeks) || 1));
    const sum = raw.reduce((s, n) => s + n, 0) || 1;
    const out = raw.map((n) => Math.max(1, Math.round((n / sum) * want)));
    let drift = out.reduce((s, n) => s + n, 0) - want;
    let guard = 0;
    while (drift !== 0 && guard++ < 2000) {
        let idx = 0;
        for (let i = 1; i < out.length; i++) {
            if (out[i] > out[idx])
                idx = i;
        }
        if (drift > 0) {
            if (out[idx] <= 1)
                break;
            out[idx] -= 1;
            drift -= 1;
        }
        else {
            out[idx] += 1;
            drift += 1;
        }
    }
    return out;
}

/** 规格 → 计划（阶段表 + 逐周日期 + 当前周 7 天节奏） */
export function buildCyclePlan(spec, todayMs = Date.now()) {
    const startMs = parseDate(spec.startDate);
    const examMs = parseDate(spec.examDate);
    const phases = Array.isArray(spec.phases) ? spec.phases : [];
    const rhythm = Array.isArray(spec.rhythm) ? spec.rhythm : [];
    const requested = Math.max(1, Math.round(Number(spec.totalWeeks) || 1));
    const scaled = scalePhaseWeeks(phases, requested);
    const totalWeeks = scaled.reduce((s, n) => s + n, 0) || requested;
    const phaseTable = [];
    let acc = 0;
    phases.forEach((p, i) => {
        const w = scaled[i] || 0;
        const weekStart = acc + 1;
        const weekEnd = acc + w;
        const sMs = addDays(startMs, (weekStart - 1) * 7);
        const eMs = addDays(sMs, w * 7 - 1);
        phaseTable.push({
            key: p.key || ('P' + i),
            name: p.name || '',
            weeks: w,
            weekStart,
            weekEnd,
            goal: p.goal || '',
            accept: p.accept || '',
            notes: Array.isArray(p.notes) ? p.notes : [],
            startDate: fmtDate(sMs),
            endDate: fmtDate(eMs),
        });
        acc += w;
    });
    const weeksList = [];
    for (let w = 1; w <= totalWeeks; w++) {
        const ws = addDays(startMs, (w - 1) * 7);
        const ph = phaseTable.find((t) => w >= t.weekStart && w <= t.weekEnd) || null;
        weeksList.push({
            week: w,
            startDate: fmtDate(ws),
            endDate: fmtDate(addDays(ws, 6)),
            phaseKey: ph ? ph.key : '',
            phaseName: ph ? ph.name : '',
        });
    }
    const elapsed = diffDays(startMs, todayMs);
    const started = elapsed >= 0;
    // 本地补丁 kg-PLAN-01：周期按「真实日历周（周一…周日）」切分，周内节奏按真实星期取。
    // 旧实现 focusStart = start + (W-1)*7 再按 rhythm 下标取，起点不是周一时整周错位
    // （例如 2026-12-12 周六开练，格子却从周一开始排，周六不显示「整卷 #1」）。
    const startWeekMs = addDays(startMs, -weekdayIndex(startMs));
    const elapsedWeeks = diffDays(startWeekMs, todayMs);
    const currentWeek = started ? Math.min(totalWeeks, Math.floor(elapsedWeeks / 7) + 1) : 0;
    const focusWeek = currentWeek > 0 ? currentWeek : 1;
    const focusStart = addDays(startWeekMs, (focusWeek - 1) * 7);
    const rhythmOfWeekday = (wi) => {
        const name = WEEKDAYS[wi];
        const hit = rhythm.find((x) => String((x && x.day) || '') === name);
        return hit || rhythm[wi] || {};
    };
    const canonList = (m) => (Array.isArray(m) ? m : []).map(canonModule);
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
        const dMs = addDays(focusStart, i);
        const wi = weekdayIndex(dMs);
        const r = rhythmOfWeekday(wi);
        weekDays.push({
            date: fmtDate(dMs),
            weekday: WEEKDAYS[wi],
            theme: r.theme || '',
            content: warmupContentText(r, spec.dailyBudget),
            module: canonModule(r.module),
            modules: canonList(r.modules),
            go: r.go || '',
            goLabel: r.goLabel || '去练 ›',
            view: r.view || '',
            boost: (r.boost && typeof r.boost === 'object') ? r.boost : {},
            boostLabel: r.boostLabel || '',
            isToday: fmtDate(dMs) === fmtDate(todayMs),
        });
    }
    // 今天该按哪条节奏走（真实星期，与本周格子无关）——「保底练哪几块」与「每周计划」的同源事实源
    const todayR = rhythmOfWeekday(weekdayIndex(todayMs));
    const todayRhythm = {
        weekday: WEEKDAYS[weekdayIndex(todayMs)],
        date: fmtDate(todayMs),
        theme: todayR.theme || '',
        content: warmupContentText(todayR, spec.dailyBudget),
        module: canonModule(todayR.module),
        modules: canonList(todayR.modules),
        go: todayR.go || '',
        goLabel: todayR.goLabel || '去练 ›',
        view: todayR.view || '',
        boost: (todayR.boost && typeof todayR.boost === 'object') ? todayR.boost : {},
        boostLabel: todayR.boostLabel || '',
    };
    const phase = phaseTable.find((t) => focusWeek >= t.weekStart && focusWeek <= t.weekEnd) || null;
    return {
        startDate: fmtDate(startMs),
        examDate: fmtDate(examMs),
        totalWeeks,
        requestedWeeks: requested,
        today: fmtDate(todayMs),
        started,
        currentWeek,
        focusWeek,
        daysToStart: started ? 0 : Math.max(0, -elapsed),
        daysToExam: diffDays(todayMs, examMs),
        elapsedDays: Math.max(0, elapsed),
        phase,
        weekDays,
        todayRhythm,
        phaseTable,
        weeksList,
        dailyBudget: normalizeDailyBudget(spec.dailyBudget, DAILY_BUDGET_DEFAULT),
        warmupMix: warmupMixString(spec.dailyBudget),
        warmupSummary: warmupSummaryText(spec.dailyBudget),
    };
}

/** 渲染可读计划（cycle-plan.md 正文） */
export function renderCycleMarkdown(spec, plan) {
    const L = [];
    L.push('# ' + (spec.title || '备考周期计划（每周计划）'));
    L.push('');
    L.push('> ' + (spec.goal || ''));
    L.push('> 周期：' + plan.startDate + ' 起 · 共 ' + plan.totalWeeks + ' 周 · 目标考试：' + plan.examDate + '（距今 ' + plan.daysToExam + ' 天）');
    L.push('> 生成时间：' + new Date().toISOString() + ' · 规格事实源：cycle-plan.json');
    L.push('');
    L.push('## 一、阶段总览');
    L.push('');
    L.push('| 阶段 | 周次 | 日期 | 主线目标 | 阶段验收线 |');
    L.push('|---|---|---|---|---|');
    for (const p of plan.phaseTable) {
        L.push('| ' + p.key + ' ' + p.name + ' | W' + p.weekStart + (p.weekEnd > p.weekStart ? '–W' + p.weekEnd : '') + ' | ' + p.startDate + ' ～ ' + p.endDate + ' | ' + p.goal + ' | ' + p.accept + ' |');
    }
    L.push('');
    L.push('## 二、每周固定节奏');
    L.push('');
    L.push('| 日 | 主题 | 内容 | 用插件哪个视图 |');
    L.push('|---|---|---|---|');
    for (const r of (spec.rhythm || [])) {
        L.push('| ' + (r.day || '') + ' | ' + (r.theme || '') + ' | ' + warmupContentText(r, spec.dailyBudget) + ' | ' + (r.view || '') + ' |');
    }
    L.push('');
    L.push('## 三、各阶段打法');
    L.push('');
    for (const p of plan.phaseTable) {
        L.push('### ' + p.key + ' ' + p.name + '（W' + p.weekStart + (p.weekEnd > p.weekStart ? '–W' + p.weekEnd : '') + '，' + p.startDate + ' ～ ' + p.endDate + '）');
        L.push('');
        L.push('- 目标：' + p.goal);
        L.push('- 验收线：' + p.accept);
        for (const n of p.notes)
            L.push('- ' + n);
        L.push('');
    }
    L.push('## 四、逐周日期表');
    L.push('');
    L.push('| 周次 | 起 | 止 | 阶段 |');
    L.push('|---|---|---|---|');
    for (const w of plan.weeksList) {
        L.push('| W' + w.week + ' | ' + w.startDate + ' | ' + w.endDate + ' | ' + (w.phaseKey + ' ' + w.phaseName).trim() + ' |');
    }
    L.push('');
    L.push('## 五、风险与调整规则');
    L.push('');
    for (const r of (spec.rules || []))
        L.push('- ' + r);
    L.push('');
    return L.join('\n');
}

export function readCycleSpec(dataDir) {
    const f = join(dataDir, 'cycle-plan.json');
    try {
        if (!existsSync(f))
            return null;
        const raw = JSON.parse(readFileSync(f, 'utf8'));
        return raw && typeof raw === 'object' ? raw : null;
    }
    catch {
        return null;
    }
}
/** 已存规格 + 默认规格合并（存量优先；数组为空时回落默认） */
export function mergeSpec(saved) {
    const base = JSON.parse(JSON.stringify(DEFAULT_SPEC));
    if (!saved || typeof saved !== 'object')
        return base;
    const out = { ...base, ...saved };
    if (!Array.isArray(out.phases) || !out.phases.length)
        out.phases = base.phases;
    if (!Array.isArray(out.rhythm) || !out.rhythm.length)
        out.rhythm = base.rhythm;
    else {
        // kg-PLAN-05：存量 cycle-plan.json 的 rhythm 早于 boost 字段 → 按 day 补齐默认 boost/boostLabel，
        // 并把「全模块保温…」文案的加深尾句与 boostLabel 对齐（保温文案保留存量表述）。
        out.rhythm = out.rhythm.map((item) => {
            const b = base.rhythm.find((x) => x.day === (item && item.day));
            if (!b) return item;
            const merged = { ...b, ...item };
            if (!merged.boost) merged.boost = b.boost;
            if (!merged.boostLabel) merged.boostLabel = b.boostLabel;
            if (typeof merged.content === 'string' && b.boost && merged.content.includes('全模块保温')) {
                const head = merged.content.split('；主攻加深')[0];
                merged.content = head + '；主攻加深：' + merged.boostLabel + ' · 题库抽题';
            }
            return merged;
        });
    }
    if (!Array.isArray(out.rules) || !out.rules.length)
        out.rules = base.rules;
    if (!Array.isArray(out.moduleOrder) || !out.moduleOrder.length)
        out.moduleOrder = base.moduleOrder;
    out.dailyBudget = normalizeDailyBudget(out.dailyBudget, DAILY_BUDGET_DEFAULT);
    return out;
}
function stamp() {
    return new Date().toISOString().replace(/[:.]/g, '-');
}
export function writeCycleSpec(dataDir, spec) {
    try {
        mkdirSync(dataDir, { recursive: true });
    }
    catch { /* 目录已存在 */ }
    const f = join(dataDir, 'cycle-plan.json');
    writeFileSync(f, JSON.stringify(spec, null, 2), 'utf8');
    return f;
}
export function writeCycleMarkdown(dataDir, md) {
    try {
        mkdirSync(dataDir, { recursive: true });
    }
    catch { /* 目录已存在 */ }
    const f = join(dataDir, 'cycle-plan.md');
    let backup = null;
    try {
        if (existsSync(f)) {
            backup = f + '.bak-' + stamp();
            copyFileSync(f, backup);
        }
    }
    catch { /* 备份失败不阻断写入 */ }
    writeFileSync(f, md, 'utf8');
    return { file: f, backup };
}

/** 周期计划域：GET 现状 / POST 重建（换年份一键重生成 + 重锚进度起点） */
export function makeCycleApi({ dataDir, getStore, getMaxDay }) {
    const specFile = join(dataDir, 'cycle-plan.json');
    const mdFile = join(dataDir, 'cycle-plan.md');
    // 本地补丁 kg-PLAN-02：还没落过 cycle-plan.json 时，周期起点锚到学习进度的 planStart
    // ——「今天就开始」时第一周就从今天算，而不是从模板默认起点（2026-12-14）算。
    const getSpec = (wsRaw) => {
        const saved = readCycleSpec(dataDir);
        const spec = mergeSpec(saved);
        if (saved && saved.startDate)
            return spec;
        try {
            const store = getStore ? getStore() : null;
            const p = store ? store.loadProgress(wsRaw || undefined) : null;
            const k = p && p.planStart ? String(p.planStart).slice(0, 10) : '';
            if (/^\d{4}-\d{2}-\d{2}$/.test(k) && parseDate(k))
                spec.startDate = k;
        }
        catch { /* 进度读不到 → 保留模板默认起点 */ }
        return spec;
    };
    const handle = (path, params, post, method, wsRaw) => {
        if (path === '/api/plan/cycle' && method === 'GET') {
            const spec = getSpec(wsRaw);
            const plan = buildCyclePlan(spec);
            let md = '';
            try {
                if (existsSync(mdFile))
                    md = readFileSync(mdFile, 'utf8');
            }
            catch { /* 读不到正文不算失败 */ }
            return { ok: true, spec, plan, files: { spec: specFile, md: mdFile }, mdExists: !!md, md: md.slice(0, 20000) };
        }
        if (path === '/api/plan/cycle/budget' && method === 'POST') {
            // Update only dailyBudget; never touch dates, phases, progress, or rebuild files.
            const rawB = (post || {}).dailyBudget;
            const nb = Number(rawB);
            if (!Number.isFinite(nb) || nb < DAILY_BUDGET_MIN || nb > DAILY_BUDGET_MAX) {
                return { ok: false, error: '日预算需为 ' + DAILY_BUDGET_MIN + '–' + DAILY_BUDGET_MAX + ' 之间的整数（题/天）' };
            }
            const cur = getSpec(wsRaw);
            const next = { ...cur, dailyBudget: Math.round(nb), updatedAt: new Date().toISOString() };
            try {
                writeCycleSpec(dataDir, next);
            }
            catch (e) {
                return { ok: false, error: '写入 cycle-plan.json 失败：' + (e && e.message ? e.message : String(e)) };
            }
            return { ok: true, dailyBudget: next.dailyBudget, spec: next };
        }
        if (path === '/api/plan/cycle/rebuild' && method === 'POST') {
            const body = post || {};
            const cur = getSpec(wsRaw);
            // 字段给了但格式非法 → 直接报错（不静默回落旧日期，避免打错字却重建了旧计划）
            if (body.startDate != null && body.startDate !== '' && !parseDate(body.startDate))
                return { ok: false, error: '起始日期格式无效（应为 YYYY-MM-DD）' };
            if (body.examDate != null && body.examDate !== '' && !parseDate(body.examDate))
                return { ok: false, error: '目标考试日格式无效（应为 YYYY-MM-DD）' };
            const startDate = body.startDate ? fmtDate(parseDate(body.startDate)) : cur.startDate;
            const examDate = body.examDate ? fmtDate(parseDate(body.examDate)) : cur.examDate;
            const sMs = parseDate(startDate);
            const eMs = parseDate(examDate);
            if (!sMs || !eMs)
                return { ok: false, error: '日期格式无效（应为 YYYY-MM-DD）' };
            if (eMs <= sMs)
                return { ok: false, error: '目标考试日必须晚于起始日' };
            const weeksReq = Number(body.weeks) > 0 ? Math.round(Number(body.weeks)) : (Number(cur.totalWeeks) || 1);
            const totalWeeks = Math.max(1, Math.min(520, weeksReq));
            const next = { ...cur, startDate, examDate, totalWeeks, updatedAt: new Date().toISOString() };
            const scaled = scalePhaseWeeks(next.phases, totalWeeks);
            next.phases = next.phases.map((p, i) => ({ ...p, weeks: scaled[i] || 1 }));
            next.totalWeeks = next.phases.reduce((s, p) => s + (Number(p.weeks) || 0), 0) || totalWeeks;
            const plan = buildCyclePlan(next);
            const md = renderCycleMarkdown(next, plan);
            let specPath = specFile;
            let mdPath = mdFile;
            let backup = null;
            try {
                specPath = writeCycleSpec(dataDir, next);
            }
            catch (e) {
                return { ok: false, error: '写入 cycle-plan.json 失败：' + (e && e.message ? e.message : String(e)) };
            }
            try {
                const w = writeCycleMarkdown(dataDir, md);
                mdPath = w.file;
                backup = w.backup;
            }
            catch { /* 正文写失败不阻断规格落盘 */ }
            let progressInfo = null;
            try {
                const store = getStore ? getStore() : null;
                if (store) {
                    const p = store.loadProgress(wsRaw || undefined);
                    p.planStart = startDate;
                    if (body.resetProgress) {
                        p.answered = 0;
                        p.correct = 0;
                        p.wrong = 0;
                        p.history = [];
                        p.byModule = {};
                        // 错题本（wrongBook）保留：重建周期不等于清空历史错题
                    }
                    const maxDay = (getMaxDay ? getMaxDay() : 30) || 30;
                    p.day = Math.max(1, Math.min(maxDay, diffDays(sMs, Date.now()) + 1));
                    store.saveProgress(wsRaw, p);
                    progressInfo = { planStart: p.planStart, day: p.day, reset: !!body.resetProgress, keptWrongBook: true };
                }
            }
            catch (e) {
                progressInfo = { error: (e && e.message) ? e.message : String(e) };
            }
            return { ok: true, spec: next, plan, files: { spec: specPath, md: mdPath, backup }, progress: progressInfo };
        }
        return undefined;
    };
    return { handle, getSpec, specFile, mdFile };
}
