import { useEffect, useRef, useState } from 'react';
import { RECIPES, build } from '../recipes.js';
import { player } from '../demo.js';

const example = (k) => Object.fromEntries(RECIPES[k].fields.map(([id, , ph]) => [id, ph]));

export default function Hero() {
  const canvas = useRef(null);
  const demo = useRef(null);
  const [recipe, setRecipe] = useState('producto');

  useEffect(() => {
    demo.current = player(canvas.current, { scale: 0.5 });
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? demo.current.play() : demo.current.pause()));
    io.observe(canvas.current);
    return () => { io.disconnect(); demo.current.stop(); };
  }, []);

  useEffect(() => {
    const p = build(recipe, example(recipe));
    demo.current?.show(p, { theme: p.theme, look: 'limpio' });
  }, [recipe]);

  return (
    <section className="hero">
      <div className="hero-texto">
        <p className="kicker">Reels verticales en tres toques</p>
        <h1>Tu reel, en lo que cae un rayo.</h1>
        <p className="bajada">
          Eliges qué vendes o qué sabes, pones colores y sale un video vertical con animación, música y subtítulos,
          listo para Instagram, TikTok y Shorts. Sin editar y sin escribir prompts.
        </p>
        <div className="acciones">
          <a className="boton" href="./app/">Hacer mi primer reel gratis</a>
          <a className="boton secundario" href="#precios">Ver precios</a>
        </div>
        <p className="nota">1 reel gratis al día, sin tarjeta.</p>
      </div>

      <figure className="vitrina" aria-label="Ejemplo de reel en vivo">
        <div className="telefono">
          <canvas ref={canvas} role="img" aria-label="Reel de ejemplo reproduciéndose" />
        </div>
        <figcaption>
          <div className="recetas" role="tablist" aria-label="Receta de ejemplo">
            {Object.entries(RECIPES).map(([k, r]) => (
              <button key={k} role="tab" aria-selected={recipe === k} onClick={() => setRecipe(k)}>
                {r.name}
              </button>
            ))}
          </div>
          <p className="nota">Hecho en vivo por el motor, aquí en tu navegador.</p>
        </figcaption>
      </figure>
    </section>
  );
}
