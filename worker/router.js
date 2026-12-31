// The part of FreeLLMAPI that Rielo needs, small enough to live inside the Worker: walk a chain of models until one gives a
// usable answer. (The full FreeLLMAPI needs Express and native SQLite, which Workers don't run.)
//
// Chain: "provider:model, provider:model…". `workers-ai` uses the AI binding and needs no key. Every other provider is
// skipped until its secret exists. Use PAID keys only: free tiers don't allow reselling.
export const PROVIDERS = {
  deepseek: { url: 'https://api.deepseek.com/v1', secret: 'DEEPSEEK_API_KEY' },
  groq: { url: 'https://api.groq.com/openai/v1', secret: 'GROQ_API_KEY' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', secret: 'GEMINI_API_KEY' },
  freellmapi: { urlVar: 'FREELLMAPI_URL', secret: 'FREELLMAPI_API_KEY' }, // the owner's FreeLLMAPI server; its address is set in the panel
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

const TIMEOUT = 30000; // three tries fit in the app's 100 s

export async function ask({ provider, model }, body, env) {
  const signal = AbortSignal.timeout(TIMEOUT);
  if (provider === 'workers-ai') {
    const r = await env.AI.run(model, model.includes('gpt-oss') ? { ...body, reasoning_effort: 'low' } : body, { signal });
    const text = r?.choices?.[0]?.message?.content ?? r?.response;
    return typeof text === 'object' ? JSON.stringify(text) : text;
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

/** First answer that `accept` turns into a result. `accept` throws when the answer is not usable. */
export async function route(list, body, env, accept) {
  const tried = [];
  for (const step of list) {
    try {
      return { result: accept(await ask(step, body, env)), model: `${step.provider}:${step.model}`, tried };
    } catch (e) { tried.push(`${step.provider}:${step.model} → ${e.message}`); }
  }
  throw Object.assign(new Error('Ningún modelo respondió'), { tried });
}
