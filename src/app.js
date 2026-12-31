// The simple app: recipe → five fields → style → MP4. The free quota lives in this browser; paid reels in the Worker (shop.js).
import { THEMES, W, H, drawFrame } from './engine/renderer.js';
import { TEMPLATES, fillArt, autoArt } from './engine/illus.js';
import { PALETTES, PROP_NAMES } from './engine/props.js';
import { exportMp4, canExport } from './engine/exporter.js';
import { PACKS, PACK_SECS, planOf, check, spend, left, resetLabel, reasonText, price, looksOf, LOOK_ORDER } from './plans.js';
import { LOOKS as ESTILOS } from './engine/looks.js';
import { publicar } from './publish.js';
import { loadReels, guardar, cambiar, quitar, ESTADOS } from './production.js';
import { RECIPES, build, project, dress, guionPropio, guionRielo, lengthOf } from './recipes.js';
import { load, save } from './account.js';
import { modo, comprar, saldo, gastar, reclamar, codigo, ponCodigo } from './shop.js';
import { player } from './demo.js';
import { API } from './api.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SETTINGS = 'rielo.settings';
const cfgStore = { ...{ formato: 'ilustrado', pal: null, theme: null, look: 'limpio', music: 'si', baseUrl: '', apiKey: '' }, ...JSON.parse(localStorage.getItem(SETTINGS) || '{}') };
const keep = () => localStorage.setItem(SETTINGS, JSON.stringify(cfgStore));

let state = load();
let kind = 'producto';
let photo = null; // ImageBitmap of the product photo
let aiProject = null; // last script written by the AI for this recipe; null = the recipe's own script
let proj = null;
let scenes = null; // manual edits of the scenes; null = follow the recipe or the AI script
const SHOWS = [['titular', 'Titular'], ['pregunta', 'Pregunta'], ['palabras', 'Palabras'], ['cifra', 'Cifra'], ['dato', 'Dato'], ['cita', 'Cita'], ['foto', 'Foto'], ['pausa', 'Pausa']];
const PLANTILLAS = { solo: 'Un dibujo', contra: 'Uno y otro', entra: 'Entra en', cambio: 'Se transforma', choque: 'Chocan', escudo: 'Lo protege', rodea: 'Lo rodean', lupa: 'Con lupa', conteo: 'Conteo', numero: 'Cifra grande', barras: 'Barras', pasos: 'Pasos', lista: 'Lista', tiempo: 'Línea de tiempo', globo: 'Dice algo' };
const ACENTOS = { bebe: 'bebé', cientifica: 'científica', corazon: 'corazón', rinon: 'riñón', estomago: 'estómago', oido: 'oído', testiculo: 'testículo', embrion: 'embrión', celula: 'célula', celula_t: 'célula T', celula_mala: 'célula mala', globulo_rojo: 'glóbulo rojo', adn: 'ADN', proteina: 'proteína', molecula: 'molécula', maquina: 'máquina', termometro: 'termómetro', raton: 'ratón', arbol: 'árbol', microplasticos: 'microplásticos', telefono: 'teléfono', cafe: 'café', fabrica: 'fábrica', lapiz: 'lápiz', explosion: 'explosión', camion: 'camión', balon: 'balón', megafono: 'megáfono', tardigrado: 'tardígrado' };
const DIBUJOS = PROP_NAMES.map((n) => [n, (ACENTOS[n] || n).replace(/^./, (c) => c.toUpperCase()).replace(/_/g, ' ')]).sort((a, b) => a[1].localeCompare(b[1], 'es'));
const ilustrado = () => cfgStore.formato === 'ilustrado';
const MIN_ESCENAS = 3, MAX_ESCENAS = 12;

let tienda = null; // 'live' | 'test' | null while payments are closed
let cobro = null; // id of the download being charged; kept until it succeeds, so a retry is not charged twice
// Paid reels are on by default when there are any. The preview and the export follow it.
const esPago = () => state.packs > 0 && $('#usar-paquete').checked;

