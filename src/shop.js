// Buying packs: the balance lives in the Worker under the buyer's code; this browser only remembers the code.
import { API } from './api.js';

const T = 'rielo.codigo', P = 'rielo.pendientes';
export const codigo = () => localStorage.getItem(T) || '';
export const ponCodigo = (t) => localStorage.setItem(T, t);
const pendientes = () => { try { return JSON.parse(localStorage.getItem(P)) || []; } catch { return []; } };
const guarda = (l) => localStorage.setItem(P, JSON.stringify([...new Set(l)].slice(-10)));

async function post(path, body) {
  let r;
  try { r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }); }
  catch { throw new Error('No hay conexión con Rielo. Intenta otra vez.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Algo falló. Intenta otra vez.'), { status: r.status });
  return j;
}

/** 'live' | 'test' | null (payments closed) */
export const modo = () => fetch(`${API}/api/shop`).then((r) => r.json()).then((j) => j.mode || null).catch(() => null);

export async function comprar(pack) {
  const { url, id } = await post('/api/checkout', { pack, token: codigo() });
  guarda([...pendientes(), id]);
  location.href = url;
}
export const saldo = (t = codigo()) => post('/api/me', { token: t });
export const gastar = (id) => post('/api/spend', { token: codigo(), id });

/** Credits what was paid, now or on an earlier visit (OXXO takes longer). → { ok, pending } */
export async function reclamar(nueva) {
  const out = { ok: 0, pending: false }, quedan = [];
  for (const id of new Set([...pendientes(), ...(nueva ? [nueva] : [])])) {
    try {
      const r = await post('/api/claim', { id });
      if (r.token) { ponCodigo(r.token); out.ok++; }
      else if (r.pending) { quedan.push(id); if (r.started) out.pending = true; }
    } catch (e) { if (e.status !== 400) quedan.push(id); }
  }
  guarda(quedan);
  return out;
}
