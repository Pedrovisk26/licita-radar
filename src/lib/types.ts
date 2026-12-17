export type Fonte = "pncp" | "diario";

export type StatusFiltro = "abertas_futuras" | "abertas" | "futuras" | "encerradas" | "todas";

export interface Filtros {
  /** Termos de busca (qualquer um deles). Use aspas para frase exata: "projeto executivo" */
  termos: string[];
  /** Termos que eliminam o resultado se aparecerem no objeto */
  excluir: string[];
  ufs: string[];
  /** Nomes de municípios (comparação sem acento) */
  municipios: string[];
  /** Códigos de modalidade do PNCP (vazio = todas) */
  modalidades: number[];
  status: StatusFiltro;
  /** Portais/sistemas de origem (usuario_nome no PNCP). Vazio = todos */
  portais: string[];
  valorMin: number | null;
  valorMax: number | null;
  ocultarSrp: boolean;
  /** Exige que o termo apareça no título/objeto (corta resultados que só batem em anexos) */
  exigirTermoNoObjeto: boolean;
  fontes: Fonte[];
  /** Diários oficiais: quantos dias para trás consultar */
  diasDiario: number;
  /** Nº da compra, processo ou nº de controle PNCP (busca direta) */
  numero: string;
}

export interface Licitacao {
  id: string;
  fonte: Fonte;
  titulo: string;
  objeto: string;
  orgao: string | null;
  orgaoCnpj: string | null;
  unidade: string | null;
  uf: string | null;
  municipio: string | null;
  codigoIbge: string | null;
  modalidadeId: number | null;
  modalidade: string | null;
  situacao: string | null;
  srp: boolean;
  valorEstimado: number | null;
  orcamentoSigiloso: boolean;
  dataPublicacao: string | null;
  dataAberturaPropostas: string | null;
  dataEncerramentoPropostas: string | null;
  portal: string | null;
  linkOrigem: string | null;
  linkPncp: string | null;
  numero: string | null;
  numeroControle: string | null;
  processo: string | null;
  ano: number | null;
  sequencial: number | null;
  /** Trechos encontrados (Diários Oficiais) */
  trechos: string[];
  /** PDF/TXT do diário */
  arquivoUrl: string | null;
  /** Termos do filtro que bateram com o objeto */
  termosEncontrados?: string[];
  firstSeenAt?: string;
  nova?: boolean;
}

export interface ErroFonte {
  fonte: string;
  mensagem: string;
}

export interface ResultadoBusca {
  licitacoes: Licitacao[];
  diarios: Licitacao[];
  erros: ErroFonte[];
  portaisEncontrados: string[];
  consultas: number;
  descartadas: number;
  duracaoMs: number;
}

export interface Perfil {
  id: number;
  nome: string;
  descricao: string;
  cor: string;
  filtros: Filtros;
  ativo: boolean;
  ultimaExecucao: string | null;
  createdAt: string;
}

export type EtapaCrm = "triagem" | "analise" | "cotacao" | "proposta" | "ganha" | "perdida" | "descartada";

export interface CrmCard {
  licitacaoId: string;
  etapa: EtapaCrm;
  prioridade: "baixa" | "media" | "alta";
  responsavel: string;
  notas: string;
  valorProposta: number | null;
  createdAt: string;
  updatedAt: string;
  licitacao?: Licitacao;
}

export interface DocumentoEmpresa {
  id: number;
  categoria: string;
  nome: string;
  descricao: string;
  emissor: string;
  numero: string;
  dataEmissao: string | null;
  validade: string | null;
  arquivoNome: string | null;
  arquivoPath: string | null;
  createdAt: string;
}

export interface Empresa {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual: string;
  inscricaoMunicipal: string;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  telefone: string;
  email: string;
  site: string;
  representanteNome: string;
  representanteCpf: string;
  representanteCargo: string;
  responsavelTecnicoNome: string;
  responsavelTecnicoRegistro: string;
  banco: string;
  agencia: string;
  conta: string;
  pix: string;
  areaAtuacao: string;
  porte: string;
}

/* ---------- Análise de edital (saída da IA) ---------- */

export interface AnaliseEdital {
  resumo_executivo: string;
  objeto: string;
  complexidade: { nivel: "baixa" | "media" | "alta"; justificativa: string };
  recomendacao: { decisao: "participar" | "avaliar" | "nao_participar"; justificativa: string };
  dados_gerais: {
    orgao: string;
    modalidade: string;
    numero_edital: string;
    criterio_julgamento: string;
    regime_execucao: string;
    valor_estimado: string;
    prazo_execucao: string;
    local_execucao: string;
    data_sessao: string;
    data_limite_propostas: string;
    visita_tecnica: string;
    garantia_proposta: string;
    garantia_contratual: string;
    participacao_consorcio: string;
    exclusividade_me_epp: string;
    subcontratacao: string;
    registro_precos: string;
  };
  especificacoes_tecnicas: { item: string; descricao: string; quantidade: string; unidade: string }[];
  regras_julgamento: string[];
  documentos_exigidos: {
    categoria: string;
    documento: string;
    detalhes: string;
    obrigatorio: boolean;
  }[];
  prazos_importantes: { evento: string; data: string }[];
  riscos_pontos_atencao: string[];
  penalidades: string[];
  perguntas_esclarecimento: string[];
}

export interface ArquivoAnalisado {
  nome: string;
  origem: "pncp" | "upload";
  modo: "texto" | "pdf";
  paginas?: number;
  caracteres?: number;
  observacao?: string;
}

export interface AnaliseRegistro {
  id: number;
  licitacaoId: string;
  arquivos: ArquivoAnalisado[];
  resultado: AnaliseEdital;
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  avisos: string[];
  createdAt: string;
}

export type StatusQualificacao = "ok" | "atencao" | "vencido" | "pendente" | "declaracao" | "nao_aplicavel";

export interface ItemQualificacao {
  indice: number;
  categoria: string;
  documento: string;
  obrigatorio: boolean;
  status: StatusQualificacao;
  documentosIds: number[];
  documentosNomes: string[];
  observacao: string;
}

export interface QualificacaoRegistro {
  id: number;
  licitacaoId: string;
  analiseId: number;
  itens: ItemQualificacao[];
  metodo: "ia" | "categoria";
  createdAt: string;
}

export interface ItemProposta {
  descricao: string;
  unidade: string;
  quantidade: number;
  valorUnitario: number;
}

export interface Cotacao {
  id: number;
  licitacaoId: string;
  tipo: "cotacao" | "proposta";
  titulo: string;
  dados: {
    itens: ItemProposta[];
    fornecedorNome?: string;
    fornecedorEmail?: string;
    prazoResposta?: string;
    validadeDias?: number;
    prazoExecucao?: string;
    condicoesPagamento?: string;
    bdi?: number;
    observacoes?: string;
    local?: string;
  };
  createdAt: string;
  updatedAt: string;
}
