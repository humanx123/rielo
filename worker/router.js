// The part of FreeLLMAPI that Rielo needs, living inside the Worker (as in lab-ia): no server and no public address to keep.
//   route: walk a chain of models until one gives a usable answer.
//   fuse:  several models write at the same time and a judge makes one better answer out of the drafts.
//
// Chain: "provider:model, provider:model…". `workers-ai` uses the AI binding and needs no key. Every other provider is
// skipped until its secret exists. Use PAID keys only: free tiers don't allow reselling.
export const PROVIDERS = {
  deepseek: { url: 'https://api.deepseek.com/v1', secret: 'DEEPSEEK_API_KEY' },
  groq: { url: 'https://api.groq.com/openai/v1', secret: 'GROQ_API_KEY' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', secret: 'GEMINI_API_KEY' },
  cerebras: { url: 'https://api.cerebras.ai/v1', secret: 'CEREBRAS_API_KEY' },
  mistral: { url: 'https://api.mistral.ai/v1', secret: 'MISTRAL_API_KEY' },
  openai: { url: 'https://api.openai.com/v1', secret: 'OPENAI_API_KEY' },
  zai: { url: 'https://api.z.ai/api/paas/v4', secret: 'ZAI_API_KEY' },
  freellmapi: { urlVar: 'FREELLMAPI_URL', secret: 'FREELLMAPI_API_KEY' }, // optional: an outside FreeLLMAPI server; its address is set in the panel
  openrouter: { url: 'https://openrouter.ai/api/v1', secret: 'OPENROUTER_API_KEY' },
};

export const steps = (text) => String(text || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
  const i = s.indexOf(':');
  return { provider: s.slice(0, i), model: s.slice(i + 1) };
});
export const chain = (text, env) => steps(text).filter(({ provider }) => (provider === 'workers-ai' ? !!env.AI : !!env[PROVIDERS[provider]?.secret] && (!PROVIDERS[provider].urlVar || !!env[PROVIDERS[provider].urlVar])));

export function parseJson(text) {
  const s = String(text || '');
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
}

const TIMEOUT = 30000; // three tries fit in the app's 110 s

// Workers AI's daily allowance ran out: skip it until 00:00 UTC instead of failing on every call. Kept per isolate.
let emptyUntil = 0;
export const isEmpty = (e) => /4006|daily free allocation/i.test(e?.message || '');

export async function ask({ provider, model }, body, env, ms = TIMEOUT) {
  const signal = AbortSignal.timeout(ms);
  if (provider === 'workers-ai') {
    if (Date.now() < emptyUntil) throw new Error('cuota diaria de Workers AI agotada (4006)');
    let r;
    try {
      r = await env.AI.run(model, model.includes('gpt-oss') ? { ...body, reasoning_effort: 'low' } : /qwen3|glm|gemma-4/.test(model) ? { ...body, chat_template_kwargs: { enable_thinking: false } } : body, { signal });
    } catch (e) {
      if (isEmpty(e)) emptyUntil = new Date().setUTCHours(24, 0, 0, 0);
      throw e;
    }
    const text = r?.choices?.[0]?.message?.content ?? r?.response;
    return text && typeof text === 'object' ? JSON.stringify(text) : text;
  }
  const p = PROVIDERS[provider];
  const r = await fetch(`${p.url || env[p.urlVar]}/chat/completions`, {
    method: 'POST', signal,
    headers: { authorization: `Bearer ${env[p.secret]}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, ...body }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()).choices?.[0]?.message?.content;
}

const nameOf = (s) => `${s.provider}:${s.model}`;

/** First answer that `accept` turns into a result. `accept` throws when the answer is not usable. */
export async function route(list, body, env, accept) {
  const tried = [];
  for (const step of list) {
    try {
      return { result: accept(await ask(step, body, env)), model: nameOf(step), tried };
    } catch (e) { tried.push(`${nameOf(step)} → ${e.message}`); }
  }
  throw Object.assign(new Error('Ningún modelo respondió'), { tried });
}

/**
 * Fusion. `writers` answer at the same time; results carry a `score` (lower is better). With two or more usable drafts the
 * judge writes the final one from `judgeBody(drafts)`. A judge that fails or does worse than the best draft is not used.
 */
export async function fuse({ writers, judge }, bodyFor, judgeBody, env, accept) {
  const tried = [], drafts = [];
  await Promise.all(writers.map(async (step, i) => {
    try { drafts.push({ result: accept(await ask(step, bodyFor(i), env)), model: nameOf(step) }); } catch (e) { tried.push(`${nameOf(step)} → ${e.message}`); }
  }));
  if (!drafts.length) throw Object.assign(new Error('Ningún modelo respondió'), { tried });
  drafts.sort((a, b) => a.result.score - b.result.score);
  const best = drafts[0], models = drafts.map((d) => d.model);
  if (drafts.length > 1 && judge) {
    try {
      const result = accept(await ask(judge, judgeBody(drafts.map((d) => d.result)), env, 45000));
      if (result.score <= best.result.score + 3) return { result, model: `fusión (${nameOf(judge)})`, models: [...models, nameOf(judge)], tried };
      tried.push(`${nameOf(judge)} → el juez quedó peor que el mejor borrador`);
    } catch (e) { tried.push(`${nameOf(judge)} → ${e.message}`); }
  }
  return { ...best, models, tried };
}
