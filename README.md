# Rielo ⚡

**Tu reel, en lo que cae un rayo.** Reels verticales con acabado profesional para comercios y creadores, en tres toques:
eliges una receta, llenas cinco datos y descargas el MP4.

- **Landing:** https://rielo.mdatosinfo.workers.dev/ (también en https://humanx123.github.io/rielo/)
- **App (prototipo):** https://rielo.mdatosinfo.workers.dev/app/

> Los paquetes de reels se cobran con Stripe cuando hay una clave guardada en `/admin`; sin clave, los pagos están cerrados. La cuota gratis vive en el navegador y el saldo comprado, en el Worker. Los planes mensuales y Fundador aún no se venden.

## Qué hay aquí

| Ruta | Qué es |
|---|---|
| `index.html`, `src/landing.*` | Landing: reel en vivo en el hero, planes mensual/anual, paquetes sin suscripción, licencia Fundador (próximamente) y compra con Stripe |
| `app/`, `src/app.*` | App: 4 recetas (Producto, Promoción, Tips, Dato viral con IA), vista previa en vivo, exportar MP4, cuota diaria con reinicio a la medianoche y muro de planes |
| `src/plans.js` | Planes, paquetes, cuota diaria y mensual. Lo comparten la app, la landing, las pruebas y el Worker |
| `src/recipes.js` | Las recetas: un formulario corto se vuelve un tablero de escenas que el motor dibuja |
| `src/engine/` | El motor de [ReelForge Móvil](https://github.com/humanx123/reelforge-mobile): dibujo, música original y exportación MP4 con WebCodecs, todo en el dispositivo |
| `worker/` | API en Cloudflare Workers (`rielo-api`, desplegada): la IA incluida (`router.js` prueba varios modelos en cadena), límites diarios, cobro con Stripe (`pay.js`) y saldo por comprador (`account.js`) |
| `docs/negocio.md` | La propuesta de negocio: nombre, costos, planes, pago único vs. suscripción, cobros |

## Planes propuestos

| Plan | Precio | Reels al día | Con IA | Voces IA/mes | Video |
|---|---|---|---|---|---|
| Gratis | $0 | 1 | – | – | 30 s, 720p, marca de agua |
| Creador | $99/mes | 5 | 3 | 20 | 60 s, 1080p |
| Pro | $249/mes | 15 | 10 | 40 | 90 s, fuentes, tu logo |
| Negocio | $599/mes | 40 | 25 | 120 | 3 marcas, 3 personas |

Paquetes que no caducan: 10 reels $59, 30 reels $149, 100 reels $399. Licencia Fundador: $1,990 una vez (primeros 200).

## Desarrollo

```bash
npm install
npm run dev     # landing en /, app en /app/
npm test        # cuota, planes y recetas
npm run build   # dist/ para GitHub Pages
```

La web en Cloudflare se publica con `npm run deploy:web` y la API con `npm run deploy:api`. El panel `/admin` de la API maneja llaves, modelos y topes. Camino al cobro: `docs/cobro-real.md`.

Cada *push* a `main` prueba, construye y publica en GitHub Pages.
