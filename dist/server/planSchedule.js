/**
 * server/planSchedule.ts — 学习计划智能排程域（cycle-30 T-027 清偿，从 ROADMAP 待办）
 *
 * 目标（T-027）：按「剩余天数 + 各模块正确率 + 错题积压」自动排程——
 * 30 天四阶段静态日历的任务侧重按学习者画像加权重排，弱点加权复用 SRS 的 1/(rate+0.15) 模型。
 *
 * 数学模型（确定性纯函数，无随机、无时钟依赖——同输入两次输出深相等）：
 *   弱度 w(m) = 1/(rate(m)+0.15)          —— SRS 同源权重（越弱越密；rate ∈ [0,1]）
 *   错题积压 b(m) = 未掌握错题数 / 全部未掌握  —— 错题占比归一
 *   综合权重 W(m) = w(m) × (1 + b(m))      —— 弱度 × 积压放大（错题多的弱模块最优先）
 *   日配额 focus(m|d) = W(m) / ΣW          —— 按天 softmax 分配训练侧重
 * 排程语义：不改日历结构（阶段/天数是模板事实），只重排每日任务的「模块侧重标注 +
 * 建议题量分配」——静态计划与动态画像解耦，原计划文本不动（可解释、可回退）。
 *
 * 崩溃安全：输入形状不符一律返回 { error }（HTTP 200），绝不向路由层冒泡。
 */
import { weaknessWeight } from '../shared/kernel.js';
import { normalizeWeekdayBudget, legacyDailyToWeekday, weekdayWarmupBudgetsFromWeekday } from './planCycle.js';
const entries = (o) => Object.entries(o || {});
/**
 * 模块弱度：复用 kernel 弱点公式（cycle-50 收敛）——无数据模块给 rate=0 →
 * 最高弱度 1/0.15≈6.67（新模块优先接触；此先验是排程业务语义，显式保留在调用侧）。
 */
const weaknessOf = (rate) => weaknessWeight(rate == null ? 0 : rate);
/** 'YYYY-MM-DD' → UTC 毫秒（只用于「按真实星期取节奏」，非法返回 0） */
const optDayKey = (s) => {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s == null ? '' : s).trim());
    if (!m)
        return 0;
    const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isFinite(ms) ? ms : 0;
};
/** 星期名（0=周一 … 6=周日），与周期节奏 cycle-plan.json 的 day 字段同一套命名 */
const WEEKNAME = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
/**
 * 智能排程：输入 plan 结构（parsePlanStructure 输出：phases/days）+ 画像
 * （byModule: {模块: {answered, correct}}）+ wrongBook 未掌握集 → 每日侧重标注 + 题量分配。
 * @returns {schedule: [{day, title, phase, tasks, focus: [{module, weight, suggested}]}], profile}
 */
