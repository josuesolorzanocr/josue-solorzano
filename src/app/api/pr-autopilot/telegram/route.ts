import { NextResponse } from "next/server";
import { prSupabase } from "@/lib/pr/supabase";
import { avisarFrenada } from "@/lib/pr/aviso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * EL FRENO.
 *
 * Telegram manda aquí lo que Josué le escriba al bot. Si dice «parar» (o
 * «stop», «no», «cancelar»), todo lo que esté programado vuelve a "pendiente"
 * y deja de salir solo.
 *
 * Seguridad: Telegram firma la llamada con un secreto propio en la cabecera, y
 * además sólo se obedece al chat del dueño. Un mensaje de cualquier otra
 * persona al bot se ignora.
 */
const PARAR = /^\s*(parar|pare|stop|no|cancelar|cancela|detener|alto)\s*!?\s*$/i;

export async function POST(request: Request) {
  const secreto = process.env.TELEGRAM_SECRETO;
  if (secreto && request.headers.get("x-telegram-bot-api-secret-token") !== secreto) {
    return NextResponse.json({ ok: true }); // se ignora en silencio
  }

  const cuerpo = (await request.json().catch(() => ({}))) as {
    message?: { chat?: { id?: number }; text?: string };
  };
  const chat = String(cuerpo.message?.chat?.id ?? "");
  const texto = String(cuerpo.message?.text ?? "");

  // Sólo el dueño manda. Telegram deja que cualquiera le escriba al bot.
  if (!chat || chat !== String(process.env.TELEGRAM_CHAT_ID || "")) {
    return NextResponse.json({ ok: true });
  }
  if (!PARAR.test(texto)) {
    return NextResponse.json({ ok: true, ignorado: true });
  }

  const sb = prSupabase();
  const { data, error } = await sb.from("pr_queries")
    .update({ estado: "pendiente" })
    .eq("estado", "aprobada")
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await avisarFrenada(data?.length ?? 0).catch(() => {});
  return NextResponse.json({ ok: true, frenadas: data?.length ?? 0 });
}
