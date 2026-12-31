import { useEffect, useRef, useState } from 'react';
import { build, dress, guionRielo } from '../recipes.js';
import { player } from '../demo.js';
import { API } from '../api.js';

const EJEMPLO = 'Por qué los gatos ronronean';

// The real AI on the landing: write a topic, see the reel play, continue in the app with the same script.
export default function ProbarIA() {
  const canvas = useRef(null);
  const demo = useRef(null);
  const [tema, setTema] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [guion, setGuion] = useState(null);

  useEffect(() => {
    demo.current = player(canvas.current, { scale: 0.5 });
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? demo.current.play() : demo.current.pause()));
    io.observe(canvas.current);
    return () => { io.disconnect(); demo.current.stop(); };
  }, []);

  useEffect(() => {
    const p = guion?.project || build('viral', {});
    demo.current.show(dress(p, 'ilustrado').proj);
  }, [guion]);

  const escribir = async (e) => {
    e.preventDefault();
    setOcupado(true); setError('');
    const t = tema.trim() || EJEMPLO;
    try { setGuion({ kind: 'viral', fields: { tema: t }, project: await guionRielo(API, 'viral', { tema: t }) }); } catch (x) { setError(x.message); } finally { setOcupado(false); }
  };
  const continuar = () => { try { sessionStorage.setItem('rielo.guion', JSON.stringify(guion)); } catch { /* the app opens with its example */ } };

  return (
    <section id="probar" className="probar">
      <div>
        <h2>Dale un tema. La IA escribe el reel.</h2>
        <form onSubmit={escribir}>
          <label htmlFor="tema-ia">¿De qué quieres hablar?</label>
          <input id="tema-ia" value={tema} onChange={(e) => setTema(e.target.value)} maxLength={90} placeholder={EJEMPLO} />
          <button className="boton" disabled={ocupado}>{ocupado ? 'Escribiendo, tarda unos segundos…' : 'Escribir mi reel'}</button>
        </form>
        <div aria-live="polite">
          {error && <p className="error">{error}</p>}
          {guion && !error && (
            <>
              <ol>{guion.project.board.map((l, i) => <li key={i}>{l.text}</li>)}</ol>
              <a className="boton" href="./app/" onClick={continuar}>Editarlo en la app</a>
            </>
          )}
        </div>
        <p className="nota">Escribir el guion es gratis, con un límite diario. Descargar el video usa un reel de paquete. La IA puede equivocarse: revisa antes de publicar.</p>
      </div>
      <div className="telefono"><canvas ref={canvas} role="img" aria-label="Vista previa del reel escrito por la IA" /></div>
    </section>
  );
}