const marca = (ctx) => {
  ctx.save();
  ctx.font = '800 40px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const text = '⚡ Hecho con Rielo', w = ctx.measureText(text).width + 60;
  ctx.fillStyle = 'rgba(10,15,60,.78)';
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 150, w, 70, 35); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.fillText(text, W / 2, H - 114);
  ctx.restore();
};
const view = player($('#preview'), { scale: 0.5, overlay: (ctx) => { if (!esPago()) marca(ctx); } });

// ── header: today's quota ──
function renderQuota() {
  state = load();
  const l = left(state), p = planOf(state);
  const bolts = Array.from({ length: Math.min(l.daily, 15) }, (_, i) => `<i class="${i < l.daily - l.day ? 'usado' : ''}"></i>`).join('');
  $('#cuota').innerHTML = `<span class="plan-chip">${esc(p.name)}</span>
    <span class="medidor" aria-hidden="true">${bolts}</span>
    <span>Hoy te quedan <b>${l.day}</b> de ${l.daily} gratis${l.packs ? ` y <b>${l.packs}</b> de paquete` : ''}. Se reinicia en ${resetLabel()}.</span>`;
  $('#paquete-campo').hidden = !l.packs;
}

// ── step 1: recipes ──
function renderRecipes() {
  $('#recetas').innerHTML = Object.entries(RECIPES).map(([id, r]) => `<button type="button" class="receta" role="radio" aria-checked="${id === kind}" data-k="${id}">
    ${r.ai ? '<span class="ia">IA</span>' : ''}<span class="ico" aria-hidden="true">${r.icon}</span><strong>${esc(r.name)}</strong><small>${esc(r.hint)}</small></button>`).join('');
}
$('#recetas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]');
  if (!b || b.dataset.k === kind) return;
  kind = b.dataset.k; aiProject = null; cfgStore.theme = null; cfgStore.pal = null; scenes = null;
  renderRecipes(); renderFields(); renderStyle(); renderScenes(); refresh();
});

// ── step 2: fields ──
function renderFields() {
  const r = RECIPES[kind];
  $('#receta-hint').textContent = r.ai ? 'Escribe el tema y tu cuenta. La IA arma el guion y tú lo revisas.' : 'Ya viene un ejemplo: cámbialo por los datos de tu negocio.';
  $('#campos').innerHTML = r.fields.map(([id, label, ph]) => `<label class="campo"><span>${esc(label)}</span><input name="${id}" value="${esc(ph)}" maxlength="90" /></label>`).join('');
  $('#foto-campo').hidden = !r.photo;
  renderIa();
}
function renderIa(nota) {
  $('#ia-btn').textContent = aiProject ? '⚡ Escribir otra versión' : RECIPES[kind].ai ? '⚡ Escribir el guion con IA' : '⚡ Mejorar el guion con IA';
  $('#ia-quitar').hidden = !aiProject || !!RECIPES[kind].ai;
  $('#ia-nota').textContent = nota || (cfgStore.baseUrl ? 'Se usará el motor de IA de los ajustes.'
    : aiProject ? 'Revisa los datos antes de publicar. Descargar un reel con IA usa un reel de paquete.'
      : codigo() ? 'Varios modelos escriben a la vez y un juez arma el mejor guion. Incluye 3 guiones por cada reel de paquete.'
        : 'Probarlo es gratis, con un límite diario. Descargar un reel con IA usa un reel de paquete.');
}
const fields = () => Object.fromEntries([...document.querySelectorAll('#campos input')].map((i) => [i.name, i.value.trim() || i.defaultValue]));

$('#foto').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  photo = f ? await createImageBitmap(f).catch(() => null) : null;
  if (f && !photo) say('No se pudo leer esa imagen. Prueba con una foto JPG o PNG.', true);
  refresh();
});

