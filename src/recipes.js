// Recipes: a short form becomes a finished reel, with no AI and at no cost. The AI can rewrite any of them (guionRielo);
// "Dato viral" needs it and shows a sample until then.
import { phrases, phraseTimes, videoLength } from './engine/scenes.js';
import { autoScore } from './engine/music.js';
import { askJson } from './engine/llm.js';
import { guionPrompt, guion } from './prompt.js';
import { propsIn } from './engine/illus.js';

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
    photo: true, mood: 'alegre', theme: 'solar', pal: 'fuego', hero: 'bolsa',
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
    photo: true, mood: 'urgente', theme: 'rosa', pal: 'violeta', hero: 'etiqueta',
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
    mood: 'calma', theme: 'oceano', pal: 'esmeralda', hero: 'foco',
  },
  viral: {
    icon: '⚡', name: 'Dato viral con IA', hint: 'Escribe un tema y la IA arma el guion.', for: 'creadores', ai: true, pal: 'noche', hero: 'lupa',
    fields: [['tema', 'Tema', 'Por qué los tardígrados sobreviven al espacio'], ['cuenta', 'Tu cuenta', '@cienciaviral']],
    mood: 'asombro', theme: 'rayo',
  },
};

// One sentence per scene: the engine splits the script on line breaks and on ". ", "! ", "? ".
// A period inside a phrase ("Av. Hidalgo") becomes a one-dot leader, which looks the same but doesn't split it;
// after "!" and "?" an invisible word joiner does the same.
const one = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/([.!?])\s+(?=\S)/g, (m, c) => (c === '.' ? '\u2024 ' : `${c}\u2060 `));
const clean = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, typeof v === 'string' ? one(v) : v]));

// lines: [{ text, show, art?, headline?, value?, label?, button?, photo? }] → a project the engine can time and export.
// `show` is the scene in the Letras format and `art` in Ilustrado; dress() picks one.
export function project(lines, { id, title, mood, theme, pal, hero, look = 'limpio', refs, hooks, post, hashtags } = {}) {
  const rows = lines.filter((l) => l?.text).map((l) => ({ ...l, text: one(l.text) }));
  const p = {
    id: id || `rl-${Date.now().toString(36)}`, title: title || rows[0]?.text || 'Reel',
    hook: rows[0].text, script: rows.slice(1, -1).map((l) => l.text).join('\n'), cta: rows.at(-1).text,
    motion: 'simple', mood, look, theme, pal, hero, refs, hooks, post, hashtags,
    board: rows.map((l, i) => ({ kind: i === 0 ? 'hook' : i === rows.length - 1 ? 'cta' : 'icon', icon: 'spark', ...l })),
  };
  p.score = autoScore(p, mood);
  p.times = phraseTimes(p);
  return p;
}

/** The project ready to draw in one format, plus the options for the engine: the photo goes on its scene. */
export function dress(p, formato, { photo = null, pal } = {}) {
  const art = formato === 'ilustrado';
  const board = p.board.map(({ show, ...s }) => (art ? { ...s, icon: p.hero || 'lupa' } : { ...s, show: s.photo && photo ? 'foto' : show || 'titular' }));
  const images = [], at = board.findIndex((s) => s.photo);
  if (photo && at >= 0) images[at] = photo;
  return { proj: { ...p, board, motion: art ? 'ilustrado' : 'simple', pal: pal || p.pal }, images };
}

export const lengthOf = (p) => Math.round(videoLength(p.times));
export const aligned = (p) => phrases(p).length === p.board.length;

