// Production list: every reel the creator has saved, with its status. Kept in this browser (localStorage).
// Statuses follow ReelForge: borrador (draft), listo (ready), programado (scheduled), publicado (published).

export const ESTADOS = [
  ['borrador', 'Borrador'],
  ['listo', 'Listo'],
  ['programado', 'Programado'],
  ['publicado', 'Publicado'],
];
const KEY = 'rielo.reels';

export const loadReels = () => {
  try { const r = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(r) ? r : []; } catch { return []; }
};
const saveReels = (list) => localStorage.setItem(KEY, JSON.stringify(list));

// Saves a reel as a draft and returns the new list. `copia` is what the app needs to open it again; the video is not stored.
export function addReel(list, proj, copia = null, now = new Date()) {
  const item = {
    id: `r${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    title: String(proj.title || proj.hook || 'Reel').slice(0, 100),
    estado: 'borrador',
    creado: now.toISOString(),
    programado: null,
    ...(copia ? { copia } : {}),
  };
  return [item, ...list];
}

export function setEstado(list, id, estado, programado = null) {
  if (!ESTADOS.some(([v]) => v === estado)) return list;
  return list.map((r) => (r.id === id ? { ...r, estado, programado: estado === 'programado' ? programado : null } : r));
}

export function removeReel(list, id) {
  return list.filter((r) => r.id !== id);
}

// Convenience wrappers used by the app.
export const guardar = (proj, copia) => { const l = addReel(loadReels(), proj, copia); saveReels(l); return l; };
export const cambiar = (id, estado, programado) => { const l = setEstado(loadReels(), id, estado, programado); saveReels(l); return l; };
export const quitar = (id) => { const l = removeReel(loadReels(), id); saveReels(l); return l; };