$('#ia-btn').addEventListener('click', async () => {
  const b = $('#ia-btn'), k = kind, propio = !!cfgStore.baseUrl, fusion = !propio && !!codigo();
  // What is happening, at the pace it usually takes.
  const pasos = fusion ? [[0, 'Varios modelos escriben a la vez…'], [22, 'El juez une lo mejor de cada uno…'], [50, 'Revisando los datos…']] : [[0, 'Escribiendo el guion…'], [15, 'Eligiendo los dibujos…'], [35, 'Ya casi…']];
  const t0 = Date.now(), paso = () => { b.textContent = pasos.findLast(([s]) => Date.now() - t0 >= s * 1000)[1]; };
  b.disabled = true; $('#recetas').inert = true; paso(); const reloj = setInterval(paso, 1000);
  let nota;
  try {
    aiProject = propio ? await guionPropio({ baseUrl: cfgStore.baseUrl, apiKey: cfgStore.apiKey, model: 'auto', timeout: 90 }, k, fields()) : await guionRielo(API, k, fields(), codigo());
    scenes = null;
    nota = `Guion listo${aiProject.fusion ? `: lo mejor de ${aiProject.fusion} modelos` : ''}. Revisa los datos antes de publicar. Descargarlo usa un reel de paquete.`;
    renderScenes(); refresh();
  } catch (err) { nota = err.message; } finally { clearInterval(reloj); b.disabled = false; $('#recetas').inert = false; renderIa(nota); }
});
$('#ia-quitar').addEventListener('click', () => { aiProject = null; scenes = null; renderIa(); renderScenes(); refresh(); });

// ── step 3: style ──
// The saved style, or Limpio when the current plan no longer includes it.
const effLook = () => (new Set(looksOf(load())).has(cfgStore.look) ? cfgStore.look : 'limpio');
function renderStyle() {
  const theme = cfgStore.theme || RECIPES[kind].theme, pal = cfgStore.pal || proj?.pal || RECIPES[kind].pal;
  $('#formatos').innerHTML = [['ilustrado', 'Ilustrado', 'Dibujos que actúan cada frase'], ['letras', 'Letras', 'Texto en movimiento']].map(([id, n, d]) => `<button type="button" class="formato" role="radio" aria-checked="${id === cfgStore.formato}" data-formato="${id}"><canvas data-mini="${id}" width="162" height="288" aria-hidden="true"></canvas><span><strong>${n}</strong><small>${d}</small></span></button>`).join('');
  $('#looks-grupo').hidden = ilustrado();
  $('#colores').innerHTML = ilustrado() ? Object.entries(PALETTES).map(([id, t]) => `<button type="button" class="color" role="radio" aria-checked="${id === pal}" aria-label="${esc(t.name)}" title="${esc(t.name)}" data-pal="${id}"
    style="background: linear-gradient(135deg, ${t.stops[0]} 0 50%, ${t.a1} 50% 75%, ${t.a2} 75%)"></button>`).join('') : Object.entries(THEMES).map(([id, t]) => `<button type="button" class="color" role="radio" aria-checked="${id === theme}" aria-label="${esc(t.name)}" title="${esc(t.name)}" data-theme="${id}"
    style="background: linear-gradient(135deg, ${t.bg} 0 45%, ${t.accent} 45% 75%, ${t.glow2} 75%)"></button>`).join('');
  const alcance = new Set(looksOf(load()));
  const look = (id) => { const ok = alcance.has(id); return `<button type="button" class="look${ok ? '' : ' bloqueado'}" role="radio" aria-checked="${id === effLook()}" data-look="${id}" ${ok ? '' : 'aria-disabled="true"'}><canvas data-mini="look:${id}" width="108" height="192" aria-hidden="true"></canvas><span>${esc(ESTILOS[id]?.name || id)}</span></button>`; };
  const faltan = LOOK_ORDER.filter((id) => !alcance.has(id));
  $('#looks').innerHTML = `<div class="looks">${LOOK_ORDER.filter((id) => alcance.has(id)).map(look).join('')}</div>${faltan.length ? `<details><summary>Ver ${faltan.length} estilos que vienen</summary><div class="looks">${faltan.map(look).join('')}</div></details>` : ''}`;
  $('#looks details')?.addEventListener('toggle', pintarMinis);
  $('#musica').innerHTML = [['si', '🎵 Con música'], ['no', 'Sin música']].map(([id, n]) => `<button type="button" class="opcion" role="radio" aria-checked="${id === cfgStore.music}" data-music="${id}">${n}</button>`).join('');
}
// Thumbnails: the user's own first scene in each format and look. Drawn when the browser is idle.
let minis = 0;
function pintarMinis() {
  clearTimeout(minis);
  minis = setTimeout(() => {
    for (const c of document.querySelectorAll('[data-mini]')) {
      if (!c.offsetParent) continue;
      const m = c.dataset.mini, look = m.startsWith('look:') ? m.slice(5) : effLook(), d = vestir(m === 'ilustrado' ? 'ilustrado' : 'letras'), g = c.getContext('2d');
      g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
      drawFrame(g, d.proj, (d.proj.times[0]?.end || 2) * 0.75, { theme: cfgStore.theme || d.proj.theme, look, images: d.images });
    }
  }, 60);
}
document.querySelector('.paso:nth-of-type(3)').addEventListener('click', (e) => {
  const t = e.target.closest('[data-formato],[data-pal],[data-theme],[data-look],[data-music]');
  if (!t) return;
  if (t.dataset.formato) cfgStore.formato = t.dataset.formato;
  if (t.dataset.pal) cfgStore.pal = t.dataset.pal;
  if (t.dataset.theme) cfgStore.theme = t.dataset.theme;
  if (t.dataset.look) {
    if (!new Set(looksOf(load())).has(t.dataset.look)) { say('Ese estilo llegará con los planes mensuales.', true); return; }
    cfgStore.look = t.dataset.look;
  }
  if (t.dataset.music) cfgStore.music = t.dataset.music;
  keep(); renderStyle(); if (t.dataset.formato) renderScenes(); refresh();
});

