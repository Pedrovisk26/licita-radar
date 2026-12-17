import crypto from "node:crypto";
import { getDb, inserirVarios, v } from "./db";
import { normalizarFiltros } from "./constants";
import type {
  AnaliseEdital,
  AnaliseRegistro,
  ArquivoAnalisado,
  Cotacao,
  CrmCard,
  DocumentoEmpresa,
  Empresa,
  EtapaCrm,
  Filtros,
  ItemQualificacao,
  Licitacao,
  Perfil,
  QualificacaoRegistro,
} from "./types";

type Row = Record<string, unknown>;
const agora = () => new Date().toISOString();
const json = <T>(s: unknown, padrao: T): T => {
  if (typeof s !== "string" || !s) return padrao;
  try {
    return JSON.parse(s) as T;
  } catch {
    return padrao;
  }
};

/* ============================== Licitações ============================== */

function rowToLicitacao(r: Row): Licitacao {
  return {
    id: String(r.id),
    fonte: r.fonte as Licitacao["fonte"],
    titulo: String(r.titulo ?? ""),
    objeto: String(r.objeto ?? ""),
    orgao: (r.orgao as string) ?? null,
    orgaoCnpj: (r.orgao_cnpj as string) ?? null,
    unidade: (r.unidade as string) ?? null,
    uf: (r.uf as string) ?? null,
    municipio: (r.municipio as string) ?? null,
    codigoIbge: (r.codigo_ibge as string) ?? null,
    modalidadeId: (r.modalidade_id as number) ?? null,
    modalidade: (r.modalidade as string) ?? null,
    situacao: (r.situacao as string) ?? null,
    srp: Boolean(r.srp),
    valorEstimado: (r.valor_estimado as number) ?? null,
    orcamentoSigiloso: Boolean(r.orcamento_sigiloso),
    dataPublicacao: (r.data_publicacao as string) ?? null,
    dataAberturaPropostas: (r.data_abertura as string) ?? null,
    dataEncerramentoPropostas: (r.data_encerramento as string) ?? null,
    portal: (r.portal as string) ?? null,
    linkOrigem: (r.link_origem as string) ?? null,
    linkPncp: (r.link_pncp as string) ?? null,
    numero: (r.numero as string) ?? null,
    numeroControle: (r.numero_controle as string) ?? null,
    processo: (r.processo as string) ?? null,
    ano: (r.ano as number) ?? null,
    sequencial: (r.sequencial as number) ?? null,
    trechos: json<string[]>(r.trechos, []),
    arquivoUrl: (r.arquivo_url as string) ?? null,
    firstSeenAt: (r.first_seen_at as string) ?? undefined,
  };
}

const UPSERT_LIC = `
INSERT INTO licitacoes (id, fonte, titulo, objeto, orgao, orgao_cnpj, unidade, uf, municipio, codigo_ibge,
  modalidade_id, modalidade, situacao, srp, valor_estimado, orcamento_sigiloso, data_publicacao, data_abertura,
  data_encerramento, portal, link_origem, link_pncp, numero, numero_controle, processo, ano, sequencial, trechos,
  arquivo_url, first_seen_at, last_seen_at)
VALUES __VALORES__
ON CONFLICT(id) DO UPDATE SET
  titulo=excluded.titulo, objeto=excluded.objeto, orgao=excluded.orgao, orgao_cnpj=excluded.orgao_cnpj,
  unidade=excluded.unidade, uf=excluded.uf, municipio=excluded.municipio, codigo_ibge=excluded.codigo_ibge,
  modalidade_id=excluded.modalidade_id, modalidade=excluded.modalidade, situacao=excluded.situacao, srp=excluded.srp,
  valor_estimado=COALESCE(excluded.valor_estimado, licitacoes.valor_estimado),
  orcamento_sigiloso=excluded.orcamento_sigiloso, data_publicacao=excluded.data_publicacao,
  data_abertura=COALESCE(excluded.data_abertura, licitacoes.data_abertura),
  data_encerramento=COALESCE(excluded.data_encerramento, licitacoes.data_encerramento),
  portal=COALESCE(excluded.portal, licitacoes.portal), link_origem=COALESCE(excluded.link_origem, licitacoes.link_origem),
  link_pncp=excluded.link_pncp, numero=excluded.numero, numero_controle=excluded.numero_controle,
  processo=COALESCE(excluded.processo, licitacoes.processo), ano=excluded.ano, sequencial=excluded.sequencial,
  trechos=excluded.trechos, arquivo_url=excluded.arquivo_url, last_seen_at=excluded.last_seen_at
`;

