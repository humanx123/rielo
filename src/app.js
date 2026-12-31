// The simple app: recipe → five fields → style → MP4. Quota and plan come from plans.js; the account is simulated.
import { THEMES, W, H } from './engine/renderer.js';
import { exportMp4, canExport } from './engine/exporter.js';
import { PLANS, PACKS, planOf, check, spend, buy, left, resetLabel, reasonText, price, looksOf, LOOK_ORDER } from './plans.js';
import { LOOKS as ESTILOS } from './engine/looks.js';
import { publicar } from './publish.js';
import { variantesGancho } from './hooks.js';
import { loadReels, guardar, cambiar, quitar, ESTADOS } from './production.js';
import { RECIPES, build, project, viralAI, viralRielo, lengthOf } from './recipes.js';
import { load, save, reset } from './account.js';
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

const watermark = (ctx) => {
  if (!planOf(state).watermark) return;
  ctx.save();
  ctx.font = '800 40px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const text = '⚡ Hecho con Rielo', w = ctx.measureText(text).width + 60;
  ctx.fillStyle = 'rgba(10,15,60,.78)';
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 150, w, 70, 35); ctx.fill();
  ctx.fillStyle = '#ffd23f'; ctx.fillText(text, W / 2, H - 114);
  ctx.restore();
};
const view = player($('#preview'), { scale: 0.5, overlay: watermark });

