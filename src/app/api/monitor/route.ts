import { ok } from "@/lib/api";
import { agendarTrabalho } from "@/lib/agendar";
import { statusMonitor } from "@/lib/monitor";
import { listarPerfis, marcarVistas } from "@/lib/repo";

export const maxDuration = 300;

export async function GET() {
  return ok(await statusMonitor());
}

/** Inicia a varredura dos perfis (depois de responder). Body opcional: { perfilIds: number[] } */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const ids: number[] | undefined = Array.isArray(body?.perfilIds) ? body.perfilIds.map(Number) : undefined;
  const st = await statusMonitor();
  if (st.rodando) return ok(st);
  const total = ids?.length ? ids.length : (await listarPerfis()).filter((p) => p.ativo).length;
  agendarTrabalho({ monitor: ids?.length ? ids : true });
  return ok({ ...st, rodando: true, inicio: new Date().toISOString(), perfilAtual: null, concluidos: 0, total, resultados: [] });
}

/** Marca oportunidades como vistas. Body: { perfilId?: number, licitacaoId?: string } */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  await marcarVistas(body?.perfilId ? Number(body.perfilId) : undefined, body?.licitacaoId);
  return ok({ ok: true });
}
