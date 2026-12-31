import test from 'node:test';
import assert from 'node:assert/strict';
import { addReel, setEstado, removeReel } from '../src/production.js';

const now = new Date('2026-12-15T10:00:00Z');

test('guardar un reel lo deja como borrador, primero en la lista', () => {
  let l = addReel([], { title: 'Café de olla' }, null, now);
  l = addReel(l, { hook: 'Hola' }, null, now);
  assert.equal(l.length, 2);
  assert.equal(l[0].title, 'Hola');
  assert.equal(l[1].estado, 'borrador');
});

test('cambiar estado: programado guarda la fecha; otro estado la borra', () => {
  let l = addReel([], { title: 'A' }, null, now);
  const id = l[0].id;
  l = setEstado(l, id, 'programado', '2026-12-20T18:00');
  assert.equal(l[0].estado, 'programado');
  assert.equal(l[0].programado, '2026-12-20T18:00');
  l = setEstado(l, id, 'publicado');
  assert.equal(l[0].programado, null);
});

test('estado inválido no cambia nada; quitar borra el reel', () => {
  let l = addReel([], { title: 'A' }, null, now);
  const id = l[0].id;
  assert.deepEqual(setEstado(l, id, 'raro'), l);
  assert.equal(removeReel(l, id).length, 0);
});
