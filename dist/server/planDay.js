/**
 * server/planDay.js — 计划日（day）解析（本地补丁 2026-12-11）
 *
 * 背景：原实现把进度天数硬夹在 1..30，且无任何 UI 推进天数 → 计划页「今天」永远 D1。
 * 现在：day = planStart（D1 的日历日）之后经过的自然日数 + 1，上限 = 模板天数
 *      （模板扩到 60 天即可到 D60）。手动设定 day 时由调用方重锚 planStart，
 *      之后仍随日历自然前进。
 *
 * 纯函数模块：不读文件、不碰全局状态——模板天数由调用方传入（http.js 的 planDayCount）。
 */
export const PLAN_DAY_FALLBACK = 30;
export function parseDayKey(s) {
    const parts = String(s == null ? '' : s).slice(0, 10).split('-');
    if (parts.length !== 3)
        return 0;
    const y = Number(parts[0]);
    const mo = Number(parts[1]);
    const d = Number(parts[2]);
    if (!y || !mo || !d)
        return 0;
    return Date.UTC(y, mo - 1, d);
}
export function todayUtcMs() {
    const n = new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
}
export function formatDayKey(ms) {
    const d = new Date(ms);
    const p = (x) => String(x).padStart(2, '0');
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}
export function resolvePlanDay(p, maxDay) {
    const m = Math.max(1, Number(maxDay) || PLAN_DAY_FALLBACK);
    const stored = Math.max(1, Math.min(m, Math.round(Number(p && p.day) || 1)));
    const start = (p && p.planStart) ? parseDayKey(p.planStart) : 0;
    if (!start)
        return stored;
    const elapsed = Math.floor((todayUtcMs() - start) / 86400000);
    return Math.max(1, Math.min(m, elapsed + 1));
}
export function planStartFor(targetDay) {
    const d = Math.max(1, Math.round(Number(targetDay) || 1));
    return formatDayKey(todayUtcMs() - (d - 1) * 86400000);
}