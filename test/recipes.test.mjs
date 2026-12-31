import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, build, aligned, lengthOf, sample, dress, aiProject } from '../src/recipes.js';
import { fillArt } from '../src/engine/illus.js';
import { PROP_NAMES } from '../src/engine/props.js';

const example = (k) => Object.fromEntries(RECIPES[k].fields.map(([id, , ph]) => [id, ph]));

for (const k of ['producto', 'promo', 'tips']) {
  test(`${k}: one scene per phrase, every scene has a format`, () => {
    const p = build(k, example(k));
    assert.ok(aligned(p), `${p.board.length} scenes`);
    assert.ok(p.board.every((s) => s.show));
    assert.ok(p.times.length === p.board.length);
    assert.ok(lengthOf(p) >= 10 && lengthOf(p) <= 60, `${lengthOf(p)} s`);
    assert.ok(p.score);
  });
}

test('a period inside a field does not split the scene', () => {
  const p = build('promo', { ...example('promo'), donde: 'Av. Hidalgo 210. ¡Ven! Es en el Centro' });
  assert.ok(aligned(p));
});

test('dress: Letras keeps the formats and puts the photo on its scene', () => {
  const photo = {}, { proj, images } = dress(build('producto', example('producto')), 'letras', { photo });
  assert.equal(proj.board[1].show, 'foto'); assert.equal(images[1], photo); assert.equal(proj.motion, 'simple');
});

for (const k of Object.keys(RECIPES)) test(`dress: every scene of ${k} has a drawing that exists`, () => {
  const { proj } = dress(build(k, example(k)), 'ilustrado');
  assert.equal(proj.motion, 'ilustrado');
  for (const s of proj.board) {
    assert.equal(s.show, undefined);
    for (const x of [s.art.a, s.art.b].filter(Boolean)) assert.ok(PROP_NAMES.includes(x), x);
    assert.deepEqual(fillArt(s.art, s), s.art, `template ${s.art.t} is complete`);
  }
});

test('an AI script becomes a project with the photo on the second scene', () => {
  const lines = ['a', 'b', 'c'].map((text) => ({ text, show: 'titular', art: { t: 'solo', a: 'cafe' } }));
  const p = aiProject('producto', { title: 'T', lines, button: 'Pídelo', hooks: ['x'] });
  assert.ok(aligned(p)); assert.equal(p.board[1].photo, true); assert.equal(p.board[2].button, 'Pídelo'); assert.equal(p.hero, 'cafe');
});

test('viral sample is aligned and cites its source', () => {
  const p = sample({ cuenta: '@x' });
  assert.ok(aligned(p));
  assert.ok(p.refs[0].doi);
  assert.match(p.cta, /@x/);
});
