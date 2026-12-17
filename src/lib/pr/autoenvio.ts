import { revisarHechos } from "./hechos";
import { esCorreo } from "./fechas";

/**
 * LAS REGLAS DEL ENVÍO AUTOMÁTICO.
 *
 * El sistema califica, redacta y programa el envío. Josué recibe un aviso por
 * Telegram y tiene una ventana para decir «parar». Si no dice nada, sale solo.
 *
 * Este archivo decide QUÉ puede salir solo. Todo lo que no cumpla cada regla
 * no se descarta: queda esperándolo en el tablero. Preferimos una mención
 * perdida que una respuesta que no se puede defender.
 */

/** Interruptor general. Sin esto en "1", el sistema nunca envía solo. */
export const AUTOENVIO_ENCENDIDO = process.env.PR_AUTOENVIO === "1";

/** Minutos entre el aviso y el envío. Es la ventana para decir «parar». */
export const VENTANA_MINUTOS = Number(process.env.PR_AUTOENVIO_VENTANA || 60);

/**
 * Nota mínima para que salga sola. Bajada de 70 a 55 el 2026-12-10, a pedido
 * de Josué: con 70 pasaban unas 5 al mes y él quiere más posibilidades de
 * publicación. Se puede bajar porque desde el 2026-12-09 la calificación
 * manda por debajo de 40 todo lo que no sea autoridad digital, SEO/GEO o
 * sistemas con IA: lo que queda entre 55 y 69 es de su tema, sólo que con
 * menos calce. Los frenos de hechos verificados y temas vetados siguen igual.
 */
export const NOTA_MINIMA = Number(process.env.PR_AUTOENVIO_MINIMO || 55);

/**
 * NO es una cuota: es un fusible. Josué (2026-12-10): "si se pueden contestar
 * las que sean, porque cumplen con nota y con el tema, se contestan más; que
 * no nos vayan a restringir, nada más". Lo que manda son los límites de cada
 * plataforma, no un número nuestro. Esto sólo existe para que un error no
 * dispare cincuenta respuestas en una noche.
 */
export const FUSIBLE_DIARIO = Number(process.env.PR_AUTOENVIO_MAXIMO_DIA || 15);

/** Margen mínimo antes del cierre: la ventana de veto tiene que caber. */
const MARGEN_MINIMO_MS = (VENTANA_MINUTOS + 30) * 60 * 1000;

const MAXIMO_PALABRAS = 400;

/**
 * Temas donde Josué NO quiere visibilidad, aunque la consulta califique.
 * Una mención en el tema equivocado es peor que ninguna mención: queda
 * publicada y lo posiciona donde no quiere estar.
 */
const TEMAS_VETADOS: { nombre: string; patron: RegExp }[] = [
  { nombre: "inversiones, trading o cripto", patron: /\b(trading|trader|forex|cripto|crypto|bitcoin|invest(ing|ment)?|stocks?|acciones|bolsa|portfolio)\b/i },
  { nombre: "política o religión", patron: /\b(pol[ií]tic\w*|election\w*|elecciones|gobierno|partido|religi\w*|iglesia|church|faith)\b/i },
  { nombre: "salud o consejo médico", patron: /\b(salud|m[eé]dic\w*|health|doctor|patient\w*|paciente|terapia|therapy|diagn[oó]stic\w*)\b/i },
  { nombre: "consejo legal o financiero personal", patron: /\b(legal advice|abogad\w*|lawyer|impuestos|taxes|seguro m[eé]dico|insurance claim|préstamo|loan|mortgage|hipoteca)\b/i },
  { nombre: "su etapa anterior en la Fuerza Pública", patron: /\b(polic[ií]a|police officer|fuerza p[uú]blica|law enforcement)\b/i },
  { nombre: "precios o tarifas de sus servicios", patron: /\$\s?\d|\bprecio|\btarifa|\bpricing\b|\bfee\b|\bcost of my\b/i },
  { nombre: "clientes o resultados de clientes", patron: /\b(mis clientes|my clients|our clients|client results|casos de [eé]xito|case stud)/i },
];

/**
 * Lo que nunca se cuenta en una respuesta, aunque sea cierto. Regla de Josué
 * del 2026-09-21: no exponer cómo contesta a la prensa ni el tema del idioma.
 */
