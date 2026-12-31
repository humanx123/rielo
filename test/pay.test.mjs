import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// What only wrangler can import: the Workers runtime and .html files.
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, n) { return s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx}}', shortCircuit: true } : n(s, c); }
export async function load(u, c, n) { return u.endsWith('.html') ? { format: 'module', source: 'export default ""', shortCircuit: true } : n(u, c); }`));
const { default: worker, Account } = await import('../worker/index.js');
const { seal } = await import('../worker/admin.js');

// A small Stripe: sessions and charges by id.
async function setup(key = 'sk_live_aaaaaaaaaaaaaaaa') {
  const sessions = {}, charges = {}, accounts = {}, counts = {};
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url), p = u.pathname.slice(3);
    assert.equal(o.headers.authorization, `Bearer ${key}`);
    if (p === '/checkout/sessions' && o.method === 'POST') {
      const f = Object.fromEntries(o.body), id = `cs_live_xxxxxxxxxx${Object.keys(sessions).length}`;
      sessions[id] = {
        id, mode: 'payment', status: 'open', payment_status: 'unpaid', payment_intent: `pi_${id}`, livemode: key.includes('live'),
        currency: f['line_items[0][price_data][currency]'], amount_total: Number(f['line_items[0][price_data][unit_amount]']),
        metadata: { app: f['metadata[app]'], token: f['metadata[token]'], reels: f['metadata[reels]'], mxn: f['metadata[mxn]'] },
      };
      return Response.json({ id, url: 'https://checkout.stripe.com/x' });
    }
    if (p === '/checkout/sessions') return Response.json({ data: Object.values(sessions).filter((s) => s.payment_intent === u.searchParams.get('payment_intent')) });
    const x = sessions[p.split('/')[3]] || charges[p.split('/')[2]];
    return x ? Response.json(x) : Response.json({ error: { message: 'No such object' } }, { status: 404 });
  };
  const newAccount = () => { const m = new Map(); return new Account({ storage: { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => void m.set(k, structuredClone(v)) } }); };
  const limiter = { take: async (_, l) => { for (const [n, max] of l) if ((counts[n] = (counts[n] || 0) + 1) > max) return n; return null; }, count: async () => {} };
  const env = { ADMIN_KEY: 'a', CONFIG_KEY: 'b', SITE: 'https://sitio', LIMITER: { getByName: () => limiter }, ACCOUNT: { getByName: (n) => (accounts[n] ||= newAccount()) } };
  const config = key ? { stripe: await seal(env, key) } : {};
  env.ACCOUNTS = { get: async (k) => (k === 'config' ? config : null) };
  const call = async (path, body) => {
    const r = await worker.fetch(new Request(`https://api/api/${path}`, { method: 'POST', body: JSON.stringify(body) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  return { sessions, charges, env, call };
}

test('a pack is credited only when Stripe says it is paid, and only once', async () => {
  const { sessions, call } = await setup();
  const c = await call('checkout', { pack: 'p10', mxn: 1 });
  assert.equal(sessions[c.id].amount_total, 5900);
  assert.equal((await call('claim', { id: c.id })).pending, true);
  sessions[c.id].payment_status = 'paid';
  const a = await call('claim', { id: c.id });
  assert.equal(a.packs, 10); assert.match(a.token, /^rl_/);
  await call('webhook', { type: 'checkout.session.completed', data: { object: { id: c.id } } });
  assert.equal((await call('claim', { id: c.id })).packs, 10);
  const d = await call('checkout', { pack: 'p30', token: a.token }); // the same buyer again
  sessions[d.id].payment_status = 'paid';
  assert.equal((await call('claim', { id: d.id })).packs, 40);
});

test('forged events, foreign payments and wrong amounts give nothing', async () => {
  const { sessions, call } = await setup();
  assert.equal((await call('webhook', { type: 'checkout.session.completed', data: { object: { id: 'cs_live_inventada123', payment_status: 'paid' } } })).ignored, true);
  const { id } = await call('checkout', { pack: 'p10' });
  Object.assign(sessions[id], { payment_status: 'paid', amount_total: 100 });
  assert.equal((await call('claim', { id })).status, 400);
  Object.assign(sessions[id], { amount_total: 5900, livemode: false });
  assert.equal((await call('claim', { id })).status, 400);
  assert.equal((await call('checkout', { pack: 'otro' })).status, 400);
});

test('downloads spend once per id; a refund takes the reels back', async () => {
  const { sessions, charges, call } = await setup();
  const { id } = await call('checkout', { pack: 'p10' });
  sessions[id].payment_status = 'paid';
  const { token } = await call('claim', { id });
  for (let i = 0; i < 2; i++) assert.equal((await call('spend', { token, id: 'a'.repeat(20) })).packs, 9);
  const ev = { type: 'charge.refunded', data: { object: { id: 'ch_12345678', refunded: true } } };
  charges.ch_12345678 = { refunded: false, payment_intent: sessions[id].payment_intent };
  await call('webhook', ev);
  assert.equal((await call('me', { token })).packs, 9, 'Stripe says it was not refunded');
  charges.ch_12345678.refunded = true;
  await call('webhook', ev); await call('webhook', ev);
  assert.equal((await call('me', { token })).packs, 0);
  assert.equal((await call('claim', { id })).packs, 0);
  assert.equal((await call('spend', { token, id: 'b'.repeat(20) })).status, 402);
});

test('test-card codes are worthless with the live key; no key means closed', async () => {
  const { call } = await setup();
  assert.equal((await call('me', { token: `rt_${'0'.repeat(40)}` })).status, 401);
  assert.equal((await (await setup('')).call('checkout', { pack: 'p10' })).status, 503);
});

test('a buyer gets 3 AI scripts per reel outside the demo caps; a failure returns it', async () => {
  const { env, sessions, call } = await setup();
  Object.assign(env, { AI: { run: async () => { throw new Error('x'); } }, AI_CHAIN: 'workers-ai:m', DEMO_PER_IP: '1' });
  const { id } = await call('checkout', { pack: 'p10' });
  sessions[id].payment_status = 'paid';
  const { token, scripts } = await call('claim', { id });
  assert.equal(scripts, 30);
  const write = () => call('generate', { token, fields: { tema: 't' } });
  assert.equal((await write()).status, 502);
  assert.equal((await call('me', { token })).scripts, 30);
  env.AI.run = async () => ({ response: JSON.stringify({ title: 'T', lines: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] }) });
  for (let i = 0; i < 2; i++) assert.equal((await write()).status, 200);
  assert.equal((await call('me', { token })).scripts, 28);
});
