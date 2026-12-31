import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANS, reasonText, check, spend, buy, left, fresh, dayKey, resetLabel, worstCase } from '../src/plans.js';

const day1 = new Date(2026, 11, 15, 10, 0), day2 = new Date(2026, 11, 16, 0, 1);

test('gratis allows one reel a day and resets at midnight', () => {
  let s = fresh({}, day1);
  assert.equal(check(s, {}, day1).ok, true);
  s = spend(s, {}, day1);
  const no = check(s, {}, day1);
  assert.equal(no.ok, false); assert.equal(no.reason, 'dia');
  assert.throws(() => spend(s, {}, day1), /reel de hoy/);
  assert.equal(check(s, {}, day2).ok, true);
  assert.equal(left(s, day2).day, 1);
});

test('gratis has no AI; a pack unlocks it', () => {
  let s = fresh({}, day1);
  assert.equal(check(s, { ai: true }, day1).reason, 'sin-ia');
  assert.match(reasonText(check(spend(s, {}, day1), { ai: true }, day1)), /Ya hiciste tu reel de hoy/);
  s = buy(s, { pack: 'p10' }, day1);
  assert.equal(check(s, { ai: true }, day1).from, 'pack');
  s = spend(s, { ai: true }, day1);
  assert.equal(s.packs, 9);
});

test('packs are spent only after the daily quota', () => {
  let s = buy(fresh({}, day1), { pack: 'p30' }, day1);
  s = spend(s, {}, day1); assert.equal(s.packs, 30); assert.equal(s.used, 1);
  s = spend(s, {}, day1); assert.equal(s.packs, 29);
});

test('creador: 5 reels, 3 with AI, 60 s', () => {
  let s = buy(fresh({}, day1), { plan: 'creador' }, day1);
  for (let i = 0; i < 3; i++) s = spend(s, { ai: true }, day1);
  assert.equal(check(s, { ai: true }, day1).reason, 'ia');
  s = spend(s, {}, day1); s = spend(s, {}, day1);
  assert.equal(check(s, {}, day1).reason, 'dia');
  assert.equal(check(fresh({ plan: 'creador' }, day1), { secs: 75 }, day1).reason, 'largo');
});

test('founder gets the creador limits with its own name', () => {
  const s = buy(fresh({}, day1), { founder: true }, day1);
  assert.equal(left(s, day1).daily, 5);
});

test('reset label and day key', () => {
  assert.equal(dayKey(day1), '2026-12-15');
  assert.equal(resetLabel(new Date(2026, 11, 15, 22, 30)), '1 h 30 min');
});

test('every paid plan keeps a margin even if used to the limit', () => {
  for (const id of ['creador', 'pro', 'negocio']) assert.ok(worstCase(id).margin > 40, `${id} ${JSON.stringify(worstCase(id))}`);
  assert.ok(PLANS.pro.daily > PLANS.creador.daily);
});

import { looksOf, LOOK_ORDER } from '../src/plans.js';
test('cada plan tiene estilos según su nivel', () => {
  const n = (plan) => looksOf({ plan, day: '1970-01-01' }).length;
  assert.equal(n('gratis'), 3);
  assert.equal(n('creador'), 8);
  assert.equal(n('pro'), 14);
  assert.equal(n('negocio'), 20);
  assert.equal(LOOK_ORDER.length, 20);
  assert.equal(new Set(LOOK_ORDER).size, 20);
});

test('a paid reel can be chosen first and allows 60 s', () => {
  const s = fresh({ packs: 1 }, day1);
  assert.equal(check(s, { pack: true }, day1).from, 'pack'); assert.equal(check(s, {}, day1).from, 'day');
  assert.equal(check(s, { secs: 45 }, day1).from, 'pack'); assert.equal(check(s, { secs: 61 }, day1).reason, 'largo');
  assert.equal(check(fresh({}, day1), { secs: 45 }, day1).reason, 'largo');
});
