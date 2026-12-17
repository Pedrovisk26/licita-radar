/**
 * PNCP — Portal Nacional de Contratações Públicas (Lei 14.133/2021, art. 174).
 * Todas as plataformas de licitação (Compras.gov.br, SIGA-RJ, Licitações-e BB, BNC, BLL,
 * Licitanet, BBMNET, Portal de Compras Públicas, sistemas municipais…) publicam aqui.
 *
 * Endpoints usados:
 *  - Busca textual:   https://pncp.gov.br/api/search/
 *  - Detalhe:         https://pncp.gov.br/api/consulta/v1/orgaos/{cnpj}/compras/{ano}/{seq}
 *  - Itens:           https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens
 *  - Arquivos:        https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/arquivos
 */
import { getJson } from "../http";
import type { Licitacao, StatusFiltro } from "../types";

const BASE = "https://pncp.gov.br";

interface ItemBusca {
  title: string;
  description: string;
  item_url: string;
  numero: string | null;
  ano: string | null;
  numero_sequencial: string | null;
  numero_controle_pncp: string | null;
  orgao_cnpj: string | null;
  orgao_nome: string | null;
  unidade_nome: string | null;
  municipio_nome: string | null;
  codigo_ibge: string | null;
  uf: string | null;
  modalidade_licitacao_id: string | null;
  modalidade_licitacao_nome: string | null;
  situacao_nome: string | null;
  data_publicacao_pncp: string | null;
  data_inicio_vigencia: string | null;
  data_fim_vigencia: string | null;
  data_inicio_recebimento_propostas?: string | null;
  data_fim_recebimento_propostas?: string | null;
  valor_global: number | null;
  valor_total_estimado?: number | null;
  indicador_orcamento_sigiloso?: boolean | null;
  usuario_nome: string | null;
  srp: boolean | null;
  cancelado: boolean | null;
  link_sistema_origem?: string | null;
  tipo_nome?: string | null;
}

export interface BuscaPncpParams {
  q: string;
  status: StatusFiltro;
  ufs: string[];
  modalidades: number[];
  maxPaginas: number;
  tamPagina?: number;
}

export function idPncp(cnpj: string, ano: number | string, seq: number | string) {
  return `pncp-${cnpj}-${ano}-${seq}`;
}

export function parseIdPncp(id: string): { cnpj: string; ano: number; seq: number } | null {
  const m = id.match(/^pncp-(\d{14})-(\d{4})-(\d+)$/);
  return m ? { cnpj: m[1], ano: Number(m[2]), seq: Number(m[3]) } : null;
}

/** "42515882000330-1-000063/2026" → {cnpj, ano, seq} */
export function parseNumeroControle(nc: string): { cnpj: string; ano: number; seq: number } | null {
  const m = nc.trim().match(/^(\d{14})-\d+-(\d+)\/(\d{4})$/);
  return m ? { cnpj: m[1], ano: Number(m[3]), seq: Number(m[2]) } : null;
}

function limpa(s: string | null | undefined): string | null {
  const t = (s ?? "").trim();
  return t ? t : null;
}

function itemParaLicitacao(it: ItemBusca): Licitacao | null {
  const m = it.item_url?.match(/\/compras\/(\d{14})\/(\d{4})\/(\d+)/);
  if (!m) return null;
  const [, cnpj, ano, seq] = m;
  const valor = it.valor_total_estimado || it.valor_global || null;
  return {
    id: idPncp(cnpj, ano, seq),
    fonte: "pncp",
    titulo: it.title?.trim() || "Contratação",
    objeto: (it.description || "").trim(),
    orgao: limpa(it.orgao_nome),
    orgaoCnpj: cnpj,
    unidade: limpa(it.unidade_nome),
    uf: limpa(it.uf),
    municipio: limpa(it.municipio_nome),
    codigoIbge: limpa(it.codigo_ibge),
    modalidadeId: it.modalidade_licitacao_id ? Number(it.modalidade_licitacao_id) : null,
    modalidade: limpa(it.modalidade_licitacao_nome),
    situacao: it.cancelado ? "Cancelada" : limpa(it.situacao_nome),
    srp: Boolean(it.srp),
    valorEstimado: valor && valor > 0 ? valor : null,
    orcamentoSigiloso: Boolean(it.indicador_orcamento_sigiloso),
    dataPublicacao: limpa(it.data_publicacao_pncp)?.slice(0, 19) ?? null,
    dataAberturaPropostas: limpa(it.data_inicio_recebimento_propostas) ?? limpa(it.data_inicio_vigencia),
    dataEncerramentoPropostas: limpa(it.data_fim_recebimento_propostas) ?? limpa(it.data_fim_vigencia),
    portal: limpa(it.usuario_nome),
    linkOrigem: limpa(it.link_sistema_origem),
    linkPncp: `${BASE}/app/editais/${cnpj}/${ano}/${seq}`,
    numero: limpa(it.numero),
    numeroControle: limpa(it.numero_controle_pncp),
    processo: null,
    ano: Number(ano),
    sequencial: Number(seq),
    trechos: [],
    arquivoUrl: null,
  };
}

