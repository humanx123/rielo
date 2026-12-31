# Cobro real

Los paquetes de reels se cobran con Stripe. Los planes mensuales y Fundador aparecen como «Próximamente».

## Abrir y cerrar los pagos
En `/admin`, sección «Cobros con Stripe»:

- Guardar una clave `sk_live_…` abre los pagos con dinero real. Con `sk_test_…` abre el modo de prueba.
- «Quitar» cierra los pagos. Lo ya comprado se sigue pudiendo usar.
- Al guardar, el panel pide a Stripe que avise de pagos y reembolsos a `/api/webhook`.

## Cómo funciona
1. La app envía sólo el paquete elegido. El precio sale de `src/plans.js` en el servidor.
2. El cliente paga en la página de Stripe.
3. El Worker consulta el pago en Stripe con la clave del dueño y comprueba estado, monto y moneda. No confía en lo que diga el navegador ni el aviso.
4. El saldo se guarda bajo un código (`rl_…`) que el cliente recibe. Cada pago se acredita una sola vez.
5. Cada descarga gasta un reel. Cada reel comprado incluye hasta 3 guiones con IA.
6. Un reembolso total o una disputa quitan los reels de ese pago. Uno parcial no.

Si un cliente pierde su código, está en Stripe: abre su pago, busca la sesión de Checkout y mira `token` en los metadatos.

## Antes de anunciarlo
- Términos, aviso de privacidad, política de reembolsos y contacto en la landing.
- Contador: régimen, IVA y facturas (CFDI). Buscar «Rielo» en el IMPI.
- Una compra real de $59 y su reembolso.

## Antes de vender planes mensuales
- Construir lo que anuncian: voces con IA, logo propio, 3 marcas y 3 personas.
- Botón «Cancelar» y correo automático al menos cinco días naturales antes de renovar (artículo 76 Bis de la Ley Federal de Protección al Consumidor).
