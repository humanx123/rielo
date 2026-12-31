// The scripts written by AI: what is asked for and what is accepted. Shared by the Worker and the app (own gateway).
// One answer brings the whole reel: sentences, a drawing plan for each one, two other hooks and the text to publish.
import { TEMPLATES, templateHelp, cleanArt, critique, saidNumbers, grounded, propsIn } from './engine/illus.js';
import { PALETTES, PROP_NAMES } from './engine/props.js';

const FIELDS = {
  producto: ['producto', 'precio', 'b1', 'b2', 'b3', 'donde'],
  promo: ['oferta', 'descuento', 'vigencia', 'negocio', 'donde'],
  tips: ['tema', 't1', 't2', 't3', 'cuenta'],
  viral: ['tema', 'cuenta'],
};
export const KINDS = Object.keys(FIELDS);
const REQUIRED = { producto: ['producto', 'precio'], promo: ['oferta', 'descuento'], tips: ['tema', 't1'], viral: ['tema'] };

/** Only the known fields, short and in one line. Null when something essential is missing. */
export function cleanFields(kind, raw) {
  if (!Object.hasOwn(FIELDS, kind)) return null;
  const f = Object.fromEntries(FIELDS[kind].map((k) => [k, String(raw?.[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, k === 'tema' ? 200 : 90)]));
  return REQUIRED[kind].every((k) => f[k]) ? f : null;
}

const ask = {
  producto: (f) => `Un reel que venda este producto de un negocio pequeño.
Producto: ${f.producto}. Precio: ${f.precio}. Razones para comprarlo: ${[f.b1, f.b2, f.b3].filter(Boolean).join('; ')}. Dónde: ${f.donde}.
Orden: gancho con una situación o antojo que el cliente reconozca, el producto, cada razón contada como algo que se ve o se siente, el precio exacto (${f.precio}) y el cierre, que dice dónde encontrarlo.`,
  promo: (f) => `Un reel para esta promoción de un negocio pequeño.
Oferta: ${f.oferta}. Descuento: ${f.descuento}. Hasta cuándo: ${f.vigencia}. Negocio: ${f.negocio}. Dónde: ${f.donde}.
Orden: gancho con la situación que resuelve la oferta, qué está en oferta y en qué negocio, el descuento exacto (${f.descuento}), hasta cuándo y el cierre, que dice dónde.`,
  tips: (f) => `Un reel con consejos de alguien que sabe del tema.
Tema: ${f.tema}. Consejos: ${[f.t1, f.t2, f.t3].filter(Boolean).join('; ')}. Cuenta: ${f.cuenta || 'la cuenta'}.
Orden: gancho con el problema o el error común, cada consejo en una o dos frases con su porqué, y el cierre, que invita a seguir a ${f.cuenta || 'la cuenta'}.`,
  viral: (f) => `Un reel de divulgación sobre: «${f.tema}». Cuenta: ${f.cuenta || 'la cuenta'}.
Orden: gancho con el hecho más sorprendente, cómo funciona paso a paso, por qué importa, qué falta por saber o cuál es el límite, y el cierre, que invita a seguir a ${f.cuenta || 'la cuenta'}.`,
};
const truth = {
  negocio: 'Usa SÓLO los datos de arriba. No inventes precios, cifras, garantías, horarios, premios, clientes, ingredientes, condiciones («sin cargos», «sin compromiso») ni resultados. No amplíes lo que ofrece: «envío gratis en la colonia» no es «a cualquier colonia» ni «sin cargos». No digas que es «el mejor» ni «el número uno».',
  tips: 'Respeta los consejos tal como los dio la persona. No agregues cifras, estudios ni resultados prometidos.',
  viral: 'Sólo hechos bien establecidos. No tienes acceso a fuentes: no menciones estudios, universidades, instituciones ni fechas de investigaciones, y no des porcentajes ni estadísticas. Una cifra sólo si es un hecho básico e indiscutible (como «tres corazones»). Si dudas de un dato, explica el mecanismo sin números. En salud no prometas: nada «cura», «sana» ni «previene» sin decir que todavía se investiga.',
};
const EXAMPLE = {
  negocio: `{"text":"Tu café de la mañana ya no sabe a nada.","headline":"Café *sin sabor*","t":"globo","a":"persona_triste","say":"¿Otra vez esto?","keyword":"no sabe"}
{"text":"Este se tuesta aquí mismo cada semana.","headline":"Recién *tostado*","t":"rodea","a":"cafe","b":"fuego","ta":"cada semana","keyword":"tuesta"}
{"text":"Y llega gratis a tu puerta en la colonia.","headline":"*Gratis* a tu puerta","t":"tiempo","a":"camion","ta":"la tienda","tb":"tu casa","keyword":"gratis"}`,
  viral: `{"text":"Nacieron sordos. Una inyección les permitió oír.","headline":"Nacieron sordos. *Ahora oyen*","t":"cambio","a":"persona_seria","b":"persona","ta":"no oía","tb":"1 inyección","keyword":"sordos"}
{"text":"Un gen dañado cortaba la señal entre el oído y el cerebro.","headline":"La señal *no llegaba*","t":"contra","a":"oido","b":"cerebro","sign":"x","tb":"gen dañado","keyword":"gen dañado"}
{"text":"Un virus modificado llevó la copia correcta hasta dentro del oído.","headline":"Un virus *mensajero*","t":"entra","a":"virus_bueno","b":"oido","tb":"copia correcta","keyword":"copia correcta"}`,
};

export function guionPrompt(kind, f) {
  const shop = kind === 'producto' || kind === 'promo';
  return `Escribe y dirige un reel vertical de 20 a 40 segundos en español de México.

ENCARGO
${ask[kind](f)}

VERDAD
${truth[shop ? 'negocio' : kind]}

GUION
- De 6 a 8 frases, de 5 a 14 palabras. Cada frase es una escena y cuenta UNA cosa que se puede dibujar. Se lee en voz alta sin trabarse.
- El gancho tiene máximo 12 palabras y es concreto: una escena, un problema o un hecho. Prohibido empezar con «¿Sabías que», «¿Buscas», «Hoy te», «Te presento», «Descubre», «Imagina» o «Increíble».
- Cada frase abre la pregunta que responde la siguiente. Verbos de acción y palabras de todos los días.
- Precios, descuentos y direcciones se escriben con cifras, tal como vienen en el encargo.
- Sin exageraciones («revolucionario», «mágico», «no lo vas a creer»). No empieces dos frases seguidas con la misma palabra.
- La última frase es el cierre. Después del cierre no hay nada más.

DIBUJOS
La app dibuja y anima; tú eliges la metáfora visual de cada frase, que se entienda sin sonido.
"t" es la plantilla:
${templateHelp()}
"a", "b" y los "d" de "items" son dibujos de esta lista, con el nombre exacto: ${PROP_NAMES.join(', ')}.
- "headline": titular de 2 a 5 palabras con *la parte fuerte entre asteriscos*. No copies la frase.
- "ta" y "tb": etiquetas de máximo 3 palabras. "keyword": 1 a 3 palabras literales de la frase.
- No repitas plantilla en dos escenas seguidas ni el mismo par de dibujos. Usa al menos cuatro plantillas distintas.
- Números sólo si la frase los dice.
- El dibujo de la última escena ("a") es el protagonista del reel.
- "pal", los colores: ${Object.entries(PALETTES).map(([k, v]) => `${k} (${v.name})`).join(', ')}.

Ejemplo de calidad de tres escenas (otro tema, no lo copies):
${EXAMPLE[shop || kind === 'tips' ? 'negocio' : 'viral']}

RESPUESTA
Sólo JSON, sin comentarios:
{"title":"máx. 50 caracteres","pal":"…","scenes":[{"text":"…","headline":"…","t":"…","a":"…","b":"…","keyword":"…", y lo que pida la plantilla}],"button":"2 o 3 palabras para el botón final","hooks":["otro gancho con otro ángulo","y otro más"],"post":"texto para publicar el reel: 2 o 3 frases con una pregunta al final","hashtags":["5 palabras sin #"]}`;
}

/** The judge of the fusion: same assignment, several drafts, one better reel. */
export const judgePrompt = (kind, f, drafts) => `${guionPrompt(kind, f)}

ERES EL EDITOR JEFE. Estos ${drafts.length} guionistas ya respondieron el mismo encargo:
${drafts.map((d, i) => `\nBORRADOR ${i + 1}:\n${JSON.stringify(d)}`).join('\n')}

Entrega UN reel mejor que cualquiera de ellos:
1. Elige el gancho más concreto y que más detiene el dedo.
2. Toma las mejores frases y metáforas de cada borrador, sin repetir ideas, y haz que se lean como un solo texto con una sola voz.
3. Reescribe lo que suene a anuncio genérico, a traducción o a relleno.
4. Quita cualquier dato que no esté en el encargo o que sea dudoso, aunque aparezca en varios borradores.
5. Revisa que cada dibujo actúe su frase y que no se repitan plantillas seguidas.
En "hooks" pon los dos mejores ganchos que no usaste. Responde sólo con el JSON.`;

// ── what is accepted ──
const text = (x, n) => String(x ?? '').replace(/[\r\n<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// The model has no sources, so percentages and named studies are almost always made up.
const INVENTED = /\d\s?%|por ciento|seg[uú]n (la|el|un|una) (universidad|instituto|estudio|fda|oms|nasa)|un estudio (de|revel|mostr|encontr)/i;
const CLICHE = /^[¿¡]?\s*(sabias que|buscas|hoy te|te presento|te has preguntado|en este video|preparate|increible|imagina|descubre)/;
const HYPE = /\b(revolucionari[oa]s?|alucinante|magic[oa]s?|no lo vas a creer|cambiara tu vida|milagros[oa]s?|el mejor|la mejor|los mejores|las mejores|numero uno)\b/;
// Conditions a business would have to honour. Only valid when the owner wrote them.
const PROMISES = /\b(sin (?:ningun |ningún )?(?:cargos?|costos?|compromiso|comision(?:es)?|intereses|filas?|esperas?|cita)|garanti\w*|gratis|gratuit\w*|regal\w*|devoluci\w*|reembols\w*|cualquier (?:colonia|lugar|parte|zona|corte|producto)|todo mexico|todo el pais|24 horas|en minutos|el mismo dia|cupos? limitados?|ultim[oa]s (?:piezas|lugares)|clientes (?:felices|satisfechos)|hecho a mano|organic[oa]s?|natural(?:es)?|certificad\w*)\b/g;
/** Promises in a sentence that are not in the owner's data. */
export const promised = (s, given) => (plain(s).match(PROMISES) || []).filter((x) => !plain(given).includes(x));
const digits = (s) => (String(s).match(/\d+(?:[.,]\d+)*/g) || []).map((x) => x.replace(/[.,]/g, ''));

/** What can be improved in a script, one entry per weakness. Used to compare drafts. */
export function scriptIssues(lines) {
  const bad = [], n = (s) => s.split(/\s+/).length;
  if (CLICHE.test(plain(lines[0].text))) bad.push('gancho gastado');
  if (n(lines[0].text) > 14) bad.push('gancho largo');
  lines.forEach((l, i) => {
    if (n(l.text) > 18) bad.push(`frase ${i + 1} larga`);
    if (HYPE.test(plain(l.text))) bad.push(`frase ${i + 1} exagera`);
    if (i && plain(l.text).split(' ')[0] === plain(lines[i - 1].text).split(' ')[0]) bad.push(`frase ${i + 1} empieza igual`);
  });
  if (lines.length < 5) bad.push('muy corto');
  return bad;
}

/** The model's answer → { title, pal, button, lines, hooks, post, hashtags, score }. Throws when it can't be used. Lower score is better. */
export function guion(out, kind, f) {
  const given = Object.values(f).join(' '), shop = kind === 'producto' || kind === 'promo';
  // «…, sin cargos extra.» → the clause goes, the sentence stays.
  const honest = (s) => (shop && promised(s, given).length ? s.split(/,\s+/).filter((c, i) => !i || !promised(c, given).length).join(', ').replace(/[^.!?]$/, '$&.') : s);
  const raw = (Array.isArray(out?.scenes) ? out.scenes : Array.isArray(out?.lines) ? out.lines : []).filter((s) => text(s?.text, 160)).slice(0, 9).map((s) => ({ ...s, text: honest(text(s.text, 160)) }));
  if (raw.length < 3) throw new Error('La IA no devolvió un guion válido. Intenta otra vez.');
  const known = saidNumbers(given), n = raw.length;
  const invented = (s) => (kind === 'viral' ? INVENTED.test(s) : !grounded(s, known)) || (shop && promised(s, given).length > 0);
  if (raw.some((s) => invented(`${s.text} ${s.headline || ''}`))) throw new Error(shop ? 'El guion traía cifras o promesas que no están en tus datos. Intenta otra vez.' : 'El guion traía cifras o fuentes sin comprobar. Intenta otra vez.');
  const all = raw.map((s) => text(s.text, 160)).join(' '), must = kind === 'producto' ? f.precio : kind === 'promo' ? f.descuento : '';
  const shown = digits(raw.map((s) => `${s.text} ${s.headline || ''} ${s.value || ''}`).join(' '));
  if (!digits(must).every((d) => shown.includes(d))) throw new Error(`Al guion le faltó «${must}». Intenta otra vez.`);

  const said = saidNumbers(`${all} ${given}`);
  const lines = raw.map((s, i) => {
    const l = { text: text(s.text, 160), headline: text(s.headline ?? s.head, 60), keyword: text(s.keyword, 40) };
    const art = cleanArt({ ...s, head: l.headline }, l, said);
    if (art) l.art = art;
    if (art?.b && art.b === art.a && !['conteo', 'barras'].includes(art.t)) { art.t = 'solo'; delete art.b; }
    // The same lone drawing twice in a row looks frozen: bring in another one from the sentence, or at least another effect.
    const prev = i && raw[i - 1].art;
    if (art?.t === 'solo' && prev?.t === 'solo' && prev.a === art.a && i < n - 1) {
      const b = propsIn(l.text).find((x) => x !== art.a);
      if (b) Object.assign(art, { t: ['rodea', 'lupa', 'entra'][i % 3], ...(i % 3 === 2 ? { a: b, b: art.a } : { b }) }); else art.fx = ['ondas', 'destellos', 'latido'][i % 3];
    }
    s.art = art;
    if (l.art?.t === 'numero') { l.show = 'cifra'; l.value = l.art.value; l.label = l.art.ta; } else l.show = i === n - 1 ? 'pausa' : /^¿/.test(l.text) && !i ? 'pregunta' : ['titular', 'palabras', 'dato'][i % 3];
    l.headline = l.headline.replace(/[*_]/g, '') || undefined;
    if (!l.keyword) delete l.keyword;
    return l;
  });
  // The price or the discount is always shown big, whatever the model planned for that sentence.
  const at = must ? lines.findIndex((l) => digits(must).every((d) => digits(l.text).includes(d))) : -1;
  if (/\d/.test(must) && at > 0 && at < n - 1 && must.length <= 12 && !lines.some((l) => l.art?.t === 'numero')) {
    Object.assign(lines[at], { art: { t: 'numero', a: 'etiqueta', value: must, head: lines[at].art?.head }, show: 'cifra', value: must });
  }
  const weak = critique(lines, raw.map((s) => (s.t && Object.hasOwn(TEMPLATES, s.t) ? { t: s.t, a: s.a, b: s.b } : {})));
  const issues = scriptIssues(lines), safe = (s) => s && !invented(s) && !HYPE.test(plain(s));
  const pal = plain(out.pal || '').trim();
  return {
    title: text(out.title, 60) || lines[0].text.slice(0, 60),
    pal: Object.hasOwn(PALETTES, pal) ? pal : undefined,
    button: text(out.button, 22) || undefined,
    lines,
    hooks: (Array.isArray(out.hooks) ? out.hooks : []).map((h) => text(h, 120)).filter((h) => safe(h) && h !== lines[0].text).slice(0, 3),
    post: safe(text(out.post, 600)) ? text(out.post, 600) : '',
    hashtags: (Array.isArray(out.hashtags) ? out.hashtags : []).map((h) => plain(h).replace(/[^a-z0-9]/g, '')).filter((h) => h.length > 2).slice(0, 5),
    score: (weak.length / (n - 1)) * 6 + issues.length * 2 + (n < 5 ? 4 : 0), // per scene, so a longer reel is not worse for being longer
  };
}
