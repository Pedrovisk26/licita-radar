/**
 * Compras.gov.br (antigo Comprasnet) — API de Dados Abertos: https://dadosabertos.compras.gov.br
 *
 * Usada na pesquisa de preços: preços homologados nas compras feitas pelo Compras.gov.br
 * (governo federal e os estados e municípios que usam o sistema). São os mesmos dados do
 * Painel de Preços e a base pública de ferramentas pagas como Banco de Preços.
 * As licitações do Compras.gov.br em si já chegam pelo PNCP (portal "Compras.gov.br").
 *
 * Endpoints usados:
 *  - Catálogo de materiais (PDM):   /modulo-material/3_consultarPdmMaterial
 *  - Catálogo de serviços (CATSER): /modulo-servico/6_consultarItemServico
 *  - Preços praticados (material):  /modulo-pesquisa-preco/1_consultarMaterial  (por PDM ou por item CATMAT)
 *  - Preços praticados (serviço):   /modulo-pesquisa-preco/3_consultarServico
 *  - Compra → nº de controle PNCP:  /modulo-contratacoes/1.1_consultarContratacoes_PNCP_14133_Id
 */
import { getJson } from "../http";

const BASE = "https://dadosabertos.compras.gov.br";
const TAM_PAGINA = 500;

/** M = material (família PDM ou item CATMAT); S = serviço (item CATSER). */
export type TipoCatalogo = "M" | "S";
/** Para material: "pdm" pesquisa a família inteira (ex.: CÂMERA VÍDEO); "item" um item CATMAT específico. */
export type NivelCatalogo = "pdm" | "item";

export interface EntradaCatalogo {
  tipo: TipoCatalogo;
  codigo: number;
  nome: string;
  classe: string;
}

interface Pagina<T> {
  resultado: T[];
  totalRegistros: number;
  totalPaginas: number;
  paginasRestantes: number;
}

/** idCompra dos materiais vem como número JSON maior que 2^53: sem isto o JS troca os últimos dígitos. */
const idsComoTexto = (t: string) => t.replace(/"(idCompra|idCompraItem)":(\d{15,})/g, '"$1":"$2"');

function url(caminho: string, params: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v));
  return `${BASE}/${caminho}?${p}`;
}

async function todasPaginas<T>(caminho: string, params: Record<string, string>): Promise<T[]> {
  const out: T[] = [];
  for (let pagina = 1; pagina <= 200; pagina++) {
    const d = await getJson<Pagina<T>>(url(caminho, { ...params, pagina, tamanhoPagina: TAM_PAGINA }), { cacheMs: 0, tentativas: 4 });
    out.push(...(d?.resultado ?? []));
    if (!d?.paginasRestantes) break;
  }
  return out;
}

/** Baixa o catálogo ativo: ~15 mil famílias de material (PDM) e ~3 mil serviços. Leva poucos segundos. */
export async function baixarCatalogo(): Promise<EntradaCatalogo[]> {
  const [pdms, servicos] = await Promise.all([
    todasPaginas<{ codigoPdm: number; nomePdm: string; nomeClasse: string | null }>("modulo-material/3_consultarPdmMaterial", { statusPdm: "true" }),
    todasPaginas<{ codigoServico: number; nomeServico: string; nomeClasse: string | null; nomeGrupo: string | null }>("modulo-servico/6_consultarItemServico", { statusServico: "true" }),
  ]);
  return [
    ...pdms.filter((p) => p.codigoPdm && p.nomePdm).map((p) => ({ tipo: "M" as const, codigo: p.codigoPdm, nome: p.nomePdm.trim(), classe: (p.nomeClasse ?? "").trim() })),
    ...servicos.filter((s) => s.codigoServico && s.nomeServico).map((s) => ({ tipo: "S" as const, codigo: s.codigoServico, nome: s.nomeServico.trim(), classe: (s.nomeClasse || s.nomeGrupo || "").trim() })),
  ];
}

/* ---------------------------- Preços praticados ---------------------------- */

