import { PLANS, PACKS, FOUNDER, price, monthlyOfYear } from '../plans.js';
import { foundersSold } from '../account.js';

// Plans, packs and the founder license. Each buy button calls onBuy with the item.
export default function Precios({ periodo, setPeriodo, onBuy }) {
  const left = Math.max(0, FOUNDER.limit - foundersSold());

  return (
    <section id="precios" className="precios">
      <header className="precios-cabeza">
        <h2>Precios claros, en pesos</h2>
        <p>Tu cuota de reels se reinicia cada medianoche. Cancelas cuando quieras.</p>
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
                <button className={`boton${p.best ? '' : ' secundario'}`} onClick={() => onBuy({ plan: id, billing: periodo })}>
                  Elegir {p.name}
                </button>
              ) : (
                <a className="boton secundario" href="./app/">Empezar gratis</a>
              )}
            </article>
          );
        })}
      </div>

      <div className="paquetes">
        <div>
          <h2>¿Sin suscripción? Compra reels sueltos</h2>
          <p>Los paquetes no caducan. Se usan cuando se acaba tu cuota del día y también sirven para los reels con IA.</p>
        </div>
        <div className="boletos">
          {PACKS.map((k) => (
            <button key={k.id} className="boleto" onClick={() => onBuy({ pack: k.id })}>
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
          <p className="quedan">{left ? `Quedan ${left} de ${FOUNDER.limit} licencias.` : 'Se agotaron las licencias de fundador.'}</p>
        </div>
        <div className="fundador-precio">
          <strong>{price(FOUNDER.mxn)}</strong>
          <span>pago único</span>
          <button className="boton rosa" disabled={!left} onClick={() => onBuy({ founder: true })}>
            Quiero ser fundador
          </button>
        </div>
      </aside>
    </section>
  );
}
