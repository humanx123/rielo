import test from 'node:test';
import assert from 'node:assert/strict';
import { chain, route, parseJson } from '../worker/router.js';
import { viralLines } from '../src/prompt.js';

const good = JSON.stringify({ title: 'T', lines: [{ text: 'a', show: 'raro' }, { text: 'b' }, { text: 'c' }] });
const accept = (t) => viralLines(parseJson(t));

test('chain skips providers without a secret and keeps colons in the model', () => {
  const text = 'workers-ai:@cf/x, groq:m, deepseek:d:free, nadie:z';
  assert.deepEqual(chain(text, { AI: {}, DEEPSEEK_API_KEY: 'k' }).map((x) => x.model), ['@cf/x', 'd:free']);
});

test('route falls through errors and unusable answers to the next model', async () => {
  const answers = { a: () => { throw new Error('caído'); }, b: () => ({ response: 'sin json' }), c: () => ({ choices: [{ message: { content: 'ok ' + good } }] }) };
  const env = { AI: { run: async (m) => answers[m]() } };
  const r = await route(chain('workers-ai:a, workers-ai:b, workers-ai:c', env), {}, env, accept);
  assert.equal(r.model, 'workers-ai:c'); assert.equal(r.tried.length, 2);
  assert.equal(r.result[0].show, 'titular');
});

test('route fails when no model works', async () => {
  await assert.rejects(route([], {}, {}, accept), /Ningún modelo/);
});

test('scripts with percentages or named sources are rejected', () => {
  const mk = (x) => ({ lines: [{ text: x }, { text: 'b' }, { text: 'c' }] });
  assert.throws(() => viralLines(mk('Elimina hasta 90% la somnolencia')), /sin comprobar/);
  assert.throws(() => viralLines(mk('Según la Universidad de Stanford, se pausa')), /sin comprobar/);
  assert.equal(viralLines(mk('Tienen 3 corazones')).length, 3);
});
