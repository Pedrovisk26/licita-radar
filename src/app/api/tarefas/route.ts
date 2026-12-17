import { after, NextResponse } from "next/server";
import { rodarPendentes } from "@/lib/segundoPlano";

/**
 * Chamado pelo agendador: o Supabase (pg_cron, a cada 10 min) e a Vercel (uma vez por dia).
 * Responde na hora e trabalha em seguida por até ~4,5 min no que estiver pendente (perfis, índice do
 * BLL/BNC, atas); a próxima chamada continua de onde parou. Com ?esperar=1 só responde no fim (testes).
 * Protegido por CRON_SECRET (a Vercel manda "Authorization: Bearer <CRON_SECRET>" sozinha).
 */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const PRAZO_MS = 265_000;
const log = (m: string) => console.log(`[tarefas] ${m}`);

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }
  if (new URL(req.url).searchParams.get("esperar")) {
    return NextResponse.json(await rodarPendentes(PRAZO_MS, log));
  }
  after(async () => {
    try {
      const r = await rodarPendentes(PRAZO_MS, log);
      log(`fim em ${r.segundos}s — monitor: ${r.monitor}; índice: ${r.indice}; atas: ${r.atas}`);
    } catch (e) {
      console.error("[tarefas]", (e as Error).message);
    }
  });
  return NextResponse.json({ iniciado: true }, { status: 202 });
}