export interface PrecoPraticado {
  /** "Compras.gov.br", "BLL" ou "BNC". */
  fonte: string;
  /** Link direto da compra no PNCP, quando já se sabe (BLL/BNC). No Compras.gov.br é resolvido no clique. */
  linkPncp: string | null;
  idCompra: string;
  idItem: string;
  /** Data do resultado (homologação) ou, na falta, da compra. */
  data: string | null;
  descricao: string;
  codigoItem: number | null;
  marca: string | null;
  fornecedor: string | null;
  fornecedorCnpj: string | null;
  quantidade: number;
  unidade: string | null;
  preco: number;
  orgao: string | null;
  uasg: string | null;
  municipio: string | null;
  uf: string | null;
  /** F = federal, E = estadual, M = municipal. */
  esfera: string | null;
  modalidade: string | null;
  srp: boolean;
  objeto: string | null;
  /**
   * Quem ofertou o preço: o vencedor (preço homologado), os demais classificados (último lance),
   * os desclassificados e inabilitados, ou "proposta" (sessão ainda em andamento). Só o BLL e a BNC
   * publicam os perdedores (na ata de sessão); o Compras.gov.br e o PNCP só têm o vencedor.
   */
  situacao: SituacaoPreco;
  /** Colocação na disputa, para os demais classificados. */
  posicao: number | null;
  /** homologado (vencedor), final (último lance na disputa) ou inicial (proposta cadastrada antes da disputa). */
  tipoPreco: "homologado" | "final" | "inicial";
  /** PDF da ata de sessão (ou das propostas) de onde saiu o preço. */
  linkAta: string | null;
}

export type SituacaoPreco = "vencedor" | "classificado" | "desclassificado" | "inabilitado" | "proposta";

interface RegistroPreco {
  idCompra: string | number;
  idItemCompra: number;
  dataCompra: string | null;
  dataResultado: string | null;
  forma: string | null;
  modalidade: number | null;
  descricaoItem: string | null;
  descricaoDetalhadaItem?: string | null;
  codigoItemCatalogo: number | null;
  marca?: string | null;
  niFornecedor: string | null;
  nomeFornecedor: string | null;
  quantidade: number | null;
  precoUnitario: number | null;
  nomeUnidadeFornecimento?: string | null;
  siglaUnidadeFornecimento?: string | null;
  nomeUnidadeMedida?: string | null;
  siglaUnidadeMedida?: string | null;
  nomeOrgao: string | null;
  nomeUasg: string | null;
  codigoUasg: string | null;
  municipio: string | null;
  estado: string | null;
  esfera: string | null;
  objetoCompra: string | null;
}

const MODALIDADES: Record<number, string> = { 1: "Convite", 2: "Tomada de preços", 3: "Concorrência", 5: "Pregão", 6: "Dispensa", 7: "Inexigibilidade", 20: "Concurso" };

const limpa = (s: string | null | undefined) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t ? t : null;
};

function paraPreco(r: RegistroPreco): PrecoPraticado | null {
  if (!r.precoUnitario || r.precoUnitario <= 0) return null;
  const marca = limpa(r.marca);
  return {
    fonte: "Compras.gov.br",
    linkPncp: null,
    idCompra: String(r.idCompra),
    idItem: String(r.idItemCompra),
    data: limpa(r.dataResultado) ?? limpa(r.dataCompra),
    descricao: limpa(r.descricaoItem) ?? limpa(r.descricaoDetalhadaItem) ?? "",
    codigoItem: r.codigoItemCatalogo ?? null,
    // "CONFORME TR", "TR", "PRÓPRIA"… não dizem a marca de verdade, mas é o que o fornecedor declarou.
    marca,
    fornecedor: limpa(r.nomeFornecedor),
    fornecedorCnpj: limpa(r.niFornecedor),
    quantidade: r.quantidade ?? 0,
    unidade: limpa(r.nomeUnidadeFornecimento) ?? limpa(r.siglaUnidadeFornecimento) ?? limpa(r.nomeUnidadeMedida) ?? limpa(r.siglaUnidadeMedida),
    preco: r.precoUnitario,
    orgao: limpa(r.nomeOrgao),
    uasg: limpa(r.nomeUasg),
    municipio: limpa(r.municipio),
    uf: limpa(r.estado),
    esfera: limpa(r.esfera),
    modalidade: r.modalidade ? (MODALIDADES[r.modalidade] ?? `Modalidade ${r.modalidade}`) : null,
    srp: r.forma === "SISRP",
    objeto: limpa(r.objetoCompra),
    situacao: "vencedor",
    posicao: null,
    tipoPreco: "homologado",
    linkAta: null,
  };
}

