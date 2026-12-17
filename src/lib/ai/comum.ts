/**
 * Partes comuns a todos os provedores de IA (Gemini e Claude): instruções, formato
 * da resposta (JSON Schema), preparação dos documentos e regras da qualificação.
 */
import { CATEGORIAS_DOCUMENTO, CATEGORIAS_EMITIDAS_NA_HORA, CATEGORIA_NOME } from "../constants";
import { dataBR, hojeISO } from "../text";
import type { AnaliseEdital, DocumentoEmpresa, Empresa, ItemQualificacao, Licitacao, StatusQualificacao } from "../types";
import type { ParteDocumento } from "./extract";

export class ErroIA extends Error {}

export type IdProvedor = "gemini" | "claude";

export interface ResultadoAnalise {
  resultado: AnaliseEdital;
  avisos: string[];
  tokensEntrada: number;
  tokensSaida: number;
  modelo: string;
}

/** O que cada provedor de IA precisa oferecer. */
export interface ProvedorIA {
  id: IdProvedor;
  nome: string;
  modelo: string;
  /** Há chave/credencial configurada neste computador. */
  configurado(): boolean;
  /** Onde configurar, para mostrar na tela quando faltar credencial. */
  comoConfigurar: string;
  analisar(licitacao: Licitacao, partes: ParteDocumento[], empresa: Empresa): Promise<ResultadoAnalise>;
  qualificar(exigencias: Exigencia[], docs: DocumentoEmpresa[], licitacao: Licitacao): Promise<RespostaQualificacao>;
}

/** Teto de texto enviado por análise (~250 mil tokens). Acima disso o conteúdo é reduzido com aviso. */
const LIMITE_CARACTERES = 1_000_000;

/* --------------------------- Schemas (JSON) --------------------------- */

const S = { type: "string" } as const;
const B = { type: "boolean" } as const;
const obj = (props: Record<string, unknown>) => ({ type: "object", properties: props, required: Object.keys(props), additionalProperties: false });
const arr = (items: unknown) => ({ type: "array", items });

export const SCHEMA_ANALISE = obj({
  resumo_executivo: S,
  objeto: S,
  complexidade: obj({ nivel: { type: "string", enum: ["baixa", "media", "alta"] }, justificativa: S }),
  recomendacao: obj({ decisao: { type: "string", enum: ["participar", "avaliar", "nao_participar"] }, justificativa: S }),
  dados_gerais: obj({
    orgao: S,
    modalidade: S,
    numero_edital: S,
    criterio_julgamento: S,
    regime_execucao: S,
    valor_estimado: S,
    prazo_execucao: S,
    local_execucao: S,
    data_sessao: S,
    data_limite_propostas: S,
    visita_tecnica: S,
    garantia_proposta: S,
    garantia_contratual: S,
    participacao_consorcio: S,
    exclusividade_me_epp: S,
    subcontratacao: S,
    registro_precos: S,
  }),
  especificacoes_tecnicas: arr(obj({ item: S, descricao: S, quantidade: S, unidade: S })),
  regras_julgamento: arr(S),
  documentos_exigidos: arr(
    obj({
      categoria: { type: "string", enum: CATEGORIAS_DOCUMENTO.map((c) => c.id) },
      documento: S,
      detalhes: S,
      obrigatorio: B,
    }),
  ),
  prazos_importantes: arr(obj({ evento: S, data: S })),
  riscos_pontos_atencao: arr(S),
  penalidades: arr(S),
  perguntas_esclarecimento: arr(S),
});

export const SCHEMA_QUALIFICACAO = obj({
  itens: arr(
    obj({
      indice: { type: "integer" },
      documentos_ids: arr({ type: "integer" }),
      status: { type: "string", enum: ["ok", "atencao", "pendente", "declaracao", "nao_aplicavel"] },
      observacao: S,
    }),
  ),
});

/* ----------------------------- Instruções ----------------------------- */

