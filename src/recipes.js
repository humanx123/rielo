// Recipes: a short form becomes a finished reel. Product, promo and tips need no AI at all (they cost nothing to make);
// "Dato viral" asks the AI gateway for the script and falls back to a sample in the prototype.
import { phrases, phraseTimes, videoLength } from './engine/scenes.js';
import { autoScore } from './engine/music.js';
import { askJson } from './engine/llm.js';
import { viralPrompt, viralLines } from './prompt.js';

export const RECIPES = {
  producto: {
    icon: '🛍️', name: 'Un producto', hint: 'Lo que vendes, con su precio y por qué comprarlo.', for: 'comercios',
    fields: [
      ['producto', 'Producto', 'Café de olla de 1 kg'],
      ['precio', 'Precio', '$189'],
      ['b1', 'Por qué comprarlo (1)', 'Tostado aquí mismo cada semana'],
      ['b2', 'Por qué comprarlo (2)', 'Con canela y piloncillo de verdad'],
      ['b3', 'Por qué comprarlo (3)', 'Envío gratis en la colonia'],
      ['donde', 'Dónde lo encuentran', 'Calle Juárez 14 o por WhatsApp'],
    ],
    photo: true, mood: 'alegre', theme: 'solar',
  },
  promo: {
    icon: '🏷️', name: 'Una promoción', hint: 'Un descuento con fecha límite.', for: 'comercios',
    fields: [
      ['oferta', 'Qué está en oferta', 'Cortes de cabello'],
      ['descuento', 'Descuento', '30%'],
      ['vigencia', 'Hasta cuándo', 'este sábado'],
      ['negocio', 'Tu negocio', 'Barbería El Güero'],
      ['donde', 'Dónde', 'Av. Hidalgo 210'],
    ],
    photo: true, mood: 'urgente', theme: 'rosa',
  },
  tips: {
    icon: '💡', name: 'Tips o consejos', hint: 'Tres consejos de lo que sabes hacer.', for: 'creadores',
    fields: [
      ['tema', 'Tema', 'ahorrar en el súper'],
      ['t1', 'Tip 1', 'Haz la lista con lo que ya tienes en casa'],
      ['t2', 'Tip 2', 'Compra la fruta de temporada'],
      ['t3', 'Tip 3', 'Compara el precio por kilo y no por paquete'],
      ['cuenta', 'Tu cuenta', '@ahorraconana'],
    ],
    mood: 'calma', theme: 'oceano',
  },
  viral: {
    icon: '⚡', name: 'Dato viral con IA', hint: 'Escribe un tema y la IA arma el guion con datos.', for: 'creadores', ai: true,
    fields: [['tema', 'Tema', 'Por qué los tardígrados sobreviven al espacio'], ['cuenta', 'Tu cuenta', '@cienciaviral']],
    mood: 'asombro', theme: 'rayo',
  },
};

// One sentence per scene: the engine splits the script on line breaks and on ". ", "! ", "? ".
// A period inside a phrase ("Av. Hidalgo") becomes a one-dot leader, which looks the same but doesn't split it.
const one = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/([.!?])\s+(?=\S)/g, (m, c) => (c === '.' ? '\u2024 ' : ', '));
const clean = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, typeof v === 'string' ? one(v) : v]));

// lines: [{ text, show, headline?, value?, label?, secs? }] → a project the engine can draw and export.
export function project(lines, { id, title, mood, theme, look = 'limpio', photo = null, photoAt = -1, refs } = {}) {
  const rows = lines.filter((l) => l?.text).map((l) => ({ ...l, text: one(l.text) }));
  const p = {
    id: id || `rl-${Date.now().toString(36)}`, title: title || rows[0]?.text || 'Reel',
    hook: rows[0].text, script: rows.slice(1, -1).map((l) => l.text).join('\n'), cta: rows.at(-1).text,
    motion: 'simple', mood, look, theme, refs,
    board: rows.map((l, i) => ({ kind: i === 0 ? 'hook' : i === rows.length - 1 ? 'cta' : 'icon', icon: 'spark', ...l })),
  };
  p.score = autoScore(p, mood);
  p.times = phraseTimes(p);
  p.photo = photo; p.photoAt = photoAt;
  return p;
}

export const lengthOf = (p) => Math.round(videoLength(p.times));
export const aligned = (p) => phrases(p).length === p.board.length;

