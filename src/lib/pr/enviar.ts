import { Resend } from "resend";
import { prSupabase } from "./supabase";

/**
 * El envío de una respuesta a un periodista, en un solo lugar.
 * Lo usan el botón «Aprobar y enviar» del tablero y la cola automática: si el
 * envío cambia, cambia para los dos.
 */
export const BUZON = process.env.PR_BUZON || "pr@josuesolorzano.com";
const REMITENTE = process.env.PR_REMITENTE || `Josué Solórzano <${BUZON}>`;

export interface Enviado {
  ok: boolean;
  resendId?: string;
  error?: string;
}

export async function enviarRespuesta(opciones: {
  id: string;
  para: string;
  titulo: string | null;
  cuerpo: string;
  respuestaEs: string | null;
  /** Quién aprobó: el dueño desde el tablero, o el sistema por regla. */
  automatica: boolean;
}): Promise<Enviado> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: "falta RESEND_API_KEY" };

  // Resend NO lanza cuando rechaza: devuelve `error`. Si no se revisa, la
  // consulta queda "enviada" sin haber salido (incidente del 2026-09-19).
  const { data: envio, error } = await new Resend(apiKey).emails.send({
    from: REMITENTE,
    to: opciones.para,
    bcc: BUZON,
    replyTo: BUZON,
    subject: opciones.titulo ? `Re: ${opciones.titulo}` : "Re: your media query",
    text: opciones.cuerpo,
  });
  if (error || !envio?.id) {
    return { ok: false, error: error?.message || "Resend no confirmó el envío" };
  }

  const ahora = new Date().toISOString();
  await prSupabase().from("pr_queries").update({
    estado: "enviada",
    draft_editado: opciones.cuerpo,
    respuesta_es: opciones.respuestaEs,
    enviada_a: opciones.para,
    enviada_en: ahora,
    resend_id: envio.id,
    entrega: "sent",
    entrega_en: ahora,
  }).eq("id", opciones.id);

  return { ok: true, resendId: envio.id };
}
