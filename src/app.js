// The simple app: recipe → five fields → style → MP4. The free quota lives in this browser; paid reels in the Worker (shop.js).
import { THEMES, W, H } from './engine/renderer.js';
import { exportMp4, canExport } from './engine/exporter.js';
import { PACKS, PACK_SECS, planOf, check, spend, left, resetLabel, reasonText, price, looksOf, LOOK_ORDER } from './plans.js';
import { LOOKS as ESTILOS } from './engine/looks.js';
import { publicar } from './publish.js';
import { variantesGancho } from './hooks.js';
import { loadReels, guardar, cambiar, quitar, ESTADOS } from './production.js';
import { RECIPES, build, project, viralAI, viralRielo, lengthOf } from './recipes.js';
import { load, save } from './account.js';
import { modo, comprar, saldo, gastar, reclamar, codigo, ponCodigo } from './shop.js';
import { player } from './demo.js';
import { API } from './api.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SETTINGS = 'rielo.settings';
const cfgStore = { ...{ theme: null, look: 'limpio', music: 'si', baseUrl: '', apiKey: '' }, ...JSON.parse(localStorage.getItem(SETTINGS) || '{}') };
const keep = () => localStorage.setItem(SETTINGS, JSON.stringify(cfgStore));

let state = load();
let kind = 'producto';
let photo = null; // ImageBitmap of the product photo
let aiProject = null; // last script written by the AI (or the sample) for the viral recipe
let proj = null;
let scenes = null; // manual edits of the scenes; null = follow the recipe or the AI script
const SHOWS = [['titular', 'Titular'], ['pregunta', 'Pregunta'], ['palabras', 'Palabras'], ['cifra', 'Cifra'], ['dato', 'Dato'], ['cita', 'Cita'], ['foto', 'Foto'], ['pausa', 'Pausa']];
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
  kind = b.dataset.k; aiProject = null; cfgStore.theme = null; scenes = null;
  renderRecipes(); renderFields(); renderStyle(); renderScenes(); refresh();
});

// ── step 2: fields ──
function renderFields() {
  const r = RECIPES[kind];
  $('#receta-hint').textContent = r.ai ? 'Escribe el tema y tu cuenta. La IA arma el guion y tú lo revisas.' : 'Ya viene un ejemplo: cámbialo por los datos de tu negocio.';
  $('#campos').innerHTML = r.fields.map(([id, label, ph]) => `<label class="campo"><span>${esc(label)}</span><input name="${id}" value="${esc(ph)}" maxlength="90" /></label>`).join('');
  $('#foto-campo').hidden = !r.photo;
  $('#ia-zona').hidden = !r.ai;
  if (r.ai) $('#ia-nota').textContent = cfgStore.baseUrl ? 'Se usará el motor de IA de los ajustes.' : 'La IA está incluida: no configuras nada. Revisa los datos antes de publicar.';
}
const fields = () => Object.fromEntries([...document.querySelectorAll('#campos input')].map((i) => [i.name, i.value.trim() || i.defaultValue]));

$('#foto').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  photo = f ? await createImageBitmap(f).catch(() => null) : null;
  if (f && !photo) say('No se pudo leer esa imagen. Prueba con una foto JPG o PNG.', true);
  refresh();
});

$('#ia-btn').addEventListener('click', async () => {
  const b = $('#ia-btn');
  b.disabled = true; b.textContent = 'Escribiendo el guion…';
  try {
    if (cfgStore.baseUrl) aiProject = await viralAI({ baseUrl: cfgStore.baseUrl, apiKey: cfgStore.apiKey, model: 'auto', timeout: 90 }, fields());
    else aiProject = await viralRielo(API, fields(), codigo());
    scenes = null;
    say('Guion listo.');
    renderScenes(); refresh();
  } catch (err) { say(err.message, true); } finally { b.disabled = false; b.textContent = '⚡ Escribir el guion con IA'; }
});