// ── preview ──
let timer = 0;
$('#form').addEventListener('input', (e) => {
  if (!e.target.closest('#campos')) return;
  if (aiProject) { renderIa('Cambiaste los datos: corrige las escenas o escribe otra versión.'); return; }
  scenes = null;
  clearTimeout(timer); timer = setTimeout(() => { renderScenes(); refresh(); }, 350);
});
$('#form').addEventListener('submit', (e) => e.preventDefault());
$('#preview').addEventListener('click', () => (view.paused ? view.play() : view.pause()));

// The project the recipe or the AI would make, before any manual scene edits.
const baseProj = () => aiProject || build(kind, fields());
function current() {
  const base = baseProj();
  return scenes ? project(scenes, base) : base;
}
// The current project ready to draw, with the photo and the colours chosen.
const vestir = (formato = cfgStore.formato) => dress(proj, formato, { photo, pal: cfgStore.pal });
const artOf = (s, i, n) => fillArt(s.art || autoArt({ ...s, icon: baseProj().hero }, i, n), s);
const opciones = (list, now) => list.map(([v, n]) => `<option value="${v}"${v === now ? ' selected' : ''}>${esc(n)}</option>`).join('');
function renderScenes() {
  const rows = scenes || baseProj().board, n = rows.length;
  const tipo = (s, i) => {
    if (!ilustrado()) return `<select data-f="show" aria-label="Tipo de la escena ${i + 1}">${opciones(SHOWS, s.photo && photo ? 'foto' : s.show)}</select>`;
    const a = artOf(s, i, n), dos = TEMPLATES[a.t].need.includes('b'), fin = i === n - 1;
    if (s.photo && photo) return '<span class="nota">Tu foto</span>';
    return `${fin ? '' : `<select data-f="t" aria-label="Animación de la escena ${i + 1}">${opciones(Object.entries(PLANTILLAS), a.t)}</select>`}
      ${!fin && a.items && ['pasos', 'lista'].includes(a.t) ? '' : `<select data-f="a" aria-label="Dibujo de la escena ${i + 1}">${opciones(DIBUJOS, a.a)}</select>`}
      ${dos && !fin ? `<select data-f="b" aria-label="Segundo dibujo de la escena ${i + 1}">${opciones(DIBUJOS, a.b)}</select>` : ''}`;
  };
  $('#escenas').innerHTML = rows.map((s, i) => `<div class="escena" data-i="${i}">
      <button type="button" class="escena-n" data-act="ver" aria-label="Ver la escena ${i + 1}">${i + 1}</button>
      <textarea data-f="text" rows="2" maxlength="160" aria-label="Texto de la escena ${i + 1}">${esc(s.text)}</textarea>
      <div class="escena-tipo">${tipo(s, i)}</div>
      <div class="escena-acc">
        <button type="button" class="mini" data-act="up" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="mini" data-act="down" aria-label="Bajar" ${i === n - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="mini" data-act="del" aria-label="Quitar" ${n <= MIN_ESCENAS ? 'disabled' : ''}>✕</button>
      </div>
    </div>`).join('');
  $('#escena-add').disabled = n >= MAX_ESCENAS;
  const base = baseProj(), ganchos = base.hooks?.length ? [base.board[0].text, ...base.hooks] : [];
  $('#gancho-var').innerHTML = ganchos.length ? `<span class="etiqueta">Elige el gancho</span>${ganchos.map((g) => `<button type="button" class="gancho" aria-pressed="${g === rows[0].text}">${esc(g)}</button>`).join('')}` : '';
}
$('#gancho-var').addEventListener('click', (e) => {
  const b = e.target.closest('.gancho');
  if (!b) return;
  ensureScenes(); retext(0, b.textContent);
  renderScenes(); refresh();
});
function ensureScenes() {
  if (!scenes) scenes = baseProj().board.map(({ kind: _, ...s }) => ({ ...s, ...(s.art ? { art: { ...s.art } } : {}) }));
}
// New words for a scene: the heading and the figure that came from the old ones no longer apply.
function retext(i, text) {
  const s = scenes[i];
  s.text = text; delete s.headline; delete s.keyword;
  if (s.art) { delete s.art.head; if (s.art.value && !text.includes(s.art.value)) delete s.art.value; }
  if (s.show === 'cifra' && s.value && !text.includes(s.value)) { delete s.value; delete s.label; s.show = 'titular'; }
}
$('#escenas').addEventListener('input', (e) => {
  if (e.target.dataset.f !== 'text') return;
  ensureScenes();
  retext(+e.target.closest('.escena').dataset.i, e.target.value);
  clearTimeout(timer); timer = setTimeout(refresh, 350);
});
$('#escenas').addEventListener('change', (e) => {
  const f = e.target.dataset.f;
  if (!['show', 't', 'a', 'b'].includes(f)) return;
  ensureScenes();
  const i = +e.target.closest('.escena').dataset.i, s = scenes[i];
  if (f === 'show') s.show = e.target.value; else s.art = fillArt({ ...artOf(s, i, scenes.length), [f]: e.target.value }, s);
  if (f === 't') renderScenes();
  refresh(i);
});
$('#escenas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const i = +b.closest('.escena').dataset.i, act = b.dataset.act;
  if (act === 'ver') { view.seek(proj.times[i].start); return; }
  ensureScenes();
  if (act === 'del' && scenes.length > MIN_ESCENAS) scenes.splice(i, 1);
  if (act === 'up' && i > 0) [scenes[i - 1], scenes[i]] = [scenes[i], scenes[i - 1]];
  if (act === 'down' && i < scenes.length - 1) [scenes[i + 1], scenes[i]] = [scenes[i], scenes[i + 1]];
  renderScenes(); refresh();
});
$('#escena-add').addEventListener('click', () => {
  ensureScenes();
  if (scenes.length >= MAX_ESCENAS) return;
  scenes.splice(scenes.length - 1, 0, { text: 'Nueva frase', show: 'titular' });
  renderScenes(); refresh();
});
// `at`: the scene being edited, so the preview jumps to it.
function refresh(at = 0) {
  proj = current();
  const d = vestir();
  view.show(d.proj, { theme: cfgStore.theme || proj.theme, look: effLook(), images: d.images });
  if (at) view.seek(proj.times[at].start);
  const secs = lengthOf(proj), max = esPago() ? PACK_SECS : planOf(state).maxSecs;
  $('#datos-reel').textContent = `${proj.board.length} escenas, ${secs} s${secs > max ? ` (el máximo es ${max} s)` : ''}`;
  $('#descarga').hidden = true;
  pintarMinis();
}

