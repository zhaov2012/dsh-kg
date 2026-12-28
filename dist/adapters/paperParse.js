/**
 * adapters/paperParse.js — 试卷解析核心（从 paperData 拆出，降复杂度）
 *
 * 单一职责：把 markdown 试卷文本解析成 {meta, materials, questions}。
 * 行测/申论两套形态在此收敛，paperData 只负责索引与 API 编排。
 */
import {} from 'node:path';
/** YAML frontmatter（本仓库是简单 key: "value" 形态） */
export function parseFrontmatter(content) {
    const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m)
        return {};
    const meta = {};
    for (const line of m[1].split(/\r?\n/)) {
        const kv = line.match(/^([^:]+):\s*"?(.*?)"?\s*$/);
        if (kv)
            meta[kv[1].trim()] = kv[2];
    }
    return meta;
}
/** overview 注释块里的「N 题 · 图片 M 处」 */
export function parseOverview(content) {
    const m = content.match(/<!--\s*gwy:overview:start\s*-->([\s\S]*?)<!--\s*gwy:overview:end\s*-->/);
    if (!m)
        return { questionCount: 0, imageCount: 0 };
    const q = m[1].match(/(\d+)\s*题/);
    const img = m[1].match(/图片\s*(\d+)\s*处/);
    return { questionCount: q ? +q[1] : 0, imageCount: img ? +img[1] : 0 };
}
/**
 * 行测组材料块：`## 材料 N`（排除申论 `## 给定材料` 区段）。
 * 部分材料标题带「（第41—45题共用）」后缀——这是源数据里唯一显式的题号范围，优先采用。
 */
