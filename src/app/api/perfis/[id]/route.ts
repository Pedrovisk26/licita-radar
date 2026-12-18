import { erro, ok, semLogin } from "@/lib/api";
import { LIMITE_PERFIS_ATIVOS } from "@/lib/limites";
import { excluirPerfil, getPerfil, listarPerfis, salvarPerfil } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const { id } = await ctx.params;
  await excluirPerfil(u.id, Number(id));
  return ok({ ok: true });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const { id } = await ctx.params;
  const atual = await getPerfil(u.id, Number(id));
  if (!atual) return erro("Perfil não encontrado", 404);
  const body = await req.json().catch(() => ({}));
  const ativo = body.ativo ?? atual.ativo;
  if (ativo && !atual.ativo && !u.admin) {
    const ativos = (await listarPerfis(u.id)).filter((p) => p.ativo).length;
    if (ativos >= LIMITE_PERFIS_ATIVOS) return erro(`O plano grátis permite até ${LIMITE_PERFIS_ATIVOS} perfis ativos. Desative um para ativar outro.`, 429);
  }
  const perfil = await salvarPerfil(u.id, { ...atual, ...body, id: atual.id, ativo, filtros: body.filtros ?? atual.filtros });
  return ok({ perfil });
}
