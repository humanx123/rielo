import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Node can't import .html (wrangler can): serve it as an empty string.
register('data:text/javascript,' + encodeURIComponent(`export async function load(u, c, n) { return u.endsWith('.html') ? { format: 'module', source: 'export default ""', shortCircuit: true } : n(u, c); }`));
const { seal, open, issue, valid, chainError, stripeKeyError, llmUrl, settings, admin } = await import('../worker/admin.js');
const env = { ADMIN_KEY: 'clave-de-prueba', CONFIG_KEY: 'otra', LIMITER: { getByName: () => ({ take: async () => null, usage: async () => ({}) }) } };

test('keys are sealed and only open with the same CONFIG_KEY', async () => {
  const s = await seal(env, 'sk-secreta');
  assert.ok(!s.includes('secreta'));
  assert.equal(await open(env, s), 'sk-secreta');
  await assert.rejects(open({ CONFIG_KEY: 'x' }, s));
});

test('session cookie: valid, expired, forged, other key', async () => {
  const c = await issue(env);
  assert.equal(await valid(env, `a=1; rielo_admin=${c}`), true);
  assert.equal(await valid(env, `rielo_admin=${c}`, Date.now() + 13 * 3600e3), false);
  assert.equal(await valid(env, `rielo_admin=${Date.now() + 9e9}.${c.split('.')[1]}`), false);
  assert.equal(await valid({ ...env, ADMIN_KEY: 'z' }, `rielo_admin=${c}`), false);
  assert.equal(await valid({}, 'rielo_admin=1.1'), false);
});

test('every admin endpoint needs the session', async () => {
  for (const [p, method] of [['state', 'GET'], ['key', 'POST'], ['config', 'POST'], ['stripe', 'POST'], ['freellmapi', 'POST'], ['ip', 'GET'], ['test', 'POST']]) {
    const url = `https://x/admin/${p}`;
    const r = await admin(new Request(url, { method, ...(method === 'POST' ? { body: '{}', headers: { 'content-type': 'application/json' } } : {}) }), env, new URL(url), 'd');
    assert.equal(r.status, 401, p);
  }
});

test('panel settings and keys go on top of the vars', async () => {
  const config = { AI_CHAIN: 'groq:m', keys: { groq: await seal(env, 'gsk-1') } };
  const s = await settings({ ...env, AI_CHAIN: 'v', DEMO_PER_IP: '5', ACCOUNTS: { get: async () => config } });
  assert.equal(s.AI_CHAIN, 'groq:m'); assert.equal(s.GROQ_API_KEY, 'gsk-1'); assert.equal(s.DEMO_PER_IP, '5');
});

test('chain validation', () => {
  assert.equal(chainError('workers-ai:@cf/x, groq:m'), null);
  assert.match(chainError(''), /al menos/); assert.match(chainError('nadie:m'), /no es válido/); assert.match(chainError('groq'), /no es válido/);
});

test('only Stripe secret keys are accepted', () => {
  assert.equal(stripeKeyError('sk_test_' + 'a'.repeat(24)), null);
  assert.equal(stripeKeyError('sk_live_' + 'a'.repeat(24)), null);
  assert.match(stripeKeyError('pk_test_' + 'a'.repeat(24)), /publicable/);
  assert.match(stripeKeyError('abcd-efgh-ijkl-mnop-qrst'), /no es una clave/);
});

test('FreeLLMAPI needs a public https address', () => {
  assert.equal(llmUrl('https://ia.ejemplo.com/'), 'https://ia.ejemplo.com/v1');
  assert.equal(llmUrl('https://ia.ejemplo.com/v1'), 'https://ia.ejemplo.com/v1');
  for (const bad of ['http://localhost:3001', 'http://192.168.1.5:3001']) assert.throws(() => llmUrl(bad), /tu PC/);
  assert.throws(() => llmUrl('http://8.8.8.8:3001'), /dominio/); assert.throws(() => llmUrl('hola'), /completa/);
});
