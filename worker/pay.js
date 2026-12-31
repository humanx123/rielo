// Stripe Checkout for the reel packs. Prices come from plans.js, never from the browser. Nothing a browser or a webhook says
// is trusted: both only give an id, and the payment is read from Stripe with our key before the balance changes.
import { PACKS } from '../src/plans.js';

const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
export const modeOf = (cfg) => (/_live_/.test(cfg.STRIPE_SECRET_KEY || '') ? 'live' : cfg.STRIPE_SECRET_KEY ? 'test' : null);

export async function stripe(cfg, path, form) {
  const r = await fetch(`${cfg.STRIPE_API || 'https://api.stripe.com'}/v1${path}`, {
    method: form ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), body: form && new URLSearchParams(form),
    headers: { authorization: `Bearer ${cfg.STRIPE_SECRET_KEY}`, 'stripe-version': '2024-06-20' },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(fail(j.error?.message || `HTTP ${r.status}`, r.status), { stripe: true });
  return j;
}

// Buyer code: rl_ bought with real money, rt_ with Stripe's test cards. Test codes stop working when the live key is saved.
const prefix = (cfg) => (modeOf(cfg) === 'live' ? 'rl_' : 'rt_');
const newToken = (cfg) => prefix(cfg) + [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const validToken = (cfg, t) => typeof t === 'string' && (/^rl_[0-9a-f]{40}$/.test(t) || (modeOf(cfg) === 'test' && /^rt_[0-9a-f]{40}$/.test(t)));
export const accountOf = (env, token) => env.ACCOUNT.getByName(token);

export async function checkout(cfg, { pack, token }) {
  const k = PACKS.find((x) => x.id === pack);
  if (!k) throw fail('Ese paquete no existe');
  const code = validToken(cfg, token) && token.startsWith(prefix(cfg)) ? token : newToken(cfg);
  const s = await stripe(cfg, '/checkout/sessions', {
    mode: 'payment', locale: 'es-419',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'mxn',
    'line_items[0][price_data][unit_amount]': String(k.mxn * 100),
    'line_items[0][price_data][product_data][name]': `Rielo: paquete de ${k.reels} reels`,
    'metadata[app]': 'rielo', 'metadata[token]': code, 'metadata[reels]': String(k.reels), 'metadata[mxn]': String(k.mxn),
    success_url: `${cfg.SITE}/app/?compra={CHECKOUT_SESSION_ID}`, cancel_url: `${cfg.SITE}/#precios`,
  });
  return { url: s.url, id: s.id };
}

const ours = (cfg, s) => s.metadata?.app === 'rielo' && s.mode === 'payment' && validToken(cfg, s.metadata.token)
  && !!s.livemode === s.metadata.token.startsWith('rl_') && Number(s.metadata.reels) > 0;

/** Credits a paid session, once. → { token, packs, scripts } | { pending, started } | { expired } */
export async function claim(env, cfg, id) {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id || '')) throw fail('Compra no válida');
  const s = await stripe(cfg, `/checkout/sessions/${id}`);
  if (!ours(cfg, s)) throw fail('Compra no válida');
  if (s.payment_status !== 'paid') return s.status === 'expired' ? { expired: true } : { pending: true, started: s.status === 'complete' };
  if (s.currency !== 'mxn' || s.amount_total !== Number(s.metadata.mxn) * 100) throw fail('El monto no coincide');
  return { token: s.metadata.token, ...(await accountOf(env, s.metadata.token).grant(s.id, Number(s.metadata.reels))) };
}

const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'charge.refunded', 'charge.dispute.created'];
export async function webhook(env, cfg, ev) {
  if (!EVENTS.includes(ev?.type)) return;
  const o = ev.data?.object || {};
  if (ev.type.startsWith('checkout.session.')) { await claim(env, cfg, o.id); return; }
  const id = ev.type === 'charge.refunded' ? o.id : o.charge;
  if (!/^(ch|py)_[A-Za-z0-9]{8,200}$/.test(id || '')) return;
  const c = await stripe(cfg, `/charges/${id}`);
  if (!(c.refunded || c.disputed) || !c.payment_intent) return; // a partial refund keeps the reels
  const { data } = await stripe(cfg, `/checkout/sessions?payment_intent=${encodeURIComponent(c.payment_intent)}`);
  for (const s of data) if (ours(cfg, s)) await accountOf(env, s.metadata.token).revoke(s.id, Number(s.metadata.reels));
}

/** Asks Stripe to report payments to this Worker. Safe to repeat. */
export async function register(cfg, url) {
  const { data } = await stripe(cfg, '/webhook_endpoints?limit=100');
  if (data.some((w) => w.url === url && w.status === 'enabled')) return;
  await stripe(cfg, '/webhook_endpoints', { url, ...Object.fromEntries(EVENTS.map((e, i) => [`enabled_events[${i}]`, e])) });
}
