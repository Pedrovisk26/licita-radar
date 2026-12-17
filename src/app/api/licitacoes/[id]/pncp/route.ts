import { ok } from "@/lib/api";
import { dadosPncp } from "@/lib/licitacoes";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return ok(await dadosPncp(decodeURIComponent(id)));
}