// ── export ──
let abort = null;
const say = (msg, bad = false) => { const a = $('#aviso'); a.textContent = msg; a.className = `nota${bad ? ' error' : ''}`; };

$('#exportar').addEventListener('click', async () => {
  state = load();
  const ai = !!aiProject;
  if (RECIPES[kind].ai && !ai) { say('Primero toca «Escribir el guion con IA».', true); return; }
  const want = { ai, secs: lengthOf(proj), pack: esPago() };
  const c = check(state, want);
  if (!c.ok) { wall(c); return; }
  if (!canExport()) { say('Este navegador no puede crear el video. Usa Chrome o Edge actualizados.', true); return; }

  const pago = c.from === 'pack', res = pago ? 1080 : planOf(state).res, theme = cfgStore.theme || proj.theme, d = vestir();
  abort = new AbortController();
  $('#exportar').hidden = true; $('#progreso').hidden = false; say('');
  try {
    const blob = await exportMp4(d.proj, {
      theme, look: effLook(), images: d.images, music: cfgStore.music === 'si' ? 0.16 : 0, score: proj.score,
      maxRes: res, overlay: pago ? undefined : marca,
    }, {
      signal: abort.signal,
      onProgress: (f) => { const pc = Math.round((typeof f === 'number' ? f : f?.progress ?? 0) * 100); $('#prog-i').style.width = `${pc}%`; $('#prog-t').textContent = `Creando tu video… ${pc}%`; },
    });
    // The reel is charged only when the MP4 exists.
    if (pago) {
      cobro ||= crypto.randomUUID();
      const { packs } = await gastar(cobro);
      cobro = null; save({ ...load(), packs });
    } else save(spend(load(), want));
    const a = $('#descarga');
    if (a.href) URL.revokeObjectURL(a.href);
    a.href = URL.createObjectURL(blob);
    a.download = `rielo-${proj.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'reel'}.mp4`;
    a.hidden = false;
    say(`Listo: ${(blob.size / 1048576).toFixed(1)} MB, ${res}p.${pago ? ' Se usó un reel de paquete.' : ' Con un paquete sale en 1080p y sin marca de agua.'}`);
    renderQuota();
  } catch (err) {
    if (err.status === 401 || err.status === 402) { cobro = null; await sincronizar(); }
    say(abort.signal.aborted ? 'Cancelado. No se descontó ningún reel.' : `No se pudo crear el video: ${err.message}`, !abort.signal.aborted);
  } finally {
    $('#exportar').hidden = false; $('#progreso').hidden = true; $('#prog-i').style.width = '0';
  }
});
$('#cancelar').addEventListener('click', () => abort?.abort());

