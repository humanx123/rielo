// Admin panel: /admin on the same Worker. The password is the Worker secret ADMIN_KEY.
// Provider keys are stored in KV encrypted with the secret CONFIG_KEY and are never sent back to the browser.
import page from './admin.html';
import { PROVIDERS, steps, ask } from './router.js';
import { stripe, modeOf, register } from './pay.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const HOURS = 12;

// ── settings ──
const aes = async (env) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(env.CONFIG_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(env), enc.encode(text)))}`;
}
export async function open(env, sealed) {
  const [iv, data] = sealed.split('.').map(unb64);
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aes(env), data));
}
const readConfig = async (env) => (await env.ACCOUNTS.get('config', 'json')) || {};

/** The Worker's env with the panel's settings and keys on top. */
export async function settings(env) {
  const c = await readConfig(env), out = { ...env };
  for (const k of ['AI_CHAIN', 'AI_CHAIN_PRO', 'AI_FUSION', 'AI_JUDGE', 'DEMO_PER_IP', 'DEMO_PER_DAY', 'FREELLMAPI_URL']) if (c[k] != null) out[k] = c[k];
  for (const [p, sealed] of Object.entries(c.keys || {})) {
    if (!PROVIDERS[p]) continue;
    try { out[PROVIDERS[p].secret] = await open(env, sealed); } catch { console.error('No se pudo descifrar la llave de', p); }
  }
  if (c.stripe) try { out.STRIPE_SECRET_KEY = await open(env, c.stripe); } catch { console.error('No se pudo descifrar la clave de Stripe'); }
  return out;
}

/** Problem with a Stripe key's shape, or null. */
export function stripeKeyError(key) {
  if (/^(sk|rk)_(test|live)_[A-Za-z0-9_]{10,300}$/.test(key)) return null;
  if (/^pk_/.test(key)) return 'Esa es la clave publicable. Copia la clave secreta, que empieza con sk_live_.';
  return 'Esa no es una clave de API de Stripe. La correcta empieza con sk_live_ (o sk_test_ para probar).';
}

/** The FreeLLMAPI address, clean. Throws what is wrong with it. */
export function llmUrl(text) {
  let u;
  try { u = new URL(String(text || '').trim()); } catch { throw new Error('Escribe la dirección completa, con https://'); }
  if (/^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(u.hostname)) throw new Error('Esa dirección sólo existe en tu PC o en tu red. Cloudflare necesita una dirección pública.');
  if (u.protocol !== 'https:' || /^[\d.]+$/.test(u.hostname)) throw new Error('Cloudflare necesita un dominio con https://, no una IP directa.');
  return `${(u.origin + u.pathname).replace(/\/+$/, '').replace(/\/v1$/, '')}/v1`;
}

// ── session: signed cookie ──
const hmac = async (env, text) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(env.ADMIN_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
// Both sides are hashed first, so the comparison takes the same time whatever the input is.
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(t))))));
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}
export const issue = async (env, now = Date.now()) => { const exp = now + HOURS * 3600e3; return `${exp}.${await hmac(env, `admin:${exp}`)}`; };
export async function valid(env, cookie, now = Date.now()) {
  const t = /(?:^|;\s*)rielo_admin=([^;]+)/.exec(cookie || '')?.[1];
  if (!env.ADMIN_KEY || !t) return false;
  const i = t.indexOf('.'), exp = t.slice(0, i);
  return Number(exp) > now && same(t.slice(i + 1), await hmac(env, `admin:${exp}`));
}
const cookie = (value, age) => `rielo_admin=${value}; Path=/admin; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/** Problem with a chain, or null. */
export function chainError(text) {
  const list = steps(text);
  if (!list.length) return 'La cadena necesita al menos un modelo.';
  const bad = list.find((s) => !s.model || (s.provider !== 'workers-ai' && !Object.hasOwn(PROVIDERS, s.provider)));
  return bad ? `«${bad.provider}:${bad.model}» no es válido. Usa proveedor:modelo.` : null;
}

