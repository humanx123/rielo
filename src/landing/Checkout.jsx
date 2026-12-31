import { useState } from 'react';
import { PACKS, price } from '../plans.js';
import { comprar } from '../shop.js';

// Confirms the pack and sends the buyer to Stripe's page. Card data never touches Rielo.
export default function Checkout({ item, modo, onCancel }) {
  const k = PACKS.find((x) => x.id === item.pack);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const pagar = async () => {
    setOcupado(true); setError('');
    try { await comprar(k.id); } catch (e) { setError(e.message); setOcupado(false); }
  };

  return (
    <div className="velo" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="caja" role="dialog" aria-modal="true" aria-labelledby="caja-t">
        <h2 id="caja-t">Paquete de {k.reels} reels</h2>
        <p>Cada reel sale en 1080p, hasta de 60 s y sin marca de agua, e incluye hasta 3 guiones con IA. No caducan.</p>
        <div className="caja-total"><span>Pago único</span><strong>{price(k.mxn)} MXN</strong></div>
        <p className="nota">{modo === 'test' ? 'Modo de prueba: no se cobra dinero real.' : 'Pagas en la página segura de Stripe. Rielo no ve los datos de tu tarjeta.'}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="acciones">
          <button className="boton secundario" onClick={onCancel}>Cancelar</button>
          <button className="boton" disabled={ocupado} onClick={pagar}>{ocupado ? 'Abriendo Stripe…' : 'Ir a pagar'}</button>
        </div>
      </div>
    </div>
  );
}