export function build(kind, fields) {
  const f = clean(fields), r = RECIPES[kind];
  const opts = { mood: r.mood, theme: r.theme, pal: r.pal };
  const drawing = (text, otherwise) => propsIn(text || '')[0] || otherwise;
  if (kind === 'producto') {
    const it = drawing(f.producto, r.hero), n = [f.b1, f.b2, f.b3].filter(Boolean).length;
    const why = (text, i) => { const d = drawing(text, ''); return { text, art: d && d !== it ? { t: ['entra', 'rodea', 'contra'][i], a: d, b: it, ...(i === 2 ? { a: it, b: d, sign: '+' } : {}) } : { t: 'solo', a: it, fx: ['destellos', 'ondas', 'latido'][i] } }; };
    return project([
      { text: `Mira lo que te llevas por ${f.precio}`, show: 'titular', art: { t: 'contra', a: 'persona_asombrada', b: it, sign: '>', head: `Mira *lo que trae*` } },
      { text: f.producto, show: 'titular', headline: f.producto, photo: true, art: { t: 'solo', a: it, fx: 'destellos', head: `*${f.producto.replace(/\s+(de|con)\s+\d.*$/i, '').split(' ').slice(0, 5).join(' ')}*` } },
      { ...why(f.b1, 0), show: 'palabras' },
      { ...why(f.b2, 1), show: 'titular' },
      { ...why(f.b3, 2), show: 'dato', headline: f.b3 },
      { text: `Todo por ${f.precio}`, show: 'cifra', value: f.precio, label: f.producto, art: { t: 'numero', a: 'etiqueta', value: f.precio, head: '*Todo* por' } },
      { text: `Encuéntralo en ${f.donde}`, show: 'pausa', headline: '¡Pídelo ya!', button: 'Pídelo hoy', art: { t: 'solo', a: it } },
    ], { ...opts, hero: it, title: f.producto, hooks: [n > 1 && `${n} razones para probar ${f.producto}`, `Esto es lo que trae ${f.producto}`].filter(Boolean) });
  }
  if (kind === 'promo') {
    const it = drawing(f.oferta, drawing(f.negocio, r.hero));
    return project([
      { text: `Esto sólo dura hasta ${f.vigencia}`, show: 'pausa', headline: '¡Oferta!', art: { t: 'solo', a: 'megafono', fx: 'ondas', head: 'Corre, *se acaba*' } },
      { text: `${f.oferta} en ${f.negocio}`, show: 'titular', headline: f.oferta, photo: true, art: { t: 'entra', a: it, b: 'tienda', head: `*${f.oferta}*` } },
      { text: `Con ${f.descuento} de descuento`, show: 'cifra', value: f.descuento, label: 'de descuento', art: { t: 'numero', a: 'etiqueta', value: f.descuento, head: '*Descuento* de' } },
      { text: `Válido hasta ${f.vigencia}`, show: 'dato', headline: `Válido hasta ${f.vigencia}`, art: { t: 'solo', a: 'calendario', fx: 'alerta', head: `Hasta *${f.vigencia}*` } },
      { text: `Te esperamos en ${f.donde}`, show: 'titular', headline: f.negocio, button: 'Aparta tu lugar', art: { t: 'solo', a: 'tienda' } },
    ], { ...opts, hero: it, title: `${f.descuento} en ${f.oferta}`, hooks: [`${f.descuento} menos en ${f.oferta}`, `Aparta la fecha: ${f.vigencia}`] });
  }
  if (kind === 'tips') {
    const tips = [f.t1, f.t2, f.t3].filter(Boolean), it = drawing(f.tema, r.hero), shows = ['palabras', 'titular', 'dato'];
    return project([
      { text: `${tips.length} tips para ${f.tema} que sí funcionan`, show: 'cifra', value: String(tips.length), label: `tips para ${f.tema}`, art: { t: 'numero', a: it, value: String(tips.length), ta: 'tips', head: `*Guarda* este reel` } },
      ...tips.map((t, i) => ({ text: t, show: shows[i % 3], headline: `Tip ${i + 1}: ${t}`, art: { t: ['lupa', 'rodea', 'contra'][i], a: i === 2 ? drawing(t, it) : it, b: i === 2 ? 'bien' : drawing(t, 'bien') === it ? 'bien' : drawing(t, 'bien'), sign: '>', head: `Tip *${i + 1}*` } })),
      { text: `Sígueme en ${f.cuenta} para más`, show: 'pausa', headline: f.cuenta, button: 'Sígueme', art: { t: 'solo', a: it } },
    ], { ...opts, hero: it, title: `Tips para ${f.tema}`, hooks: [`Guarda esto si quieres ${f.tema}`, `Antes de ${f.tema}, mira esto`] });
  }
  if (kind === 'viral') return sample(f);
  throw new Error(`Receta desconocida: ${kind}`);
}

