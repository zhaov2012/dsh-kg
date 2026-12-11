/**
 * adapters/poolSources.ts — 摄入源注册表（可扩展性）
 *
 * ── 为什么单独成文件（可扩展性 + 可维护性）──
 *   研究 14 §4.1：「新增一个题库只需写一个 adapter，不改任何内核逻辑」。
 *   ���注册表把「源清单」从摄入主流程里**抽出来**：
 *   新增一个源 = 往注册表加一条 + 写一个 ingest 函数，**主流程零改动**。
 *
 *   若把源清单写死在 poolIngest.ts 的 if/else 里，每加一个源都要改主流程
 *   → 改一个地方 = 十个地方可能漏（可维护性反模式）。
 *
 * ── 源契约（SourceSpec）──
 *   每个源声明：
 *   · id/tier/label —— 身份与展示（面板据此渲染，不硬编码）
 *   · available(ctx) —— 是否可用（探针；不可用**降级**不报错）
 *   · ingest(ctx)    —— 执行摄入（返回计数）
 *
 * ── 边界纪律 ──
 *   源实现**只允许**认识上游格式（适配层职责）；
 *   存储层与内核层不认识任何具体上游。
 */
import { existsSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ingestNaokuSource, ingestXingceSource, ingestGwyZhentiSource } from './poolSourceImpls.js';
import { ingestXingceAppSource, ingestTuxingSource, ingestQiuzhaoSource, ingestCeaSource } from './poolSourceJson.js';
import { ingestMethodologySource, ingestKadianNodes, ingestDocAssetsSource } from './poolSourceKnowledge.js';
/** 源指纹计算（纯读；失败返回 '' = 不可判定，调用方按「需重建」保守处理） */
export function fingerprintOf(spec, ctx) {
    try {
        if (typeof spec.fingerprint === 'function')
            return String(spec.fingerprint(ctx) || '');
    }
    catch {
        return '';
    }
    // 默认：源根目录 mtime（目录项增删会刷新；子文件内容编辑不一定——见 SourceSpec.fingerprint 注释）
    try {
        return String(statSync(join(ctx.repoRoot, spec.id)).mtimeMs);
    }
    catch {
        return '';
    }
}
/** 全部源的指纹快照（增量重建判据；不可用源不计入） */
export function sourceFingerprints(ctx) {
    const out = {};
    for (const spec of SOURCE_REGISTRY) {
        try {
            if (!spec.available(ctx))
                continue;
            out[spec.id] = fingerprintOf(spec, ctx);
        }
        catch { /* 单个源探测失败不影响其它 */ }
    }
    return out;
}
/**
 * 源注册表（单一事实源）。
 *
 * 新增源的唯一步骤：
 *   ① 在 `poolSourceImpls.ts` 写 `ingestXxxSource(ctx)`
 *   ② 在此数组加一条 { id, tier, label, available, ingest }
 *   —— 摄入主流程、面板、统计、守卫**全部零改动**。
 */
