// The AI recipe's prompt. Shared by the app (direct gateway in the prototype) and the Worker (production).
export const viralPrompt = (tema, cuenta) => `Escribe el guion de un reel vertical de 30 a 40 segundos en español de México sobre: «${tema}».
Reglas: sólo hechos de conocimiento general y bien establecidos. No tienes acceso a fuentes: no menciones estudios, universidades, instituciones ni fechas de investigaciones, y no des porcentajes ni estadísticas. Una cifra sólo si es un hecho básico e indiscutible (como «tres corazones»). Si dudas de un dato, explica el mecanismo sin números. Frases cortas, de 6 a 14 palabras, una idea por frase.
Devuelve sólo JSON: {"title":"…","lines":[{"text":"frase","show":"pregunta|titular|palabras|cifra|dato|pausa","headline":"2 a 5 palabras","value":"sólo si show es cifra"}]}
La primera frase es un gancho que detiene el scroll (pregunta o dato sorprendente). Entre 6 y 8 frases. La última invita a seguir a ${cuenta || 'la cuenta'}.`;

const SHOWS = ['pregunta', 'titular', 'palabras', 'cifra', 'dato', 'cita', 'pausa'];
// The model's answer → scene lines. Throws when there is no usable script.
// Percentages and named sources are rejected: the model has no sources, so those are almost always made up.
const INVENTED = /\d\s?%|por ciento|seg[uú]n (la|el|un|una) (universidad|instituto|estudio|fda|oms|nasa)|un estudio (de|revel|mostr|encontr)/i;
export function viralLines(out) {
  const lines = (Array.isArray(out?.lines) ? out.lines : []).filter((l) => l?.text).slice(0, 9)
    .map((l) => ({ text: String(l.text), show: SHOWS.includes(l.show) ? l.show : 'titular', headline: l.headline && String(l.headline), value: l.value == null ? undefined : String(l.value) }));
  if (lines.length < 3) throw new Error('La IA no devolvió un guion válido. Intenta otra vez.');
  if (lines.some((l) => INVENTED.test(`${l.text} ${l.headline || ''} ${l.value || ''}`))) throw new Error('El guion traía cifras o fuentes sin comprobar. Intenta otra vez.');
  return lines;
}
