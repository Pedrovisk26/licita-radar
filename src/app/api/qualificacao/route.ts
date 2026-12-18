import { erro, ok, semLogin } from "@/lib/api";
import { ErroIA, qualificarComIA, qualificarPorCategoria } from "@/lib/ai";
import { obterLicitacao } from "@/lib/licitacoes";
import { listarDocumentos, registrarEvento, salvarQualificacao, ultimaAnalise, ultimaQualificacao } from "@/lib/repo";
import { ErroLimite, reservarIa, usoIa } from "@/lib/limites";
import { usuarioAtual } from "@/lib/sessao";
import { parseData } from "@/lib/text";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

export async function GET(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  return ok({ qualificacao: await ultimaQualificacao(u.id, id) });
}

/** Body: { licitacaoId, usarIA?: boolean } — cruza o checklist da última análise com os documentos da empresa. */
export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => ({}));
  const licitacao = await obterLicitacao(String(body.licitacaoId || ""));
  if (!licitacao) return erro("Licitação não encontrada", 404);
  const analise = await ultimaAnalise(u.id, licitacao.id);
  if (!analise?.resultado?.documentos_exigidos?.length) return erro("Analise o edital primeiro: a qualificação usa o checklist de documentos da análise.");
  const docs = await listarDocumentos(u.id);
  const exigencias = analise.resultado.documentos_exigidos;
  const comIA = body.usarIA !== false && docs.length > 0;
  let devolver: (() => Promise<void>) | null = null;
  try {
    // Só a conferência com IA conta no limite do mês; a por categoria é livre.
    if (comIA) devolver = await reservarIa(u, "qualificacao");
    const itens = comIA ? await qualificarComIA(exigencias, docs, licitacao) : qualificarPorCategoria(exigencias, docs, parseData(licitacao.dataEncerramentoPropostas));
    const q = await salvarQualificacao(u.id, {
      licitacaoId: licitacao.id,
      analiseId: analise.id,
      itens,
      metodo: comIA ? "ia" : "categoria",
    });
    const pend = itens.filter((i) => ["pendente", "vencido"].includes(i.status)).length;
    await registrarEvento(u.id, licitacao.id, `Qualificação conferida: ${pend} pendência(s)`);
    return ok({ qualificacao: q, uso: await usoIa(u) });
  } catch (e) {
    if (e instanceof ErroLimite) return erro(e.message, 429);
    await devolver?.();
    return erro((e as Error).message, e instanceof ErroIA ? 422 : 500);
  }
}