export const SOURCE_REGISTRY = [
    {
        id: 'naoku',
        tier: 'required',
        label: '深度题库（GongkaoNaoku）',
        upstream: 'https://github.com/Hongyy177/GongkaoNaoku',
        /**
         * 可用判定（cycle-62）：投影库 `.naoku.db` **或**上游分片任一存在即算可用。
         *
         * 为什么不能只判投影库：投影库只由 `ensureNaokuDb` 合并分片产生，而合并在
         * **ingest 阶段**才触发——若 available 只看投影库，则「从未访问过深度题库端点」
         * 的用户/CI 会在探测阶段判定源不可用 → 压根走不到 ingest → 永远合不出来
         * （自锁）。CI 上更是恒现：无人先访问端点 → 池少 27,506 题五维 + kadian 边。
         */
        available: (ctx) => {
            if (existsSync(join(ctx.dataDir, '.naoku.db')))
                return true;
            // 上游分片（或已合并单文件）存在 → ingest 会自行合并（ensureNaokuDb）
            try {
                const srcDir = join(ctx.repoRoot, 'GongkaoNaoku');
                if (!existsSync(srcDir))
                    return false;
                const names = readdirSync(srcDir);
                return names.some(n => /^kaogong\.db\.part-\d+$/.test(n)) || names.includes('kaogong.db');
            }
            catch {
                return false;
            }
        },
        ingest: (ctx) => ingestNaokuSource(ctx),
    },
    {
        id: 'xingcezhenti',
        tier: 'required',
        label: '行测真题库（xingcezhenti）',
        upstream: 'https://github.com/HuangJunJie/xingcezhenti',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'xingcezhenti')),
        ingest: (ctx) => ingestXingceSource(ctx),
    },
    // ── cycle-35 新增源（研究 16 摄入矩阵 P1-P5）——全部独立 id 命名空间 ──
    {
        id: 'xingce-app',
        tier: 'recommended',
        label: '离线行测刷题 App 题库（xingce-app）',
        upstream: 'xiaogaostu（数据根 xingce-app/web/public/data）',
        qidNamespace: 'xingce-app',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'xingce-app', 'web', 'public', 'data', 'manifest.json')),
        ingest: (ctx) => ingestXingceAppSource(ctx),
    },
    {
        id: 'gk-tuxing',
        tier: 'required',
        label: '图形推理专项（gk-tuxing）',
        upstream: 'gk-tuxing（数据根 assets/data.js）',
        qidNamespace: 'gk-tuxing',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'gk-tuxing', 'assets', 'data.js')),
        ingest: (ctx) => ingestTuxingSource(ctx),
    },
    {
        id: 'qiuzhao-epi-bank',
        tier: 'optional',
        label: '秋招 EPI 题库（qiuzhao-epi-bank）',
        upstream: 'qiuzhao-epi-bank（数据根 data/*.json）',
        qidNamespace: 'qiuzhao',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'qiuzhao-epi-bank', 'data', 'generated.json')),
        ingest: (ctx) => ingestQiuzhaoSource(ctx),
    },
    {
        id: 'civil-exam-agent',
        tier: 'optional',
        label: '公考督导题库（civil-exam-agent）',
        upstream: 'civil-exam-agent（数据根 data/official_85_questions.json）',
        qidNamespace: 'cea',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'civil-exam-agent', 'data', 'official_85_questions.json')),
        ingest: (ctx) => ingestCeaSource(ctx),
    },
    // ── cycle-39：真题卷 md 全量入池（研究 20 §1 端到端缺口——最后一个「直读目录」源收敛）──
    {
        id: 'gwy-zhenti',
        tier: 'recommended',
        label: '真题卷库（gwy-zhenti · 1683 卷 md）',
        upstream: 'gwy-zhenti（粉笔题库整理版）',
        qidNamespace: 'gwy-zhenti',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'gwy-zhenti')),
        ingest: (ctx) => ingestGwyZhentiSource(ctx),
    },
    // ── cycle-35 知识层（回答「方法论/skill 要不要入库」：要——knowledge 表 + USES_METHOD 边）──
    {
        id: 'huasheng13',
        tier: 'required',
        label: '花生十三体系方法论（25 篇 · knowledge 节点）',
        upstream: 'WangJunqing-coder/huasheng13-skill',
        available: (ctx) => existsSync(join(ctx.repoRoot, 'huasheng13')),
        ingest: (ctx) => ingestMethodologySource(ctx),
    },
    {
        id: 'kadian',
        tier: 'recommended',
        label: '考点知识节点（kadian 去重 → 考点↔方法论连接）',
        available: () => true, // 依赖库内已有 BELONGS_TO 边，探针恒真；实现内自查
        ingest: (ctx) => ingestKadianNodes(ctx),
    },
    {
        id: 'doc-assets',
        tier: 'optional',
        label: '纯文档仓资产账本（sakib/developer2gwy/Exam_Database/NovaForge/yunduanqiqu）',
        available: () => true,
        ingest: (ctx) => ingestDocAssetsSource(ctx),
    },
];
/** 按 id 取源规格 */
export function findSource(id) {
    return SOURCE_REGISTRY.find(s => s.id === id) || null;
}
export async function ingestAll(ctx, only, opts = {}) {
    const out = {};
    const wanted = only && only.length ? new Set(only) : null;
    const list = SOURCE_REGISTRY.filter(spec => !wanted || wanted.has(spec.id));
    const total = list.length;
    let index = 0;
    for (const spec of list) {
        index++;
        const report = (state, extra = {}) => {
            try {
                opts.onProgress && opts.onProgress({ phase: 'ingest', source: spec.id, index, total, state, ...extra });
            }
            catch { /* 进度回调失败不影响摄入 */ }
        };
        // 增量跳过：指纹未变的源不重跑（真增量——旧实现名为增量、实为全量重灌）
        if (opts.skip && opts.skip.has(spec.id)) {
            out[spec.id] = { source: spec.id, questions: 0, relations: 0, skipped: true, reason: '指纹未变（增量跳过）' };
            report('skip');
            continue;
        }
        try {
            if (!spec.available(ctx)) {
                out[spec.id] = { source: spec.id, questions: 0, relations: 0, skipped: true, reason: '源不可用（数据缺失）' };
                try {
                    opts.failures && opts.failures.push({ source: spec.id, kind: 'unavailable', reason: '数据缺失（未安装）' });
                }
                catch { /* ignore */ }
                report('skip');
                continue;
            }
            report('start');
            // ⚠️ 必须 await：源实现可能是同步也可能是异步（naoku 需 await import('node:sqlite')）。
            //   若漏 await，展开 Promise 对象只会得到 `{source:'naoku'}` —— 计数全丢、**静默少摄入**。
            //   （cycle-34 实测踩坑：症状是「摄入完成但题数为 0」。）
            const r = await spec.ingest(ctx);
            out[spec.id] = { source: spec.id, ...r };
            // 源自己报告跳过（如 huasheng13 未安装）也不算异常
            if (r && r.skipped && r.lastError) {
                try {
                    opts.failures && opts.failures.push({ source: spec.id, kind: 'unavailable', reason: String(r.lastError).slice(0, 200) });
                }
                catch { /* ignore */ }
            }
            report('done', { questions: Number((r && r.questions) || 0) });
        }
        catch (e) {
            const reason = '摄入异常: ' + (e && e.message ? e.message : String(e));
            out[spec.id] = { source: spec.id, questions: 0, relations: 0, skipped: true, reason };
            try {
                opts.failures && opts.failures.push({ source: spec.id, kind: 'exception', reason: reason.slice(0, 200) });
            }
            catch { /* ignore */ }
            report('error');
        }
    }
    return out;
}
/** 注册表快照（白盒透出：面板显示「已注册哪些源、各自状态」） */
export function registrySnapshot(ctx) {
    return SOURCE_REGISTRY.map(s => ({
        id: s.id, tier: s.tier, label: s.label, upstream: s.upstream || null,
        available: (() => { try {
            return !!s.available({ repoRoot: ctx.repoRoot, dataDir: ctx.dataDir });
        }
        catch {
            return false;
        } })(),
    }));
}
