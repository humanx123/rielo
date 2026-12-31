// Publishing copy for each network, built from the reel itself, or from the text the AI left in `post` and `hashtags`. Pure functions.
// Limits follow each platform's public guidance and are conservative on purpose.

export const REDES = [
  { id: 'youtube', name: 'YouTube Shorts', titulo: 100, descripcion: 5000, hashtags: 3 },
  { id: 'instagram', name: 'Instagram Reels', titulo: 0, descripcion: 2200, hashtags: 5 },
  { id: 'tiktok', name: 'TikTok', titulo: 0, descripcion: 2200, hashtags: 5 },
  { id: 'facebook', name: 'Facebook Reels', titulo: 0, descripcion: 2000, hashtags: 3 },
];

const STOP = new Set(['de', 'la', 'el', 'los', 'las', 'y', 'o', 'a', 'en', 'con', 'por', 'para', 'un', 'una', 'que', 'del', 'al', 'es', 'se', 'lo', 'su', 'tu', 'mi', 'te', 'me', 'no', 'si', 'sí']);
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cut = (s, max) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);

// Hashtags from the title and the script: words of 4+ letters, without accents or stop words, most frequent first.
export function hashtags(proj, max = 5) {
  if (proj.hashtags?.length) return proj.hashtags.slice(0, max).map((h) => `#${h}`);
  const texto = `${proj.title || ''} ${proj.hook || ''} ${proj.script || ''}`
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const cuenta = new Map();
  for (const w of texto.match(/[a-zñ]{4,}/g) || []) {
    if (STOP.has(w)) continue;
    cuenta.set(w, (cuenta.get(w) || 0) + 1);
  }
  return [...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([w]) => `#${w}`);
}

// The text for one network. `cuenta` is the creator's handle (optional) and is added at the end.
export function copyFor(proj, red, { cuenta = '' } = {}) {
  const titulo = clean(proj.title) || clean(proj.hook) || 'Reel';
  const tags = hashtags(proj, red.hashtags);
  const gancho = clean(proj.hook);
  const cierre = clean(proj.cta);
  const firma = clean(cuenta);
  const cuerpo = clean(proj.post) || [gancho, cierre].filter(Boolean).join('. ').replace(/([?!.])\./g, '$1');
  let descripcion = [cuerpo, firma, tags.join(' ')].filter(Boolean).join('\n\n');
  descripcion = cut(descripcion, red.descripcion);
  const out = { red: red.name, descripcion, hashtags: tags };
  if (red.titulo) out.titulo = cut(titulo, red.titulo);
  return out;
}

export function publicar(proj, opts = {}) {
  return REDES.map((red) => copyFor(proj, red, opts));
}
