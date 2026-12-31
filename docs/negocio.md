# Rielo: propuesta de negocio (borrador, diciembre 2026)

> Prototipo. Los pagos están simulados y los precios son una propuesta para validar. Las cifras de competidores y de APIs
> vienen de fuentes públicas de terceros: confírmalas en las páginas oficiales antes de fijar precios.

## La idea en una línea

Reels verticales con acabado profesional en tres toques, para comercios y creadores de habla hispana,
**sin tener que escribir prompts ni editar**: eliges una receta, llenas cinco campos, eliges colores y exportas el MP4.

## Por qué puede funcionar

- **El video se hace en el teléfono.** El motor de ReelForge dibuja, anima, compone la música y exporta el MP4 en el
  dispositivo. El servidor no renderiza nada, así que cada reel cuesta casi cero.
- **Lo único que cuesta es la IA**, y no siempre: las recetas de *Producto*, *Promoción* y *Tips* no usan IA.
  Sólo el *Dato viral* (guion con IA) y la *voz con IA* gastan.
- **Nicho claro.** Los competidores (InVideo, Submagic, Reelify AI para Shopify) son en inglés o están pensados para
  e-commerce grande. Aquí: español de México, tiendas de barrio, barberías, cafeterías, coaches y divulgadores.

## El nombre

