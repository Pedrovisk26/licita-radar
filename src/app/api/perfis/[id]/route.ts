import { erro, ok } from "@/lib/api";
import { excluirPerfil, getPerfil, salvarPerfil } from "@/lib/repo";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await excluirPerfil(Number(id));
  return ok({ ok: true });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const atual = await getPerfil(Number(id));
  if (!atual) return erro("Perfil não encontrado", 404);
  const body = await req.json().catch(() => ({}));
  const perfil = await salvarPerfil({ ...atual, ...body, id: atual.id, filtros: body.filtros ?? atual.filtros });
  return ok({ perfil });
}
