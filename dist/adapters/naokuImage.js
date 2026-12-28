/**
 * adapters/naokuImage.js — 深度题库配图解析（v1.7.1）
 *
 * 问题：DB 的 img_refs 记录 `.webp`（如 /90-图片/题目图/18e4831202a066e.webp），
 * 但磁盘真实文件是 `.png`（xingcezhenti/90-图片/ 下 39051 个 png，0 个 webp）。
 * 另：`kgimg://` 占位图并不只来自 xingcezhenti——深度题库（naoku）内联图实际落在
 * `GongkaoNaoku/90-图片/...`（webp），图形推理图落在 `gk-tuxing/assets/q/...`。
 * 只在 xingcezhenti 下找会全部 404 → 前端静默隐藏 → 漫画题看不到图。
 *
 * 解法：按「去扩展名的 basename」在候选扩展名中探测真实文件；
 * 依次在候选仓库根（xingcezhenti / GongkaoNaoku / gk-tuxing）下解析；
 * 找到后返回可供 /api/kg-img、/api/naoku-img 服务的路径（均受仓库根约束）。
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename, extname, resolve, sep } from 'node:path';
const IMG_ROOT_NAME = 'xingcezhenti';
export const IMG_SUBDIR = '90-图片';
/** 候选图片仓库根（按优先级）；返回值带根前缀时 safeImagePath 也按同一清单校验 */
export const IMG_REPO_ROOTS = ['xingcezhenti', 'GongkaoNaoku', 'gk-tuxing'];
const TRY_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];
// 目录扫描缓存（同一目录只列一次；39051 文件全扫太慢）
const dirCache = new Map();
function listDir(dir) {
    if (dirCache.has(dir))
        return dirCache.get(dir);
    let names = [];
    try {
        names = readdirSync(dir);
    }
    catch {
        names = [];
    }
    dirCache.set(dir, names);
    return names;
}
/** 归一化 imgRef：去前导斜杠/反斜杠、统一分隔符；含越级段或盘符时返回空串（拒绝） */
function normalizeRef(imgRef) {
    const raw = String(imgRef || '').trim();
    if (!raw)
        return '';
    const rel = raw.replace(/^[\\/]+/, '').replace(/\\/g, '/');
    if (!rel || /^[a-zA-Z]:/.test(rel) || rel.split('/').includes('..'))
        return '';
    return rel;
}
/** 在单个仓库根目录下探测：原样命中 → 换扩展名 → 同目录前缀匹配（防 hash 截断） */
function findInRoot(root, rel) {
    const direct = join(root, rel);
    try {
        if (existsSync(direct) && statSync(direct).isFile())
            return rel;
    }
    catch { /* 忽略，继续探测 */ }
    const dir = dirname(rel);
    const stem = basename(rel, extname(rel));
    const names = listDir(join(root, dir));
    for (const ext of TRY_EXTS) {
        const candidate = stem + ext;
        if (names.includes(candidate))
            return (dir === '.' ? candidate : dir + '/' + candidate);
    }
    const hit = names.find((n) => n.startsWith(stem));
    if (hit)
        return (dir === '.' ? hit : dir + '/' + hit);
    return null;
}
/**
 * 把 img_refs（形如 `/90-图片/题目图/xxx.webp`）解析成真实可服务的相对路径。
 * 返回路径以仓库根名开头（如 `GongkaoNaoku/90-图片/题目图/xxx.webp`）或相对 xingcezhenti；
 * 供 safeImagePath / resolveKgImage 二次校验后读取。找不到返回 null。
 */
export function resolveNaokuImage(repoRoot, imgRef) {
    const rel = normalizeRef(imgRef);
    if (!rel || !repoRoot)
        return null;
    for (const rootName of IMG_REPO_ROOTS) {
        const hit = findInRoot(join(repoRoot, rootName), rel);
        if (hit)
            return rootName === IMG_ROOT_NAME ? hit : rootName + '/' + hit;
    }
    return null;
}
/** 多仓安全解析：按候选仓库根依次探测，命中后返回已校验的绝对路径（否则 null） */
export function resolveKgImage(repoRoot, imgRef) {
    const rel = resolveNaokuImage(repoRoot, imgRef);
    if (!rel)
        return null;
    return safeImagePath(repoRoot, rel);
}
/** 供 API 层安全读取：解析后必须仍在候选图片仓库根内 + 扩展名白名单 + 真实文件 */
export function safeImagePath(repoRoot, relPath) {
    const raw = String(relPath || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (!raw || raw.split('/').includes('..') || /^[a-zA-Z]:/.test(raw))
        return null;
    // 带仓库根前缀（GongkaoNaoku/...）→ 以该根为边界；裸相对路径（历史调用）→ 默认 xingcezhenti
    let rootName = IMG_ROOT_NAME;
    let sub = raw;
    const first = raw.split('/')[0];
    if (IMG_REPO_ROOTS.includes(first)) {
        rootName = first;
        sub = raw.slice(first.length).replace(/^\/+/, '');
    }
    if (!sub)
        return null;
    const root = resolve(repoRoot, rootName);
    const target = resolve(root, sub);
    const prefix = root + sep;
    if (!(target === root || target.startsWith(prefix)))
        return null;
    const ext = extname(target).toLowerCase();
    if (!TRY_EXTS.includes(ext))
        return null;
    try {
        if (!existsSync(target) || !statSync(target).isFile())
            return null;
    }
    catch {
        return null;
    }
    return target;
}
/** 把题目 img_refs 转成 markdown 图片（供 RichText 渲染 → 走 /api/naoku-img） */
export function imageMarkdown(repoRoot, imgRefs, mountPath = '/dsh-kg') {
    const list = String(imgRefs || '').split(/[,;\s]+/).filter(Boolean);
    const out = [];
    for (const ref of list) {
        const rel = resolveNaokuImage(repoRoot, ref);
        if (!rel)
            continue;
        out.push('![' + basename(rel) + '](' + mountPath + '/api/naoku-img?p=' + encodeURIComponent(rel) + ')');
    }
    return out.join('\n');
}
