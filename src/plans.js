// Plans, packs and the daily quota. Pure functions: the app, the landing, the tests and the Worker share them.
// Prices in Mexican pesos (MXN), VAT included. The packs are on sale (worker/pay.js); the monthly plans and Fundador are still a proposal.

export const PLANS = {
  gratis: {
    name: 'Gratis', mxn: 0, yearly: 0, looks: 3, daily: 1, ai: 0, voices: 0, maxSecs: 30, res: 720, watermark: true,
    pitch: 'Para probar sin tarjeta.',
    perks: ['1 reel al día', '3 estilos de animación', 'Recetas de producto, promoción y tips', 'Video de hasta 30 s en 720p', 'Con la marca de agua de Rielo'],
  },
  creador: {
    name: 'Creador', mxn: 99, yearly: 990, looks: 8, daily: 5, ai: 3, voices: 20, maxSecs: 60, res: 1080, watermark: false,
    pitch: 'Para publicar todos los días.',
    perks: ['5 reels al día', '8 estilos de animación', '3 de ellos con guion por IA', '20 voces con IA al mes', 'Hasta 60 s en 1080p, sin marca de agua'],
  },
  pro: {
    name: 'Pro', mxn: 249, yearly: 2490, looks: 14, daily: 15, ai: 10, voices: 40, maxSecs: 90, res: 1080, watermark: false, brand: true,
    pitch: 'Para crecer con variedad.', best: true,
    perks: ['15 reels al día', '14 estilos de animación', '10 con guion por IA', '40 voces con IA al mes', 'Tu logo y tus colores en cada reel'],
  },
  negocio: {
    name: 'Negocio', mxn: 599, yearly: 5990, looks: 20, daily: 40, ai: 25, voices: 120, maxSecs: 90, res: 1080, watermark: false, brand: true, brands: 3, seats: 3,
    pitch: 'Para agencias y varias sucursales.',
    perks: ['40 reels al día', 'Los 20 estilos de animación', '25 con guion por IA', '120 voces con IA al mes', '3 marcas y 3 personas en el equipo'],
  },
};

// Animation styles, in the order they unlock: each plan gets the first `looks` of this list.
export const LOOK_ORDER = ['limpio', 'cinetica', 'comic', 'pizarra', 'neon', 'suizo', 'minimal', 'libreta', 'crayon', 'papel', 'acuarela', 'arcade', 'terminal', 'synthwave', 'vhs', 'plano', 'tresd', 'cristal', 'espacio', 'microscopio'];
export const looksOf = (state) => LOOK_ORDER.slice(0, planOf(state).looks);

// One-time packs: reels that never expire, with AI, 1080p, no watermark and up to PACK_SECS.
export const PACKS = [
  { id: 'p10', reels: 10, mxn: 59 },
  { id: 'p30', reels: 30, mxn: 149, note: 'el más pedido' },
  { id: 'p100', reels: 100, mxn: 399 },
];

export const PACK_SECS = 60;

// The one-time payment, capped: lifetime access to the Creador quota, for the first buyers only.
export const FOUNDER = { id: 'fundador', name: 'Fundador', mxn: 1990, daily: 5, ai: 2, voices: 10, limit: 200, base: 'creador' };

// Rough cost per reel in USD (see docs/negocio.md). Video and music are made on the phone: no server cost.
export const COST = { aiReel: 0.01, voice: 0.07, usdMxn: 18 };

export const planOf = (state) => {
  if (state?.founder) return { ...PLANS[FOUNDER.base], name: FOUNDER.name, daily: FOUNDER.daily, ai: FOUNDER.ai, voices: FOUNDER.voices, founder: true };
  return PLANS[state?.plan] || PLANS.gratis;
};