// ── header: today's quota ──
function renderQuota() {
  state = load();
  const l = left(state), p = planOf(state);
  const bolts = Array.from({ length: Math.min(l.daily, 15) }, (_, i) => `<i class="${i < l.daily - l.day ? 'usado' : ''}"></i>`).join('');
  $('#cuota').innerHTML = `<span class="plan-chip">${esc(p.name)}</span>
    <span class="medidor" aria-hidden="true">${bolts}</span>
    <span>Hoy te quedan <b>${l.day}</b> de ${l.daily}${l.packs ? ` + ${l.packs} de paquete` : ''}. Se reinicia en ${resetLabel()}.</span>`;
  $('#mejorar').hidden = state.plan === 'negocio';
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
    else aiProject = await viralRielo(API, fields());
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
  $('#looks').innerHTML = LOOK_ORDER.map((id) => { const n = ESTILOS[id]?.name || id, ok = alcance.has(id); return `<button type="button" class="opcion${ok ? '' : ' bloqueado'}" role="radio" aria-checked="${id === cfgStore.look}" data-look="${id}" ${ok ? '' : 'aria-disabled="true" title="Disponible en un plan superior"'}>${ok ? '' : '🔒 '}${esc(n)}</button>`; }).join('') + (alcance.size < LOOK_ORDER.length ? `<p class="nota">Tu plan incluye ${alcance.size} de ${LOOK_ORDER.length} estilos. <a href="../#precios">Ver planes</a></p>` : '');
  $('#musica').innerHTML = [['si', '🎵 Con música'], ['no', 'Sin música']].map(([id, n]) => `<button type="button" class="opcion" role="radio" aria-checked="${id === cfgStore.music}" data-music="${id}">${n}</button>`).join('');
}
document.querySelector('.paso:nth-of-type(3)').addEventListener('click', (e) => {
  const t = e.target.closest('[data-theme],[data-look],[data-music]');
  if (!t) return;
  if (t.dataset.theme) cfgStore.theme = t.dataset.theme;
  if (t.dataset.look) {
    if (!new Set(looksOf(load())).has(t.dataset.look)) { say('Ese estilo es de un plan superior. Puedes probarlo en Pro o Negocio.', true); return; }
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
  const secs = lengthOf(proj), max = planOf(state).maxSecs;
  $('#datos-reel').textContent = `${proj.board.length} escenas, ${secs} s${secs > max ? ` (tu plan permite ${max} s)` : ''}. Toca el video para pausar.`;
  $('#descarga').hidden = true;
}

// ── export ──
let abort = null;
const say = (msg, bad = false) => { const a = $('#aviso'); a.textContent = msg; a.className = `nota${bad ? ' error' : ''}`; };

$('#exportar').addEventListener('click', async () => {
  state = load();
  const ai = kind === 'viral';
  if (ai && !aiProject) { say('Primero toca «Escribir el guion con IA».', true); return; }
  const want = { ai, secs: lengthOf(proj) };
  const c = check(state, want);
  if (!c.ok) { wall(c); return; }
  if (!canExport()) { say('Este navegador no puede crear el video. Usa Chrome o Edge actualizados.', true); return; }

  const p = planOf(state), theme = cfgStore.theme || proj.theme;
  const images = photo && proj.photoAt >= 0 ? Object.assign([], { [proj.photoAt]: photo }) : [];
  abort = new AbortController();
  $('#exportar').hidden = true; $('#progreso').hidden = false; say('');
  try {
    const blob = await exportMp4(proj, {
      theme, look: effLook(), images, music: cfgStore.music === 'si' ? 0.16 : 0, score: proj.score,
      maxRes: p.res, overlay: p.watermark ? watermark : undefined,
    }, {
      signal: abort.signal,
      onProgress: (f) => { const pc = Math.round((typeof f === 'number' ? f : f?.progress ?? 0) * 100); $('#prog-i').style.width = `${pc}%`; $('#prog-t').textContent = `Creando tu video… ${pc}%`; },
    });
    save(spend(load(), want)); // the reel is charged only when the MP4 exists
    const a = $('#descarga');
    if (a.href) URL.revokeObjectURL(a.href);
    a.href = URL.createObjectURL(blob);
    a.download = `rielo-${proj.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'reel'}.mp4`;
    a.hidden = false;
    say(`Listo: ${(blob.size / 1048576).toFixed(1)} MB, ${p.res}p.${p.watermark ? ' Sin marca de agua desde el plan Creador.' : ''}`);
    renderQuota();
  } catch (err) {
    say(abort.signal.aborted ? 'Cancelado. No se descontó ningún reel.' : `No se pudo crear el video: ${err.message}`, !abort.signal.aborted);
  } finally {
    $('#exportar').hidden = false; $('#progreso').hidden = true; $('#prog-i').style.width = '0';
  }
});
$('#cancelar').addEventListener('click', () => abort?.abort());

// ── plan wall ──
function wall(c) {
  const titles = { dia: 'Se acabaron tus reels de hoy', 'sin-ia': 'La IA es de los planes de pago', ia: 'Se acabaron tus reels con IA de hoy', largo: 'Este reel es más largo que tu plan', voces: 'Se acabaron tus voces del mes' };
  $('#muro-t').textContent = titles[c.reason] || titles.dia;
  $('#muro-por').textContent = reasonText(c);
  const cur = state.plan, order = ['gratis', 'creador', 'pro', 'negocio'];
  const ups = order.filter((id) => order.indexOf(id) > order.indexOf(cur)).slice(0, 2)
    .map((id) => `<button class="boton" data-buy='${JSON.stringify({ plan: id })}' value="comprar">Plan ${PLANS[id].name}: ${PLANS[id].daily} al día <span>${price(PLANS[id].mxn)}/mes</span></button>`);
  const packs = c.reason === 'largo' ? [] : PACKS.slice(0, 2).map((k) => `<button class="boton secundario" data-buy='${JSON.stringify({ pack: k.id })}' value="comprar">${k.reels} reels sueltos <span>${price(k.mxn)}</span></button>`);
  $('#muro-opciones').innerHTML = [...ups, ...packs].join('');
  $('#muro').showModal();
}
$('#muro-opciones').addEventListener('click', (e) => {
  const b = e.target.closest('[data-buy]');
  if (!b) return;
  save(buy(load(), JSON.parse(b.dataset.buy)));
  renderQuota(); refresh();
  say('Compra simulada activada. Ya puedes descargar tu reel.');
});

// ── planes (contratación simulada) ──
const PERIODO = () => document.querySelector('input[name="periodo-app"]:checked')?.value || 'mensual';
function renderPlanes() {
  const s = load(), actual = s.plan, anual = PERIODO() === 'anual';
  $('#planes-app').innerHTML = Object.entries(PLANS).map(([id, p]) => {
    const precio = anual && p.yearly ? p.yearly : p.mxn;
    const esActual = id === actual && (s.billing === 'anual') === anual;
    const pie = esActual ? '<span class="nota">Plan actual</span>'
      : id === 'gratis' ? '<span class="nota">Plan base</span>'
      : `<button type="button" class="boton" data-plan="${id}" data-billing="${anual ? 'anual' : 'mensual'}">Contratar (simulado)</button>`;
    return `<article class="plan-app${p.best ? ' destacado' : ''}${esActual ? ' actual' : ''}">
      <h3>${esc(p.name)}</h3>
      <p class="precio-app">${price(precio)} <small>MXN ${anual ? '/año' : '/mes'}</small></p>
      <p class="nota">${esc(p.pitch)}</p>
      <ul>${p.perks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${pie}
    </article>`;
  }).join('');
}
$('#mejorar').addEventListener('click', () => { renderPlanes(); $('#planes-dlg').showModal(); });
document.querySelectorAll('input[name="periodo-app"]').forEach((r) => r.addEventListener('change', renderPlanes));
$('#planes-app').addEventListener('click', (e) => {
  const b = e.target.closest('[data-plan]');
  if (!b) return;
  const plan = b.dataset.plan, billing = b.dataset.billing;
  if (!confirm(`Contratar ${PLANS[plan].name} (${billing}) en simulación? No se cobra nada.`)) return;
  save(buy(load(), { plan, billing }));
  renderQuota(); renderStyle(); renderPlanes(); refresh();
  say(`Plan ${PLANS[plan].name} activado en simulación.`);
});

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

// ── prototype settings ──
$('#medianoche').addEventListener('click', () => { const s = load(); s.day = '1970-01-01'; save(s); renderQuota(); say('Listo: es un nuevo día y tu cuota se reinició.'); });
$('#reiniciar').addEventListener('click', () => { reset(); renderQuota(); refresh(); say('Volviste al plan Gratis.'); });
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