/** Grava/atualiza licitações (em lotes) e devolve o first_seen_at de cada uma. */
export async function salvarLicitacoes(lista: Licitacao[]): Promise<Map<string, string>> {
  const db = await getDb();
  const ts = agora();
  const mapa = new Map<string, string>();
  // Um mesmo id duas vezes no mesmo INSERT … ON CONFLICT é erro no Postgres: fica a última versão.
  const unicas = Array.from(new Map(lista.map((l) => [l.id, l])).values());
  for (let i = 0; i < unicas.length; i += 200) {
    const parte = unicas.slice(i, i + 200);
    const valores = parte.map(() => `(${Array(31).fill("?").join(",")})`).join(",");
    const params = parte.flatMap((l) => [
      v(l.id), v(l.fonte), v(l.titulo), v(l.objeto), v(l.orgao), v(l.orgaoCnpj), v(l.unidade), v(l.uf),
      v(l.municipio), v(l.codigoIbge), v(l.modalidadeId), v(l.modalidade), v(l.situacao), v(l.srp),
      v(l.valorEstimado), v(l.orcamentoSigiloso), v(l.dataPublicacao), v(l.dataAberturaPropostas),
      v(l.dataEncerramentoPropostas), v(l.portal), v(l.linkOrigem), v(l.linkPncp), v(l.numero),
      v(l.numeroControle), v(l.processo), v(l.ano), v(l.sequencial), JSON.stringify(l.trechos || []),
      v(l.arquivoUrl), ts, ts,
    ]);
    const rows = await db.prepare(UPSERT_LIC.replace("VALUES __VALORES__", `VALUES ${valores}`) + " RETURNING id, first_seen_at").all<Row>(...params);
    for (const r of rows) mapa.set(String(r.id), String(r.first_seen_at ?? ts));
  }
  for (const l of lista) if (!mapa.has(l.id)) mapa.set(l.id, ts);
  return mapa;
}

export async function getLicitacao(id: string): Promise<Licitacao | null> {
  const r = await (await getDb()).prepare("SELECT * FROM licitacoes WHERE id = ?").get<Row>(id);
  return r ? rowToLicitacao(r) : null;
}

/* ================================ Perfis ================================ */

function rowToPerfil(r: Row): Perfil {
  return {
    id: Number(r.id),
    nome: String(r.nome),
    descricao: String(r.descricao ?? ""),
    cor: String(r.cor ?? "blue"),
    filtros: normalizarFiltros(json<Partial<Filtros>>(r.filtros, {})),
    ativo: Boolean(r.ativo),
    ultimaExecucao: (r.ultima_execucao as string) ?? null,
    createdAt: String(r.created_at),
  };
}

export async function listarPerfis(): Promise<Perfil[]> {
  return (await (await getDb()).prepare("SELECT * FROM perfis ORDER BY id").all<Row>()).map(rowToPerfil);
}

export async function getPerfil(id: number): Promise<Perfil | null> {
  const r = await (await getDb()).prepare("SELECT * FROM perfis WHERE id = ?").get<Row>(id);
  return r ? rowToPerfil(r) : null;
}

export async function salvarPerfil(p: { id?: number; nome: string; descricao?: string; cor?: string; filtros: Partial<Filtros>; ativo?: boolean }): Promise<Perfil> {
  const db = await getDb();
  const filtros = JSON.stringify(normalizarFiltros(p.filtros));
  if (p.id) {
    await db.prepare("UPDATE perfis SET nome=?, descricao=?, cor=?, filtros=?, ativo=? WHERE id=?").run(p.nome, p.descricao ?? "", p.cor ?? "blue", filtros, v(p.ativo ?? true), p.id);
    return (await getPerfil(p.id))!;
  }
  const r = await db
    .prepare("INSERT INTO perfis (nome, descricao, cor, filtros, ativo, created_at) VALUES (?,?,?,?,?,?) RETURNING id")
    .get<Row>(p.nome, p.descricao ?? "", p.cor ?? "blue", filtros, v(p.ativo ?? true), agora());
  return (await getPerfil(Number(r?.id)))!;
}

