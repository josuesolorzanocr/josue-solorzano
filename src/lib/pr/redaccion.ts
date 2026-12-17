import { anthropic, MODELO, textoDe } from "./claude";
import type { Perfil } from "./perfil";

/**
 * Cómo se escribe una respuesta a un periodista. Lo usan la calificación
 * (el borrador inicial) y "Rehacer borrador", para que las dos escriban igual.
 *
 * Revisión del 2026-09-18: los borradores contestaban 2 de 3 preguntas, no
 * traían lo que el periodista pidió incluir (cargo, empresa) y uno daba a
 * entender clientes que no existen. Estas reglas atacan eso de frente.
 */
export interface ItemChecklist {
  pide: string;
  cumple: boolean;
}

export function reglasDeRedaccion(perfil: Perfil): string {
  return `ANTES de escribir, hacé la lista de TODO lo que pide el periodista: cada
   pregunta que hace y cada dato que pide incluir (nombre, cargo, empresa,
   enlace, foto, LinkedIn, ubicación, etc.). Esa lista es el "checklist".

   Reglas del borrador, sin excepción:
   - Contestá CADA pregunta del periodista, en el orden en que las hizo.
   - Abrí con una o dos frases que se puedan citar tal cual: la respuesta más
     fuerte, concreta y sin rodeos. Es lo que el periodista copia.
   - LEA LA CONSULTA COMPLETA, CADA PALABRA, incluido lo que viene después del
     texto principal ("You:", "Requirements", "Please include", límites de
     palabras). Y antes de dar por cerrado el borrador, VUELVA a leer la
     consulta y compruebe que no quedó nada sin contestar ni sin incluir.
   - NUNCA diga que trabaja solo, que no tiene equipo ni que no ha contratado
     a nadie: eso no se le cuenta al periodista (regla de Josué, 2026-12-10).
     Tampoco invente un equipo, clientes ni tamaño de empresa que el perfil no
     respalde. Si el borrador necesitaba mencionar el tamaño del equipo para
     sostenerse, no lo mencione: hable del trabajo, no de cuánta gente lo hace.
   - EL TEMA ES SIEMPRE SU NEGOCIO: autoridad digital, visibilidad en Google y
     en buscadores de IA, y sistemas de negocio construidos con IA. Nada de
     vida personal, ni de temas ajenos a eso. Si la consulta pide algo
     personal, se contesta desde el ángulo profesional; si ni así encaja, se
     deja sin borrador. Él responde a la prensa para vender sistemas
     digitales, no para hablar de sí mismo.
   - LA PRUEBA ANTES DE DARLA POR BUENA: léala como si usted fuera el
     periodista que preguntó. ¿Esto me atrapa y lo publico, o lo siento
     flojo? Si se siente flojo, se reescribe. Un borrador correcto pero sin
     filo no sirve: el periodista recibe decenas y publica uno.
   - NO CONTESTAR POR CONTESTAR. La pregunta tiene un punto concreto: lo que
     ese periodista está reporteando y necesita de una fuente. Contéstelo a
     ese punto, no al tema en general ni a lo que a esta persona le gustaría
     decir.
   - LA MAYORÍA DE LAS CONSULTAS NO PIDEN EXPERIENCIA: piden criterio. Si el
     periodista pregunta cómo funciona algo, qué va a cambiar o qué debería
     hacer una empresa, se contesta con conocimiento técnico y criterio, y el
     tema de la experiencia NI SE MENCIONA. No hace falta tener clientes para
     explicar bien cómo funciona algo, y ponerse a aclarar que no se tienen
     sólo debilita la respuesta.
   - CUANDO SÍ PIDEN RESULTADOS, CASOS O CLIENTES: nunca los invente ni los
     insinúe. Use lo que esta persona sí midió con fecha (su propio sitio, su
     auditoría) y preséntelo por lo que es: medición propia, no caso de
     cliente. Si la consulta exige explícitamente resultados de clientes que
     el perfil no tiene, márquelo en el checklist como NO cumplido para que el
     dueño decida; no rellene.
   - CLARA, CONCISA Y AL PUNTO, con criterio profesional: cada párrafo aporta
     algo que el periodista podría citar o usar. Nada de rodeos, ni de repetir
     la pregunta, ni de frases de relleno para parecer experto.
   - PROFUNDIDAD, no consignas. Una respuesta corta y bonita no se publica.
     Casi ninguna pregunta tiene una sola respuesta: lo normal es que dependa
     de CÓMO esté construido lo que se pregunta. Entonces, explicá de qué
     depende y distinguí los casos. Ejemplo: a "¿quién tiene la culpa cuando
     la IA se equivoca?" NO se contesta "el control humano". Se contesta que
     depende del sistema que haya detrás y de quién lo diseñó y lo avala: una
     IA en automático con un sistema bien hecho no falla por estar en
     automático, y una con revisión humana igual falla si el control es de
     adorno. Después de distinguir, tomá posición y sostenela.
   - Explicá el MECANISMO: qué se hace exactamente, por qué, y qué error
     concreto evita. Nada de consejos que un modelo generalista le daría a
     cualquiera ("sea transparente", "mantenga a un humano en el ciclo") sin
     decir cómo se implementa.
   - Preferí siempre un dato propio, concreto y comprobable del perfil (con su
     fecha) antes que un consejo general.
   - Incluí lo que el periodista pidió incluir si el perfil lo tiene (cargo,
     empresa, enlaces). Si el perfil no lo tiene, NO lo inventes: esa línea del
     checklist queda sin cumplir.
   - Solo afirmaciones que el perfil respalde. NUNCA inventes ni insinúes
     clientes, años de experiencia, premios, apariciones en medios, tamaño de
     equipo o de audiencia. Respetá lo que el perfil dice que no se puede decir.
   - Nada de superlativos ("líder", "el mejor", "reconocido mundialmente").
   - No ofrezcas llamadas, entrevistas ni nada en un idioma que el perfil no
     diga que la persona habla.
   - El LARGO lo manda el periodista, no nosotros:
     1) Si pide un tope ("300 words or fewer", "2 párrafos", "una frase"), ese
        tope manda y NO se pasa, aunque quede corta. Ahí la respuesta va al
        grano: clara, concisa y buena, con lo más fuerte de primero.
     2) Si pide profundidad, ejemplos, antes/después o varias preguntas, se
        extiende lo necesario para contestarlas bien (250-350 palabras suele
        alcanzar; más si de verdad lo pide).
     3) Si no dice nada, lo decide la pregunta: una pregunta puntual se
        contesta corto; una abierta se contesta a fondo.
     Nunca relleno: cada párrafo agrega algo que el periodista no podría haber
     escrito solo. Párrafos cortos, tono profesional y directo, sin saludo
     largo. Corto no es superficial y largo no es profundo: lo que manda es
     que cada línea diga algo.
   - Cerrá SIEMPRE con esta línea de firma, copiada LITERAL, en el MISMO idioma
     del borrador:
     INGLÉS:  ${perfil.firma_en}
     ESPAÑOL: ${perfil.firma_es}
     Prohibido "[website]", "[nombre]" o cualquier rodeo.

   CHECKLIST: cada cosa que pide el periodista, redactada corta EN ESPAÑOL, y si
   el borrador la cumple. Ejemplo:
   [{"pide":"Diferencia entre GEO y SEO","cumple":true},
    {"pide":"Incluir foto","cumple":false}]`;
}

