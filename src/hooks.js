// A/B variants of the first line (the hook). Pure: no AI. The creator picks one; the others are for trial reels.
const VARIANTES = [
  ['original', 'Tu frase', (h) => h],
  ['pregunta', 'Como pregunta', (h) => (h.startsWith('¿') ? h : `¿Lo sabías? ${h}`)],
  ['contrario', 'Contrarian', (h) => `Nadie te dice esto: ${h.replace(/^[¿¡]\s*/, '').replace(/[?!]+$/, '')}`],
];

export const variantesGancho = (hook) => {
  const base = String(hook || '').replace(/\s+/g, ' ').trim();
  if (!base) return [];
  return VARIANTES.map(([id, nombre, fn]) => ({ id, nombre, texto: fn(base).slice(0, 140) }));
};
