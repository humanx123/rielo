import test from 'node:test';
import assert from 'node:assert/strict';
import { chain, route, fuse, parseJson } from '../worker/router.js';
import { guion, cleanFields, guionPrompt, judgePrompt } from '../src/prompt.js';

const good = JSON.stringify({ title: 'T', lines: [{ text: 'a', show: 'raro' }, { text: 'b' }, { text: 'c' }] });
const F = { tema: 'gatos', cuenta: '' };
const accept = (t) => guion(parseJson(t), 'viral', F);

test('chain skips providers without a secret and keeps colons in the model', () => {
  const text = 'workers-ai:@cf/x, groq:m, deepseek:d:free, nadie:z';
  assert.deepEqual(chain(text, { AI: {}, DEEPSEEK_API_KEY: 'k' }).map((x) => x.model), ['@cf/x', 'd:free']);
});

test('route falls through errors and unusable answers to the next model', async () => {
  const answers = { a: () => { throw new Error('caído'); }, b: () => ({ response: 'sin json' }), c: () => ({ choices: [{ message: { content: 'ok ' + good } }] }) };
  const env = { AI: { run: async (m) => answers[m]() } };
  const r = await route(chain('workers-ai:a, workers-ai:b, workers-ai:c', env), {}, env, accept);
  assert.equal(r.model, 'workers-ai:c'); assert.equal(r.tried.length, 2);
  assert.equal(r.result.lines.length, 3);
});

test('route fails when no model works', async () => {
  await assert.rejects(route([], {}, {}, accept), /Ningún modelo/);
});

test('scripts with percentages or named sources are rejected', () => {
  const mk = (x) => guion({ scenes: [{ text: x }, { text: 'b' }, { text: 'c' }] }, 'viral', F);
  assert.throws(() => mk('Elimina hasta 90% la somnolencia'), /sin comprobar/);
  assert.throws(() => mk('Según la Universidad de Stanford, se pausa'), /sin comprobar/);
  assert.equal(mk('Tienen 3 corazones').lines.length, 3);
});

test('shop scripts: the price must appear and no other figure may be invented', () => {
  const f = cleanFields('producto', { producto: 'Café de 1 kg', precio: '$189' });
  const mk = (...t) => guion({ scenes: t.map((text) => ({ text, t: 'solo', a: 'cafe' })), hooks: ['Ahorra 50% hoy', 'Tu café sin sabor'] }, 'producto', f);
  assert.throws(() => mk('Tu café ya no sabe', 'Este sí', 'Pídelo hoy'), /faltó/);
  assert.throws(() => mk('Tu café ya no sabe', 'Todo por $189', 'Más de 500 clientes'), /no están en tus datos/);
  assert.throws(() => mk('Tu café ya no sabe', 'Todo por $189', 'Llega gratis a cualquier colonia'), /promesas/);
  assert.equal(mk('Tu café ya no sabe', 'Cuesta $189, sin cargos extra.', 'Pídelo hoy').lines[1].text, 'Cuesta $189.');
  const g = mk('Tu café ya no sabe', 'Todo por $189', 'Pídelo hoy');
  assert.deepEqual([g.lines[1].art.t, g.lines[1].art.value], ['numero', '$189']);
  assert.deepEqual(g.hooks, ['Tu café sin sabor']);
  assert.equal(cleanFields('producto', { producto: 'x' }), null); assert.equal(cleanFields('toString', {}), null);
  assert.match(judgePrompt('producto', f, [{ a: 1 }]), /BORRADOR 1/); assert.ok(guionPrompt('producto', f).includes('$189'));
});

// ── fusion ──
const draft = (title, ...text) => JSON.stringify({ title, scenes: text.map((x) => ({ text: x, t: 'solo', a: 'gato' })) });
const fusion = (answers) => {
  const calls = [], env = { AI: { run: async (m, b) => { calls.push(m); const a = answers[m]; if (a instanceof Error) throw a; return { response: a }; } } };
  return fuse({ writers: chain('workers-ai:a, workers-ai:b', env), judge: { provider: 'workers-ai', model: 'j' } }, () => ({}), () => ({}), env, accept).then((r) => ({ ...r, calls }));
};
const A = draft('A', 'Uno va', 'Dos va', 'Tres va', 'Cuatro va', 'Cinco va');

test('fusion: with two drafts the judge writes the final one', async () => {
  const r = await fusion({ a: A, b: A, j: draft('J', 'Uno va', 'Dos va', 'Tres va', 'Cuatro va', 'Cinco va') });
  assert.equal(r.result.title, 'J'); assert.equal(r.models.length, 3); assert.match(r.model, /^fusión/);
});
test('fusion: one draft is returned without asking the judge; a judge that fails leaves the best draft', async () => {
  const one = await fusion({ a: A, b: new Error('caído') });
  assert.equal(one.result.title, 'A'); assert.ok(!one.calls.includes('j'));
  const bad = await fusion({ a: draft('Corto', 'Uno', 'Dos', 'Tres'), b: A, j: 'nada' });
  assert.equal(bad.result.title, 'A'); assert.equal(bad.tried.length, 1);
});
test('fusion fails when nobody writes', async () => {
  await assert.rejects(fusion({ a: new Error('x'), b: 'no' }), /Ningún modelo/);
});

// Last: it leaves this process with Workers AI marked as empty.
test('when the daily allowance runs out Workers AI is skipped until the next day', async () => {
  let calls = 0;
  const env = { AI: { run: async () => { calls++; throw new Error('4006: you have used up your daily free allocation'); } } };
  await assert.rejects(route(chain('workers-ai:a, workers-ai:b', env), {}, env, accept));
  await assert.rejects(route(chain('workers-ai:c', env), {}, env, accept));
  assert.equal(calls, 1);
});