// The AI's script as a project. The second scene presents what is sold, so it takes the photo.
export function aiProject(kind, out) {
  const r = RECIPES[kind], lines = out.lines.map((l, i) => ({ ...l, ...(r.photo && i === 1 ? { photo: true } : {}) }));
  Object.assign(lines.at(-1), { headline: lines.at(-1).headline || lines.at(-1).text, button: out.button });
  return project(lines, { mood: r.mood, theme: r.theme, pal: out.pal || r.pal, hero: lines.at(-1).art?.a || r.hero, title: out.title, hooks: out.hooks, post: out.post, hashtags: out.hashtags });
}

/** A script through Rielo's own Worker: the AI is included, the user sets up nothing. With a buyer code, several models write it. */
export async function guionRielo(api, kind, fields, token) {
  let r;
  try {
    r = await fetch(`${api}/api/generate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, fields, token: token || undefined }), signal: AbortSignal.timeout(110000) });
  } catch { throw new Error('No se pudo conectar con la IA de Rielo. Revisa tu conexión e intenta otra vez.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || 'La IA no respondió. Intenta otra vez.');
  return Object.assign(aiProject(kind, out), { fusion: out.fusion });
}

/** The same through the user's own gateway (advanced settings). */
export async function guionPropio(cfg, kind, fields, opts = {}) {
  return aiProject(kind, guion(await askJson(cfg, guionPrompt(kind, fields), opts), kind, fields));
}

// What "Dato viral" shows before the AI writes: a finished example with a real reference.
export function sample(f = {}) {
  return project([
    { text: 'Este animal aguanta el vacío del espacio', show: 'pregunta', art: { t: 'contra', a: 'tardigrado', b: 'galaxia', sign: '>', head: 'Sobrevive *en el espacio*' } },
    { text: 'Se llama tardígrado y mide menos de un milímetro', show: 'titular', headline: 'El oso de agua', art: { t: 'lupa', a: 'tardigrado', b: 'agua', ta: 'tardígrado', head: 'El *oso de agua*' } },
    { text: 'Cuando se seca produce unas proteínas llamadas CAHS', show: 'palabras', art: { t: 'cambio', a: 'agua', b: 'proteina', ta: 'se seca', tb: 'CAHS', head: 'Se seca y *se arma*' } },
    { text: 'Esas proteínas forman un gel que protege sus células', show: 'cita', quote: 'Las proteínas CAHS forman un gel que protege la célula durante la desecación', art: { t: 'rodea', a: 'celula', b: 'proteina', ta: 'gel protector', head: 'Un gel *guardaespaldas*' } },
    { text: 'Así aguanta años sin agua y revive al mojarse', show: 'dato', headline: 'Años sin agua', art: { t: 'tiempo', a: 'reloj', ta: 'seco', tb: 'revive', head: '*Años* sin agua' } },
    { text: `Sígueme en ${f.cuenta || '@cienciaviral'} para más ciencia viral`, show: 'pausa', headline: 'Más ciencia viral', button: 'Sígueme', art: { t: 'solo', a: 'tardigrado' } },
  ], { mood: 'asombro', theme: 'rayo', pal: 'noche', hero: 'tardigrado', title: 'Tardígrados contra el espacio', refs: [{ short: 'Sanchez-Martinez et al., Protein Science (2024)', doi: '10.1002/pro.4941', use: true }] });
}