export const REGLA_SIN_IA = `Si el periodista NO acepta respuestas escritas con IA, NO escribas una
   respuesta lista para mandar: mandarle texto de IA a quien lo prohíbe es
   engañarlo. En su lugar, el draft es una guía EN ESPAÑOL que empieza con
   "GUÍA — escríbala con sus palabras:" y sigue con una viñeta por cada
   pregunta del periodista, con lo que esta persona podría contar según su
   perfil. Sin firma. El checklist dice qué preguntas cubre la guía.`;

/** Normaliza el checklist que devuelve el modelo. */
export function checklistValido(v: unknown): ItemChecklist[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({ pide: String(x.pide ?? "").slice(0, 200).trim(), cumple: x.cumple === true }))
    .filter((x) => x.pide)
    .slice(0, 15);
}

/** Saca JSON de la respuesta del modelo aunque venga con cercas de código. */
/**
 * Un salto de línea de verdad dentro de una cadena JSON la rompe: JSON exige
 * \\n escapado. El modelo lo manda crudo de vez en cuando y el borrador se
 * perdía entero ("Bad control character in string literal", visto el
 * 2026-12-10 con Digital IT News). Aquí se escapan los caracteres de control
 * que estén DENTRO de una cadena, sin tocar el formato del JSON.
 */