export function schedulePlan(plan, byModule, wrongBook, opts) {
    try {
        const days = (plan && Array.isArray(plan.days)) ? plan.days : [];
        if (!days.length)
            return { error: '计划为空（study-plan.md 未就绪）' };
        // ── 模块画像与综合权重 ──
        const mods = entries(byModule || {}).map(([m, v]) => {
            const answered = v.answered || 0;
            const rate = answered ? (v.correct || 0) / answered : null; // null=无数据（新模块）
            return { module: m, answered, rate, weakness: weaknessOf(rate) };
        });
        // 错题积压：未掌握错题按模块计数（错题本条目形如 {module, mastered}）
        const openWrong = {};
        let openTotal = 0;
        for (const w of (Array.isArray(wrongBook) ? wrongBook : [])) {
            if (!w || w.mastered)
                continue;
            const m = String(w.module || '未知');
            openWrong[m] = (openWrong[m] || 0) + 1;
            openTotal++;
        }
        // 综合权重 W = weakness × (1 + backlogShare)；无画像时（全新用户）六模块均匀
        const hasProfile = mods.some(m => m.answered > 0);
        const allModules = ['判断推理', '言语理解与表达', '数量关系', '资料分析', '常识判断', '政治理论'];
        // 75 分线各模块目标正确率：加量按「与目标线的缺口」分配（达标模块不再吸量）
        const TARGET_RATE = { '资料分析': 0.90, '判断推理': 0.85, '言语理解与表达': 0.78, '常识判断': 0.55, '数量关系': 0.45, '政治理论': 0.60 };
        const basisAll = allModules.map(m => {
            const rec = mods.find(x => x.module === m);
            const rate = rec ? rec.rate : null;
            const gap = rate == null ? 0.25 : Math.max(0, (TARGET_RATE[m] != null ? TARGET_RATE[m] : 0.7) - rate);
            const weakness = rec ? rec.weakness : weaknessWeight(0.5);
            return { module: m, W: weakness * (1 + (openTotal ? (openWrong[m] || 0) / openTotal : 0)), gap, rate, backlog: openWrong[m] || 0 };
        });
        const basis = basisAll;
        const sumW = basis.reduce((s, x) => s + x.W, 0) || 1;
        // 排序：W 降序（最弱+积压最多在前）
        basis.sort((a, b) => b.W - a.W || String(a.module).localeCompare(String(b.module)));
        // ── 每日侧重：按天轮转 basis（确定性；第 d 天主攻 basis[d % basis.length]），
        //    建议题量 = 保温保底（WARMUP_FLOOR，对齐行测 75 分线）+ 弱点加权加量，
        //    合计守恒到 50 题日预算（可被用户日任务覆盖）。
        //
        // cycle-34 T-34-01（修 SMOKE-SCHED-04 既有失败）：朴素 `Math.round(30*w)` 逐项舍入
        // **不保恒**——6 模块各自舍入后求和可能 29/31/32（实测 sum=31）。分配类算法必须有
        // 守恒断言，否则 UI 上「各模块建议题量之和」与「今日 30 题」自相矛盾。
        // 正解 = **最大余数法（Hamilton apportionment）**：先取整（floor），再把剩余名额
        // 按小数部分从大到小逐个 +1（并列时按 basis 既有稳定序，保证确定性）。
        // 守恒证明：Σfloor ≤ B 且 Σfloor ≥ B-n，剩余 R = B-Σfloor ∈ [0, n)，逐个 +1 后恰为 B。
        const WEEKDAY_B = (opts && Number.isFinite(Number(opts.weekdayBudget)) && Number(opts.weekdayBudget) > 0)
            ? normalizeWeekdayBudget(opts.weekdayBudget)
            : ((opts && Number.isFinite(Number(opts.dailyBudget)) && Number(opts.dailyBudget) > 0) ? legacyDailyToWeekday(opts.dailyBudget) : 70);
        const DAILY_BUDGET = WEEKDAY_B;
        // 保温保底（行测 75 分线的每日结构：每模块每天都碰；资料/判断权重最高，数量只保温）。
        // 错题积压每 5 题 +1 题加量；预算溢出时按 W 从低到高砍到 50（保温层优先存活）。
        const WARMUP_FLOOR = { '政治理论': 6, '常识判断': 6, '资料分析': 12, '判断推理': 11, '言语理解与表达': 10, '数量关系': 5 };
        // 本地补丁 kg-PLAN-03：当天主攻改由**真实星期**对应的周期节奏决定（与「📆 每周计划」同源），
        // 不再按「天序号轮转 basis」——否则保底卡说「常识判断（主攻）」、每周计划说「周六整卷」，
        // 用户看到的两张卡永远对不上。周六/周日 = 整卷日，不下发主攻（题量仍给保温 50）。
        const o = (opts && typeof opts === 'object') ? opts : {};
        const day1Ms = optDayKey(o.day1);
        const rhythm = Array.isArray(o.rhythm) ? o.rhythm : [];
        const canonOf = (m) => {
            const t = String(m || '').trim();
            return (typeof o.canonModule === 'function') ? o.canonModule(t) : t;
        };
        const weekdayB = weekdayWarmupBudgetsFromWeekday(WEEKDAY_B);
        const cycleOfDay = (i) => {
            if (!day1Ms || !rhythm.length)
                return null;
            const wi = (new Date(day1Ms + i * 86400000).getUTCDay() + 6) % 7;
            const name = WEEKNAME[wi];
            const hit = rhythm.find((r) => String((r && r.day) || '') === name);
            if (!hit)
                return null;
            const essayOnly = wi >= 5 || String(hit.go || '') === 'essay' || !!hit.essayOnly;
            const warmBudget = essayOnly ? 0 : weekdayB[wi];
            return {
                date: new Date(day1Ms + i * 86400000).toISOString().slice(0, 10),
                weekday: name,
                theme: essayOnly ? (hit.theme || '申论日（只做申论）') : (hit.theme || ''),
                module: essayOnly ? '' : canonOf(hit.module),
                modules: essayOnly ? [] : (Array.isArray(hit.modules) ? hit.modules : []).map(canonOf),
                go: essayOnly ? 'essay' : String(hit.go || ''),
                essayOnly,
                warmBudget,
            };
        };
        const basisByModule = new Map(basis.map((x) => [x.module, x]));
        const schedule = days.map((d, i) => {
            const cyc = cycleOfDay(i);
            const examDay = !!(cyc && cyc.go === 'exam');
            const essayDay = !!(cyc && (cyc.essayOnly || cyc.go === 'essay'));
            const dayWarmBudget = cyc ? Number(cyc.warmBudget) || 0 : DAILY_BUDGET;
            const budgetForDay = examDay || essayDay ? 0 : dayWarmBudget;
            const primary = essayDay || examDay ? null
                : ((cyc && cyc.module && basisByModule.get(cyc.module))
                ? basisByModule.get(cyc.module)
                : basis[i % basis.length]);
            // 分配 = 保温保底 + 弱点加量（积压每 5 题 +1），再守恒到 DAILY_BUDGET：
            //   溢出 → 按 W 升序砍（保温层存活优先，弱模块多出来的让给超预算的高 W 项）；
            //   不足 → 按 W 降序补（弱模块优先受益）。
            // 确定性：并列时按 basis 稳定序，同输入两次输出深相等。
            const floorOf = (x) => WARMUP_FLOOR[x.module] != null ? WARMUP_FLOOR[x.module] : 4;
            // ── 分配模型（对齐 75 分线）──
            // 保底满额（每模块每天都碰）：无画像=WARMUP_FLOOR 原值；有画像=满额起点，
            // 加量资金从「达标模块」（rate ≥ 目标线）匀出（每模块最多让 floor-4，下限 4 题不击穿），
            // 按「目标线缺口 gap」分给未达标模块；积压（未掌握错题/5）额外加量，超 50 按 W 升序砍。
            const floors = budgetForDay <= 0 ? basis.map(() => 0) : basis.map(x => floorOf(x) + Math.floor((x.backlog || 0) / 5));
            if (hasProfile && budgetForDay > 0) {
                const donorIdx = basis.map((x, idx) => ({ x, idx }))
                    .filter(({ x }) => x.rate != null && x.gap <= 0 && (floorOf(x) - 4) > 0)
                    .map(({ x, idx }) => ({ idx, give: floorOf(x) - 4 }));
                let fund = donorIdx.reduce((s, d) => { floors[d.idx] -= d.give; return s + d.give; }, 0);
                const maxGap = Math.max(...basis.map(x => x.gap || 0));
                if (fund > 0 && maxGap > 0) {
                    const takers = basis.map((x, idx) => ({ idx, share: (x.gap || 0) / maxGap })).filter(t => t.share > 0);
                    const shareSum = takers.reduce((s, t) => s + t.share, 0) || 1;
                    const exact = takers.map(t => ({ idx: t.idx, v: (fund * t.share) / shareSum }));
                    for (const b of exact)
                        floors[b.idx] += Math.floor(b.v);
                    let used = exact.reduce((s, b) => s + Math.floor(b.v), 0);
                    const rest = exact.map(b => ({ idx: b.idx, frac: b.v - Math.floor(b.v) })).sort((a, b) => b.frac - a.frac || a.idx - b.idx);
                    let ri = 0;
                    while (used < fund && ri < rest.length * 4) { floors[rest[ri % rest.length].idx]++; used++; ri++; }
                }
                else if (fund > 0) {
                    // 无缺口可投（全员达标）→ 资金还给捐赠者（按 give 比例）
                    const giveSum = donorIdx.reduce((s, d) => s + d.give, 0) || 1;
                    for (const d of donorIdx)
                        floors[d.idx] += Math.round(d.give * (fund / giveSum) * 0) + Math.floor(d.give * (fund / giveSum));
                }
            }
            // 守恒到当日预算（周末申论日 = 0）：溢出按 W 升序砍（>1 才砍），不足按 W 降序补
            let total = floors.reduce((s, v) => s + v, 0);
            if (budgetForDay <= 0) {
                for (let k = 0; k < floors.length; k++) floors[k] = 0;
            }
            else if (total > budgetForDay) {
                const cutOrder = basis.map((x, idx) => ({ idx, W: x.W })).sort((a, b) => a.W - b.W || b.idx - a.idx);
                let over = total - budgetForDay;
                for (const { idx } of cutOrder) {
                    while (over > 0 && floors[idx] > 1) { floors[idx]--; over--; }
                    if (over <= 0) break;
                }
            }
            else if (total < budgetForDay) {
                const addOrder = basis.map((x, idx) => ({ idx, W: x.W })).sort((a, b) => b.W - a.W || a.idx - b.idx);
                let under = budgetForDay - total;
                for (const { idx } of addOrder) {
                    while (under > 0) { floors[idx]++; under--; }
                    if (under <= 0) break;
                }
            }
            const focus = budgetForDay <= 0 ? [] : basis.map((x, xi) => ({
                module: x.module,
                weight: +(x.W / sumW).toFixed(4),
                suggested: Math.max(0, floors[xi]),
                primary: !!primary && x.module === primary.module,
            })).filter(x => x.suggested > 0);
            return {
                day: d.day, title: d.title, phase: d.phase, tasks: d.tasks || [],
                focus,
                primary: primary ? primary.module : '',
                primaryRate: primary && typeof primary.rate === 'number' ? Math.round(primary.rate * 100) + '%' : (primary ? '新模块' : ''),
                backlog: primary ? primary.backlog : 0,
                examDay,
                essayDay,
                warmBudget: budgetForDay,
                cycle: cyc,
            };
        });
        return {
            schedule,
            dailyBudget: DAILY_BUDGET, weekdayBudget: WEEKDAY_B,
            weekdayWarmBudgets: weekdayB,
            profile: {
                hasProfile,
                modules: basis.map(x => ({ module: x.module, rate: typeof x.rate === 'number' ? Math.round(x.rate * 100) + '%' : null, backlog: x.backlog, W: +x.W.toFixed(3) })),
                openWrong: openTotal,
                strategy: hasProfile ? '弱点×积压加权（SRS 同源 1/(rate+0.15)，错题占比放大）' : '均匀轮转（无作答画像，先广度后深度）',
            },
        };
    }
    catch (e) {
        return { error: `排程失败: ${e && e.message ? e.message : String(e)}` };
    }
}
