/**
 * LA LISTA DE HECHOS VERIFICADOS.
 *
 * El envío automático manda respuestas con el nombre de Josué sin que él las
 * lea. Lo único que hace eso defendible es esta lista: el borrador sólo puede
 * usar cifras que estén aquí, y cada una tiene fuente y fecha. Si aparece un
 * número que no está, la respuesta NO sale sola: queda esperando a Josué.
 *
 * Esto no es paranoia. Tres borradores reales llevaron cifras infladas
 * ("239 consultas", "26 rastreadores de IA", "34 artículos") que sólo se
 * cayeron al revisarlas contra la fuente. Con envío automático, habrían
 * salido publicadas.
 *
 * Para vender el servicio, cada cliente trae su propia lista. Sin lista
 * verificada no hay envío automático: hay borradores para revisar.
 */

export interface Hecho {
  /** Cómo aparece el dato en el texto. */
  valor: string;
  /** De dónde salió y cuándo se comprobó. */
  fuente: string;
}

export const HECHOS: Hecho[] = [
  // Auditoría propia (ver memoria/mi-mina en el cerebro)
  { valor: "95", fuente: "Auditoría propia: 95 empresas del directorio de la Cámara de Industrias de Costa Rica" },
  { valor: "75", fuente: "De las 95, 75 sitios respondieron" },
  { valor: "35", fuente: "35 de los 75 sin ningún dato estructurado (JSON-LD)" },
  { valor: "49", fuente: "49 de los 75 sin marcado Organization" },
  { valor: "26", fuente: "26 de los 75 sin meta description" },
  { valor: "2", fuente: "Sólo 2 de las 95 bloquean rastreadores de IA" },

  // Su propio sitio, verificable en vivo
  { valor: "17", fuente: "17 artículos del blog, en español e inglés (sitemap, 2026-09-21)" },
  { valor: "Q140067601", fuente: "Entidad en Wikidata, verificada el 2026-09-19" },
  { valor: "4", fuente: "Cuatro tipos de Schema.org: Person, Organization, ProfessionalService, FAQPage" },

  // El libro
  { valor: "23 de mayo de 2026", fuente: "Publicación de «Define Tu Autoridad»" },
  { valor: "May 23, 2026", fuente: "Publicación de «Define Tu Autoridad» (en inglés)" },
  { valor: "2026", fuente: "Año de publicación del libro" },
  { valor: "979-8198250291", fuente: "ISBN real del libro" },

  // Medición de visibilidad en IA
  { valor: "19 de septiembre de 2026", fuente: "Medición propia de visibilidad en buscadores de IA" },
  { valor: "September 19, 2026", fuente: "Medición propia de visibilidad en IA (en inglés)" },
  { valor: "7", fuente: "El Modo IA de Google nombró 7 agencias y no a él (2026-09-19)" },
  { valor: "siete", fuente: "El Modo IA de Google nombró siete agencias (2026-09-19)" },
  { valor: "seven", fuente: "Google AI Mode named seven agencies (2026-09-19)" },
];

/** Números que no afirman nada: enumeraciones, listas, fechas del año en curso. */
const INOFENSIVOS = /^(0|1|2|3|4|5|10|100|2024|2025|2026|2027)$/;

export interface RevisionDeHechos {
  ok: boolean;
  /** Cifras del texto que no están respaldadas por la lista. */
  sospechosos: string[];
}

/**
 * Saca del texto cada número y comprueba que esté en la lista.
 * Es a propósito más estricta de lo necesario: ante la duda, no se envía solo.
 */
export function revisarHechos(texto: string): RevisionDeHechos {
  const permitidos = new Set(HECHOS.map((h) => h.valor.toLowerCase()));
  const cifras = texto.match(/\b\d[\d.,]*%?\b/g) || [];
  const sospechosos: string[] = [];

  for (const bruta of cifras) {
    const limpia = bruta.replace(/[.,]$/, "");
    const sinFormato = limpia.replace(/[.,]/g, "");
    if (INOFENSIVOS.test(sinFormato)) continue;
    // Un año dentro de una fecha que sí está en la lista cuenta como válido.
    const enLista = [...permitidos].some((p) => p.includes(limpia.toLowerCase()) || p.replace(/[.,]/g, "") === sinFormato);
    if (!enLista && !sospechosos.includes(limpia)) sospechosos.push(limpia);
  }

  return { ok: sospechosos.length === 0, sospechosos };
}

/** Para mostrar en el tablero: qué puede afirmar el sistema y de dónde sale. */
export function listaDeHechos(): string {
  return HECHOS.map((h) => `${h.valor} — ${h.fuente}`).join("\n");
}
