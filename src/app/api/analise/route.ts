import { erro, ok, semLogin } from "@/lib/api";
import { analisarEdital, ErroIA } from "@/lib/ai";
import { extrairConteudo, type ParteDocumento } from "@/lib/ai/extract";
import { baixarArquivo } from "@/lib/http";
import { obterLicitacao } from "@/lib/licitacoes";
import { getEmpresa, salvarAnalise, ultimaAnalise } from "@/lib/repo";
import { ErroLimite, reservarIa, usoIa } from "@/lib/limites";
import { usuarioAtual } from "@/lib/sessao";
import type { ArquivoAnalisado } from "@/lib/types";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

const MAX_ARQUIVOS = 3;

export async function GET(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  return ok({ analise: await ultimaAnalise(u.id, id), uso: await usoIa(u) });
}

/**
 * Analisa até 3 arquivos do edital (do PNCP e/ou enviados pelo usuário).
 * multipart/form-data: licitacaoId, pncp (JSON [{url, titulo}]), arquivos (File[])
 */
export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  // Confere o limite antes de baixar e ler os arquivos (a reserva de verdade é feita perto da IA).
  const uso = await usoIa(u);
  if (!uso.ilimitado && uso.usados >= uso.limite) {
    return erro(`Você atingiu o limite de ${uso.limite} usos de IA deste mês (análises de edital e qualificações com IA). O limite renova em ${new Date(uso.renovaEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`, 429);
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erro("Envie os dados como formulário (multipart).");
  }
  const licitacaoId = String(form.get("licitacaoId") || "");
  const licitacao = await obterLicitacao(licitacaoId);
  if (!licitacao) return erro("Licitação não encontrada", 404);

  const doPncp = JSON.parse(String(form.get("pncp") || "[]")) as { url: string; titulo: string }[];
  const uploads = form.getAll("arquivos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!doPncp.length && !uploads.length) return erro("Selecione ao menos um arquivo.");
  if (doPncp.length + uploads.length > MAX_ARQUIVOS) return erro(`Máximo de ${MAX_ARQUIVOS} arquivos por análise.`);

  const partes: ParteDocumento[] = [];
  const arquivos: ArquivoAnalisado[] = [];
  const avisos: string[] = [];

  for (const a of doPncp) {
    if (!/^https:\/\/pncp\.gov\.br\//.test(a.url)) return erro("Arquivo fora do PNCP não permitido.");
    try {
      const { bytes, nome } = await baixarArquivo(a.url);
      const nomeArq = a.titulo || nome || "arquivo";
      const ps = await extrairConteudo(nomeArq, bytes);
      partes.push(...ps);
      for (const p of ps) arquivos.push({ nome: p.nome, origem: "pncp", modo: p.modo, paginas: p.paginas, caracteres: p.caracteres, observacao: p.observacao });
    } catch (e) {
      avisos.push(`Não foi possível baixar "${a.titulo}": ${(e as Error).message}`);
    }
  }
  for (const f of uploads) {
    const ps = await extrairConteudo(f.name, new Uint8Array(await f.arrayBuffer()));
    partes.push(...ps);
    for (const p of ps) arquivos.push({ nome: p.nome, origem: "upload", modo: p.modo, paginas: p.paginas, caracteres: p.caracteres, observacao: p.observacao });
  }

  const legiveis = partes.filter((p) => (p.modo === "pdf" && p.base64) || (p.texto && p.texto.trim().length > 50));
  if (!legiveis.length) {
    return erro(["Nenhum conteúdo legível nos arquivos.", ...avisos, ...arquivos.filter((a) => a.observacao).map((a) => `${a.nome}: ${a.observacao}`)].join(" "));
  }

  let devolver: (() => Promise<void>) | null = null;
  try {
    devolver = await reservarIa(u, "analise");
    const r = await analisarEdital(licitacao, legiveis, await getEmpresa(u.id));
    const registro = await salvarAnalise(u.id, {
      licitacaoId,
      arquivos,
      resultado: r.resultado,
      modelo: r.modelo,
      tokensEntrada: r.tokensEntrada,
      tokensSaida: r.tokensSaida,
      avisos: [...avisos, ...r.avisos],
    });
    return ok({ analise: registro, uso: await usoIa(u) });
  } catch (e) {
    if (e instanceof ErroLimite) return erro(e.message, 429);
    await devolver?.();
    const status = e instanceof ErroIA ? 422 : 500;
    return erro((e as Error).message, status);
  }
}