export async function admin(req, env, url, day) {
  const path = url.pathname.slice('/admin'.length).replace(/\/$/, '');
  if (!path && req.method === 'GET') {
    const nonce = b64(crypto.getRandomValues(new Uint8Array(16)));
    return new Response(page.replaceAll('__NONCE__', nonce), { headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
    } });
  }
  const limiter = env.LIMITER.getByName('global');
  // JSON only: together with SameSite=Strict, another site can't make the browser send a valid request.
  if (req.method === 'POST' && !req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Formato no válido' }, 415);
  const body = req.method === 'POST' ? (await req.json().catch(() => null)) || {} : {};

  if (path === '/login' && req.method === 'POST') {
    if (!env.ADMIN_KEY || !env.CONFIG_KEY) return json({ error: 'Faltan los secretos ADMIN_KEY y CONFIG_KEY en Cloudflare.' }, 503);
    if (await limiter.take(day, [[`login:${req.headers.get('cf-connecting-ip') || 'local'}`, 20]])) return json({ error: 'Demasiados intentos. Vuelve mañana.' }, 429);
    if (!(await same(body.key || '', env.ADMIN_KEY))) return json({ error: 'Clave incorrecta' }, 401);
    return json({ ok: true }, 200, { 'set-cookie': cookie(await issue(env), HOURS * 3600) });
  }
  if (!(await valid(env, req.headers.get('cookie')))) return json({ error: 'Inicia sesión' }, 401);

  if (path === '/logout' && req.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });

  if (path === '/state' && req.method === 'GET') {
    const c = await readConfig(env), s = await settings(env);
    return json({
      providers: Object.keys(PROVIDERS).filter((id) => id !== 'freellmapi').map((id) => ({ id, set: !!s[PROVIDERS[id].secret], from: c.keys?.[id] ? 'panel' : env[PROVIDERS[id].secret] ? 'cloudflare' : null })),
      chain: s.AI_CHAIN, chainPro: s.AI_CHAIN_PRO || '', fusion: s.AI_FUSION || '', judge: s.AI_JUDGE || '', perIp: Number(s.DEMO_PER_IP), perDay: Number(s.DEMO_PER_DAY),
      usage: await limiter.usage(day), stripe: modeOf(s), llm: { url: s.FREELLMAPI_URL || '', set: !!s.FREELLMAPI_API_KEY },
    });
  }

  if (path === '/key' && req.method === 'POST') {
    if (!Object.hasOwn(PROVIDERS, body.provider)) return json({ error: 'Proveedor desconocido' }, 400);
    const c = await readConfig(env); c.keys ||= {};
    if (body.key === null) delete c.keys[body.provider];
    else {
      const key = String(body.key || '').trim();
      if (!/^[\x21-\x7e]{8,400}$/.test(key)) return json({ error: 'Esa llave no parece válida.' }, 400);
      c.keys[body.provider] = await seal(env, key);
    }
    await env.ACCOUNTS.put('config', JSON.stringify(c));
    return json({ ok: true });
  }

  if (path === '/stripe' && req.method === 'POST') {
    const c = await readConfig(env), key = String(body.key || '').trim(), cfg = { ...env, STRIPE_SECRET_KEY: key };
    let warn = '';
    if (body.key === null) delete c.stripe;
    else {
      const err = stripeKeyError(key);
      if (err) return json({ error: err }, 400);
      try { await stripe(cfg, '/checkout/sessions?limit=1'); } catch (e) {
        if (e.status === 401) return json({ error: 'Stripe rechazó la clave. Cópiala completa otra vez.' }, 400);
        if (e.status === 403) return json({ error: 'A esa clave le falta permiso para Checkout Sessions. Usa la clave secreta normal.' }, 400);
        return json({ error: 'Stripe no respondió. Intenta otra vez.' }, 502);
      }
      const a = await stripe(cfg, '/account').catch(() => null); // a restricted key may not read this
      if (modeOf(cfg) === 'live' && a?.charges_enabled === false) return json({ error: 'La clave es buena, pero Stripe aún no permite cobrar en tu cuenta. Termina la activación en Stripe y vuelve a guardarla.' }, 400);
      try { await register(cfg, `${url.origin}/api/webhook`); } catch (e) {
        console.error('webhook', e.message);
        warn = 'Falta el aviso automático de pagos: las compras se acreditan cuando el cliente vuelve a la app, y los reembolsos no descuentan reels.';
      }
      c.stripe = await seal(env, key);
    }
    await env.ACCOUNTS.put('config', JSON.stringify(c));
    return json({ ok: true, warn, mode: modeOf(cfg) });
  }

  if (path === '/freellmapi' && req.method === 'POST') {
    const c = await readConfig(env), s = await settings(env);
    const others = (t) => steps(t).filter((x) => x.provider !== 'freellmapi').map((x) => `${x.provider}:${x.model}`);
    c.keys ||= {};
    if (body.url === null) {
      delete c.keys.freellmapi; delete c.FREELLMAPI_URL;
      if (others(s.AI_CHAIN).length) c.AI_CHAIN = others(s.AI_CHAIN).join(', ');
      c.AI_CHAIN_PRO = others(s.AI_CHAIN_PRO).join(', ');
    } else {
      let address;
      try { address = llmUrl(body.url); } catch (e) { return json({ error: e.message }, 400); }
      const key = String(body.key || '').trim() || (address === s.FREELLMAPI_URL ? s.FREELLMAPI_API_KEY : '');
      if (!/^[\x21-\x7e]{8,400}$/.test(key || '')) return json({ error: 'Pega la API global de FreeLLMAPI (empieza con freellmapi-).' }, 400);
      try {
        const text = await ask({ provider: 'freellmapi', model: 'auto' }, { messages: [{ role: 'user', content: 'Responde sólo: listo' }], max_tokens: 300 }, { FREELLMAPI_URL: address, FREELLMAPI_API_KEY: key });
        if (!text) throw new Error('respuesta vacía');
      } catch (e) { return json({ error: `FreeLLMAPI no respondió en esa dirección (${e.message}). No se guardó nada.` }, 400); }
      c.FREELLMAPI_URL = address; c.keys.freellmapi = await seal(env, key);
      if (!steps(s.AI_CHAIN).some((x) => x.provider === 'freellmapi')) c.AI_CHAIN = ['freellmapi:auto', ...others(s.AI_CHAIN)].join(', ');
    }
    await env.ACCOUNTS.put('config', JSON.stringify(c));
    return json({ ok: true });
  }

  if (path === '/ip' && req.method === 'GET') {
    const t = await fetch('https://cloudflare.com/cdn-cgi/trace').then((r) => r.text()).catch(() => '');
    return json({ ip: /^ip=(.+)$/m.exec(t)?.[1] || null });
  }

  if (path === '/config' && req.method === 'POST') {
    const text = String(body.chain || '').trim(), pro = String(body.chainPro || '').trim(), fusion = String(body.fusion || '').trim(), judge = String(body.judge || '').trim();
    const err = chainError(text) || [pro, fusion, judge].map((t) => t && chainError(t)).find(Boolean);
    if (err) return json({ error: err }, 400);
    if (fusion && (steps(fusion).length < 2 || steps(fusion).length > 4)) return json({ error: 'La fusión necesita de 2 a 4 escritores. Déjala vacía para apagarla.' }, 400);
    const ip = Number(body.perIp), total = Number(body.perDay);
    if (![ip, total].every((n) => Number.isInteger(n) && n >= 1 && n <= 100000)) return json({ error: 'Los límites deben ser números enteros desde 1.' }, 400);
    const c = await readConfig(env);
    await env.ACCOUNTS.put('config', JSON.stringify({ ...c, AI_CHAIN: text, AI_CHAIN_PRO: pro, AI_FUSION: fusion, AI_JUDGE: judge, DEMO_PER_IP: String(ip), DEMO_PER_DAY: String(total) }));
    return json({ ok: true });
  }

  if (path === '/test' && req.method === 'POST') {
    const err = chainError(body.model);
    if (err) return json({ error: err }, 400);
    const step = steps(body.model)[0], s = await settings(env);
    if (step.provider !== 'workers-ai' && !s[PROVIDERS[step.provider].secret]) return json({ error: `Falta la llave de ${step.provider}.` }, 400);
    const t = Date.now();
    try {
      const text = await ask(step, { messages: [{ role: 'user', content: 'Responde sólo: listo' }], max_tokens: 300 }, s);
      if (!text) throw new Error('respuesta vacía');
      return json({ ok: true, ms: Date.now() - t });
    } catch (e) { return json({ error: `No respondió: ${e.message}` }, 502); }
  }
  return json({ error: 'No existe' }, 404);
}
