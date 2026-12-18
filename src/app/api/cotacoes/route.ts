import { erro, ok, semLogin } from "@/lib/api";
import { excluirCotacao, listarCotacoes, salvarCotacao } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

export async function GET(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  return ok({ cotacoes: await listarCotacoes(u.id, id) });
}

export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => null);
  if (!body?.licitacaoId) return erro("licitacaoId obrigatório");
  if (!["cotacao", "proposta"].includes(body.tipo)) return erro("Tipo inválido");
  const cotacao = await salvarCotacao(u.id, {
    id: body.id ? Number(body.id) : undefined,
    licitacaoId: String(body.licitacaoId),
    tipo: body.tipo,
    titulo: String(body.titulo ?? ""),
    dados: body.dados ?? { itens: [] },
  });
  if (!cotacao) return erro("Cotação não encontrada", 404);
  return ok({ cotacao });
}

export async function DELETE(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return erro("id obrigatório");
  await excluirCotacao(u.id, Number(id));
  return ok({ ok: true });
}
