import { ok, semLogin } from "@/lib/api";
import { agendarTrabalho } from "@/lib/agendar";
import { statusMonitor } from "@/lib/monitor";
import { listarPerfis, marcarVistas } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

export const maxDuration = 300;

export async function GET() {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  return ok(await statusMonitor(u.id));
}

/** Inicia a varredura dos perfis do usuário (depois de responder). Body opcional: { perfilIds: number[] } */
export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => ({}));
  const ids: number[] | undefined = Array.isArray(body?.perfilIds) ? body.perfilIds.map(Number) : undefined;
  const st = await statusMonitor(u.id);
  if (st.rodando) return ok(st);
  const perfis = (await listarPerfis(u.id)).filter((p) => (ids?.length ? ids.includes(p.id) : p.ativo));
  if (!perfis.length) return ok(st);
  agendarTrabalho({ monitor: { uid: u.id, perfis: ids?.length ? ids : undefined } });
  return ok({ ...st, rodando: true, inicio: new Date().toISOString(), perfilAtual: null, concluidos: 0, total: perfis.length, resultados: [] });
}

/** Marca oportunidades como vistas. Body: { perfilId?: number, licitacaoId?: string } */
export async function PATCH(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => ({}));
  await marcarVistas(u.id, body?.perfilId ? Number(body.perfilId) : undefined, body?.licitacaoId);
  return ok({ ok: true });
}