// ── buying packs ──
const boletos = () => PACKS.map((k) => `<button type="button" class="boton" data-pack="${k.id}" ${tienda ? '' : 'disabled'}>${k.reels} reels <span>${price(k.mxn)}</span></button>`).join('');
const notaTienda = () => ({ live: 'Pagas en la página segura de Stripe. Precios en pesos mexicanos.', test: 'Modo de prueba: no se cobra dinero real.' })[tienda] || 'Los pagos abren pronto.';
function wall(c) {
  const titles = { 'sin-ia': 'Descarga este reel con un paquete', largo: 'Este reel es muy largo' };
  const cabe = lengthOf(proj) <= PACK_SECS;
  $('#muro-t').textContent = titles[c.reason] || 'Se acabó tu reel gratis de hoy';
  $('#muro-por').textContent = c.reason === 'largo' ? `Dura más de ${c.limit} s. Acorta las escenas${cabe ? ' o usa un reel de paquete' : ''}.` : reasonText(c);
  $('#muro-opciones').innerHTML = cabe ? boletos() : '';
  $('#muro-nota').textContent = cabe ? notaTienda() : '';
  $('#muro').showModal();
}
function renderCompra() {
  $('#paquetes-app').innerHTML = boletos();
  $('#compra-nota').textContent = notaTienda();
  $('#mi-codigo').textContent = codigo() || 'todavía no tienes';
  $('#copiar-codigo').hidden = !codigo();
}
$('#mejorar').addEventListener('click', () => { renderCompra(); $('#compra-dlg').showModal(); });
for (const [lista, aviso] of [['#muro-opciones', '#muro-nota'], ['#paquetes-app', '#compra-nota']]) $(lista).addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pack]'), nota = $(aviso);
  if (!b) return;
  // The AI script survives the trip to Stripe.
  if (aiProject) try { sessionStorage.setItem('rielo.guion', JSON.stringify({ kind, fields: fields(), project: aiProject, scenes })); } catch { /* not essential */ }
  b.disabled = true; nota.textContent = 'Abriendo Stripe…';
  try { await comprar(b.dataset.pack); } catch (err) { nota.textContent = err.message; b.disabled = false; }
});
$('#copiar-codigo').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(codigo()); $('#compra-nota').textContent = 'Código copiado. Guárdalo.'; }
  catch { $('#compra-nota').textContent = 'Selecciona el código y cópialo a mano.'; }
});
$('#usar-codigo').addEventListener('click', async () => {
  const t = $('#codigo').value.trim();
  try {
    const s = await saldo(t);
    if (!s.packs) throw new Error('Ese código no tiene reels.');
    ponCodigo(t); $('#codigo').value = ''; renderIa();
    await sincronizar(); renderCompra();
    $('#compra-nota').textContent = `Listo: tienes ${s.packs} reels de paquete.`;
  } catch (err) { $('#compra-nota').textContent = err.message; }
});
$('#usar-paquete').addEventListener('change', refresh);
async function sincronizar() {
  let packs = 0;
  if (codigo()) try { packs = (await saldo()).packs; } catch (e) { packs = e.status === 401 ? 0 : load().packs; }
  if (packs === load().packs) return;
  save({ ...load(), packs }); renderQuota(); renderIa(); refresh();
}

