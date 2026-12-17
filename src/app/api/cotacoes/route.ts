import { erro, ok } from "@/lib/api";
import { excluirCotacao, listarCotacoes, salvarCotacao } from "@/lib/repo";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  return ok({ cotacoes: await listarCotacoes(id) });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.licitacaoId) return erro("licitacaoId obrigatório");
  if (!["cotacao", "proposta"].includes(body.tipo)) return erro("Tipo inválido");
  const cotacao = await salvarCotacao({
    id: body.id ? Number(body.id) : undefined,
    licitacaoId: String(body.licitacaoId),
    tipo: body.tipo,
    titulo: String(body.titulo ?? ""),
    dados: body.dados ?? { itens: [] },
  });
  return ok({ cotacao });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return erro("id obrigatório");
  await excluirCotacao(Number(id));
  return ok({ ok: true });
}
