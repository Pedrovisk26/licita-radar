/**
 * Diários Oficiais municipais via Querido Diário (Open Knowledge Brasil).
 * Pega avisos de licitação publicados nos diários das prefeituras — inclusive
 * de municípios que atrasam a publicação no PNCP.
 * API: https://queridodiario.ok.org.br/api/docs
 */
import crypto from "node:crypto";
import { getJson } from "../http";
import type { Licitacao } from "../types";

const BASE = "https://queridodiario.ok.org.br/api";

interface Cidade {
  territory_id: string;
  territory_name: string;
  state_code: string;
}

interface Gazette {
  territory_id: string;
  territory_name: string;
  state_code: string;
  date: string;
  edition: string | null;
  is_extra_edition: boolean;
  url: string;
  txt_url: string | null;
  excerpts: string[];
}

export async function cidadesPorUf(ufs: string[]): Promise<Cidade[]> {
  const d = await getJson<{ cities: Cidade[] }>(`${BASE}/cities?city_name=`, { cacheMs: 24 * 3600_000 });
  const set = new Set(ufs.map((u) => u.toUpperCase()));
  return (d?.cities ?? []).filter((c) => set.has(c.state_code));
}

/** Monta a expressão de busca (sintaxe simple_query_string do Querido Diário). */
function montarConsulta(termos: string[], excluir: string[]): string {
  const q = (t: string) => {
    const limpo = t.replace(/"/g, "").trim();
    return limpo.includes(" ") ? `"${limpo}"` : limpo;
  };
  const alvo = termos.map(q).join(" | ");
  const licitacao = ['"aviso de licitação"', '"aviso de licitacao"', "pregão", "concorrência", '"edital de licitação"', '"dispensa eletrônica"'].join(" | ");
  const fora = excluir.map((e) => ` -${q(e)}`).join("");
  return `(${alvo}) + (${licitacao})${fora}`;
}

export async function buscarDiarios(p: {
  termos: string[];
  excluir: string[];
  ufs: string[];
  municipios: string[];
  dias: number;
}): Promise<{ itens: Licitacao[]; consultas: number }> {
  if (!p.termos.length) return { itens: [], consultas: 0 };
  let territorios: Cidade[] = [];
  let consultas = 0;
  if (p.ufs.length) {
    territorios = await cidadesPorUf(p.ufs);
    consultas++;
    if (p.municipios.length) {
      const alvo = new Set(p.municipios.map((m) => m.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()));
      territorios = territorios.filter((c) => alvo.has(c.territory_name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()));
    }
  }
  const desde = new Date(Date.now() - p.dias * 86_400_000).toISOString().slice(0, 10);
  const params = new URLSearchParams({
    querystring: montarConsulta(p.termos, p.excluir),
    published_since: desde,
    size: "60",
    excerpt_size: "600",
    number_of_excerpts: "3",
    sort_by: "descending_date",
  });
  // Lotes de até 40 territórios por chamada (URL não fica gigante)
  const lotes: string[][] = [];
  const ids = territorios.map((t) => t.territory_id);
  if (ids.length) for (let i = 0; i < ids.length; i += 40) lotes.push(ids.slice(i, i + 40));
  else lotes.push([]);

  const itens: Licitacao[] = [];
  for (const lote of lotes) {
    const ps = new URLSearchParams(params);
    for (const id of lote) ps.append("territory_ids", id);
    const d = await getJson<{ total_gazettes: number; gazettes: Gazette[] }>(`${BASE}/gazettes?${ps}`, { cacheMs: 15 * 60_000 });
    consultas++;
    for (const g of d?.gazettes ?? []) {
      const hash = crypto.createHash("sha1").update(g.url).digest("hex").slice(0, 10);
      const trechos = (g.excerpts || []).map((e) => e.replace(/\s+/g, " ").trim()).filter(Boolean);
      itens.push({
        id: `qd-${g.territory_id}-${g.date}-${hash}`,
        fonte: "diario",
        titulo: `Diário Oficial de ${g.territory_name}${g.edition ? ` — edição ${g.edition}` : ""}${g.is_extra_edition ? " (extra)" : ""}`,
        objeto: trechos[0] ?? "",
        orgao: `Prefeitura de ${g.territory_name}`,
        orgaoCnpj: null,
        unidade: null,
        uf: g.state_code,
        municipio: g.territory_name,
        codigoIbge: g.territory_id,
        modalidadeId: null,
        modalidade: "Diário Oficial",
        situacao: null,
        srp: false,
        valorEstimado: null,
        orcamentoSigiloso: false,
        dataPublicacao: g.date,
        dataAberturaPropostas: null,
        dataEncerramentoPropostas: null,
        portal: "Querido Diário",
        linkOrigem: g.url,
        linkPncp: null,
        numero: g.edition,
        numeroControle: null,
        processo: null,
        ano: Number(g.date.slice(0, 4)),
        sequencial: null,
        trechos,
        arquivoUrl: g.url,
      });
    }
  }
  return { itens, consultas };
}