// ── publicar y producción ──
$('#cuenta').value = cfgStore.cuenta || '';
$('#cuenta').addEventListener('change', (e) => { cfgStore.cuenta = e.target.value.trim(); keep(); });
$('#generar-textos').addEventListener('click', () => {
  const cuenta = $('#cuenta').value.trim();
  const redes = publicar(proj, { cuenta });
  $('#textos').innerHTML = redes.map((r, i) => `<article class="texto-red">
      <header><strong>${esc(r.red)}</strong><button type="button" class="boton secundario" data-copy="${i}">Copiar</button></header>
      ${r.titulo ? `<p class="texto-titulo">${esc(r.titulo)}</p>` : ''}
      <pre>${esc(r.descripcion)}</pre>
    </article>`).join('');
  window.__textos = redes;
});
$('#textos').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b || !window.__textos) return;
  const r = window.__textos[+b.dataset.copy];
  const texto = [r.titulo, r.descripcion].filter(Boolean).join('\n\n');
  try { await navigator.clipboard.writeText(texto); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar'), 1500); }
  catch { say('Tu navegador no dejó copiar. Selecciona el texto y cópialo a mano.', true); }
});
// datetime-local value for a timestamp, in local time.
const localInput = (ms) => { const d = new Date(ms); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
function renderProduccion() {
  const list = loadReels();
  $('#produccion-vacia').hidden = list.length > 0;
  $('#produccion').innerHTML = list.map((r) => `<li class="reel-prod" data-id="${r.id}">
      ${r.copia ? `<button type="button" class="reel-titulo" data-f="abrir">${esc(r.title)}</button>` : `<span class="reel-titulo">${esc(r.title)}</span>`}
      <select data-f="estado" aria-label="Estado de ${esc(r.title)}">${ESTADOS.map(([v, n]) => `<option value="${v}"${v === r.estado ? ' selected' : ''}>${n}</option>`).join('')}</select>
      ${r.estado === 'programado' ? `<input type="datetime-local" data-f="fecha" value="${esc(r.programado || '')}" aria-label="Fecha de publicación" />` : ''}
      <button type="button" class="mini" data-f="quitar" aria-label="Quitar">✕</button>
    </li>`).join('');
}
$('#guardar-reel').addEventListener('click', () => { guardar(proj, { kind, fields: fields(), project: aiProject, scenes, formato: cfgStore.formato, pal: cfgStore.pal, theme: cfgStore.theme }); renderProduccion(); say('Guardado. Lo encuentras abajo, en «Tus reels».'); });
$('#produccion').addEventListener('change', (e) => {
  const li = e.target.closest('[data-id]');
  if (!li) return;
  const cur = loadReels().find((r) => r.id === li.dataset.id);
  if (e.target.dataset.f === 'estado') cambiar(li.dataset.id, e.target.value, e.target.value === 'programado' ? localInput(Date.now() + 86400000) : null);
  if (e.target.dataset.f === 'fecha' && cur) cambiar(li.dataset.id, 'programado', e.target.value);
  renderProduccion();
});
$('#produccion').addEventListener('click', (e) => {
  const li = e.target.closest('[data-id]');
  if (li && e.target.closest('[data-f="abrir"]')) {
    const c = loadReels().find((r) => r.id === li.dataset.id)?.copia;
    if (!c || !Object.hasOwn(RECIPES, c.kind)) return;
    Object.assign(cfgStore, { formato: c.formato, pal: c.pal, theme: c.theme }); keep();
    abrir(c); scrollTo({ top: 0, behavior: 'smooth' });
    say(RECIPES[c.kind].photo ? 'Reel abierto. Si llevaba foto, vuelve a elegirla.' : 'Reel abierto.');
    return;
  }
  if (!li || !e.target.closest('[data-f="quitar"]')) return;
  quitar(li.dataset.id); renderProduccion();
});
renderProduccion();

// ── advanced settings ──
$('#motor-url').value = cfgStore.baseUrl;
$('#motor-key').value = cfgStore.apiKey;
$('#motor-url').addEventListener('change', (e) => { cfgStore.baseUrl = e.target.value.trim(); keep(); renderFields(); });
$('#motor-key').addEventListener('change', (e) => { cfgStore.apiKey = e.target.value.trim(); keep(); });

// Opens a reel: a saved one, or a script made on the landing or before going to Stripe.
function abrir({ kind: k, fields: f, project: p, scenes: s }) {
  kind = k; aiProject = p || null; scenes = s || null; photo = null; $('#foto').value = '';
  renderRecipes(); renderFields();
  for (const i of document.querySelectorAll('#campos input')) if (f?.[i.name]) i.value = f[i.name];
  refresh(); renderStyle(); renderScenes(); pintarMinis();
}
let traido = null;
try { traido = JSON.parse(sessionStorage.getItem('rielo.guion')); sessionStorage.removeItem('rielo.guion'); } catch { /* start with the example */ }
renderQuota();
abrir(traido?.project && Object.hasOwn(RECIPES, traido.kind) ? traido : { kind });
// The drawings use Nunito: redraw once it has arrived.
Promise.all(['800 40px Nunito', '900 40px Nunito'].map((f) => document.fonts.load(f))).then(() => { view.redraw(); pintarMinis(); }).catch(() => {});
setInterval(renderQuota, 60000);

// Back from Stripe, or a payment that was still pending on an earlier visit.
modo().then((m) => { tienda = m; if ($('#compra-dlg').open) renderCompra(); });
(async () => {
  const compra = new URLSearchParams(location.search).get('compra');
  if (compra) { history.replaceState(null, '', location.pathname); say('Confirmando tu pago…'); }
  const r = await reclamar(compra);
  await sincronizar();
  if (r.ok) {
    say(`Pago confirmado. Tienes ${load().packs} reels de paquete.`);
    renderCompra(); $('#compra-dlg').showModal();
    $('#compra-nota').textContent = 'Pago confirmado. Guarda tu código: sirve para usar tus reels en otro teléfono o si borras los datos del navegador.';
  } else if (r.pending) say('Tu pago está en proceso. Tus reels aparecerán aquí cuando se confirme.');
  else if (compra) say('Todavía no vemos tu pago. Si ya pagaste, vuelve a abrir la app en unos minutos.', true);
})();