// Local calendar day: the quota resets at the user's midnight.
export function dayKey(now = new Date()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const monthKey = (now = new Date()) => dayKey(now).slice(0, 7);

export function msToReset(now = new Date()) {
  const d = new Date(now), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return next - d;
}
export function resetLabel(now = new Date()) {
  const m = Math.ceil(msToReset(now) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

// Counters roll over by themselves: a new day clears the daily ones, a new month the voices.
export function fresh(state = {}, now = new Date()) {
  const s = { plan: 'gratis', packs: 0, used: 0, aiUsed: 0, voicesUsed: 0, ...state };
  const day = dayKey(now), month = monthKey(now);
  if (s.day !== day) { s.day = day; s.used = 0; s.aiUsed = 0; }
  if (s.month !== month) { s.month = month; s.voicesUsed = 0; }
  return s;
}

// What one more reel would spend, or why it can't be made. { ok, from: 'day' | 'pack', reason }
export function check(state, { ai = false, voice = false, secs = 0, pack = false } = {}, now = new Date()) {
  const s = fresh(state, now), p = planOf(s), canPack = s.packs > 0 && secs <= Math.max(p.maxSecs, PACK_SECS);
  if (canPack && (pack || secs > p.maxSecs)) return { ok: true, from: 'pack' };
  if (secs > p.maxSecs) return { ok: false, reason: 'largo', limit: p.maxSecs };
  if (voice && s.voicesUsed >= p.voices) return { ok: false, reason: 'voces', limit: p.voices };
  const dayLeft = s.used < p.daily && (!ai || s.aiUsed < p.ai);
  if (dayLeft) return { ok: true, from: 'day' };
  if (canPack) return { ok: true, from: 'pack' };
  const reason = ai && s.used < p.daily ? (p.ai ? 'ia' : 'sin-ia') : 'dia';
  return { ok: false, reason, limit: reason === 'dia' ? p.daily : p.ai };
}

// Spends one reel. Throws when check() says no, so a caller can't skip it.
export function spend(state, what = {}, now = new Date()) {
  const c = check(state, what, now);
  if (!c.ok) throw Object.assign(new Error(reasonText(c)), { code: c.reason });
  const s = fresh(state, now);
  if (c.from === 'day') { s.used++; if (what.ai) s.aiUsed++; } else s.packs--;
  if (what.voice) s.voicesUsed++;
  return s;
}

export function reasonText(c, now = new Date()) {
  switch (c.reason) {
    case 'largo': return `Tu plan permite videos de hasta ${c.limit} s.`;
    case 'voces': return `Ya usaste tus ${c.limit} voces con IA de este mes.`;
    case 'sin-ia': return 'Para descargar un reel escrito por la IA necesitas un paquete. No caduca.';
    case 'ia': return `Ya usaste tus ${c.limit} reels con IA de hoy. Se reinician en ${resetLabel(now)}.`;
    default: return `${c.limit === 1 ? 'Ya hiciste tu reel' : `Ya hiciste tus ${c.limit} reels`} de hoy. Se reinicia${c.limit === 1 ? '' : 'n'} en ${resetLabel(now)}.`;
  }
}

export function left(state, now = new Date()) {
  const s = fresh(state, now), p = planOf(s);
  return { day: Math.max(0, p.daily - s.used), daily: p.daily, ai: Math.max(0, p.ai - s.aiUsed), aiDaily: p.ai, packs: s.packs, voices: Math.max(0, p.voices - s.voicesUsed) };
}

// Applying a purchase.
export function buy(state, item, now = new Date()) {
  const s = fresh(state, now);
  if (PLANS[item.plan]) { s.plan = item.plan; s.billing = item.billing === 'anual' ? 'anual' : 'mensual'; s.since = dayKey(now); delete s.founder; }
  const pack = PACKS.find((x) => x.id === item.pack);
  if (pack) s.packs += pack.reels;
  if (item.founder) { s.founder = true; s.plan = FOUNDER.base; }
  return s;
}

export const price = (mxn) => (mxn ? `$${mxn.toLocaleString('es-MX')}` : '$0');
export const monthlyOfYear = (p) => Math.round(p.yearly / 12);

// Worst case: a subscriber who makes every reel and voice the plan allows, every day of the month.
export function worstCase(id) {
  const p = PLANS[id];
  const usd = p.ai * 30 * COST.aiReel + p.voices * COST.voice;
  return { costMxn: Math.round(usd * COST.usdMxn), incomeMxn: p.mxn, margin: p.mxn ? Math.round((1 - (usd * COST.usdMxn) / p.mxn) * 100) : null };
}
