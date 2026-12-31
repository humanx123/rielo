import test from 'node:test';
import assert from 'node:assert/strict';
import { publicar, hashtags, REDES } from '../src/publish.js';

const reel = {
  title: 'Café de olla de 1 kg',
  hook: '¿Buscas café de olla?',
  script: 'Tostado aquí mismo cada semana. El café de olla de la tienda se hace con canela.',
  cta: 'Pide el tuyo hoy',
};

test('cada red tiene su texto y sus límites', () => {
  const out = publicar(reel, { cuenta: '@tienda' });
  assert.equal(out.length, REDES.length);
  for (const [i, o] of out.entries()) {
    assert.ok(o.descripcion.length <= REDES[i].descripcion, o.red);
    assert.ok(o.hashtags.length <= REDES[i].hashtags, o.red);
    assert.ok(o.descripcion.includes('@tienda'));
  }
  assert.ok(out[0].titulo && out[0].titulo.length <= 100);
  assert.equal(out[1].titulo, undefined);
});

test('hashtags: sin acentos, sin palabras cortas ni vacías', () => {
  const tags = hashtags(reel, 10);
  assert.ok(tags.includes('#cafe'));
  assert.ok(tags.every((t) => /^#[a-zñ]{4,}$/.test(t)), tags.join(' '));
  assert.ok(!tags.includes('#para'));
});

test('texto largo se corta sin partir palabras', () => {
  const largo = { ...reel, hook: 'palabra '.repeat(400) };
  const d = publicar(largo)[3].descripcion;
  assert.ok(d.length <= 2000 && d.endsWith('…'));
});

test('usa el texto y los hashtags que dejó la IA', () => {
  const [y, ig] = publicar({ ...reel, post: '¿Ya probaste este café?', hashtags: ['cafe', 'olla', 'mexico', 'desayuno'] });
  assert.match(ig.descripcion, /^¿Ya probaste este café\?/); assert.deepEqual(y.hashtags, ['#cafe', '#olla', '#mexico']);
});
