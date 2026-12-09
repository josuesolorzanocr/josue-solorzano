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

/** Nota mínima para que salga sola. Por debajo, espera a que él la lea. */
export const NOTA_MINIMA = Number(process.env.PR_AUTOENVIO_MINIMO || 70);

/** Tope diario: si algo se descompone, que no mande veinte respuestas. */
export const MAXIMO_POR_DIA = Number(process.env.PR_AUTOENVIO_MAXIMO_DIA || 3);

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
];

export interface Candidata {
  id: string;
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
export function decidirAutoenvio(q: Candidata, opciones: { enviadasHoy: number; mediosRecientes: string[] }): Decision {
  if (!AUTOENVIO_ENCENDIDO) return { enviar: false, motivo: "El envío automático está apagado." };

  if (q.sin_ia) {
    return { enviar: false, motivo: "El periodista no acepta respuestas escritas con IA: la escribe Josué." };
  }
  if (!esCorreo(String(q.responder_a || ""))) {
    return { enviar: false, motivo: "Se contesta dentro de la plataforma y gasta cupo: lo hace Josué a mano." };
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

  if (opciones.enviadasHoy >= MAXIMO_POR_DIA) {
    return { enviar: false, motivo: `Ya salieron ${opciones.enviadasHoy} respuestas automáticas hoy (tope ${MAXIMO_POR_DIA}).` };
  }
  if (q.medio && opciones.mediosRecientes.some((m) => m.toLowerCase() === q.medio!.toLowerCase())) {
    return { enviar: false, motivo: `Ya se le contestó a ${q.medio} esta semana: dos pitches seguidos al mismo medio restan.` };
  }

  return { enviar: true, motivo: `Cumple todas las reglas. Sale en ${VENTANA_MINUTOS} minutos salvo que usted diga «parar».` };
}
