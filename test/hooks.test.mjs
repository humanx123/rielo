import test from 'node:test';
import assert from 'node:assert/strict';
import { variantesGancho } from '../src/hooks.js';

test('tres variantes distintas que contienen la frase original', () => {
  const v = variantesGancho('Café de olla de 1 kg');
  assert.equal(v.length, 3);
  assert.equal(new Set(v.map((x) => x.texto)).size, 3);
  assert.equal(v[0].texto, 'Café de olla de 1 kg');
  assert.ok(v.every((x) => x.texto.includes('Café de olla de 1 kg')));
});

test('no duplica el signo de pregunta', () => {
  const v = variantesGancho('¿Buscas café?');
  assert.equal(v[1].texto, '¿Buscas café?');
});

test('sin frase no hay variantes y el texto largo se corta a 140', () => {
  assert.deepEqual(variantesGancho('   '), []);
  assert.ok(variantesGancho('a'.repeat(300)).every((x) => x.texto.length <= 140));
});

test('la contraria quita los signos de pregunta', () => {
  const v = variantesGancho('¿Buscas café?');
  assert.equal(v[2].texto, 'Nadie te dice esto: Buscas café');
});
