import { erro, ok, semLogin } from "@/lib/api";
import { usuarioAtual } from "@/lib/sessao";
import { executarBusca } from "@/lib/search";
import type { Filtros } from "@/lib/types";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!(await usuarioAtual())) return semLogin();
  let filtros: Partial<Filtros>;
  try {
    filtros = (await req.json()).filtros ?? {};
  } catch {
    return erro("Requisição inválida");
  }
  if (!filtros.termos?.length && !filtros.numero && !filtros.ufs?.length) {
    return erro("Informe ao menos um termo, um número ou uma UF.");
  }
  try {
    return ok(await executarBusca(filtros));
  } catch (e) {
    return erro((e as Error).message, 500);
  }
}