export function parseGroupMaterialBlocks(content) {
    const src = String(content || '');
    const shenlunStart = src.search(/^##[ \t　]*给定材料[ \t　]*$/m);
    let shenlunEnd = -1;
    if (shenlunStart >= 0) {
        const after = src.slice(shenlunStart + 1);
        const m = after.match(/\n##[ \t　]+(?!给定材料)([^\n]*)/);
        shenlunEnd = m ? shenlunStart + 1 + m.index : src.length;
    }
    const out = [];
    const re = /^#{2,3}[ \t　]*材料[ \t　]*(\d+)[ \t　]*([^\n]*)$/gm;
    let m;
    while ((m = re.exec(src)) !== null) {
        if (shenlunStart >= 0 && m.index >= shenlunStart && m.index < shenlunEnd)
            continue;
        const after = m.index + m[0].length;
        const rest = src.slice(after);
        const h2 = rest.search(/\n#{2,3}[ \t　]+/);
        const q = rest.search(/\n#{2,3}[ \t　]*第[ \t　]*\d+[ \t　]*题/);
        let end = src.length;
        if (h2 >= 0)
            end = Math.min(end, after + h2);
        if (q >= 0)
            end = Math.min(end, after + q);
        const text = src.slice(after, end).trim();
        let explicit = null;
        const suf = String(m[2] || '');
        const rm = suf.match(/第\s*([\d\s、,，—–\-~～]+)\s*题/);
        if (rm) {
            const nums = new Set();
            for (const part of rm[1].split(/[、,，]/)) {
                const range = part.split(/[—–\-~～]/).map(x => parseInt(x.trim(), 10)).filter(n => n > 0);
                if (range.length === 2) {
                    for (let n = range[0]; n <= range[1] && n - range[0] < 200; n++)
                        nums.add(n);
                }
                else if (range.length === 1) {
                    nums.add(range[0]);
                }
            }
            if (nums.size)
                explicit = [...nums].sort((a, b) => a - b);
        }
        if (text)
            out.push({ no: +m[1], at: m.index, after, end, text, explicit });
    }
    return out;
}
/** 兼容旧导出：返回 Map<材料号, 正文>（仅存正文非空的组材料块） */
export function parseGroupMaterials(content) {
    const out = new Map();
    for (const b of parseGroupMaterialBlocks(content))
        out.set(b.no, b.text);
    return out;
}
/** 申论给定材料：`## 给定材料` → `### 材料 N`（标题可带后缀） */
export function parseMaterials(content) {
    const out = [];
    const src = String(content || '');
    const start = src.search(/^##\s*给定材料\s*$/m);
    if (start < 0)
        return out;
    const after = src.slice(start);
    const bodyStart = after.indexOf('\n') + 1;
    const nextH2 = after.slice(bodyStart).search(/^##\s+/m);
    const body = nextH2 >= 0 ? after.slice(bodyStart, bodyStart + nextH2) : after;
    const re = /^###[ \t　]*材料[ \t　]*(\d+)[^\n]*$/gm;
    const marks = [];
    let m;
    while ((m = re.exec(body)) !== null)
        marks.push({ no: +m[1], after: m.index + m[0].length, at: m.index });
    for (let i = 0; i < marks.length; i++) {
        const end = i + 1 < marks.length ? marks[i + 1].at : body.length;
        const text = body.slice(marks[i].after, end).trim().slice(0, 20000);
        if (text)
            out.push({ no: marks[i].no, text });
    }
    return out;
}
/** 把源 md 里的 HTML <img src="..."> 归一为 markdown 图片（UI RichText 只解析 ![]()） */
function htmlImgsToMd(s) {
    return String(s || '').replace(/<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi, (_f, src) => `![](${src})`);
}
const MAT_STOP = new Set(['根据', '材料', '上述', '这段', '文字', '下列', '以下', '说法', '正确', '不正确', '的是', '一项', '可以', '可能', '认为', '作者', '指出', '介绍', '主要', '如果', '那么', '因此', '所以', '但是', '由于', '通过', '对于', '其中', '这个', '这些', '它们', '一个', '没有', '什么', '如何', '为何', '为什么']);
function ngramsOf(s) {
    const clean = String(s || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
    const set = new Set();
    for (let i = 0; i < clean.length; i++) {
        for (let L = 3; L <= 4; L++) {
            const sub = clean.slice(i, i + L);
            if (sub.length < L)
                continue;
            if (L === 3 && /^[A-Za-z0-9]+$/.test(sub))
                continue;
            let hasStop = false;
            for (const w of MAT_STOP) {
                if (sub.includes(w)) {
                    hasStop = true;
                    break;
                }
            }
            if (!hasStop)
                set.add(sub);
        }
    }
    return set;
}
const REF_RE = /(上述|这段|这几段|该|此|本篇|以上|材料中|根据材料|根据这段|根据以上|根据上述|文中|文内|该文|本文|文章|这篇|上文|上述资料|根据资料|以上资料|上述公文|以上公文|结合该|该案例|根据文章|阅读文章)|材料\s*\d+|资料[一二三四五六七八九十]/;
function buildMatGrams(text) {
    const clean = String(text || '').replace(/!\[[^\]]*\]\([^)]+\)/g, ' ').replace(/<img[^>]*>/g, ' ');
    return ngramsOf(clean);
}
function plainLen(text) {
    return String(text || '').replace(/!\[[^\]]*\]\([^)]+\)/g, '').replace(/<img[^>]*>/g, '').replace(/\s/g, '').length;
}
/**
 * 组材料归属：源 md 未显式写分组题号范围（除 11 处后缀），故按「材料后连续引用材料的题目」归属。
 * 判据：题干+选项与材料的 3-4 字 n-gram 重叠 + 指代词（上述/这段/本文/根据资料…）。
 * 常规资料分析组 5 题；第 6 题起要求显式指代且重叠≥2（防吞后续常识/判断题）。
 * 全库 1706 份源 md 验证：组大小集中在 5（2031 组）与 2–4（379 组），最大 6，0 越界。
 */
function assignGroupMaterials(questions, blocks) {
    for (const q of questions) {
        q.groupMaterial = '';
        q.groupMaterialNo = 0;
    }
    for (let bi = 0; bi < blocks.length; bi++) {
        const b = blocks[bi];
        const nextB = blocks[bi + 1];
        if (b.explicit) {
            let assigned = 0;
            for (const q of questions) {
                if (b.explicit.includes(q.no)) {
                    q.groupMaterial = b.text;
                    q.groupMaterialNo = b.no;
                    assigned++;
                }
            }
            if (assigned)
                continue;
        }
        const cands = questions.filter(q => q.at >= b.end && (!nextB || q.at < nextB.at));
        if (!cands.length)
            continue;
        const matGrams = buildMatGrams(b.text);
        const isPureImg = plainLen(b.text) < 25;
        const matched = [];
        for (let i = 0; i < Math.min(cands.length, 12); i++) {
            const q = cands[i];
            const stem = String(q.stem || '');
            const optsText = Object.values(q.options || {}).join(' ');
            const qGrams = ngramsOf(stem + ' ' + optsText);
            let shared = 0;
            for (const g of qGrams)
                if (matGrams.has(g))
                    shared++;
            const ref = REF_RE.test(stem);
            let ok;
            if (matched.length === 0) {
                ok = (matGrams.size < 8 && (ref || i === 0)) || (isPureImg && (ref || i === 0)) || shared >= 3 || (ref && shared >= 1);
            }
            else if (matched.length < 5) {
                ok = shared >= 2 || (ref && shared >= 1) || (isPureImg && shared >= 1);
            }
            else {
                ok = ref && shared >= 2;
            }
            if (!ok)
                break;
            matched.push(q);
        }
        for (const q of matched) {
            q.groupMaterial = b.text;
            q.groupMaterialNo = b.no;
        }
    }
}
/** 行测单题解析：支持 `A. xxx` 与 `- **A**. xxx`、多行选项、`##/### 第 N 题` 题头、`答案/参考答案` 三种形态 */
function parseXingceBody(body) {
    let beforeDetails = String(body || '').split(/<details>/)[0] || '';
    const cutAt = beforeDetails.search(/\n##[ \t　]+/);
    if (cutAt >= 0)
        beforeDetails = beforeDetails.slice(0, cutAt);
    const stemLines = [];
    const optLines = [];
    let curOpt = null;
    for (const raw of beforeDetails.split('\n')) {
        const ln = raw.replace(/^\s*[-*+]\s+/, '').trim();
        if (!ln || /^<sub>[\s\S]*<\/sub>$/.test(ln))
            continue;
        const om = ln.match(/^(?:\*\*)?([A-H])(?:[.、．]|\*\*[.、．])(?:\*\*)?\s*(.*)$/);
        if (om) {
            curOpt = { key: om[1], text: om[2] || '' };
            optLines.push(curOpt);
        }
        else if (curOpt) {
            curOpt.text += '\n' + ln;
        }
        else {
            stemLines.push(ln);
        }
    }
    const options = {};
    for (const o of optLines)
        options[o.key] = htmlImgsToMd(o.text).trim();
    const det = String(body || '').match(/<details>[\s\S]*?<\/details>/);
    let correctAnswer = '', analysis = '';
    if (det) {
        const inner = det[0].replace(/<[^>]+>/g, '\n').replace(/\r/g, '');
        let m = inner.match(/\*\*答案\*\*[：:]\s*([A-H]{1,4})/);
        if (!m)
            m = inner.match(/\*\*参考答案[^*]*\*\*\s*\n+\s*>?\s*([A-H]{1,4})\s*(?:\n|$)/);
        if (!m)
            m = inner.match(/(?:^|\n)\s*>?\s*([A-H]{1,4})\s*(?=\n)/);
        if (m)
            correctAnswer = m[1];
        const am = inner.match(/\*\*(?:官方)?解析\*\*\s*\n+([\s\S]*?)(?=\n\s*\*\*[^*]+\*\*|<\/details>|$)/);
        if (am)
            analysis = htmlImgsToMd(am[1].replace(/^>\s?/gm, '').trim()).slice(0, 4000);
    }
    const stem = htmlImgsToMd(stemLines.join('\n').trim());
    // 判断题（题干含括号填空、答案 A/B、源文件未列选项）：补标准「正确/错误」选项
    if (!Object.keys(options).length && correctAnswer && /^[A-D]{1,2}$/.test(correctAnswer) && /[（(][\s　]*[）)]/.test(stem)) {
        options.A = '正确';
        options.B = '错误';
    }
    return { stem, options, correctAnswer: correctAnswer || null, analysis };
}
function parseEssayBody(beforeDetails, body) {
    const clean = String(beforeDetails || '').replace(/^\s*<sub>[\s\S]*<\/sub>\s*$/gm, '').trim();
    const sm = clean.match(/\*\*([\s\S]+?)\*\*/);
    const stem = htmlImgsToMd((sm ? sm[1] : clean.split('\n').filter(Boolean).slice(0, 2).join('\n')).trim().slice(0, 1000));
    let reference = '', analysis = '';
    const dm = String(body || '').match(/<details>[\s\S]*?<\/details>/);
    if (dm) {
        const inner = dm[0];
        const rm = inner.match(/\*\*(?:参考答案|答案)[^*]*\*\*\s*\n([\s\S]*?)(?=\n\s*\*\*[^*]+\*\*|<\/details>|$)/);
        if (rm)
            reference = htmlImgsToMd(rm[1].replace(/^#+\s*/gm, '').trim()).slice(0, 8000);
        const am = inner.match(/\*\*(?:解析|答题思路)[^*]*\*\*\s*\n([\s\S]*?)(?=\n\s*\*\*[^*]+\*\*|<\/details>|$)/);
        if (am)
            analysis = htmlImgsToMd(am[1].trim()).slice(0, 8000);
        if (!reference)
            reference = inner.replace(/<[^>]+>/g, '').replace(/\*\*[^*]*\*\*/g, '').trim().slice(0, 8000);
    }
    return { stem, options: {}, correctAnswer: null, reference, analysis };
}
/**
 * 单题解析（保留导出签名）。
 * 附加 module：行测由模块分段表或题干所属位置给出，这里先用 type 归并到大模块（与 SEG_ALIAS 同口径）。
 */
function moduleOfType(type, subject) {
    if (subject !== '行测')
        return subject || '';
    return normalizeSegmentName(String(type || '')) || ''
}
export function parseQuestion(no, body, subject, groupMaterial, at = 0) {
    const isXingce = subject === '行测';
    const parsed = isXingce ? parseXingceBody(body) : parseEssayBody(String(body || '').split(/<details>/)[0], body);
    const tm = String(body || '').match(/<sub>([^<]*)<\/sub>/);
    let qType = '';
    if (tm) {
        const parts = tm[1].split(/[·・]/).map(s => s.trim()).filter(s => s && !/^qid\s/i.test(s));
        qType = parts[parts.length - 1] || '';
    }
    if (!qType)
        qType = isXingce ? guessXingceType(parsed.stem) : '';
    const scoreMatch = parsed.stem.match(/[（(]\s*(\d+(?:\.\d+)?)\s*分\s*[）)]/);
    const relMatch = String(body || '').match(/关联材料[：:]\s*([^\n]+)/);
    const reqMatch = String(body || '').match(/作答要求[：:]\s*([^\n]+)/);
    return {
        no,
        stem: parsed.stem,
        type: qType,
        options: parsed.options,
        correctAnswer: parsed.correctAnswer,
        score: scoreMatch ? +scoreMatch[1] : null,
        relatedMaterials: relMatch ? relMatch[1].trim() : '',
        requirement: reqMatch ? reqMatch[1].trim() : '',
        reference: parsed.reference || '',
        analysis: parsed.analysis || '',
        groupMaterial: String(groupMaterial || ''),
        groupMaterialNo: 0,
        module: moduleOfType(qType, subject),
        moduleSegment: '',
        at,
    };
}
/**
 * 整卷解析：materials（申论形态）+ questions（含行测题组材料注入）+ segments（overview 模块分段）。
 * 题头兼容 `### 第 1 题` 与 `## 第 1 题　<sub>…</sub>`（上海2017/北京2025/江苏2024C 共 3 套，
 * 旧解析只认独占一行的 `### 第 N 题`，导致这 3 套解析出 0 题）。
 */
export function parsePaperText(content, meta) {
    const src = String(content || '').replace(/\r\n/g, '\n');
    const subject = (meta && meta.科目) || (src.includes('行测') ? '行测' : src.includes('申论') ? '申论' : '') || '';
    const isXingce = subject === '行测';
    const materials = parseMaterials(src);
    const qStart = src.search(/^##\s*题目\s*$/m);
    const qText = qStart >= 0 ? src.slice(qStart) : src;
    const qBase = qStart >= 0 ? qStart : 0;
    const reQ = /^#{2,3}[ \t　]*第[ \t　]*(\d+)[ \t　]*题[^\n]*$/gm;
    const marks = [];
    let m;
    while ((m = reQ.exec(qText)) !== null)
        marks.push({ no: +m[1], at: qBase + m.index, after: qBase + m.index + m[0].length });
    const questions = [];
    for (let i = 0; i < marks.length; i++) {
        const end = i + 1 < marks.length ? marks[i + 1].at : src.length;
        const body = src.slice(marks[i].after, end);
        questions.push(parseQuestion(marks[i].no, body, subject, null, marks[i].at));
    }
    if (isXingce && questions.length)
        assignGroupMaterials(questions, parseGroupMaterialBlocks(src));
    const segments = parseOverviewModules(src);
    for (const q of questions) {
        const seg = segmentOfNo(segments, q.no);
        if (seg) {
            q.moduleSegment = seg;
            q.module = seg;
        }
        delete q.at;
    }
    return { materials, questions, segments };
}

export function guessXingceType(stem) {
    const t = String(stem || '');
    if (/图形|折纸|截面|立体|平面拼合|九宫格|规律.*图形/.test(t))
        return '图形推理';
    if (/类比|对于.*相当于|相当于/.test(t))
        return '类比推理';
    if (/定义.*属于|不属于.*定义|根据上述定义/.test(t))
        return '定义判断';
    if (/削弱|加强|假设|前提|结论|能够推出|不能推出|由此可以推出/.test(t))
        return '逻辑判断';
    if (/填入.*划横线|依次填入|最恰当的一项|语序|排列组合.*句/.test(t))
        return '逻辑填空';
    if (/主要说明|主旨|概括最准确|意在说明|中心|标题|复述|观点/.test(t))
        return '片段阅读';
    if (/语句排序|衔接最恰当|下文.*最可能/.test(t))
        return '语句表达';
    if (/资料|同比|环比|增长率|比重|百分点|年均/.test(t))
        return '资料分析';
    if (/多少|几倍|平均|速度|概率|排列|组合|工程|行程|利润|浓度|年龄/.test(t))
        return '数学运算';
    if (/常识|下列.*正确的是|错误的是|属于.*的是/.test(t))
        return '常识判断';
    return '综合';
}
/**
 * kg-UI-20：解析 overview 里的「题型模块 | 题量 | 题号」分段表。
 *
 * 背景（用户 2026-12-13「答题卡里各个类型的题目请放在一起,并且标明哪些题目属于哪个模块」）：
 * 题库的 question.module 对真题卷恒为「行测/申论」（无模块粒度），question.category 是
 * 细分题型且逐题标注错乱（同一套行测卷里「政治理论」的题被标成逻辑判断/数学运算/综合）。
 * 唯一权威的卷内模块分段 = 源卷 overview 注释块里的这张表。
 *
 * 返回 [{ name, count, from, to }]（name 已归一化到六大模块；无法归一化的保留原名）。
 * 没有表 / 表里没有可用行 → []（调用方如实降级，不臆造模块）。
 */
const SEG_ALIAS = {
    // ── 政治理论 ──
    '政治理论': '政治理论', '政治': '政治理论',
    // ── 常识判断 ──
    '常识判断': '常识判断', '常识应用能力': '常识判断', '常识应用': '常识判断',
    '常识部分': '常识判断', '常识': '常识判断', '基本常识': '常识判断',
    '综合知识': '常识判断', '综合基础知识': '常识判断', '公共基础知识': '常识判断',
    '法律基础知识': '常识判断', '科学素养': '常识判断',
    // ── 言语理解与表达 ──
    '言语理解与表达': '言语理解与表达', '言语理解与表达能力': '言语理解与表达',
    '言语理解': '言语理解与表达', '言语表达与理解': '言语理解与表达',
    '言语能力与表达': '言语理解与表达', '阅读理解': '言语理解与表达',
    '片段阅读': '言语理解与表达', '段落阅读': '言语理解与表达',
    '选词填空': '言语理解与表达', '实词填空': '言语理解与表达', '语句表达': '言语理解与表达',
    // ── 数量关系 ──
    '数量关系': '数量关系', '数理能力': '数量关系', '数学运算': '数量关系',
    '数字推理': '数量关系', '运算推理': '数量关系',
    // ── 判断推理 ──
    '判断推理': '判断推理', '判断推理能力': '判断推理', '推理判断': '判断推理',
    '图形推理': '判断推理', '类比推理': '判断推理', '定义判断': '判断推理',
    '逻辑判断': '判断推理', '逻辑推理': '判断推理', '演绎推理': '判断推理', '科学推理': '判断推理',
    // ── 资料分析 ──
    '资料分析': '资料分析', '资科分析': '资料分析', '资料分斩': '资料分析',
    '综合分析能力': '资料分析', '数据分析': '资料分析',
};
/** 表头/合计行等非模块行 */
const SEG_SKIP = /^(合计|总计|小计|题量|模块|题型|序号|备注|总计题量)$/;
/** 模块名归一化（未知名原样返回，不丢信息） */
export function normalizeSegmentName(name) {
    const t = String(name == null ? '' : name).trim().replace(/[*\s]/g, '');
    if (!t)
        return '';
    return SEG_ALIAS[t] || t;
}
export function parseOverviewModules(content) {
    const m = String(content || '').match(/<!--\s*gwy:overview:start\s*-->([\s\S]*?)<!--\s*gwy:overview:end\s*-->/);
    if (!m)
        return [];
    const out = [];
    for (const line of m[1].split(/\r?\n/)) {
        // | 政治理论 | 20 | 1–20 |   （题号区间用 en dash U+2013 / em dash / 连字符）
        const r = line.match(/^\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*[\u2013\u2014\u2212-]\s*(\d+)\s*\|\s*$/);
        if (!r)
            continue;
        const raw = r[1].trim();
        if (SEG_SKIP.test(raw.replace(/[*\s]/g, '')))
            continue;
        const from = Number(r[3]), to = Number(r[4]), count = Number(r[2]);
        if (!(from > 0) || !(to >= from))
            continue;
        out.push({ name: normalizeSegmentName(raw) || raw, count: count || (to - from + 1), from, to });
    }
    return out;
}
/** 题号 → 模块名（未命中返回 ''；不臆造） */
export function segmentOfNo(segments, no) {
    const n = Number(no);
    if (!Array.isArray(segments) || !segments.length || !Number.isFinite(n))
        return '';
    for (const s of segments)
        if (n >= s.from && n <= s.to)
            return s.name;
    return '';
}