const NO_SE_MENCIONA: { nombre: string; patron: RegExp }[] = [
  { nombre: "que la respuesta se prepara con IA o cómo funciona su sistema de prensa", patron: /\b(journalist quer\w*|consultas de periodistas|pitch system|sistema de (relaciones p[uú]blicas|prensa)|HARO|Qwoted|Connectively|Source of Sources)\b/i },
  { nombre: "que no escribe inglés o que el texto va traducido", patron: /\b(traduc\w*|translat\w*|my native language|no escribo en ingl[eé]s)\b/i },
  // Josué lo decidió el 2026-12-10: NO se cuenta que auditó su sitio y su
  // LinkedIn y quitó lo que no podía comprobar. Es cierto, pero obliga a
  // admitir que estuvo publicado, y él prefiere que no.
  { nombre: "que trabaja solo o que no tiene equipo", patron: /\b(one-person (business|company|operation)|solo (operator|founder|build|operation|practice)|as a solo|work alone|no employees|without hiring|by myself|on my own, without|sin contratar|sin empleados|negocio de una sola persona|trabajo solo)\b/i },
  { nombre: "que quitó de su sitio o LinkedIn afirmaciones que no podía comprobar", patron: /(claims? I (couldn't|could not) (prove|back)|deleted (every|all) claim|removed .{0,30}(claims?|statements?) .{0,20}(prove|verify)|quit[eé] .{0,30}(afirmaciones|claims)|borr[eé] .{0,30}(afirmaciones|lo que no pod))/i },
];

export interface Candidata {
  id: string;
  /** El motivo de la calificación: si trae "REQUISITO:", no sale sola. */
  motivo?: string | null;
  score: number | null;
  sin_ia: boolean | null;
  responder_a: string | null;
  deadline: string | null;
  draft: string | null;
  medio: string | null;
  plataforma: string;
}

export interface Decision {
  enviar: boolean;
  /** Por qué sí o por qué no. Se guarda y se muestra: nada pasa en silencio. */
  motivo: string;
}

/**
 * ¿Esta respuesta puede salir sola? Cada `return` es una regla, en orden de
 * lo que más daño hace primero.
 */
export function decidirAutoenvio(q: Candidata, opciones: { enviadasHoy: number; mediosRecientes?: string[] }): Decision {
  if (!AUTOENVIO_ENCENDIDO) return { enviar: false, motivo: "El envío automático está apagado." };

  if (q.sin_ia) {
    return { enviar: false, motivo: "El periodista no acepta respuestas escritas con IA: la escribe Josué." };
  }
  if (!esCorreo(String(q.responder_a || ""))) {
    // No es que esté prohibida: es que hay que pegarla DENTRO de la plataforma,
    // y eso no se puede hacer por correo. Se avisa para pegarla a mano (Josué
    // autorizó que la IA lo haga con su sesión abierta, 2026-12-10).
    return { enviar: false, motivo: "Se contesta dentro de la plataforma: hay que pegarla allá, no sale por correo." };
  }
  if ((q.score ?? 0) < NOTA_MINIMA) {
    return { enviar: false, motivo: `Nota ${q.score ?? 0}: por debajo de ${NOTA_MINIMA}, la revisa Josué.` };
  }
  if (!q.deadline) {
    return { enviar: false, motivo: "Sin fecha límite legible: no se sabe si la ventana de veto cabe." };
  }
  const falta = Date.parse(q.deadline) - Date.now();
  if (Number.isNaN(falta) || falta < MARGEN_MINIMO_MS) {
    return { enviar: false, motivo: `Cierra en menos de ${Math.round(MARGEN_MINIMO_MS / 60000)} minutos: no cabe la ventana para detenerlo.` };
  }

  // La consulta pide algo que sólo Josué puede confirmar (equipo, profesión,
  // país, clientes). No se descarta: la decide él. Pero no sale sola.
  if (/REQUISITO:/i.test(String(q.motivo || ""))) {
    return { enviar: false, motivo: "La consulta pide un requisito que debe confirmar usted antes de contestar." };
  }

  const texto = String(q.draft || "").trim();
  if (!texto) return { enviar: false, motivo: "No hay borrador." };
  const palabras = texto.split(/\s+/).length;
  if (palabras > MAXIMO_PALABRAS) {
    return { enviar: false, motivo: `El borrador trae ${palabras} palabras (tope ${MAXIMO_PALABRAS}).` };
  }

  const hechos = revisarHechos(texto);
  if (!hechos.ok) {
    return { enviar: false, motivo: `Usa cifras que no están en la lista verificada: ${hechos.sospechosos.join(", ")}.` };
  }

  for (const t of TEMAS_VETADOS) {
    if (t.patron.test(texto)) return { enviar: false, motivo: `Toca un tema vetado (${t.nombre}).` };
  }
  for (const t of NO_SE_MENCIONA) {
    if (t.patron.test(texto)) return { enviar: false, motivo: `Menciona algo que no se cuenta (${t.nombre}).` };
  }

  // Escribirle dos veces al mismo medio está permitido: si la consulta es buena
  // y la plataforma no lo restringe, se contesta (regla de Josué, 2026-12-10).
  if (opciones.enviadasHoy >= FUSIBLE_DIARIO) {
    return { enviar: false, motivo: `Fusible: ${opciones.enviadasHoy} respuestas en 24 h. Se detiene por si algo se descompuso; revise y vuelva a soltarlo.` };
  }

  return { enviar: true, motivo: `Cumple todas las reglas. Sale en ${VENTANA_MINUTOS} minutos salvo que usted diga «parar».` };
}
