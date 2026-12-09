import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { prSupabase } from "@/lib/pr/supabase";
import { enviarRespuesta } from "@/lib/pr/enviar";
import { VENTANA_MINUTOS, AUTOENVIO_ENCENDIDO } from "@/lib/pr/autoenvio";
import { avisarEnviadaSola } from "@/lib/pr/aviso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * LA COLA DE ENVÍO.
 *
 * Una respuesta programada queda en estado "aprobada" con la hora del aviso en
 * `aprobada_en`. Pasada la ventana de veto, esta ruta la envía.
 *
 * La llama el mismo reenviador de Gmail que ya corre cada 5 minutos (con el
 * secreto del webhook), para no depender de un cron de Vercel: en el plan
 * gratis los crons sólo corren una vez al día.
 *
 * Decir «parar» en Telegram devuelve la consulta a "pendiente", y entonces
 * esta ruta ya no la ve. Ese es todo el mecanismo del freno.
 */
function secretoValido(recibido: string | null): boolean {
  const esperado = process.env.PR_AUTOPILOT_WEBHOOK_SECRET;
  if (!esperado || !recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!secretoValido(request.headers.get("x-webhook-secret"))) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }
  if (!AUTOENVIO_ENCENDIDO) {
    return NextResponse.json({ ok: true, apagado: true, enviadas: 0 });
  }

  const sb = prSupabase();
  const listas = new Date(Date.now() - VENTANA_MINUTOS * 60 * 1000).toISOString();

  const { data: cola, error } = await sb.from("pr_queries")
    .select("id,titulo,medio,plataforma,enviada_a,responder_a,draft,draft_editado,draft_es,deadline,aprobada_en")
    .eq("estado", "aprobada")
    .lte("aprobada_en", listas)
    .order("aprobada_en")
    .limit(5);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const resultados: { id: string; resultado: string }[] = [];
  for (const q of cola ?? []) {
    // Última revisión antes de salir: un plazo vencido no se contesta.
    if (q.deadline && Date.parse(q.deadline) <= Date.now()) {
      await sb.from("pr_queries").update({ estado: "vencida" }).eq("id", q.id);
      resultados.push({ id: q.id, resultado: "venció antes de salir" });
      continue;
    }

    const cuerpo = String(q.draft_editado || q.draft || "").trim();
    const para = String(q.responder_a || "").trim();
    if (!cuerpo || !para) {
      await sb.from("pr_queries").update({ estado: "pendiente" }).eq("id", q.id);
      resultados.push({ id: q.id, resultado: "sin texto o sin destinatario: vuelve a pendiente" });
      continue;
    }

    const envio = await enviarRespuesta({
      id: q.id, para, titulo: q.titulo, cuerpo, respuestaEs: q.draft_es ?? null, automatica: true,
    });

    if (!envio.ok) {
      // No se pierde: vuelve a pendiente para que Josué decida.
      await sb.from("pr_queries").update({ estado: "pendiente" }).eq("id", q.id);
      resultados.push({ id: q.id, resultado: "no salió: " + envio.error });
      continue;
    }

    await avisarEnviadaSola({
      medio: q.medio, plataforma: q.plataforma, para, titulo: q.titulo,
    }).catch(() => {});
    resultados.push({ id: q.id, resultado: "enviada" });
  }

  return NextResponse.json({ ok: true, enviadas: resultados.filter((r) => r.resultado === "enviada").length, resultados });
}