export const SISTEMA_ANALISE = `Você é um analista sênior de licitações públicas brasileiras (Lei 14.133/2021, e Lei 8.666/1993 / Lei 13.303/2016 quando o edital citar), trabalhando para uma empresa de engenharia que decide se vai disputar o certame.

Leia os documentos do edital fornecidos e preencha o relatório estruturado. Regras:
- Use somente o que está nos documentos e nos metadados fornecidos. Quando algo não constar, escreva "Não informado no edital". Nunca invente valores, datas ou exigências.
- Datas no formato DD/MM/AAAA HH:MM. Valores em reais no formato R$ 1.234,56.
- resumo_executivo: 4 a 8 frases para um gestor: o que é contratado, onde, prazo, valor, como se disputa e os pontos que mais pesam na decisão.
- documentos_exigidos: uma linha por documento de habilitação ou entrega obrigatória (jurídica, fiscal, trabalhista, econômico-financeira, técnica, declarações, garantia, visita, proposta). Em "detalhes" ponha o que torna a exigência verificável: validade, índices contábeis mínimos, capital/patrimônio mínimo, parcelas de maior relevância com quantitativos (ex.: "atestado de reforma com no mínimo 500 m²"), conselho (CREA/CAU), vínculo do responsável técnico, item e página do edital quando houver.
- especificacoes_tecnicas: os itens/serviços principais com quantidade e unidade. Se houver planilha orçamentária longa, agrupe por etapa/disciplina (até ~40 linhas).
- regras_julgamento: critério de julgamento, modo de disputa, intervalo de lances, critérios de desempate, margem de preferência, exequibilidade, como é a aceitação da proposta.
- complexidade: baixa, media ou alta, considerando escopo técnico, volume de documentos, prazos, garantias e riscos.
- recomendacao: participar, avaliar ou nao_participar, cruzando o edital com o perfil da empresa informado; justifique de forma objetiva (aderência ao escopo, exigências técnicas que a empresa talvez não tenha, local, prazos).
- riscos_pontos_atencao: cláusulas restritivas ou incomuns, prazos curtos, multas altas, exigências que podem ser impugnadas, divergências entre documentos.
- perguntas_esclarecimento: pedidos de esclarecimento ou pontos de impugnação que valem ser enviados ao órgão.
- Escreva em português do Brasil, de forma direta.`;

export const SISTEMA_QUALIFICACAO = `Você confere a habilitação de uma empresa em uma licitação: compara cada exigência do edital com os documentos que a empresa já tem cadastrados.

Para cada exigência (pelo "indice"), responda:
- documentos_ids: ids dos documentos da empresa que atendem a exigência (lista vazia se nenhum).
- status:
  - "ok": algum documento cadastrado atende a exigência.
  - "atencao": há documento relacionado, mas talvez não atenda por completo (ex.: atestado sem o quantitativo mínimo, certidão de outro órgão, documento genérico).
  - "pendente": a empresa não tem documento que atenda.
  - "declaracao": é uma declaração, proposta ou formulário emitido pela própria empresa no momento da licitação.
  - "nao_aplicavel": a exigência não se aplica à empresa (ex.: exigência só para consórcios ou só para empresas estrangeiras).
- observacao: uma frase curta e prática (o que falta ou o que conferir).
Não avalie datas de validade: isso é verificado depois pelo sistema. Responda todas as exigências recebidas.`;

/* ------------------------- Montagem da entrada ------------------------- */

/** Documento pronto para enviar à IA: texto extraído ou PDF (para leitura visual). */
export type DocumentoIA = { tipo: "texto"; nome: string; texto: string } | { tipo: "pdf"; nome: string; base64: string };