// ── step 3: style ──
// The saved style, or Limpio when the current plan no longer includes it.
const effLook = () => (new Set(looksOf(load())).has(cfgStore.look) ? cfgStore.look : 'limpio');
function renderStyle() {
  const theme = cfgStore.theme || RECIPES[kind].theme;
  $('#colores').innerHTML = Object.entries(THEMES).map(([id, t]) => `<button type="button" class="color" role="radio" aria-checked="${id === theme}" aria-label="${esc(t.name)}" title="${esc(t.name)}" data-theme="${id}"
    style="background: linear-gradient(135deg, ${t.bg} 0 45%, ${t.accent} 45% 75%, ${t.glow2} 75%)"></button>`).join('');
  const alcance = new Set(looksOf(load()));
  $('#looks').innerHTML = LOOK_ORDER.map((id) => { const n = ESTILOS[id]?.name || id, ok = alcance.has(id); return `<button type="button" class="opcion${ok ? '' : ' bloqueado'}" role="radio" aria-checked="${id === cfgStore.look}" data-look="${id}" ${ok ? '' : 'aria-disabled="true" title="Próximamente"'}>${ok ? '' : '🔒 '}${esc(n)}</button>`; }).join('') + (alcance.size < LOOK_ORDER.length ? `<p class="nota">Tu plan incluye ${alcance.size} de ${LOOK_ORDER.length} estilos. Los demás llegarán con los planes mensuales.</p>` : '');
  $('#musica').innerHTML = [['si', '🎵 Con música'], ['no', 'Sin música']].map(([id, n]) => `<button type="button" class="opcion" role="radio" aria-checked="${id === cfgStore.music}" data-music="${id}">${n}</button>`).join('');
}
document.querySelector('.paso:nth-of-type(3)').addEventListener('click', (e) => {
  const t = e.target.closest('[data-theme],[data-look],[data-music]');
  if (!t) return;
  if (t.dataset.theme) cfgStore.theme = t.dataset.theme;
  if (t.dataset.look) {
    if (!new Set(looksOf(load())).has(t.dataset.look)) { say('Ese estilo llegará con los planes mensuales.', true); return; }
    cfgStore.look = t.dataset.look;
  }
  if (t.dataset.music) cfgStore.music = t.dataset.music;
  keep(); renderStyle(); refresh();
});

// ── preview ──
let timer = 0;
$('#form').addEventListener('input', (e) => {
  if (e.target.closest('#escenas')) return;
  scenes = null;
  clearTimeout(timer); timer = setTimeout(() => { renderScenes(); refresh(); }, 350);
});
$('#form').addEventListener('submit', (e) => e.preventDefault());
$('#preview').addEventListener('click', () => (view.paused ? view.play() : view.pause()));

