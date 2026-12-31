// Rielo API. Cloudflare Worker + KV + Workers AI + Durable Objects (daily limits, one balance per buyer).
// The AI is part of the product: the app sends a topic, never a key. Every AI call passes a limit first.
//
//   POST /api/generate   { token?, kind?, fields }  → { title, pal, button, lines, hooks, post, hashtags, fusion }
//        kind: producto | promo | tips | viral. Without a buyer code: public demo on one model, capped per IP and for the
//        whole service. With one: 3 scripts per paid reel, written by several models and a judge (fusion, router.js).
//   GET  /api/shop       → { mode: 'live' | 'test' | null }
//   POST /api/checkout   { pack, token? }  → { url, id }       (Stripe's page; pay.js)
//   POST /api/claim      { id }            → { token, packs }  (after paying)
//   POST /api/me         { token }         → { packs, scripts }
//   POST /api/spend      { token, id }     → { packs }         (one download)
//   POST /api/webhook    (from Stripe)     → credits or takes back
//
//   /admin               panel: provider keys, models, limits and usage (admin.js)
//
// Models: vars AI_CHAIN, AI_CHAIN_PRO, AI_FUSION and AI_JUDGE (see router.js).
import { dayKey } from '../src/plans.js';
import { cleanFields, guionPrompt, judgePrompt, guion } from '../src/prompt.js';
import { chain, route, fuse, parseJson } from './router.js';
import { admin, settings } from './admin.js';
import { modeOf, validToken, accountOf, checkout, claim, webhook } from './pay.js';
export { Limiter } from './limiter.js';
export { Account } from './account.js';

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
const chainFor = (env, paid) => chain((paid && env.AI_CHAIN_PRO) || env.AI_CHAIN, env);

// Workers run in UTC: shift the clock so the quota resets at midnight in central Mexico (UTC-6, no daylight saving).
const nowMx = () => new Date(Date.now() - 6 * 3600e3);

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return admin(req, env, url, dayKey(nowMx()));
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' } });

    if (url.pathname === '/api/shop') return json({ mode: modeOf(await settings(env)) });

    if (url.pathname === '/api/generate' && req.method === 'POST') {
      const { token, fields, kind = 'viral' } = (await req.json().catch(() => null)) || {};
      const f = cleanFields(kind, fields);
      if (!f) return json({ error: 'Faltan datos para escribir el guion.' }, 400);
      const cfg = await settings(env), day = dayKey(nowMx()), limiter = env.LIMITER.getByName('global');
      const acct = validToken(cfg, token) ? accountOf(env, token) : null, paid = !!acct && await acct.takeScript();
      if (!paid || token.startsWith('rt_')) { // test purchases cost nothing, so they stay under the demo caps
        // Counted before calling the model, so failures and parallel requests can't pass the cap.
        const ip = req.headers.get('cf-connecting-ip') || 'local';
        const full = await limiter.take(day, [[`ip:${ip}`, Number(cfg.DEMO_PER_IP) || 5], ['demo', Number(cfg.DEMO_PER_DAY) || 40]]);
        if (full && paid) await acct.giveBack();
        if (full) return json({ error: full === 'demo' ? 'La demostración con IA llegó a su límite de hoy. Vuelve mañana.' : 'Ya usaste tus guiones de prueba de hoy. Vuelve mañana.', reason: 'demo' }, 429);
      }
      const user = { role: 'user', content: guionPrompt(kind, f) }, accept = (text) => guion(parseJson(text), kind, f);
      const plain = { messages: [user], temperature: 0.7, max_tokens: 3500 };
      let out;
      try {
        const writers = paid ? chain(cfg.AI_FUSION, cfg).slice(0, 4) : [];
        if (writers.length > 1) {
          // The hook guide is long, so only one writer gets it: it also makes the drafts more different from each other.
          const skills = await skillText(env);
          const guided = skills ? { ...plain, messages: [{ role: 'system', content: `Eres el guionista de Rielo. Aplica estas guías al escribir; adapta los ejemplos al español de México y no inventes datos.\n\n${skills}` }, user] } : plain;
          out = await fuse({ writers, judge: chain(cfg.AI_JUDGE, cfg)[0] || writers[0] }, (i) => (i ? plain : guided),
            (drafts) => ({ messages: [{ role: 'user', content: judgePrompt(kind, f, drafts.map(({ score, ...d }) => d)) }], temperature: 0.4, max_tokens: 3500 }), cfg, accept).catch((e) => { console.warn('fusion', e.tried || e.message); return null; });
        }
        out ||= await route(chainFor(cfg, paid), plain, cfg, accept);
      } catch (e) {
        if (paid) await acct.giveBack();
        console.error('generate', e.tried || e.message);
        if (String(e.tried).includes('4006')) await limiter.count(day, 'agotado');
        return json({ error: 'La IA no respondió. Intenta otra vez en un momento.' }, 502);
      }
      await limiter.count(day, `modelo:${out.model}`);
      if (out.tried.length) console.warn('fallback', out.tried);
      if (String(out.tried).includes('4006')) await limiter.count(day, 'agotado');
      const { score, ...result } = out.result;
      return json({ ...result, fusion: out.model.startsWith('fusión') ? out.models.length - 1 : 0 });
    }

    const path = /^\/api\/(checkout|claim|me|spend|webhook)$/.exec(url.pathname)?.[1];
    if (path && req.method === 'POST') {
      const body = (await req.json().catch(() => null)) || {}, cfg = await settings(env);
      if (path === 'me' || path === 'spend') {
        if (!validToken(cfg, body.token)) return json({ error: 'Ese código no es válido.' }, 401);
        const acct = accountOf(env, body.token);
        if (path === 'me') return json(await acct.balance());
        if (!/^[\w-]{16,64}$/.test(body.id || '')) return json({ error: 'Falta el reel' }, 400);
        const s = await acct.spend(body.id);
        return s ? json(s) : json({ error: 'Ya no te quedan reels de paquete.' }, 402);
      }
      if (!modeOf(cfg)) return json({ error: 'Los pagos todavía no están abiertos.' }, 503);
      if (path !== 'webhook') {
        const ip = req.headers.get('cf-connecting-ip') || 'local';
        if (await env.LIMITER.getByName('global').take(dayKey(nowMx()), [[`${path}:${ip}`, path === 'checkout' ? 30 : 300]])) return json({ error: 'Demasiados intentos por hoy.' }, 429);
      }
      try {
        if (path === 'checkout') return json(await checkout(cfg, body));
        if (path === 'claim') return json(await claim(env, cfg, body.id));
        await webhook(env, cfg, body);
        return json({ ok: true });
      } catch (e) {
        console.error(path, e.message);
        const nothing = (e.status === 400 && !e.stripe) || (e.status === 404 && path !== 'checkout'); // not our sale, or no such sale
        if (path === 'webhook') return nothing ? json({ ok: true, ignored: true }) : json({ ok: false }, 500); // 500: Stripe tries again later
        return nothing ? json({ error: e.stripe ? 'Compra no válida' : e.message }, 400) : json({ error: 'No se pudo conectar con Stripe. Intenta otra vez en un momento.' }, 502);
      }
    }
    return json({ error: 'No existe' }, 404);
  },
};