export async function excluirPerfil(id: number) {
  await (await getDb()).prepare("DELETE FROM perfis WHERE id = ?").run(id);
}

export async function marcarExecucaoPerfil(id: number) {
  await (await getDb()).prepare("UPDATE perfis SET ultima_execucao = ? WHERE id = ?").run(agora(), id);
}

/** Registra os resultados de um perfil; devolve quantas são novas para o perfil. */
export async function registrarMatches(perfilId: number, itens: { id: string; termos: string[] }[]): Promise<number> {
  const db = await getDb();
  const ts = agora();
  // Primeira execução do perfil: nada é "novo" (evita marcar centenas de itens antigos).
  const jaRodou = (await db.prepare("SELECT COUNT(*) AS n FROM perfil_matches WHERE perfil_id = ?").get<{ n: number }>(perfilId))?.n ?? 0;
  const unicos = Array.from(new Map(itens.map((it) => [it.id, it])).values());
  const existentes = new Set<string>();
  for (let i = 0; i < unicos.length; i += 500) {
    const ids = unicos.slice(i, i + 500).map((it) => it.id);
    const rows = await db.prepare(`SELECT licitacao_id FROM perfil_matches WHERE perfil_id = ? AND licitacao_id IN (${ids.map(() => "?").join(",")})`).all<Row>(perfilId, ...ids);
    for (const r of rows) existentes.add(String(r.licitacao_id));
  }
  await inserirVarios(
    db,
    "perfil_matches",
    ["perfil_id", "licitacao_id", "termos", "first_seen_at", "last_seen_at", "vista"],
    unicos.map((it) => [perfilId, it.id, JSON.stringify(it.termos), ts, ts, existentes.has(it.id) || jaRodou === 0 ? 1 : 0]),
    "ON CONFLICT (perfil_id, licitacao_id) DO UPDATE SET last_seen_at = excluded.last_seen_at, termos = excluded.termos",
  );
  return jaRodou === 0 ? 0 : unicos.filter((it) => !existentes.has(it.id)).length;
}

export interface MatchPerfil extends Licitacao {
  perfilId: number;
  vista: boolean;
  matchFirstSeen: string;
}

export async function listarMatches(opts: { perfilId?: number; somenteNovas?: boolean; somenteAbertas?: boolean; limite?: number; fonte?: string }): Promise<MatchPerfil[]> {
  const cond: string[] = [];
  const params: (string | number)[] = [];
  if (opts.perfilId) {
    cond.push("m.perfil_id = ?");
    params.push(opts.perfilId);
  }
  if (opts.somenteNovas) cond.push("m.vista = 0");
  if (opts.fonte) {
    cond.push("l.fonte = ?");
    params.push(opts.fonte);
  }
  if (opts.somenteAbertas) {
    cond.push("(l.fonte = 'diario' OR l.data_encerramento IS NULL OR l.data_encerramento = '' OR l.data_encerramento >= ?)");
    params.push(new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 16));
  }
  const where = cond.length ? `WHERE ${cond.join(" AND ")}` : "";
  const sql = `SELECT l.*, m.perfil_id, m.vista, m.first_seen_at AS match_first_seen, m.termos AS match_termos
    FROM perfil_matches m JOIN licitacoes l ON l.id = m.licitacao_id ${where}
    ORDER BY m.vista ASC, m.first_seen_at DESC, l.data_publicacao DESC LIMIT ${Math.min(opts.limite ?? 500, 2000)}`;
  return (await (await getDb()).prepare(sql).all<Row>(...params)).map((r) => ({
    ...rowToLicitacao(r),
    termosEncontrados: json<string[]>(r.match_termos, []),
    perfilId: Number(r.perfil_id),
    vista: Boolean(r.vista),
    nova: !r.vista,
    matchFirstSeen: String(r.match_first_seen),
  }));
}