export interface ConsultaPrecos {
  tipo: TipoCatalogo;
  codigo: number;
  nivel: NivelCatalogo;
  uf?: string;
  meses: number;
}

export interface ResultadoPrecos {
  itens: PrecoPraticado[];
  /** Total de registros na fonte para a consulta (pode ser maior que itens.length). */
  total: number;
  truncado: boolean;
  periodo: { inicio: string; fim: string };
}

const MAX_PAGINAS = 3;

function isoDia(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Preços homologados no Compras.gov.br, do mais recente para o mais antigo (até 1.500 registros). */
export async function precosPraticados(c: ConsultaPrecos): Promise<ResultadoPrecos> {
  const fim = new Date();
  const inicio = new Date(fim);
  inicio.setMonth(inicio.getMonth() - c.meses);
  // A API só aplica o período quando as duas datas vêm juntas.
  const comuns = { estado: c.uf || undefined, dataCompraInicio: isoDia(inicio), dataCompraFim: isoDia(fim), tamanhoPagina: TAM_PAGINA };
  const montar = (pagina: number) =>
    c.tipo === "S"
      ? url("modulo-pesquisa-preco/3_consultarServico", { ...comuns, pagina, codigoItemCatalogo: c.codigo })
      : url("modulo-pesquisa-preco/1_consultarMaterial", { ...comuns, pagina, tipo: c.nivel === "pdm" ? "codigoPdm" : "codigoItemCatalogo", codigo: c.codigo });
  const opts = { cacheMs: 30 * 60_000, tentativas: 4, timeoutMs: 60_000, transformarTexto: idsComoTexto };

  const primeira = await getJson<Pagina<RegistroPreco>>(montar(1), opts);
  const paginas = Math.min(primeira?.totalPaginas ?? 0, MAX_PAGINAS);
  const demais = await Promise.all(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => getJson<Pagina<RegistroPreco>>(montar(i + 2), opts)));
  const brutos = [primeira, ...demais].flatMap((p) => p?.resultado ?? []);
  const vistos = new Set<string>();
  const itens: PrecoPraticado[] = [];
  for (const r of brutos) {
    const p = paraPreco(r);
    if (!p || vistos.has(p.idItem)) continue;
    vistos.add(p.idItem);
    itens.push(p);
  }
  itens.sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
  const total = primeira?.totalRegistros ?? itens.length;
  return { itens, total, truncado: total > brutos.length, periodo: { inicio: comuns.dataCompraInicio, fim: comuns.dataCompraFim } };
}

/** Converte o idCompra do Compras.gov.br no link da compra no PNCP (quando ela foi publicada lá). */
export async function compraNoPncp(idCompra: string): Promise<{ cnpj: string; ano: number; seq: number; numeroControle: string } | null> {
  if (!/^\d{10,20}$/.test(idCompra)) return null;
  const d = await getJson<Pagina<{ numeroControlePNCP: string | null; orgaoEntidadeCnpj: string; anoCompraPncp: number; sequencialCompraPncp: number }>>(
    url("modulo-contratacoes/1.1_consultarContratacoes_PNCP_14133_Id", { tipo: "idCompra", codigo: idCompra }),
    { cacheMs: 24 * 60 * 60_000, tentativas: 3 },
  );
  const r = d?.resultado?.[0];
  if (!r?.orgaoEntidadeCnpj || !r.anoCompraPncp || !r.sequencialCompraPncp) return null;
  return { cnpj: r.orgaoEntidadeCnpj, ano: r.anoCompraPncp, seq: r.sequencialCompraPncp, numeroControle: r.numeroControlePNCP ?? "" };
}