/** Limita o total de texto e devolve os documentos na ordem recebida. */
export function prepararDocumentos(partes: ParteDocumento[], avisos: string[]): DocumentoIA[] {
  const textos = partes.filter((p) => p.modo === "texto" && p.texto);
  const total = textos.reduce((s, p) => s + (p.texto?.length ?? 0), 0);
  const fator = total > LIMITE_CARACTERES ? LIMITE_CARACTERES / total : 1;
  if (fator < 1) {
    avisos.push(
      `Os documentos somam ${Math.round(total / 1000)} mil caracteres; cada um foi reduzido a ${Math.round(fator * 100)}% do início para caber no limite da análise. Se faltar algo, analise menos arquivos por vez.`,
    );
  }
  const docs: DocumentoIA[] = [];
  for (const p of partes) {
    if (p.modo === "pdf" && p.base64) {
      docs.push({ tipo: "pdf", nome: p.nome, base64: p.base64 });
    } else if (p.texto) {
      const corpo = fator < 1 ? p.texto.slice(0, Math.floor(p.texto.length * fator)) + "\n[… conteúdo reduzido …]" : p.texto;
      docs.push({ tipo: "texto", nome: p.nome, texto: `<documento nome="${p.nome.replace(/"/g, "'")}">\n${corpo}\n</documento>` });
    }
  }
  return docs;
}

function metadadosLicitacao(l: Licitacao): string {
  return [
    `Órgão: ${l.orgao ?? "—"} (${l.municipio ?? "—"}/${l.uf ?? "—"})`,
    `Modalidade: ${l.modalidade ?? "—"} | Nº: ${l.numero ?? "—"} | Controle PNCP: ${l.numeroControle ?? "—"}`,
    `Objeto (cadastro PNCP): ${l.objeto}`,
    `Valor estimado (PNCP): ${l.valorEstimado ? `R$ ${l.valorEstimado.toLocaleString("pt-BR")}` : l.orcamentoSigiloso ? "sigiloso" : "não informado"}`,
    `Registro de preços: ${l.srp ? "sim" : "não"}`,
    `Propostas: de ${dataBR(l.dataAberturaPropostas, true)} até ${dataBR(l.dataEncerramentoPropostas, true)}`,
    `Portal de disputa: ${l.portal ?? "—"} ${l.linkOrigem ?? ""}`,
  ].join("\n");
}