export function build(kind, fields, { photo = null } = {}) {
  const f = clean(fields), r = RECIPES[kind];
  const opts = { mood: r.mood, theme: f.theme || r.theme, photo };
  if (kind === 'producto') {
    const lines = [
      { text: `¿Buscas ${f.producto}?`, show: 'pregunta' },
      { text: `Te presento ${f.producto}`, show: photo ? 'foto' : 'titular', headline: f.producto },
      { text: f.b1, show: 'palabras' },
      { text: f.b2, show: 'titular' },
      { text: f.b3, show: 'dato', headline: f.b3 },
      { text: `Hoy por solo ${f.precio}`, show: 'cifra', value: f.precio, label: f.producto },
      { text: `Encuéntralo en ${f.donde}`, show: 'pausa', headline: '¡Pídelo ya!' },
    ];
    return project(lines, { ...opts, title: f.producto, photoAt: 1 });
  }
  if (kind === 'promo') {
    const lines = [
      { text: `Esto sólo dura hasta ${f.vigencia}`, show: 'pausa', headline: '¡Oferta!' },
      { text: `${f.oferta} en ${f.negocio}`, show: photo ? 'foto' : 'titular', headline: f.oferta },
      { text: `Con ${f.descuento} de descuento`, show: 'cifra', value: f.descuento, label: 'de descuento' },
      { text: `Válido hasta ${f.vigencia}`, show: 'dato', headline: `Válido hasta ${f.vigencia}` },
      { text: `Te esperamos en ${f.donde}`, show: 'titular', headline: f.negocio },
    ];
    return project(lines, { ...opts, title: `${f.descuento} en ${f.oferta}`, photoAt: 1 });
  }
  if (kind === 'tips') {
    const tips = [f.t1, f.t2, f.t3].filter(Boolean);
    const shows = ['palabras', 'titular', 'dato'];
    const lines = [
      { text: `${tips.length} tips para ${f.tema} que sí funcionan`, show: 'cifra', value: String(tips.length), label: `tips para ${f.tema}` },
      ...tips.map((t, i) => ({ text: t, show: shows[i % 3], headline: `Tip ${i + 1}: ${t}` })),
      { text: `Sígueme en ${f.cuenta} para más`, show: 'pausa', headline: f.cuenta },
    ];
    return project(lines, { ...opts, title: `Tips para ${f.tema}` });
  }
  if (kind === 'viral') return sample(f);
  throw new Error(`Receta desconocida: ${kind}`);
}

const viralProject = (out, f) => project(viralLines(out), { mood: 'asombro', theme: 'rayo', title: out.title || f.tema });

// The AI recipe through Rielo's own Worker: the AI is included, the user sets up nothing.
export async function viralRielo(api, fields, token) {
  const f = clean(fields);
  let r;
  try {
    r = await fetch(`${api}/api/generate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fields: f, token: token || undefined }), signal: AbortSignal.timeout(100000) });
  } catch { throw new Error('No se pudo conectar con la IA de Rielo. Revisa tu conexión e intenta otra vez.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || 'La IA no respondió. Intenta otra vez.');
  return viralProject(out, f);
}

// The same recipe through the user's own gateway (prototype settings).
export async function viralAI(cfg, fields, opts = {}) {
  const f = clean(fields);
  return viralProject(await askJson(cfg, viralPrompt(f.tema, f.cuenta), opts), f);
}

// Prototype stand-in for the AI recipe: a finished example with a real reference.
export function sample(f = {}) {
  const lines = [
    { text: '¿Sabías que hay un animal que sobrevive al vacío del espacio?', show: 'pregunta' },
    { text: 'Se llama tardígrado y mide menos de un milímetro', show: 'titular', headline: 'El oso de agua' },
    { text: 'Cuando se seca produce unas proteínas llamadas CAHS', show: 'palabras' },
    { text: 'Esas proteínas forman un gel que protege sus células', show: 'cita', quote: 'Las proteínas CAHS forman un gel que protege la célula durante la desecación' },
    { text: 'Así aguanta años sin agua y revive al mojarse', show: 'dato', headline: 'Años sin agua' },
    { text: `Sígueme en ${f.cuenta || '@cienciaviral'} para más ciencia viral`, show: 'pausa', headline: 'Más ciencia viral' },
  ];
  return project(lines, { mood: 'asombro', theme: 'rayo', title: 'Tardígrados contra el espacio', refs: [{ short: 'Sanchez-Martinez et al., Protein Science (2024)', doi: '10.1002/pro.4941', use: true }] });
}