export async function contagemPorPerfil(): Promise<Record<number, { total: number; novas: number; abertas: number }>> {
  const limite = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 16);
  const rows = await (await getDb())
    .prepare(
      `SELECT m.perfil_id AS pid, COUNT(*) AS total, SUM(CASE WHEN m.vista = 0 THEN 1 ELSE 0 END) AS novas,
        SUM(CASE WHEN l.fonte='pncp' AND (l.data_encerramento IS NULL OR l.data_encerramento = '' OR l.data_encerramento >= ?) THEN 1 ELSE 0 END) AS abertas
       FROM perfil_matches m JOIN licitacoes l ON l.id = m.licitacao_id GROUP BY m.perfil_id`,
    )
    .all<Row>(limite);
  return Object.fromEntries(rows.map((r) => [Number(r.pid), { total: Number(r.total), novas: Number(r.novas ?? 0), abertas: Number(r.abertas ?? 0) }]));
}

export async function marcarVistas(perfilId?: number, licitacaoId?: string) {
  const db = await getDb();
  if (licitacaoId) await db.prepare("UPDATE perfil_matches SET vista = 1 WHERE licitacao_id = ?").run(licitacaoId);
  else if (perfilId) await db.prepare("UPDATE perfil_matches SET vista = 1 WHERE perfil_id = ?").run(perfilId);
  else await db.prepare("UPDATE perfil_matches SET vista = 1").run();
}

/* ================================== CRM ================================== */

