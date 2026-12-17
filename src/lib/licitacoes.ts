import { getLicitacao, salvarLicitacoes } from "./repo";
import { arquivosPncp, detalhePncp, itensPncp, parseIdPncp, type ArquivoPncp, type DetalhePncp, type ItemPncp } from "./sources/pncp";
import type { Licitacao } from "./types";

/** Lê do banco; se for do PNCP e não estiver salva (ex.: link aberto direto), busca no PNCP. */
export async function obterLicitacao(id: string): Promise<Licitacao | null> {
  const local = await getLicitacao(id);
  if (local) return local;
  const p = parseIdPncp(id);
  if (!p) return null;
  const d = await detalhePncp(p.cnpj, p.ano, p.seq).catch(() => null);
  if (!d) return null;
  await salvarLicitacoes([d.licitacao]);
  return await getLicitacao(id);
}

export interface DadosPncpCompletos {
  detalhe: DetalhePncp["extras"] | null;
  itens: ItemPncp[];
  arquivos: ArquivoPncp[];
  erros: string[];
}

/** Dados ao vivo do PNCP para a página de detalhe (atualiza o cadastro local). */
export async function dadosPncp(id: string): Promise<DadosPncpCompletos> {
  const p = parseIdPncp(id);
  if (!p) return { detalhe: null, itens: [], arquivos: [], erros: [] };
  const erros: string[] = [];
  const [det, itens, arquivos] = await Promise.all([
    detalhePncp(p.cnpj, p.ano, p.seq).catch((e) => {
      erros.push(`Detalhe: ${(e as Error).message}`);
      return null;
    }),
    itensPncp(p.cnpj, p.ano, p.seq).catch((e) => {
      erros.push(`Itens: ${(e as Error).message}`);
      return [] as ItemPncp[];
    }),
    arquivosPncp(p.cnpj, p.ano, p.seq).catch((e) => {
      erros.push(`Arquivos: ${(e as Error).message}`);
      return [] as ArquivoPncp[];
    }),
  ]);
  if (det) {
    const atual = await getLicitacao(id);
    // Preserva o portal/link vindos da busca quando o detalhe não traz
    await salvarLicitacoes([{ ...det.licitacao, portal: det.licitacao.portal ?? atual?.portal ?? null, linkOrigem: det.licitacao.linkOrigem ?? atual?.linkOrigem ?? null }]);
  }
  return { detalhe: det?.extras ?? null, itens, arquivos, erros };
}
