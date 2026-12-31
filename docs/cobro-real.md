# De la simulación al cobro real

Comisiones y requisitos legales: confírmalos en Mercado Pago, con tu contador y en el Diario Oficial. Consultados el 31 de diciembre de 2026.

## 1. Vender sólo lo que existe
Los planes anuncian voces con IA, logo propio, 3 marcas y 3 personas. La app todavía no lo hace. Construirlo o quitarlo antes de cobrar.

## 2. Empezar por los paquetes
Orden: paquetes de reels (pago único), luego Fundador, al final suscripciones. El pago único no necesita renovaciones, avisos ni
cancelaciones, y acepta OXXO y SPEI.

## 3. Lo que hace el dueño
1. Cuenta de Mercado Pago verificada, con RFC y cuenta bancaria.
2. Mercado Pago Developers: crear una aplicación y usuarios de prueba (vendedor y comprador).
3. Guardar como secretos del Worker, nunca en el código: `MP_ACCESS_TOKEN` (primero el de prueba) y `PAY_SECRET` (firma de webhooks).
4. Términos, aviso de privacidad, política de reembolsos y contacto en la landing.
5. Contador: régimen, IVA y facturas (CFDI). Buscar «Rielo» en el IMPI.

## 4. Lo que se programa
1. Cuentas reales: entrar con un código por correo. La cuota pasa del navegador al servidor, idealmente un Durable Object por cuenta.
2. `/api/checkout`: crea el cobro. El precio sale de `src/plans.js` en el servidor, nunca de lo que envía la app.
3. `/api/webhook`: valida `x-signature` (HMAC-SHA256), consulta el pago en la API de Mercado Pago y comprueba estado, monto y moneda.
   Cada pago se aplica una sola vez, aunque el aviso llegue repetido.
4. Reembolsos y contracargos: retiran lo comprado.
5. Pagos y clientes en el panel `/admin`.

## 5. Suscripciones
La reforma al artículo 76 Bis de la Ley Federal de Protección al Consumidor pide consentimiento expreso con monto y periodicidad, aviso
al menos cinco días naturales antes de renovar y cancelación sin trabas. Hace falta un botón «Cancelar» y un correo automático.

## 6. Salir
Probar en modo de prueba: pago aprobado, rechazado, pendiente (OXXO), aviso repetido y firma falsa. Después una compra real de $59 y su reembolso.
