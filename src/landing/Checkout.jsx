import { useState } from 'react';
import { PLANS, PACKS, FOUNDER, price } from '../plans.js';

// Simulated checkout: no card fields. Paying only activates the purchase in this browser.
function describe(it) {
  if (it.plan) {
    const p = PLANS[it.plan], anual = it.billing === 'anual';
    return { que: `Plan ${p.name}: ${p.perks.slice(0, 2).join(', ').toLowerCase()}.`, mxn: anual ? p.yearly : p.mxn, periodo: anual ? 'Total por un año' : 'Total al mes' };
  }
  if (it.pack) {
    const k = PACKS.find((x) => x.id === it.pack);
    return { que: `Paquete de ${k.reels} reels. No caduca.`, mxn: k.mxn, periodo: 'Pago único' };
  }
  return { que: `Licencia ${FOUNDER.name}: el plan Creador de por vida.`, mxn: FOUNDER.mxn, periodo: 'Pago único' };
}

export default function Checkout({ item, onCancel, onPay }) {
  const d = describe(item);
  const [metodo, setMetodo] = useState('tarjeta');

  return (
    <div className="velo" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="caja" role="dialog" aria-modal="true" aria-labelledby="caja-t">
        <h2 id="caja-t">Confirmar compra</h2>
        <p>{d.que}</p>
        <div className="caja-total"><span>{d.periodo}</span><strong>{price(d.mxn)} MXN</strong></div>

        <fieldset className="metodos">
          <legend>Cómo quieres pagar</legend>
          {[['tarjeta', 'Tarjeta'], ['oxxo', 'OXXO'], ['spei', 'SPEI']].map(([v, t]) => (
            <label key={v}>
              <input type="radio" name="metodo" value={v} checked={metodo === v} onChange={() => setMetodo(v)} />
              {t}
            </label>
          ))}
        </fieldset>

        <p className="nota">Prototipo: aquí se abriría Mercado Pago. No escribas datos de tarjeta; este botón sólo simula el pago.</p>

        <div className="acciones">
          <button className="boton secundario" onClick={onCancel}>Cancelar</button>
          <button className="boton" onClick={onPay}>Simular pago</button>
        </div>
      </div>
    </div>
  );
}
