/**
 * Compras feitas em plataformas privadas de licitação (BLL Compras, BNC), lidas do PNCP.
 * As plataformas não têm API pública própria; o que elas publicam no PNCP é a fonte oficial.
 *
 * Endpoints usados:
 *  - Compras por plataforma:  https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao  (filtro idUsuario; máx. 365 dias; sem busca por texto)
 *  - Itens da compra:         https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens
 *  - Resultado do item:       https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens/{n}/resultados
 *
 * A API de consulta do PNCP limita a ~15 requisições por minuto (HTTP 429 depois disso),
 * por isso as consultas aqui são espaçadas.
 */
import { getJson, HttpErro } from "../http";

export const PLATAFORMAS = [
  { id: 6, sigla: "BLL", nome: "BLL Compras" },
  { id: 12, sigla: "BNC", nome: "Bolsa Nacional de Compras" },
] as const;

export const siglaPlataforma = (id: number) => PLATAFORMAS.find((p) => p.id === id)?.sigla ?? `Plataforma ${id}`;

/** Modalidades com preço homologado útil: pregão eletrônico (6), dispensa (8) e concorrência eletrônica (4). */
export const MODALIDADES_PRECO = [6, 8, 4] as const;

const CONSULTA = "https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao";
const INTERVALO_MS = 5_000; // ~12 por minuto: deixa folga para o resto do sistema usar a mesma API
const g = globalThis as typeof globalThis & { __ultimaConsultaPncp?: number };
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface CompraPlataforma {
  anoCompra: number;
  sequencialCompra: number;
  numeroControlePNCP: string | null;
  objetoCompra: string | null;
  modalidadeNome: string | null;
  situacaoCompraNome: string | null;
  /** Página do processo na plataforma (de onde saem a ata e as propostas). */
  linkSistemaOrigem?: string | null;
  srp: boolean | null;
  dataPublicacaoPncp: string | null;
  orgaoEntidade: { cnpj: string; razaoSocial: string | null; esferaId: string | null };
  unidadeOrgao: { ufSigla: string | null; municipioNome: string | null; nomeUnidade: string | null };
}

interface PaginaConsulta {
  data: CompraPlataforma[];
  totalRegistros: number;
  totalPaginas: number;
}

/** Uma página de compras publicadas por uma plataforma (espaçada e com nova tentativa após o bloqueio de 429). */
export async function comprasDaPlataforma(p: { plataforma: number; uf: string; modalidade: number; inicio: string; fim: string; pagina: number }): Promise<PaginaConsulta> {
  const url = `${CONSULTA}?${new URLSearchParams({
    dataInicial: p.inicio.replace(/-/g, ""),
    dataFinal: p.fim.replace(/-/g, ""),
    codigoModalidadeContratacao: String(p.modalidade),
    idUsuario: String(p.plataforma),
    uf: p.uf,
    pagina: String(p.pagina),
    tamanhoPagina: "50",
  })}`;
  for (let tentativa = 0; ; tentativa++) {
    const falta = (g.__ultimaConsultaPncp ?? 0) + INTERVALO_MS - Date.now();
    if (falta > 0) await espera(falta);
    g.__ultimaConsultaPncp = Date.now();
    try {
      const d = await getJson<PaginaConsulta | null>(url, { cacheMs: 0, tentativas: 1, timeoutMs: 60_000 });
      return d ?? { data: [], totalRegistros: 0, totalPaginas: 0 };
    } catch (e) {
      const bloqueio = e instanceof HttpErro && /429/.test(e.message);
      // Erro do pedido (ex.: 422 período inválido): repetir não adianta.
      if (e instanceof HttpErro && e.status && e.status < 500 && e.status !== 429) throw e;
      if (tentativa >= 4) throw e;
      // 429: o PNCP libera depois de ~30 s. Outras falhas (conexão derrubada): espera menos.
      await espera(bloqueio ? 40_000 : 8_000);
    }
  }
}

export interface ItemCompra {
  numeroItem: number;
  descricao: string;
  unidadeMedida: string | null;
  quantidade: number | null;
  temResultado: boolean;
  catalogoCodigoItem?: string | number | null;
}

export interface ResultadoItem {
  sequencialResultado: number;
  dataResultado: string | null;
  niFornecedor: string | null;
  nomeRazaoSocialFornecedor: string | null;
  porteFornecedorNome: string | null;
  quantidadeHomologada: number | null;
  valorUnitarioHomologado: number | null;
  situacaoCompraItemResultadoNome: string | null;
}

const API = "https://pncp.gov.br/api/pncp/v1/orgaos";

/** Todos os itens de uma compra (sem cache em memória: quem chama guarda no banco). */
export async function itensDaCompra(cnpj: string, ano: number, seq: number): Promise<ItemCompra[]> {
  const todos: ItemCompra[] = [];
  for (let pagina = 1; pagina <= 20; pagina++) {
    const lote = await getJson<ItemCompra[] | null>(`${API}/${cnpj}/compras/${ano}/${seq}/itens?pagina=${pagina}&tamanhoPagina=500`, {
      cacheMs: 0,
      tentativas: 4,
      timeoutMs: 45_000,
    });
    if (!lote?.length) break;
    todos.push(...lote);
    if (lote.length < 500) break;
  }
  return todos;
}

export const urlResultados = (cnpj: string, ano: number, seq: number, item: number) => `${API}/${cnpj}/compras/${ano}/${seq}/itens/${item}/resultados`;

export async function resultadosDoItem(url: string): Promise<ResultadoItem[]> {
  // Pesquisa interativa: falha rápido (fica sem cache e é tentada de novo na próxima pesquisa).
  return (await getJson<ResultadoItem[] | null>(url, { cacheMs: 0, tentativas: 2, timeoutMs: 20_000 })) ?? [];
}

export const linkCompraPncp = (cnpj: string, ano: number, seq: number) => `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${seq}`;

const limpa = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim() || null;

/** A BNC junta nome curto e descrição completa sem espaço ("DISJUNTOR 10ADISJUNTOR 10A"): fica só a completa. */
export function limparDescricao(s: string | null | undefined): string | null {
  const t = limpa(s);
  if (!t || t.length < 24) return t;
  const cabeca = t.slice(0, 12);
  for (let i = 12; i <= t.length - 12; i++) {
    if (t.startsWith(cabeca, i) && t.slice(i).startsWith(t.slice(0, i).trimEnd().replace(/[.;,]$/, ""))) return t.slice(i);
  }
  return t;
}
