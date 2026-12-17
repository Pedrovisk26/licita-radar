import { erro, ok } from "@/lib/api";
import { ErroIA, qualificarComIA, qualificarPorCategoria } from "@/lib/ai";
import { obterLicitacao } from "@/lib/licitacoes";
import { listarDocumentos, registrarEvento, salvarQualificacao, ultimaAnalise, ultimaQualificacao } from "@/lib/repo";
import { parseData } from "@/lib/text";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  return ok({ qualificacao: await ultimaQualificacao(id) });
}

/** Body: { licitacaoId, usarIA?: boolean } — cruza o checklist da última análise com os documentos da empresa. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const licitacao = await obterLicitacao(String(body.licitacaoId || ""));
  if (!licitacao) return erro("Licitação não encontrada", 404);
  const analise = await ultimaAnalise(licitacao.id);
  if (!analise?.resultado?.documentos_exigidos?.length) return erro("Analise o edital primeiro: a qualificação usa o checklist de documentos da análise.");
  const docs = await listarDocumentos();
  const exigencias = analise.resultado.documentos_exigidos;
  try {
    const itens =
      body.usarIA === false || !docs.length
        ? qualificarPorCategoria(exigencias, docs, parseData(licitacao.dataEncerramentoPropostas))
        : await qualificarComIA(exigencias, docs, licitacao);
    const q = await salvarQualificacao({
      licitacaoId: licitacao.id,
      analiseId: analise.id,
      itens,
      metodo: body.usarIA === false || !docs.length ? "categoria" : "ia",
    });
    const pend = itens.filter((i) => ["pendente", "vencido"].includes(i.status)).length;
    await registrarEvento(licitacao.id, `Qualificação conferida: ${pend} pendência(s)`);
    return ok({ qualificacao: q });
  } catch (e) {
    return erro((e as Error).message, e instanceof ErroIA ? 422 : 500);
  }
}
