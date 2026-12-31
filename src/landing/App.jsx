import { useState } from 'react';
import Hero from './Hero.jsx';
import ProbarIA from './ProbarIA.jsx';
import Precios from './Precios.jsx';
import Checkout from './Checkout.jsx';
import { load, save } from '../account.js';
import { buy } from '../plans.js';

const PASOS = [
  ['Elige qué quieres contar', 'Un producto, una promoción, tus tips o un dato que sorprenda. Cada receta ya sabe qué escena va primero.'],
  ['Llena cinco datos', 'Nombre, precio, por qué comprarlo. Si quieres, una foto. Para el dato viral sólo escribes el tema y la IA arma el guion.'],
  ['Descarga tu MP4', 'Cambia colores o música si quieres y descárgalo en 1080×1920, listo para publicar.'],
];

const PREGUNTAS = [
  ['¿Necesito saber editar o escribir prompts?', 'No. Las recetas ya traen el orden de las escenas, la animación y la música. Sólo escribes los datos de tu producto o tu tema.'],
  ['¿La música tiene derechos de autor?', 'No. Cada reel trae una pista instrumental original que se compone en tu teléfono, así que no te bajan el video por derechos.'],
  ['¿Qué pasa si se me acaban los reels del día?', 'Esperas a la medianoche, cuando se reinicia tu cuota, o usas un paquete de reels sueltos.'],
  ['¿Cómo pago?', 'Con tarjeta, en OXXO o por transferencia SPEI. En este prototipo el pago está simulado: no se cobra nada.'],
  ['¿Los datos de la IA son reales?', 'La IA explica hechos conocidos y evita dar estadísticas o citar estudios, porque todavía no consulta fuentes. Puede equivocarse: revisa siempre antes de publicar.'],
];

export default function App() {
  const [periodo, setPeriodo] = useState('mensual');
  const [item, setItem] = useState(null);
  const [aviso, setAviso] = useState('');

  const confirmar = () => {
    save(buy(load(), item));
    setAviso('Compra simulada activada. Abriendo la app…');
    setTimeout(() => { location.href = './app/'; }, 1300);
  };

  return (
    <>
      <p className="aviso-proto">Prototipo: los precios son una propuesta y ningún pago es real.</p>

      <header className="barra">
        <a className="marca" href="./">
          <Rayo /> Rielo
        </a>
        <nav aria-label="Principal">
          <a href="#como">Cómo funciona</a>
          <a href="#probar">Probar la IA</a>
          <a href="#precios">Precios</a>
          <a className="boton" href="./app/">Abrir la app</a>
        </nav>
      </header>

      <main>
        <Hero />

        <section id="como" className="pasos">
          <h2>Así de fácil</h2>
          <ol>
            {PASOS.map(([t, d]) => (
              <li key={t}><h3>{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </section>

        <ProbarIA />

        <section className="quien">
          <div>
            <h2>Para tu negocio</h2>
            <p>La cafetería que estrena sabor, la barbería con promoción del sábado, la tienda que quiere mover el inventario. Un reel diario sin contratar a nadie.</p>
          </div>
          <div>
            <h2>Para tu cuenta</h2>
            <p>Creadores, coaches y divulgadores que necesitan variedad: tips, listas y curiosidades explicadas con claridad, con tu cuenta al final de cada video.</p>
          </div>
        </section>

        <Precios periodo={periodo} setPeriodo={setPeriodo} onBuy={setItem} />

        <section className="preguntas">
          <h2>Preguntas</h2>
          {PREGUNTAS.map(([q, a]) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </section>
      </main>

      <footer className="pie">
        <a className="marca" href="./"><Rayo /> Rielo</a>
        <p>Hecho en México con el motor de ReelForge.</p>
      </footer>

      {item && <Checkout item={item} periodo={periodo} onCancel={() => setItem(null)} onPay={confirmar} />}
      {aviso && <p className="listo" role="status">{aviso}</p>}
    </>
  );
}

function Rayo({ color = '#ffd23f' }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M18 2 5 18h9l-2 12 13-16h-9z" fill={color} stroke="#0a0f3c" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}
