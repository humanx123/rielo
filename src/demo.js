// Plays a reel on a canvas in real time with the engine (landing hero and app preview).
import { drawFrame, W, H } from './engine/renderer.js';

export function player(canvas, { scale = 0.5, overlay } = {}) {
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  let proj = null, opts = {}, t0 = 0, raf = 0, paused = false, at = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const total = () => (proj?.times?.at(-1)?.end ?? 5) + 1.6;
  const paint = (t) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrame(ctx, proj, t, opts);
    overlay?.(ctx, t);
  };
  const tick = (now) => {
    if (!proj) return;
    if (!t0) t0 = now - at * 1000;
    at = ((now - t0) / 1000) % total();
    paint(at);
    raf = requestAnimationFrame(tick);
  };
  const api = {
    show(p, o = {}) {
      proj = p; opts = o; at = 0; t0 = 0;
      cancelAnimationFrame(raf);
      if (reduce || paused) paint(reduce ? Math.min(1.2, total()) : 0); else raf = requestAnimationFrame(tick);
    },
    pause() { paused = true; cancelAnimationFrame(raf); },
    play() { if (!proj || reduce) return; paused = false; t0 = 0; raf = requestAnimationFrame(tick); },
    get paused() { return paused; },
    stop() { cancelAnimationFrame(raf); },
    seek(s) { at = s + 0.01; t0 = 0; if (paused || reduce) paint(at + 0.9); },
    redraw() { if (proj) paint(at); },
  };
  return api;
}