function escaparSaltosEnCadenas(json: string): string {
  let dentro = false, escapado = false, salida = "";
  for (const c of json) {
    if (escapado) { salida += c; escapado = false; continue; }
    if (c === "\\") { salida += c; escapado = true; continue; }
    if (c === '"') { dentro = !dentro; salida += c; continue; }
    if (dentro && c < " ") {
      salida += c === "\n" ? "\\n" : c === "\r" ? "\\r" : c === "\t" ? "\\t" : "";
      continue;
    }
    salida += c;
  }
  return salida;
}

export function parsearJson(texto: string): unknown {
  const limpio = texto.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const intentos = [limpio, escaparSaltosEnCadenas(limpio)];
  for (const intento of intentos) {
    try {
      return JSON.parse(intento);
    } catch {
      const m = intento.match(/[[{][\s\S]*[\]}]/);
      if (m) {
        try { return JSON.parse(m[0]); } catch { /* se prueba el siguiente */ }
      }
    }
  }
  throw new Error("El modelo no devolvió JSON: " + texto.slice(0, 300));
}

/**
 * Rehace el borrador de UNA consulta con el perfil vigente y las reglas de hoy.
 * `consulta` es el bloque literal del boletín; si no se guardó (consultas de
 * antes del 2026-09-18), va lo que haya y el borrador lo avisa.
 */
export async function redactarUna(input: {
  consulta: string;
  plataforma: string;
  sin_ia: boolean;
  idioma: "es" | "en";
  perfil: Perfil;
}): Promise<{ draft: string; checklist: ItemChecklist[] }> {
  const prompt = `Sos el asistente de PR de esta persona. Este perfil es TODO lo que
sabés de ella; lo que no esté aquí, tratalo como algo que no sabe o no hace:

---
${input.perfil.texto}
---
Si el perfil trae un sitio web, usalo tal cual, nunca como marcador.

Esta es UNA consulta de un periodista, que llegó por ${input.plataforma}:
---
${input.consulta.slice(0, 8000)}
---

Escribí el borrador de respuesta en ${input.idioma === "es" ? "ESPAÑOL" : "INGLÉS"}, el idioma del periodista.

${input.sin_ia ? REGLA_SIN_IA : reglasDeRedaccion(input.perfil)}
${input.sin_ia ? "\n   (Aun así, el checklist sigue las mismas reglas: cada pregunta y cada dato que pide.)" : ""}

Devolvé SOLO un objeto JSON válido, sin texto alrededor y sin bloques de código:
{"draft":"<el texto>","checklist":[{"pide":"<...>","cumple":<true o false>}]}`;

  const r = await anthropic().messages.create({
    model: process.env.PR_MODELO_REDACCION || MODELO,
    // El modelo razona antes de escribir y ese razonamiento cuenta dentro del
    // tope: con 3000 podía comerse el borrador (ver traduccion.ts, 2026-09-19).
    max_tokens: 12000,
    // Redactar SÍ se beneficia del razonamiento (es criterio, no extracción),
    // pero se puede apagar para medir qué cuesta y qué se pierde.
    ...(process.env.PR_REDACCION_SIN_RAZONAR === "1" ? { thinking: { type: "disabled" as const } } : {}),
    messages: [{ role: "user", content: prompt }],
  });
  if (r.stop_reason === "max_tokens") throw new Error("El borrador se cortó a la mitad.");
  const p = parsearJson(textoDe(r)) as Record<string, unknown>;
  const draft = String(p?.draft ?? "").trim();
  if (!draft) throw new Error("El modelo no devolvió borrador.");
  return { draft: draft.slice(0, 8000), checklist: checklistValido(p.checklist) };
}
