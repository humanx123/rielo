// Rielo API (contract sketch, NOT deployed). Cloudflare Worker + KV.
// The business AI key lives only here (secret AI_KEY), never in the app. Every AI call checks the plan and the daily quota first.
//
//   POST /api/generate   { token, recipe: 'viral', fields }      → { lines, title }  (spends one AI reel)
//   GET  /api/me         ?token=…                                 → { plan, left }
//   POST /api/checkout   { token, item: { plan|pack|founder } }   → { url }           (payment provider checkout)
//   POST /api/webhook    (from the payment provider)              → activates the purchase
//
// Bindings: KV ACCOUNTS, secrets AI_KEY, AI_URL (an OpenAI-compatible router such as FreeLLMAPI loaded with PAID keys),
// PAY_SECRET (webhook signature). The quota rules are the same file the app uses.
import { check, spend, buy, left, fresh } from '../src/plans.js';
import { viralPrompt } from '../src/prompt.js';

// Skills: Claude Code skill text (SKILL.md + its .md references) uploaded to KV as `skill:<name>` by worker/skills-sync.mjs.
// They are not in git; the Worker sends them to the model as system instructions. Cached per isolate.
const skillCache = new Map();
async function skillText(env) {
  const names = String(env.SKILLS || 'rf-viral-hooks').split(',').map(s => s.trim()).filter(Boolean);
  const parts = [];
  for (const n of names) {
    if (!skillCache.has(n)) skillCache.set(n, (await env.ACCOUNTS.get(`skill:${n}`)) || '');
    if (skillCache.get(n)) parts.push(`### Skill ${n}\n${skillCache.get(n)}`);
  }
  return parts.join('\n\n');
}
// Model by plan: paid plans get the stronger model. 'auto' lets FreeLLMAPI walk its fallback chain.
const modelFor = (env, plan) => (plan === 'pro' || plan === 'negocio') ? (env.MODEL_PRO || env.MODEL_DEFAULT || 'auto') : (env.MODEL_DEFAULT || 'auto');

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });

async function account(env, token) {
  if (!token || token.length < 20) return null;
  const raw = await env.ACCOUNTS.get(`acct:${token}`);
  return raw ? fresh(JSON.parse(raw)) : null;
}
const save = (env, token, s) => env.ACCOUNTS.put(`acct:${token}`, JSON.stringify(s));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' } });

    if (url.pathname === '/api/me') {
      const s = await account(env, url.searchParams.get('token'));
      return s ? json({ plan: s.plan, founder: !!s.founder, left: left(s) }) : json({ error: 'Cuenta no encontrada' }, 401);
    }

    if (url.pathname === '/api/generate' && req.method === 'POST') {
      const { token, fields = {} } = await req.json();
      const s = await account(env, token);
      if (!s) return json({ error: 'Inicia sesión' }, 401);
      const c = check(s, { ai: true });
      if (!c.ok) return json({ error: 'Sin reels con IA por hoy', reason: c.reason }, 402);
      const skills = await skillText(env);
      const messages = [{ role: 'user', content: viralPrompt(String(fields.tema || '').slice(0, 200), String(fields.cuenta || '').slice(0, 40)) }];
      if (skills) messages.unshift({ role: 'system', content: `Eres el guionista de Rielo. Aplica estas guías al escribir; adapta los ejemplos al español de México y no inventes datos.\n\n${skills}` });
      const r = await fetch(`${env.AI_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.AI_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: modelFor(env, s.plan), temperature: 0.7, messages }),
      });
      if (!r.ok) return json({ error: 'La IA no respondió, no se descontó nada' }, 502);
      const text = (await r.json()).choices?.[0]?.message?.content || '';
      let out;
      try { out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { return json({ error: 'Respuesta inválida, no se descontó nada' }, 502); }
      await save(env, token, spend(s, { ai: true })); // charged only after a usable script
      return json(out);
    }

    if (url.pathname === '/api/checkout' && req.method === 'POST') {
      // TODO: create a Mercado Pago preference (packs, founder) or preapproval (plans) and return its init_point.
      return json({ error: 'Pagos aún no conectados (prototipo)' }, 501);
    }

    if (url.pathname === '/api/webhook' && req.method === 'POST') {
      // TODO: verify the provider signature with PAY_SECRET, look the payment up through the provider API (never trust the body),
      // then: const s = await account(env, token); await save(env, token, buy(s, item));
      void buy;
      return json({ ok: false, error: 'No implementado' }, 501);
    }
    return json({ error: 'No existe' }, 404);
  },
};
