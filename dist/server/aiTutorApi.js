/**
 * AI tutor API (/api/ai-tutor/*): reuses the host LLM bridge so learners can ask
 * follow-up questions about an explanation inside the plugin without switching apps.
 * Security: provider/model are verified against host whitelists on every call.
 */
const BASE_SYSTEM = [
    '你是一位资深公务员考试（行测/申论/公基）辅导名师，正在给备考学生答疑。',
    '要求：1. 讲人话、通俗直白，先给一句话结论，再分步骤拆解为什么；',
    '2. 如果学生附上了当前题目，必须紧扣该题题干、选项、正确答案与解析回答，不要泛泛而谈；学生选了错误答案时，重点指出他的思路卡在哪一步、为什么掉进出题人陷阱；',
    '3. 涉及计算要列关键算式，涉及法律/政治理论要说明依据和记忆口诀；',
    '4. 篇幅适中（一般不超过 600 字），条理清晰，可用简短小标题或序号；学生要求举一反三时再出变式题。',
].join('\n');

function formatContext(ctx) {
    if (!ctx || typeof ctx !== 'object') return '';
    const parts = [];
    if (ctx.module) parts.push('模块：' + String(ctx.module).slice(0, 60));
    if (ctx.material) parts.push('材料：\n' + String(ctx.material).slice(0, 4000));
    if (ctx.stem) parts.push('题干：' + String(ctx.stem).slice(0, 4000));
    if (Array.isArray(ctx.options) && ctx.options.length) parts.push('选项：\n' + ctx.options.slice(0, 8).map((o) => String(o).slice(0, 800)).join('\n'));
    if (ctx.answer) parts.push('正确答案：' + String(ctx.answer).slice(0, 20));
    if (ctx.userAnswer) parts.push('学生所答：' + String(ctx.userAnswer).slice(0, 20));
    if (ctx.analysis) parts.push('原解析：\n' + String(ctx.analysis).slice(0, 4000));
    return parts.length ? '【当前题目上下文】\n' + parts.join('\n') + '\n【上下文结束】' : '';
}

export function makeAiTutorApi(bridge) {
    const unavailable = () => ({ ok: false, error: '宿主模型服务未就绪：请在 DSH 设置里启用并登录一个模型 provider 后重试', providers: [] });
    return {
        async handle(path, params, post, method) {
            if (!path || !path.startsWith('/api/ai-tutor/')) return undefined;
            if (!bridge || typeof bridge.chat !== 'function') return unavailable();

            if (path === '/api/ai-tutor/models' && method === 'GET') {
                return { ok: true, providers: bridge.listProviders() };
            }
            if (path === '/api/ai-tutor/models' && method === 'POST') {
                const provider = String((post && post.provider) || '');
                if (!provider || !bridge.listProviders().some((p) => p.id === provider)) {
                    return { ok: false, error: '未注册的 provider', models: [] };
                }
                try {
                    const models = await bridge.listModels(provider);
                    return { ok: true, models: models.map((m) => ({ id: m.id, name: m.name || m.id })) };
                } catch (e) {
                    return { ok: false, error: '读取模型失败：' + (e && e.message ? e.message : String(e)), models: [] };
                }
            }
            if (path === '/api/ai-tutor/chat' && method === 'POST') {
                const t0 = Date.now();
                const provider = String((post && post.provider) || '');
                const model = String((post && post.model) || '');
                if (!provider || !bridge.listProviders().some((p) => p.id === provider)) return { ok: false, error: '未注册的 provider' };
                try {
                    const models = await bridge.listModels(provider);
                    if (!model || !models.some((m) => m.id === model)) return { ok: false, error: '该 provider 下未注册此 model' };
                } catch (e) {
                    return { ok: false, error: '模型清单校验失败：' + (e && e.message ? e.message : String(e)) };
                }
                const rawMsgs = Array.isArray(post && post.messages) ? post.messages : [];
                const messages = rawMsgs
                    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim())
                    .slice(-20)
                    .map((m) => ({ role: m.role, content: String(m.content).slice(0, 8000) }));
                if (!messages.length || messages[messages.length - 1].role !== 'user') {
                    return { ok: false, error: '请先输入你的问题' };
                }
                const ctxText = formatContext(post && post.context);
                const system = BASE_SYSTEM + (ctxText ? '\n\n' + ctxText : '');
                try {
                    const reply = await bridge.chat({ provider, model, system, messages, maxTokens: 2000, temperature: 0.3 });
                    return { ok: true, reply: String(reply || '').trim() || '（模型返回为空，请换个问法重试）', tookMs: Date.now() - t0 };
                } catch (e) {
                    return { ok: false, error: (e && e.message) ? e.message : String(e), tookMs: Date.now() - t0 };
                }
            }
            return { ok: false, error: 'Unknown AI tutor endpoint' };
        },
    };
}