function rowToCrm(r: Row): CrmCard {
  return {
    licitacaoId: String(r.licitacao_id),
    etapa: r.etapa as EtapaCrm,
    prioridade: (r.prioridade as CrmCard["prioridade"]) ?? "media",
    responsavel: String(r.responsavel ?? ""),
    notas: String(r.notas ?? ""),
    valorProposta: (r.valor_proposta as number) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export async function listarCrm(): Promise<CrmCard[]> {
  const rows = await (await getDb())
    .prepare("SELECT c.*, l.* , c.created_at AS c_created, c.updated_at AS c_updated FROM crm c JOIN licitacoes l ON l.id = c.licitacao_id ORDER BY l.data_encerramento IS NULL, l.data_encerramento")
    .all<Row>();
  return rows.map((r) => ({
    ...rowToCrm({ ...r, created_at: r.c_created, updated_at: r.c_updated }),
    licitacao: rowToLicitacao(r),
  }));
}

export async function getCrm(licitacaoId: string): Promise<CrmCard | null> {
  const r = await (await getDb()).prepare("SELECT * FROM crm WHERE licitacao_id = ?").get<Row>(licitacaoId);
  return r ? rowToCrm(r) : null;
}

export async function salvarCrm(licitacaoId: string, dados: Partial<Omit<CrmCard, "licitacaoId" | "createdAt" | "updatedAt">>): Promise<CrmCard> {
  const db = await getDb();
  const atual = await getCrm(licitacaoId);
  const ts = agora();
  if (!atual) {
    await db
      .prepare("INSERT INTO crm (licitacao_id, etapa, prioridade, responsavel, notas, valor_proposta, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(licitacaoId, dados.etapa ?? "triagem", dados.prioridade ?? "media", dados.responsavel ?? "", dados.notas ?? "", v(dados.valorProposta), ts, ts);
    await registrarEvento(licitacaoId, "Adicionada ao CRM");
  } else {
    const novo = { ...atual, ...dados };
    await db
      .prepare("UPDATE crm SET etapa=?, prioridade=?, responsavel=?, notas=?, valor_proposta=?, updated_at=? WHERE licitacao_id=?")
      .run(novo.etapa, novo.prioridade, novo.responsavel, novo.notas, v(novo.valorProposta), ts, licitacaoId);
    if (dados.etapa && dados.etapa !== atual.etapa) await registrarEvento(licitacaoId, `Etapa alterada: ${atual.etapa} → ${dados.etapa}`);
  }
  return (await getCrm(licitacaoId))!;
}

export async function removerCrm(licitacaoId: string) {
  await (await getDb()).prepare("DELETE FROM crm WHERE licitacao_id = ?").run(licitacaoId);
}

export async function registrarEvento(licitacaoId: string, texto: string) {
  await (await getDb()).prepare("INSERT INTO crm_eventos (licitacao_id, texto, created_at) VALUES (?,?,?)").run(licitacaoId, texto, agora());
}

export async function listarEventos(licitacaoId: string): Promise<{ id: number; texto: string; createdAt: string }[]> {
  return (await (await getDb()).prepare("SELECT * FROM crm_eventos WHERE licitacao_id = ? ORDER BY id DESC LIMIT 100").all<Row>(licitacaoId)).map((r) => ({
    id: Number(r.id),
    texto: String(r.texto),
    createdAt: String(r.created_at),
  }));
}

/* =============================== Análises =============================== */

function rowToAnalise(r: Row): AnaliseRegistro {
  return {
    id: Number(r.id),
    licitacaoId: String(r.licitacao_id),
    arquivos: json<ArquivoAnalisado[]>(r.arquivos, []),
    resultado: json<AnaliseEdital>(r.resultado, {} as AnaliseEdital),
    modelo: String(r.modelo ?? ""),
    tokensEntrada: Number(r.tokens_entrada ?? 0),
    tokensSaida: Number(r.tokens_saida ?? 0),
    avisos: json<string[]>(r.avisos, []),
    createdAt: String(r.created_at),
  };
}

export async function salvarAnalise(a: Omit<AnaliseRegistro, "id" | "createdAt">): Promise<AnaliseRegistro> {
  const r = await (await getDb())
    .prepare("INSERT INTO analises (licitacao_id, arquivos, resultado, modelo, tokens_entrada, tokens_saida, avisos, created_at) VALUES (?,?,?,?,?,?,?,?) RETURNING id")
    .get<Row>(a.licitacaoId, JSON.stringify(a.arquivos), JSON.stringify(a.resultado), a.modelo, a.tokensEntrada, a.tokensSaida, JSON.stringify(a.avisos), agora());
  await registrarEvento(a.licitacaoId, `Edital analisado com IA (${a.arquivos.length} arquivo(s))`);
  return (await getAnalise(Number(r?.id)))!;
}

export async function getAnalise(id: number): Promise<AnaliseRegistro | null> {
  const r = await (await getDb()).prepare("SELECT * FROM analises WHERE id = ?").get<Row>(id);
  return r ? rowToAnalise(r) : null;
}

export async function ultimaAnalise(licitacaoId: string): Promise<AnaliseRegistro | null> {
  const r = await (await getDb()).prepare("SELECT * FROM analises WHERE licitacao_id = ? ORDER BY id DESC LIMIT 1").get<Row>(licitacaoId);
  return r ? rowToAnalise(r) : null;
}

export async function idsComAnalise(): Promise<Set<string>> {
  return new Set((await (await getDb()).prepare("SELECT DISTINCT licitacao_id FROM analises").all<Row>()).map((r) => String(r.licitacao_id)));
}

/* ============================= Qualificação ============================= */

export async function salvarQualificacao(q: Omit<QualificacaoRegistro, "id" | "createdAt">): Promise<QualificacaoRegistro> {
  const r = await (await getDb())
    .prepare("INSERT INTO qualificacoes (licitacao_id, analise_id, itens, metodo, created_at) VALUES (?,?,?,?,?) RETURNING id")
    .get<Row>(q.licitacaoId, q.analiseId, JSON.stringify(q.itens), q.metodo, agora());
  return (await ultimaQualificacao(q.licitacaoId, Number(r?.id)))!;
}

export async function ultimaQualificacao(licitacaoId: string, id?: number): Promise<QualificacaoRegistro | null> {
  const db = await getDb();
  const r = id
    ? await db.prepare("SELECT * FROM qualificacoes WHERE id = ?").get<Row>(id)
    : await db.prepare("SELECT * FROM qualificacoes WHERE licitacao_id = ? ORDER BY id DESC LIMIT 1").get<Row>(licitacaoId);
  if (!r) return null;
  return {
    id: Number(r.id),
    licitacaoId: String(r.licitacao_id),
    analiseId: Number(r.analise_id),
    itens: json<ItemQualificacao[]>(r.itens, []),
    metodo: r.metodo as "ia" | "categoria",
    createdAt: String(r.created_at),
  };
}

/* ============================== Documentos ============================== */

function rowToDoc(r: Row): DocumentoEmpresa {
  return {
    id: Number(r.id),
    categoria: String(r.categoria),
    nome: String(r.nome),
    descricao: String(r.descricao ?? ""),
    emissor: String(r.emissor ?? ""),
    numero: String(r.numero ?? ""),
    dataEmissao: (r.data_emissao as string) || null,
    validade: (r.validade as string) || null,
    arquivoNome: (r.arquivo_nome as string) || null,
    arquivoPath: (r.arquivo_path as string) || null,
    createdAt: String(r.created_at),
  };
}

export async function listarDocumentos(): Promise<DocumentoEmpresa[]> {
  return (await (await getDb()).prepare("SELECT * FROM documentos ORDER BY categoria, validade DESC").all<Row>()).map(rowToDoc);
}

export async function getDocumento(id: number): Promise<DocumentoEmpresa | null> {
  const r = await (await getDb()).prepare("SELECT * FROM documentos WHERE id = ?").get<Row>(id);
  return r ? rowToDoc(r) : null;
}

/** Grava o documento; com `arquivo`, guarda (ou troca) o arquivo anexado no banco. */
export async function salvarDocumento(d: Omit<DocumentoEmpresa, "id" | "createdAt"> & { id?: number }, arquivo?: Uint8Array): Promise<DocumentoEmpresa> {
  const db = await getDb();
  let id = d.id;
  if (id) {
    await db
      .prepare("UPDATE documentos SET categoria=?, nome=?, descricao=?, emissor=?, numero=?, data_emissao=?, validade=?, arquivo_nome=COALESCE(?, arquivo_nome), arquivo_path=COALESCE(?, arquivo_path) WHERE id=?")
      .run(d.categoria, d.nome, d.descricao, d.emissor, d.numero, v(d.dataEmissao), v(d.validade), v(d.arquivoNome), v(d.arquivoPath), id);
  } else {
    const r = await db
      .prepare("INSERT INTO documentos (categoria, nome, descricao, emissor, numero, data_emissao, validade, arquivo_nome, arquivo_path, created_at) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id")
      .get<Row>(d.categoria, d.nome, d.descricao, d.emissor, d.numero, v(d.dataEmissao), v(d.validade), v(d.arquivoNome), v(d.arquivoPath), agora());
    id = Number(r?.id);
  }
  if (arquivo) {
    await db
      .prepare("INSERT INTO documento_arquivos (documento_id, conteudo, tamanho) VALUES (?, ?, ?) ON CONFLICT (documento_id) DO UPDATE SET conteudo = excluded.conteudo, tamanho = excluded.tamanho")
      .run(id, arquivo, arquivo.byteLength);
  }
  return (await getDocumento(id))!;
}

/** Conteúdo do arquivo anexado ao documento (ou null). */
export async function arquivoDoDocumento(id: number): Promise<Buffer | null> {
  const r = await (await getDb()).prepare("SELECT conteudo FROM documento_arquivos WHERE documento_id = ?").get<{ conteudo: Buffer }>(id);
  return r?.conteudo ?? null;
}

export async function excluirDocumento(id: number) {
  await (await getDb()).prepare("DELETE FROM documentos WHERE id = ?").run(id);
}

/* ============================ Compartilhamento ============================ */

export async function criarCompartilhamento(licitacaoId: string): Promise<string> {
  const db = await getDb();
  const existente = await db.prepare("SELECT token FROM compartilhamentos WHERE licitacao_id = ?").get<Row>(licitacaoId);
  if (existente) return String(existente.token);
  const token = crypto.randomBytes(18).toString("base64url");
  await db.prepare("INSERT INTO compartilhamentos (token, licitacao_id, created_at) VALUES (?,?,?)").run(token, licitacaoId, agora());
  await registrarEvento(licitacaoId, "Link de compartilhamento gerado");
  return token;
}

export async function revogarCompartilhamento(licitacaoId: string) {
  await (await getDb()).prepare("DELETE FROM compartilhamentos WHERE licitacao_id = ?").run(licitacaoId);
}

export async function getCompartilhamento(token: string): Promise<string | null> {
  const r = await (await getDb()).prepare("SELECT licitacao_id FROM compartilhamentos WHERE token = ?").get<Row>(token);
  return r ? String(r.licitacao_id) : null;
}

export async function tokenDaLicitacao(licitacaoId: string): Promise<string | null> {
  const r = await (await getDb()).prepare("SELECT token FROM compartilhamentos WHERE licitacao_id = ?").get<Row>(licitacaoId);
  return r ? String(r.token) : null;
}

/* ================================ Cotações ================================ */

function rowToCotacao(r: Row): Cotacao {
  return {
    id: Number(r.id),
    licitacaoId: String(r.licitacao_id),
    tipo: r.tipo as Cotacao["tipo"],
    titulo: String(r.titulo ?? ""),
    dados: json<Cotacao["dados"]>(r.dados, { itens: [] }),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export async function listarCotacoes(licitacaoId: string): Promise<Cotacao[]> {
  return (await (await getDb()).prepare("SELECT * FROM cotacoes WHERE licitacao_id = ? ORDER BY id DESC").all<Row>(licitacaoId)).map(rowToCotacao);
}

export async function salvarCotacao(c: Omit<Cotacao, "id" | "createdAt" | "updatedAt"> & { id?: number }): Promise<Cotacao> {
  const db = await getDb();
  const ts = agora();
  if (c.id) {
    await db.prepare("UPDATE cotacoes SET tipo=?, titulo=?, dados=?, updated_at=? WHERE id=?").run(c.tipo, c.titulo, JSON.stringify(c.dados), ts, c.id);
    return rowToCotacao((await db.prepare("SELECT * FROM cotacoes WHERE id = ?").get<Row>(c.id))!);
  }
  const r = await db
    .prepare("INSERT INTO cotacoes (licitacao_id, tipo, titulo, dados, created_at, updated_at) VALUES (?,?,?,?,?,?) RETURNING *")
    .get<Row>(c.licitacaoId, c.tipo, c.titulo, JSON.stringify(c.dados), ts, ts);
  await registrarEvento(c.licitacaoId, c.tipo === "proposta" ? "Proposta de preços criada" : "Solicitação de cotação criada");
  return rowToCotacao(r!);
}

export async function excluirCotacao(id: number) {
  await (await getDb()).prepare("DELETE FROM cotacoes WHERE id = ?").run(id);
}

/* ============================ Configuração ============================ */

export async function getConfig<T>(chave: string, padrao: T): Promise<T> {
  const r = await (await getDb()).prepare("SELECT valor FROM config WHERE chave = ?").get<Row>(chave);
  return r ? json<T>(r.valor, padrao) : padrao;
}

export async function setConfig(chave: string, valor: unknown) {
  await (await getDb())
    .prepare("INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor")
    .run(chave, JSON.stringify(valor));
}

export const EMPRESA_VAZIA: Empresa = {
  razaoSocial: "",
  nomeFantasia: "",
  cnpj: "",
  inscricaoEstadual: "",
  inscricaoMunicipal: "",
  endereco: "",
  cidade: "",
  uf: "RJ",
  cep: "",
  telefone: "",
  email: "",
  site: "",
  representanteNome: "",
  representanteCpf: "",
  representanteCargo: "Sócio-administrador",
  responsavelTecnicoNome: "",
  responsavelTecnicoRegistro: "",
  banco: "",
  agencia: "",
  conta: "",
  pix: "",
  areaAtuacao:
    "Empresa de engenharia: obras de reforma, instalações elétricas e hidráulicas, CFTV e monitoramento, manutenção predial e elaboração de projetos de arquitetura e engenharia (todas as disciplinas).",
  porte: "ME/EPP",
};

export async function getEmpresa(): Promise<Empresa> {
  return { ...EMPRESA_VAZIA, ...(await getConfig<Partial<Empresa>>("empresa", {})) };
}
