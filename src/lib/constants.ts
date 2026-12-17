import type { EtapaCrm, Filtros } from "./types";

export const UFS: { sigla: string; nome: string }[] = [
  { sigla: "AC", nome: "Acre" },
  { sigla: "AL", nome: "Alagoas" },
  { sigla: "AP", nome: "Amapá" },
  { sigla: "AM", nome: "Amazonas" },
  { sigla: "BA", nome: "Bahia" },
  { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" },
  { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" },
  { sigla: "MA", nome: "Maranhão" },
  { sigla: "MT", nome: "Mato Grosso" },
  { sigla: "MS", nome: "Mato Grosso do Sul" },
  { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "PA", nome: "Pará" },
  { sigla: "PB", nome: "Paraíba" },
  { sigla: "PR", nome: "Paraná" },
  { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PI", nome: "Piauí" },
  { sigla: "RJ", nome: "Rio de Janeiro" },
  { sigla: "RN", nome: "Rio Grande do Norte" },
  { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" },
  { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SP", nome: "São Paulo" },
  { sigla: "SE", nome: "Sergipe" },
  { sigla: "TO", nome: "Tocantins" },
];

/** Modalidades de contratação do PNCP (Lei 14.133/2021) */
export const MODALIDADES: { id: number; nome: string; curto: string }[] = [
  { id: 6, nome: "Pregão eletrônico", curto: "Pregão eletr." },
  { id: 7, nome: "Pregão presencial", curto: "Pregão pres." },
  { id: 4, nome: "Concorrência eletrônica", curto: "Concorrência eletr." },
  { id: 5, nome: "Concorrência presencial", curto: "Concorrência pres." },
  { id: 8, nome: "Dispensa de licitação", curto: "Dispensa" },
  { id: 9, nome: "Inexigibilidade", curto: "Inexigibilidade" },
  { id: 3, nome: "Concurso", curto: "Concurso" },
  { id: 2, nome: "Diálogo competitivo", curto: "Diálogo comp." },
  { id: 12, nome: "Credenciamento", curto: "Credenciamento" },
  { id: 10, nome: "Manifestação de interesse", curto: "Manif. interesse" },
  { id: 11, nome: "Pré-qualificação", curto: "Pré-qualificação" },
  { id: 1, nome: "Leilão eletrônico", curto: "Leilão eletr." },
  { id: 13, nome: "Leilão presencial", curto: "Leilão pres." },
];

/** Modalidades que representam disputa real (sem leilão, inexigibilidade e credenciamento) */
export const MODALIDADES_COMPETITIVAS = [6, 7, 4, 5, 8, 3, 2, 10, 11];

export const STATUS_OPCOES: { id: Filtros["status"]; nome: string; ajuda: string }[] = [
  { id: "abertas_futuras", nome: "Abertas + futuras", ajuda: "Recebendo propostas agora ou em breve" },
  { id: "abertas", nome: "Abertas", ajuda: "Período de propostas já iniciado" },
  { id: "futuras", nome: "Futuras", ajuda: "Propostas ainda não abriram" },
  { id: "encerradas", nome: "Encerradas", ajuda: "Prazo de propostas terminou" },
  { id: "todas", nome: "Todas", ajuda: "Sem filtro de situação" },
];

/** Portais que publicam no PNCP com mais frequência (a lista completa vem das buscas) */
export const PORTAIS_CONHECIDOS = [
  "Compras.gov.br",
  "Portal de Compras Públicas do Estado do Rio de Janeiro",
  "Licitações-E BB",
  "Bolsa Nacional De Compras - BNC",
  "Licitanet Licitações Eletrônicas LTDA",
  "Novo BBMNET Licitações",
  "BLL Compras",
  "Portal de Compras Públicas",
  "Licitar Digital",
  "Fiorilli Software",
  "ECustomize Consultoria em Software S.A",
  "AZ INFORMATICA LTDA",
  "Governançabrasil Tecnologia e Gestão em Serviços",
];

export const FONTES: { id: "pncp" | "diario"; nome: string; descricao: string }[] = [
  {
    id: "pncp",
    nome: "PNCP",
    descricao:
      "Portal Nacional de Contratações Públicas — recebe as licitações de todos os portais (Compras.gov.br, SIGA-RJ, Licitações-e, BNC, BLL, Licitanet, BBMNET…)",
  },
  {
    id: "diario",
    nome: "Diários Oficiais",
    descricao: "Diários oficiais municipais via Querido Diário (avisos de licitação publicados nos diários)",
  },
];

export const ETAPAS_CRM: { id: EtapaCrm; nome: string; cor: string }[] = [
  { id: "triagem", nome: "Triagem", cor: "slate" },
  { id: "analise", nome: "Em análise", cor: "blue" },
  { id: "cotacao", nome: "Cotação", cor: "amber" },
  { id: "proposta", nome: "Proposta enviada", cor: "violet" },
  { id: "ganha", nome: "Ganha", cor: "emerald" },
  { id: "perdida", nome: "Perdida", cor: "rose" },
  { id: "descartada", nome: "Descartada", cor: "zinc" },
];

/**
 * Categorias de documentos de habilitação. A IA classifica cada exigência do edital
 * numa destas categorias e a qualificação cruza com os documentos da empresa.
 */
export const CATEGORIAS_DOCUMENTO: { id: string; nome: string; exemplos: string; validadeDias?: number }[] = [
  { id: "habilitacao_juridica", nome: "Habilitação jurídica", exemplos: "Contrato social e alterações, documento dos sócios, procuração" },
  { id: "cnpj", nome: "Cartão CNPJ", exemplos: "Comprovante de inscrição e situação cadastral" },
  { id: "regularidade_federal", nome: "Regularidade fiscal federal", exemplos: "CND conjunta Receita Federal / PGFN", validadeDias: 180 },
  { id: "regularidade_fgts", nome: "Regularidade FGTS", exemplos: "CRF — Certificado de Regularidade do FGTS", validadeDias: 30 },
  { id: "regularidade_trabalhista", nome: "Regularidade trabalhista", exemplos: "CNDT — Certidão Negativa de Débitos Trabalhistas", validadeDias: 180 },
  { id: "regularidade_estadual", nome: "Regularidade fiscal estadual", exemplos: "Certidão negativa estadual (SEFAZ / PGE)" },
  { id: "regularidade_municipal", nome: "Regularidade fiscal municipal", exemplos: "Certidão negativa municipal (ISS / tributos mobiliários)" },
  { id: "inscricao_cadastral", nome: "Inscrições cadastrais", exemplos: "Inscrição estadual / municipal, SICAF, CRC" },
  { id: "qualificacao_economica", nome: "Qualificação econômico-financeira", exemplos: "Balanço patrimonial, índices contábeis, capital social / patrimônio líquido" },
  { id: "certidao_falencia", nome: "Certidão de falência", exemplos: "Certidão negativa de falência e recuperação judicial", validadeDias: 90 },
  { id: "registro_conselho", nome: "Registro no conselho (CREA/CAU)", exemplos: "Certidão de registro e quitação da empresa no CREA ou CAU" },
  { id: "atestado_capacidade", nome: "Atestados de capacidade técnica", exemplos: "Atestados / CAT de obras e serviços similares" },
  { id: "responsavel_tecnico", nome: "Responsável técnico", exemplos: "Registro do profissional, CAT, comprovação de vínculo" },
  { id: "declaracoes", nome: "Declarações", exemplos: "Menores, ME/EPP, inexistência de fato impeditivo, cota PCD etc." },
  { id: "garantia", nome: "Garantia", exemplos: "Garantia de proposta / seguro-garantia" },
  { id: "visita_tecnica", nome: "Visita técnica", exemplos: "Atestado de visita ou declaração de conhecimento do local" },
  { id: "proposta", nome: "Proposta / planilhas", exemplos: "Proposta comercial, planilha orçamentária, composição de BDI, cronograma" },
  { id: "outros", nome: "Outros", exemplos: "Demais documentos" },
];

export const CATEGORIA_NOME: Record<string, string> = Object.fromEntries(
  CATEGORIAS_DOCUMENTO.map((c) => [c.id, c.nome]),
);

/** Categorias que normalmente são emitidas no momento (não precisam de arquivo prévio) */
export const CATEGORIAS_EMITIDAS_NA_HORA = ["declaracoes", "proposta", "garantia", "visita_tecnica"];

export const FILTROS_PADRAO: Filtros = {
  termos: [],
  excluir: [],
  ufs: [],
  municipios: [],
  modalidades: [],
  status: "abertas_futuras",
  portais: [],
  valorMin: null,
  valorMax: null,
  ocultarSrp: false,
  exigirTermoNoObjeto: true,
  fontes: ["pncp"],
  diasDiario: 15,
  numero: "",
};

export function normalizarFiltros(f: Partial<Filtros> | null | undefined): Filtros {
  const base = { ...FILTROS_PADRAO, ...(f || {}) };
  return {
    ...base,
    termos: (base.termos || []).map((t) => t.trim()).filter(Boolean),
    excluir: (base.excluir || []).map((t) => t.trim()).filter(Boolean),
    ufs: (base.ufs || []).map((u) => u.toUpperCase()),
    municipios: (base.municipios || []).map((m) => m.trim()).filter(Boolean),
    modalidades: (base.modalidades || []).map(Number).filter((n) => Number.isFinite(n)),
    portais: base.portais || [],
    fontes: base.fontes && base.fontes.length ? base.fontes : ["pncp"],
    valorMin: base.valorMin === null || base.valorMin === undefined || Number.isNaN(Number(base.valorMin)) ? null : Number(base.valorMin),
    valorMax: base.valorMax === null || base.valorMax === undefined || Number.isNaN(Number(base.valorMax)) ? null : Number(base.valorMax),
    diasDiario: Math.min(Math.max(Number(base.diasDiario) || 15, 1), 90),
    numero: (base.numero || "").trim(),
  };
}

/** Perfis iniciais, montados a partir dos nichos da empresa */
export const PERFIS_INICIAIS: { nome: string; descricao: string; cor: string; filtros: Partial<Filtros> }[] = [
  {
    nome: "Obras de reforma — RJ",
    descricao: "Reformas, revitalizações e obras civis somente no estado do Rio de Janeiro",
    cor: "blue",
    filtros: {
      termos: [
        "reforma",
        "reformas",
        "revitalização",
        "requalificação",
        "retrofit",
        "obra civil",
        "obras civis",
        "adequação predial",
        "recuperação estrutural",
        "recuperação de fachada",
      ],
      excluir: ["reforma tributária", "reforma agrária", "veículo", "veículos", "viatura", "pneu", "estofado"],
      ufs: ["RJ"],
      modalidades: [],
      status: "abertas_futuras",
      fontes: ["pncp", "diario"],
    },
  },
  {
    nome: "CFTV e monitoramento — RJ",
    descricao: "Instalação de CFTV, videomonitoramento, controle de acesso e segurança eletrônica no RJ",
    cor: "violet",
    filtros: {
      termos: [
        "cftv",
        "circuito fechado de televisão",
        "videomonitoramento",
        "vídeo monitoramento",
        "videovigilância",
        "câmeras de segurança",
        "monitoramento eletrônico",
        "segurança eletrônica",
        "controle de acesso",
        "sistema de alarme",
      ],
      excluir: ["tornozeleira", "monitoramento ambiental", "rastreamento veicular", "monitoramento de frota"],
      ufs: ["RJ"],
      status: "abertas_futuras",
      fontes: ["pncp", "diario"],
    },
  },
  {
    nome: "Instalações elétricas e hidráulicas — RJ",
    descricao: "Instalações elétricas, hidráulicas, hidrossanitárias, SPDA e subestações no RJ",
    cor: "amber",
    filtros: {
      termos: [
        "instalações elétricas",
        "instalação elétrica",
        "instalações hidráulicas",
        "instalação hidráulica",
        "hidrossanitária",
        "hidrossanitárias",
        "instalações prediais",
        "rede elétrica",
        "subestação",
        "spda",
        "quadro elétrico",
        "cabeamento elétrico",
      ],
      excluir: ["fornecimento de energia elétrica", "concessionária de energia", "veículo"],
      ufs: ["RJ"],
      status: "abertas_futuras",
      fontes: ["pncp", "diario"],
    },
  },
  {
    nome: "Manutenção predial — RJ",
    descricao: "Manutenção predial preventiva e corretiva, conservação e manutenção de instalações (RJ — ajuste a UF se quiser Brasil todo)",
    cor: "emerald",
    filtros: {
      termos: [
        "manutenção predial",
        "manutenção preventiva e corretiva",
        "manutenção de edificações",
        "manutenção de edifícios",
        "manutenção das instalações",
        "conservação predial",
        "manutenção elétrica",
        "manutenção hidráulica",
        "manutenção civil",
        "facilities",
      ],
      excluir: ["veículo", "veículos", "viatura", "frota", "software", "impressora", "odontológ", "hospitalar"],
      ufs: ["RJ"],
      status: "abertas_futuras",
      fontes: ["pncp", "diario"],
    },
  },
  {
    nome: "Projetos — Brasil (todas as disciplinas)",
    descricao: "Elaboração de projetos de arquitetura e engenharia de qualquer disciplina, em todo o Brasil",
    cor: "rose",
    filtros: {
      termos: [
        "elaboração de projeto",
        "elaboração de projetos",
        "projeto executivo",
        "projetos executivos",
        "projeto básico",
        "projetos complementares",
        "projeto arquitetônico",
        "projeto de arquitetura",
        "projeto estrutural",
        "projeto elétrico",
        "projeto hidrossanitário",
        "projetos de engenharia",
        "projeto de combate a incêndio",
        "compatibilização de projetos",
        "levantamento cadastral",
        "modelagem BIM",
      ],
      excluir: ["projeto de lei", "projeto pedagógico", "projeto social", "projetos sociais", "projeto cultural", "projetor"],
      ufs: [],
      status: "abertas_futuras",
      fontes: ["pncp"],
    },
  },
];
