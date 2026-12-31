import { PLANS, PACKS, FOUNDER, price, monthlyOfYear } from '../plans.js';

// Plans, packs and the founder license. Only the packs are on sale; the rest waits until what it promises exists.
export default function Precios({ periodo, setPeriodo, onBuy, abierto }) {
  return (
    <section id="precios" className="precios">
      <header className="precios-cabeza">
        <h2>Precios claros, en pesos</h2>
        <p>Hoy puedes usar Rielo gratis o comprar reels sueltos. Los planes mensuales llegan pronto.</p>
        <div className="periodo" role="radiogroup" aria-label="Forma de pago">
          {['mensual', 'anual'].map((p) => (
            <label key={p} className={periodo === p ? 'on' : ''}>
              <input type="radio" name="periodo" value={p} checked={periodo === p} onChange={() => setPeriodo(p)} />
              {p === 'mensual' ? 'Mensual' : <>Anual <small>2 meses gratis</small></>}
            </label>
          ))}
        </div>
      </header>

      <div className="planes">
        {Object.entries(PLANS).map(([id, p]) => {
          const anual = periodo === 'anual' && p.yearly;
          return (
            <article key={id} className={`plan${p.best ? ' destacado' : ''}`}>
              {p.best && <span className="liston">El que más conviene</span>}
              <h3>{p.name}</h3>
              <p className="cuanto">
                {p.mxn ? price(anual ? monthlyOfYear(p) : p.mxn) : '$0'}
                <small> /mes</small>
              </p>
              <p className="detalle">
                {!p.mxn ? 'Siempre gratis' : anual ? `${price(p.yearly)} al año` : `o ${price(monthlyOfYear(p))}/mes pagando el año`}
              </p>
              <p className="pitch">{p.pitch}</p>
              <ul>{p.perks.map((x) => <li key={x}>{x}</li>)}</ul>
              {p.mxn ? (
                <button className="boton secundario" disabled>Próximamente</button>
              ) : (
                <a className="boton secundario" href="./app/">Empezar gratis</a>
              )}
            </article>
          );
        })}
      </div>

      <div className="paquetes">
        <div>
          <h2>Compra reels sueltos</h2>
          <p>Sin suscripción y sin caducidad. Cada reel sale en 1080p, sin marca de agua, y puede escribirlo la IA.{!abierto && ' Los pagos abren pronto.'}</p>
        </div>
        <div className="boletos">
          {PACKS.map((k) => (
            <button key={k.id} className="boleto" disabled={!abierto} onClick={() => onBuy({ pack: k.id })}>
              <span className="talon"><b>{k.reels}</b> reels</span>
              <span className="que">
                <strong>Paquete de {k.reels}</strong>
                <small>{price(Math.round((k.mxn / k.reels) * 10) / 10)} por reel</small>
              </span>
              <span className="mxn">{price(k.mxn)}</span>
            </button>
          ))}
        </div>
      </div>

      <aside className="fundador" aria-labelledby="fundador-t">
        <div>
          <h2 id="fundador-t">Licencia Fundador: pagas una vez</h2>
          <p>Para los primeros 200: el plan Creador de por vida (5 reels al día, 2 con IA y 10 voces al mes) y voz en las decisiones del producto.</p>
        </div>
        <div className="fundador-precio">
          <strong>{price(FOUNDER.mxn)}</strong>
          <span>pago único</span>
          <button className="boton rosa" disabled>
            Próximamente
          </button>
        </div>
      </aside>
    </section>
  );
}
