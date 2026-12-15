// The simple app: recipe → five fields → style → MP4. Quota and plan come from plans.js; the account is simulated.
import { THEMES, W, H } from './engine/renderer.js';
import { exportMp4, canExport } from './engine/exporter.js';
import { PLANS, PACKS, planOf, check, spend, buy, left, resetLabel, reasonText, price, looksOf, LOOK_ORDER } from './plans.js';
import { LOOKS as ESTILOS } from './engine/looks.js';
import { RECIPES, build, viralAI, lengthOf } from './recipes.js';
import { load, save, reset } from './account.js';
import { player } from './demo.js';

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
  kind = b.dataset.k; aiProject = null; cfgStore.theme = null;
  renderRecipes(); renderFields(); renderStyle(); refresh();
});

// ── step 2: fields ──
function renderFields() {
  const r = RECIPES[kind];
  $('#receta-hint').textContent = r.ai ? 'Escribe el tema y tu cuenta. La IA arma un guion con datos reales.' : 'Ya viene un ejemplo: cámbialo por los datos de tu negocio.';
  $('#campos').innerHTML = r.fields.map(([id, label, ph]) => `<label class="campo"><span>${esc(label)}</span><input name="${id}" value="${esc(ph)}" maxlength="90" /></label>`).join('');
  $('#foto-campo').hidden = !r.photo;
  $('#ia-zona').hidden = !r.ai;
  if (r.ai) $('#ia-nota').textContent = cfgStore.baseUrl ? 'Se usará el motor de IA de los ajustes.' : 'Sin motor de IA configurado se muestra un guion de ejemplo (IA simulada).';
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
    else { await new Promise((r) => setTimeout(r, 900)); aiProject = build('viral', fields()); }
    say(cfgStore.baseUrl ? 'Guion listo.' : 'Guion de ejemplo listo (IA simulada).');
    refresh();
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
$('#form').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 350); });
$('#form').addEventListener('submit', (e) => e.preventDefault());
$('#preview').addEventListener('click', () => (view.paused ? view.play() : view.pause()));

function current() {
  const p = kind === 'viral' ? aiProject || build('viral', fields()) : build(kind, fields(), { photo });
  return p;
}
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

// ── prototype settings ──
$('#medianoche').addEventListener('click', () => { const s = load(); s.day = '1970-01-01'; save(s); renderQuota(); say('Listo: es un nuevo día y tu cuota se reinició.'); });
$('#reiniciar').addEventListener('click', () => { reset(); renderQuota(); refresh(); say('Volviste al plan Gratis.'); });
$('#motor-url').value = cfgStore.baseUrl;
$('#motor-key').value = cfgStore.apiKey;
$('#motor-url').addEventListener('change', (e) => { cfgStore.baseUrl = e.target.value.trim(); keep(); renderFields(); });
$('#motor-key').addEventListener('change', (e) => { cfgStore.apiKey = e.target.value.trim(); keep(); });

renderQuota(); renderRecipes(); renderFields(); renderStyle(); refresh();
setInterval(renderQuota, 60000);