/** Busca textual no PNCP (mesma busca do site pncp.gov.br). Espaço = E; uma consulta por termo. */
export async function buscarPncp(p: BuscaPncpParams): Promise<{ itens: Licitacao[]; total: number; consultas: number }> {
  const tam = p.tamPagina ?? 100;
  const params = new URLSearchParams({
    tipos_documento: "edital",
    ordenacao: "-data",
    tam_pagina: String(tam),
    q: p.q,
  });
  if (p.status === "encerradas") params.set("status", "encerradas");
  else if (p.status !== "todas") params.set("status", "recebendo_proposta");
  if (p.ufs.length) params.set("ufs", p.ufs.join("|"));
  if (p.modalidades.length) params.set("modalidades", p.modalidades.join("|"));

  const itens: Licitacao[] = [];
  let total = 0;
  let consultas = 0;
  for (let pagina = 1; pagina <= p.maxPaginas; pagina++) {
    params.set("pagina", String(pagina));
    const d = await getJson<{ items: ItemBusca[]; total: number }>(`${BASE}/api/search/?${params}`);
    consultas++;
    total = d?.total ?? 0;
    for (const it of d?.items ?? []) {
      const l = itemParaLicitacao(it);
      if (l) itens.push(l);
    }
    if (!d?.items?.length || pagina * tam >= total) break;
  }
  return { itens, total, consultas };
}

/* ------------------------------- Detalhe ------------------------------- */

interface DetalheCompra {
  anoCompra: number;
  sequencialCompra: number;
  numeroCompra: string;
  numeroControlePNCP: string;
  processo: string;
  objetoCompra: string;
  informacaoComplementar: string | null;
  modalidadeId: number;
  modalidadeNome: string;
  modoDisputaNome: string | null;
  situacaoCompraNome: string;
  srp: boolean;
  valorTotalEstimado: number | null;
  valorTotalHomologado: number | null;
  orcamentoSigilosoCodigo?: number;
  dataPublicacaoPncp: string;
  dataAberturaProposta: string | null;
  dataEncerramentoProposta: string | null;
  linkSistemaOrigem: string | null;
  linkProcessoEletronico: string | null;
  usuarioNome: string | null;
  tipoInstrumentoConvocatorioNome: string | null;
  amparoLegal?: { nome: string; descricao: string } | null;
  orgaoEntidade: { cnpj: string; razaoSocial: string };
  unidadeOrgao: { codigoIbge: string; municipioNome: string; nomeUnidade: string; ufSigla: string };
}

export interface DetalhePncp {
  licitacao: Licitacao;
  extras: {
    informacaoComplementar: string | null;
    modoDisputa: string | null;
    amparoLegal: string | null;
    instrumento: string | null;
    valorHomologado: number | null;
    linkProcessoEletronico: string | null;
  };
}

