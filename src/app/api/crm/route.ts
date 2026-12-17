import { erro, ok } from "@/lib/api";
import { ETAPAS_CRM } from "@/lib/constants";
import { obterLicitacao } from "@/lib/licitacoes";
import { getCrm, listarCrm, listarEventos, registrarEvento, removerCrm, salvarCrm } from "@/lib/repo";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (id) return ok({ card: await getCrm(id), eventos: await listarEventos(id) });
  return ok({ cards: await listarCrm() });
}

/** Body: { licitacaoId, etapa?, prioridade?, responsavel?, notas?, valorProposta?, comentario? } */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const lic = await obterLicitacao(String(body.licitacaoId || ""));
  if (!lic) return erro("Licitação não encontrada", 404);
  if (body.etapa && !ETAPAS_CRM.some((e) => e.id === body.etapa)) return erro("Etapa inválida");
  const dados: Parameters<typeof salvarCrm>[1] = {};
  if (body.etapa) dados.etapa = body.etapa;
  if (body.prioridade) dados.prioridade = body.prioridade;
  if (typeof body.responsavel === "string") dados.responsavel = body.responsavel;
  if (typeof body.notas === "string") dados.notas = body.notas;
  if (body.valorProposta !== undefined) dados.valorProposta = body.valorProposta === null || body.valorProposta === "" ? null : Number(body.valorProposta);
  const soComentario = typeof body.comentario === "string" && !Object.keys(dados).length;
  const card = soComentario && !await getCrm(lic.id) ? null : await salvarCrm(lic.id, dados);
  if (typeof body.comentario === "string" && body.comentario.trim()) await registrarEvento(lic.id, `💬 ${body.comentario.trim()}`);
  return ok({ card, eventos: await listarEventos(lic.id) });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  await removerCrm(id);
  return ok({ ok: true });
}