function perfilEmpresa(e: Empresa): string {
  return [
    `Empresa: ${e.razaoSocial || "(não cadastrada)"} — porte ${e.porte || "não informado"} — sede ${e.cidade || "?"}/${e.uf || "?"}`,
    `Área de atuação: ${e.areaAtuacao || "não informada"}`,
    e.responsavelTecnicoNome ? `Responsável técnico: ${e.responsavelTecnicoNome} (${e.responsavelTecnicoRegistro})` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Pedido que vai depois dos documentos. */
export function instrucaoAnalise(licitacao: Licitacao, empresa: Empresa): string {
  return `Metadados da licitação (cadastro do PNCP / portal):
${metadadosLicitacao(licitacao)}

Perfil da empresa interessada:
${perfilEmpresa(empresa)}

Analise os documentos acima e preencha o relatório.`;
}

/* ----------------------------- Qualificação ----------------------------- */

export interface Exigencia {
  categoria: string;
  documento: string;
  detalhes: string;
  obrigatorio: boolean;
}

/** Resposta da IA na qualificação (formato de SCHEMA_QUALIFICACAO). */
export interface RespostaQualificacao {
  itens: { indice: number; documentos_ids: number[]; status: StatusQualificacao; observacao: string }[];
}

/** Dados enviados à IA na qualificação. */
export function entradaQualificacao(exigencias: Exigencia[], docs: DocumentoEmpresa[], licitacao: Licitacao): string {
  return JSON.stringify(
    {
      data_sessao: licitacao.dataEncerramentoPropostas ?? "não informada",
      exigencias: exigencias.map((e, i) => ({ indice: i, ...e, categoria_nome: CATEGORIA_NOME[e.categoria] ?? e.categoria })),
      documentos_da_empresa: docs.map((d) => ({
        id: d.id,
        categoria: CATEGORIA_NOME[d.categoria] ?? d.categoria,
        nome: d.nome,
        descricao: d.descricao,
        emissor: d.emissor,
        numero: d.numero,
      })),
    },
    null,
    1,
  );
}

/** Aplica as regras de validade (feitas aqui, não pela IA) e monta o item final. */
function finalizarItem(
  indice: number,
  ex: Exigencia,
  status: StatusQualificacao,
  ids: number[],
  observacao: string,
  docs: DocumentoEmpresa[],
  dataSessao: Date | null,
): ItemQualificacao {
  const usados = ids.map((id) => docs.find((d) => d.id === id)).filter(Boolean) as DocumentoEmpresa[];
  let st = status;
  let obs = observacao;
  if ((st === "ok" || st === "atencao") && !usados.length) st = "pendente";
  if ((st === "ok" || st === "atencao") && usados.length) {
    const hoje = hojeISO();
    const comValidade = usados.filter((d) => d.validade);
    const validos = usados.filter((d) => !d.validade || d.validade >= hoje);
    if (!validos.length && comValidade.length) {
      st = "vencido";
      obs = `Vencido em ${dataBR(comValidade.map((d) => d.validade!).sort().pop()!)} — emita uma nova via. ${obs}`.trim();
    } else if (dataSessao) {
      const sessao = dataSessao.toISOString().slice(0, 10);
      const venceAntes = validos.filter((d) => d.validade && d.validade < sessao);
      if (venceAntes.length === validos.length && venceAntes.length) {
        st = "atencao";
        obs = `Vence em ${dataBR(venceAntes[0].validade)}, antes da sessão (${dataBR(sessao)}). ${obs}`.trim();
      }
    }
  }
  return {
    indice,
    categoria: ex.categoria,
    documento: ex.documento,
    obrigatorio: ex.obrigatorio,
    status: st,
    documentosIds: usados.map((d) => d.id),
    documentosNomes: usados.map((d) => d.nome),
    observacao: obs,
  };
}

/** Sem IA: cruza por categoria e escolhe o documento de maior validade. */
export function qualificarPorCategoria(exigencias: Exigencia[], docs: DocumentoEmpresa[], dataSessao: Date | null): ItemQualificacao[] {
  return exigencias.map((ex, i) => {
    if (["declaracoes", "proposta"].includes(ex.categoria)) {
      return finalizarItem(i, ex, "declaracao", [], "Emitir no momento da licitação (modelo do edital).", docs, dataSessao);
    }
    const daCategoria = docs
      .filter((d) => d.categoria === ex.categoria)
      .sort((a, b) => (b.validade ?? "9999").localeCompare(a.validade ?? "9999"));
    if (!daCategoria.length) {
      const obs = CATEGORIAS_EMITIDAS_NA_HORA.includes(ex.categoria)
        ? "Providenciar para esta licitação."
        : `Nenhum documento de "${CATEGORIA_NOME[ex.categoria] ?? ex.categoria}" cadastrado.`;
      return finalizarItem(i, ex, "pendente", [], obs, docs, dataSessao);
    }
    const tecnico = ["atestado_capacidade", "responsavel_tecnico", "qualificacao_economica"].includes(ex.categoria);
    return finalizarItem(
      i,
      ex,
      tecnico ? "atencao" : "ok",
      [daCategoria[0].id],
      tecnico ? "Confira se atende aos quantitativos/índices exigidos." : "",
      docs,
      dataSessao,
    );
  });
}

/** Junta a resposta da IA com as exigências; o que a IA não respondeu cai na regra por categoria. */
export function aplicarQualificacao(
  r: RespostaQualificacao,
  exigencias: Exigencia[],
  docs: DocumentoEmpresa[],
  dataSessao: Date | null,
): ItemQualificacao[] {
  const porIndice = new Map(r.itens.map((it) => [it.indice, it]));
  return exigencias.map((ex, i) => {
    const it = porIndice.get(i);
    if (!it) return { ...qualificarPorCategoria([ex], docs, dataSessao)[0], indice: i };
    return finalizarItem(i, ex, it.status, it.documentos_ids, it.observacao, docs, dataSessao);
  });
}

/** Lê o JSON devolvido pela IA. */
export function lerJson<T>(texto: string, oQue: string): T {
  try {
    return JSON.parse(texto) as T;
  } catch {
    throw new ErroIA(`A IA devolveu ${oQue} em formato inválido. Tente novamente.`);
  }
}