export async function detalhePncp(cnpj: string, ano: number, seq: number): Promise<DetalhePncp | null> {
  const d = await getJson<DetalheCompra | null>(`${BASE}/api/consulta/v1/orgaos/${cnpj}/compras/${ano}/${seq}`, { cacheMs: 5 * 60_000 });
  if (!d || !d.orgaoEntidade) return null;
  const valor = d.valorTotalEstimado && d.valorTotalEstimado > 0 ? d.valorTotalEstimado : null;
  return {
    licitacao: {
      id: idPncp(cnpj, ano, seq),
      fonte: "pncp",
      titulo: `${d.tipoInstrumentoConvocatorioNome || "Edital"} nº ${d.numeroCompra}`,
      objeto: d.objetoCompra?.trim() ?? "",
      orgao: d.orgaoEntidade.razaoSocial,
      orgaoCnpj: d.orgaoEntidade.cnpj,
      unidade: d.unidadeOrgao?.nomeUnidade ?? null,
      uf: d.unidadeOrgao?.ufSigla ?? null,
      municipio: d.unidadeOrgao?.municipioNome ?? null,
      codigoIbge: d.unidadeOrgao?.codigoIbge ?? null,
      modalidadeId: d.modalidadeId,
      modalidade: d.modalidadeNome,
      situacao: d.situacaoCompraNome,
      srp: Boolean(d.srp),
      valorEstimado: valor,
      orcamentoSigiloso: (d.orcamentoSigilosoCodigo ?? 1) > 1,
      dataPublicacao: d.dataPublicacaoPncp,
      dataAberturaPropostas: d.dataAberturaProposta,
      dataEncerramentoPropostas: d.dataEncerramentoProposta,
      portal: d.usuarioNome,
      linkOrigem: d.linkSistemaOrigem,
      linkPncp: `${BASE}/app/editais/${cnpj}/${ano}/${seq}`,
      numero: d.numeroCompra,
      numeroControle: d.numeroControlePNCP,
      processo: d.processo,
      ano,
      sequencial: seq,
      trechos: [],
      arquivoUrl: null,
    },
    extras: {
      informacaoComplementar: d.informacaoComplementar || null,
      modoDisputa: d.modoDisputaNome,
      amparoLegal: d.amparoLegal?.nome ?? null,
      instrumento: d.tipoInstrumentoConvocatorioNome,
      valorHomologado: d.valorTotalHomologado,
      linkProcessoEletronico: d.linkProcessoEletronico,
    },
  };
}

export interface ItemPncp {
  numeroItem: number;
  descricao: string;
  materialOuServicoNome: string;
  quantidade: number;
  unidadeMedida: string;
  valorUnitarioEstimado: number;
  valorTotal: number;
  criterioJulgamentoNome: string;
  situacaoCompraItemNome: string;
  tipoBeneficioNome: string;
  orcamentoSigiloso: boolean;
  /** "M" material, "S" serviço. */
  materialOuServico?: "M" | "S" | null;
  /** Catálogo usado no item; id 1 = Catálogo do Compras.gov.br (CATMAT/CATSER). */
  catalogo?: { id: number; nome: string } | null;
  catalogoCodigoItem?: string | number | null;
}

export async function itensPncp(cnpj: string, ano: number, seq: number): Promise<ItemPncp[]> {
  const todos: ItemPncp[] = [];
  for (let pagina = 1; pagina <= 20; pagina++) {
    const lote = await getJson<ItemPncp[] | null>(
      `${BASE}/api/pncp/v1/orgaos/${cnpj}/compras/${ano}/${seq}/itens?pagina=${pagina}&tamanhoPagina=500`,
      { cacheMs: 10 * 60_000 },
    );
    if (!lote?.length) break;
    todos.push(...lote);
    if (lote.length < 500) break;
  }
  return todos;
}

export interface ArquivoPncp {
  sequencialDocumento: number;
  titulo: string;
  tipoDocumentoNome: string;
  dataPublicacaoPncp: string;
  url: string;
  statusAtivo: boolean;
}

export async function arquivosPncp(cnpj: string, ano: number, seq: number): Promise<ArquivoPncp[]> {
  const lista = await getJson<ArquivoPncp[] | null>(`${BASE}/api/pncp/v1/orgaos/${cnpj}/compras/${ano}/${seq}/arquivos`, {
    cacheMs: 10 * 60_000,
  });
  return (lista ?? []).filter((a) => a.statusAtivo !== false);
}