// The project the recipe or the AI would make, before any manual scene edits.
function baseProj() {
  return kind === 'viral' ? aiProject || build('viral', fields()) : build(kind, fields(), { photo });
}
function current() {
  const base = baseProj();
  if (!scenes) return base;
  return project(scenes, { mood: base.mood, theme: base.theme, title: base.title, photo, photoAt: base.photoAt });
}
function renderScenes() {
  const rows = scenes || baseProj().board;
  const opciones = (show) => [...SHOWS, ...(SHOWS.some(([v]) => v === show) ? [] : [[show, show]])]
    .map(([v, n]) => `<option value="${v}"${v === show ? ' selected' : ''}>${esc(n)}</option>`).join('');
  $('#escenas').innerHTML = rows.map((s, i) => `<div class="escena" data-i="${i}">
      <span class="escena-n">${i + 1}</span>
      <textarea data-f="text" rows="2" maxlength="140" aria-label="Texto de la escena ${i + 1}">${esc(s.text)}</textarea>
      <select data-f="show" aria-label="Tipo de la escena ${i + 1}">${opciones(s.show)}</select>
      <div class="escena-acc">
        <button type="button" class="mini" data-act="up" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="mini" data-act="down" aria-label="Bajar" ${i === rows.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="mini" data-act="del" aria-label="Quitar" ${rows.length <= MIN_ESCENAS ? 'disabled' : ''}>✕</button>
      </div>
    </div>`).join('');
  $('#escena-add').disabled = rows.length >= MAX_ESCENAS;
  const variantes = variantesGancho(baseProj().board[0]?.text); // always from the base script, so the choices stay stable
  $('#gancho-var').innerHTML = variantes.length ? `<span class="etiqueta">Gancho (prueba A/B):</span>${variantes.map((v, i) => `<button type="button" class="opcion" data-hook="${i}" aria-pressed="${v.texto === rows[0].text}" title="${esc(v.texto)}">${esc(v.nombre)}</button>`).join('')}` : '';
  window.__variantes = variantes;
}
$('#gancho-var').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hook]');
  if (!b || !window.__variantes) return;
  ensureScenes();
  scenes[0].text = window.__variantes[+b.dataset.hook].texto;
  renderScenes(); refresh();
  say('Gancho cambiado. Compara las variantes con trial reels.');
});
function ensureScenes() {
  if (!scenes) scenes = baseProj().board.map(({ text, show, headline, value, label, secs }) => ({ text, show, headline, value, label, secs }));
}
$('#escenas').addEventListener('input', (e) => {
  if (e.target.dataset.f !== 'text') return;
  ensureScenes();
  scenes[+e.target.closest('.escena').dataset.i].text = e.target.value;
  clearTimeout(timer); timer = setTimeout(refresh, 350);
});
$('#escenas').addEventListener('change', (e) => {
  if (e.target.dataset.f !== 'show') return;
  ensureScenes();
  scenes[+e.target.closest('.escena').dataset.i].show = e.target.value;
  refresh();
});
$('#escenas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  ensureScenes();
  const i = +b.closest('.escena').dataset.i, act = b.dataset.act;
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
function refresh() {
  proj = current();
  const theme = cfgStore.theme || proj.theme;
  const images = photo && proj.photoAt >= 0 ? Object.assign([], { [proj.photoAt]: photo }) : [];
  view.show(proj, { theme, look: effLook(), images });
  const secs = lengthOf(proj), max = esPago() ? PACK_SECS : planOf(state).maxSecs;
  $('#datos-reel').textContent = `${proj.board.length} escenas, ${secs} s${secs > max ? ` (el máximo es ${max} s)` : ''}. Toca el video para pausar.`;
  $('#descarga').hidden = true;
}

// ── export ──
let abort = null;
const say = (msg, bad = false) => { const a = $('#aviso'); a.textContent = msg; a.className = `nota${bad ? ' error' : ''}`; };

$('#exportar').addEventListener('click', async () => {
  state = load();
  const ai = kind === 'viral';
  if (ai && !aiProject) { say('Primero toca «Escribir el guion con IA».', true); return; }
  const want = { ai, secs: lengthOf(proj), pack: esPago() };
  const c = check(state, want);
  if (!c.ok) { wall(c); return; }
  if (!canExport()) { say('Este navegador no puede crear el video. Usa Chrome o Edge actualizados.', true); return; }

  const pago = c.from === 'pack', res = pago ? 1080 : planOf(state).res, theme = cfgStore.theme || proj.theme;
  const images = photo && proj.photoAt >= 0 ? Object.assign([], { [proj.photoAt]: photo }) : [];
  abort = new AbortController();
  $('#exportar').hidden = true; $('#progreso').hidden = false; say('');
  try {
    const blob = await exportMp4(proj, {
      theme, look: effLook(), images, music: cfgStore.music === 'si' ? 0.16 : 0, score: proj.score,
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
  if (kind === 'viral' && aiProject) try { sessionStorage.setItem('rielo.guion', JSON.stringify({ tema: fields().tema, project: current() })); } catch { /* not essential */ }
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
    ponCodigo(t); $('#codigo').value = '';
    await sincronizar(); renderCompra();
    $('#compra-nota').textContent = `Listo: tienes ${s.packs} reels de paquete.`;
  } catch (err) { $('#compra-nota').textContent = err.message; }
});
$('#usar-paquete').addEventListener('change', refresh);
async function sincronizar() {
  let packs = 0;
  if (codigo()) try { packs = (await saldo()).packs; } catch (e) { packs = e.status === 401 ? 0 : load().packs; }
  if (packs === load().packs) return;
  save({ ...load(), packs }); renderQuota(); refresh();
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
      <span class="reel-titulo">${esc(r.title)}</span>
      <select data-f="estado" aria-label="Estado de ${esc(r.title)}">${ESTADOS.map(([v, n]) => `<option value="${v}"${v === r.estado ? ' selected' : ''}>${n}</option>`).join('')}</select>
      ${r.estado === 'programado' ? `<input type="datetime-local" data-f="fecha" value="${esc(r.programado || '')}" aria-label="Fecha de publicación" />` : ''}
      <button type="button" class="mini" data-f="quitar" aria-label="Quitar">✕</button>
    </li>`).join('');
}
$('#guardar-reel').addEventListener('click', () => { guardar(proj); renderProduccion(); say('Reel guardado en producción como borrador.'); });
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
  if (!li || !e.target.closest('[data-f="quitar"]')) return;
  quitar(li.dataset.id); renderProduccion();
});
renderProduccion();

// ── advanced settings ──
$('#motor-url').value = cfgStore.baseUrl;
$('#motor-key').value = cfgStore.apiKey;
$('#motor-url').addEventListener('change', (e) => { cfgStore.baseUrl = e.target.value.trim(); keep(); renderFields(); });
$('#motor-key').addEventListener('change', (e) => { cfgStore.apiKey = e.target.value.trim(); keep(); });

// A script made on the landing continues here.
let traido = null;
try { traido = JSON.parse(sessionStorage.getItem('rielo.guion')); sessionStorage.removeItem('rielo.guion'); } catch { /* start with the example */ }
if (traido?.project) { kind = 'viral'; aiProject = traido.project; }
renderQuota(); renderRecipes(); renderFields();
if (traido?.project) $('#campos input[name="tema"]').value = traido.tema;
renderStyle(); renderScenes(); refresh();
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