| Nombre | ¿Existe? | Detalle |
|---|---|---|
| Reelify | **Sí, dos veces en el mismo nicho** | [Reelify AI para Shopify](https://apps.shopify.com/reelify-ai) (videos de producto con voces, desde 19 USD/mes) y [Reelify AI, clipper para Mac](https://www.producthunt.com/products/reelify-ai-2/launches). Evitarlo: confusión y riesgo de marca. |
| ReelForge AI | Sí | reelforgeai.io |
| Reelo | Sí | reelo-web.pages.dev |
| **Rielo** | **No se encontró ninguna app** | Sólo usos de la palabra "relámpago" en otros giros (préstamos, "oferta relámpago"). Juego de palabras *reel + relámpago*: rápido, mexicano, fácil de recordar. |

Antes de invertir en marca: buscar en el [MARCia del IMPI](https://marcia.impi.gob.mx/) (clases 9 y 42) y registrar el
dominio (`rielo.com` / `.mx`).

## Costos por reel (estimados)

| Concepto | Costo aproximado | Comentario |
|---|---|---|
| Video, animación, música, exportar MP4 | **$0** | En el teléfono del usuario |
| Guion con IA (receta *Dato viral*) | ~0.01 USD | ~3 000 tokens en un modelo "flash" (DeepSeek, Gemini Flash, Groq) |
| Investigación con fuentes reales | ~0.01–0.02 USD | OpenAlex y PubMed son gratis; sólo cuenta el LLM |
| Voz con IA, 60 s | ~0.04–0.07 USD | ElevenLabs Flash/Turbo o Multilingual, ~900 caracteres |
| Comisión de cobro | ~3.5 % + IVA | Mercado Pago / Stripe MX |

En el peor caso (alguien que usa todo su plan todos los días) el margen bruto sigue arriba del 50 %
(lo comprueba `worstCase()` en `src/plans.js` y su prueba).

## Sobre FreeLLMAPI: sí como enrutador, no con llaves gratuitas

Tu idea de "una API general por medio de FreeLLMAPI" es buena **como enrutador**: una sola URL, cambio automático de
proveedor si uno falla, conteo de uso por llave. Pero:

- Las llaves de **nivel gratuito** de Google, Groq, Cerebras, etc. **no se pueden revender ni usar para un servicio comercial**
  (lo prohíben sus términos y sus límites por minuto/día se agotan con pocos usuarios). FreeLLMAPI mismo se describe como
  de uso personal.
- **Propuesta:** el mismo FreeLLMAPI (o un Worker de Cloudflare que haga lo mismo) cargado con **llaves de pago**
  (DeepSeek, Gemini de pago, Groq Dev Tier). Con lo que entra por suscripciones y paquetes compras créditos por adelantado.
  A ~0.01 USD por guion, 100 USD de créditos son ~10 000 reels con IA.
- La llave de negocio **nunca va en la app**: la app llama a `/api/generate` de tu Worker, que valida plan y cuota y
  sólo entonces llama al modelo (ver `worker/`).

**Cómo quedó (31 de diciembre de 2026):** el FreeLLMAPI completo no corre en un Worker (usa Express y SQLite nativo), así
que `worker/router.js` hace su función principal, pasar al siguiente modelo cuando uno falla. Usa Workers AI, que no necesita
llave: 10 000 neuronas gratis al día (~40 guiones) y después 0.011 USD por cada 1 000 con el plan Workers Paid. Para sumar
DeepSeek, Groq, Gemini u OpenRouter basta su llave **de pago** como secreto y agregarlos a `AI_CHAIN`.

## Planes propuestos (MXN, IVA incluido)

Cuota diaria que se **reinicia a la medianoche** del usuario; las voces con IA se cuentan por mes porque son lo más caro.

| Plan | Mensual | Anual (2 meses gratis) | Reels al día | Con IA al día | Voces IA/mes | Duración | Extras |
|---|---|---|---|---|---|---|---|
| Gratis | $0 | – | 1 | 0 | 0 | 30 s, 720p | Marca de agua |
| Creador | $99 | $990 | 5 | 3 | 20 | 60 s, 1080p | Sin marca de agua |
| **Pro** | **$249** | **$2,490** | 15 | 10 | 40 | 90 s | Fuentes reales, tu logo y colores |
| Negocio | $599 | $5,990 | 40 | 25 | 120 | 90 s | 3 marcas, 3 personas |

**Paquetes sin suscripción** (no caducan, se gastan después de la cuota del día y desbloquean la IA):
10 reels $59 · 30 reels $149 · 100 reels $399.

## ¿Pago único o suscripción?

**Recomendación: suscripción como base + paquetes como "pago único" + una licencia Fundador limitada.**

- Un pago único **sin límite** es una deuda: cada reel con IA y cada voz te cuesta para siempre, y el ingreso fue una vez.
- Los **paquetes** cubren a quien no quiere suscribirse (comercios que publican por temporadas) y cada reel ya está pagado.
- **Fundador** ($1,990 una vez, sólo los primeros 200): de por vida con la cuota de Creador pero con IA reducida
  (5 reels/día, 2 con IA, 10 voces al mes). Te da capital inicial para comprar créditos y una comunidad de primeros
  usuarios. Con su cuota acotada, el costo máximo por Fundador es de ~1.3 USD al mes.
- Variante para usuarios técnicos: **"trae tu propia llave"** (BYOK) en el plan Pro: sin límite de IA porque la paga él.

## Cobros

- **Web y APK fuera de Play Store:** Mercado Pago (tarjeta, OXXO, SPEI; suscripciones con "preapproval") o Stripe México.
  El Worker recibe el *webhook* del pago y activa el plan.
- **Google Play:** si la app se publica ahí, los bienes digitales **deben** cobrarse con Google Play Billing
  (15 % en suscripciones). Lo práctico: lanzar como web + APK descargable, y llegar a Play cuando haya tracción.
- Facturación (CFDI): un servicio como Facturapi o el propio Mercado Pago cuando haya volumen.

## Cómo se simplifica respecto a ReelForge

| ReelForge (herramienta completa) | Rielo (producto) |
|---|---|
| ~40 opciones: estilos, potencias, modelos, llaves, escenas a mano | 4 recetas, 5 campos, 3 decisiones (colores, música, duración) |
| El usuario pone sus propias llaves de IA | La IA la pone el negocio, medida por plan |
| Para quien ya hace contenido | Para quien vende algo y no tiene tiempo |

El motor es el mismo (`src/engine/`, copiado de ReelForge Móvil), así que la calidad del video es idéntica.

## Siguientes pasos

1. Validar precios: landing con lista de espera y botón de compra simulado; medir clics por plan.
2. Elegir pasarela (Mercado Pago recomendado para México) y crear cuentas de prueba (*sandbox*).
3. Desplegar el Worker con KV: cuentas, cuota diaria y *webhook* de pagos.
4. Comprar los primeros créditos de un proveedor de pago y conectarlo detrás del Worker.
5. Empaquetar la app como APK (Capacitor, igual que ReelForge Móvil) cuando el flujo web esté probado.
