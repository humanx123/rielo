// Rielo API. Cloudflare Worker + KV + Workers AI + one Durable Object (daily limits).
// The AI is part of the product: the app sends a topic, never a key. Every AI call passes a limit first.
//
//   POST /api/generate   { token?, fields: { tema, cuenta } }     → { title, lines }
//        without token: public demo, capped per IP and for the whole service. With token: the account's plan and quota.
//   GET  /api/me         ?token=…                                 → { plan, left }
//   POST /api/checkout   { token, item: { plan|pack|founder } }   → { url }           (payment provider checkout)
//   POST /api/webhook    (from the payment provider)              → activates the purchase
//
//   /admin               panel: provider keys, models, limits and usage (admin.js)
//
// Models: vars AI_CHAIN and AI_CHAIN_PRO (see router.js). The quota rules are the same file the app uses.
import { check, spend, buy, left, fresh, dayKey } from '../src/plans.js';
import { viralPrompt, viralLines } from '../src/prompt.js';
import { chain, route, parseJson } from './router.js';
import { admin, settings } from './admin.js';
export { Limiter } from './limiter.js';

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
const chainFor = (env, plan) => chain((plan === 'pro' || plan === 'negocio') && env.AI_CHAIN_PRO || env.AI_CHAIN, env);

// Workers run in UTC: shift the clock so the quota resets at midnight in central Mexico (UTC-6, no daylight saving).
const nowMx = () => new Date(Date.now() - 6 * 3600e3);

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });

async function account(env, token) {
  if (typeof token !== 'string' || token.length < 20) return null;
  const raw = await env.ACCOUNTS.get(`acct:${token}`);
  return raw ? fresh(JSON.parse(raw), nowMx()) : null;
}
const save = (env, token, s) => env.ACCOUNTS.put(`acct:${token}`, JSON.stringify(s));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return admin(req, env, url, dayKey(nowMx()));
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' } });

    if (url.pathname === '/api/me') {
      const s = await account(env, url.searchParams.get('token'));
      return s ? json({ plan: s.plan, founder: !!s.founder, left: left(s, nowMx()) }) : json({ error: 'Cuenta no encontrada' }, 401);
    }

    if (url.pathname === '/api/generate' && req.method === 'POST') {
      const { token, fields } = await req.json().catch(() => ({}));
      const tema = String(fields?.tema || '').trim().slice(0, 200);
      if (!tema) return json({ error: 'Escribe un tema' }, 400);
      const cfg = await settings(env), day = dayKey(nowMx()), limiter = env.LIMITER.getByName('global');
      const s = token ? await account(env, token) : null;
      if (token && !s) return json({ error: 'Inicia sesión' }, 401);
      if (s) {
        const c = check(s, { ai: true }, nowMx());
        if (!c.ok) return json({ error: 'Sin reels con IA por hoy', reason: c.reason }, 402);
      } else {
        // Counted before calling the model, so failures and parallel requests can't pass the cap.
        const ip = req.headers.get('cf-connecting-ip') || 'local';
        const full = await limiter.take(day, [[`ip:${ip}`, Number(cfg.DEMO_PER_IP) || 5], ['demo', Number(cfg.DEMO_PER_DAY) || 40]]);
        if (full) return json({ error: full === 'demo' ? 'La demostración con IA llegó a su límite de hoy. Vuelve mañana.' : 'Ya usaste tus guiones de prueba de hoy. Vuelve mañana.', reason: 'demo' }, 429);
      }
      const skills = await skillText(env);
      const messages = [{ role: 'user', content: viralPrompt(tema, String(fields.cuenta || '').slice(0, 40)) }];
      if (skills) messages.unshift({ role: 'system', content: `Eres el guionista de Rielo. Aplica estas guías al escribir; adapta los ejemplos al español de México y no inventes datos.\n\n${skills}` });
      let out;
      try {
        out = await route(chainFor(cfg, s?.plan), { messages, temperature: 0.7, max_tokens: 3000 }, cfg, (text) => {
          const j = parseJson(text);
          return { title: String(j.title || tema), lines: viralLines(j) };
        });
      } catch (e) {
        console.error('generate', e.tried || e.message);
        return json({ error: 'La IA no respondió. Intenta otra vez en un momento.' }, 502);
      }
      await limiter.count(day, `modelo:${out.model}`);
      if (out.tried.length) console.warn('fallback', out.tried);
      if (s) await save(env, token, spend(s, { ai: true }, nowMx())); // charged only after a usable script
      return json(out.result);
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
