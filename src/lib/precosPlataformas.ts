/**
 * Preços praticados nas plataformas privadas BLL Compras e BNC (Bolsa Nacional de Compras),
 * a partir do que elas publicam no PNCP (elas não têm API pública própria).
 *
 * O PNCP não busca por texto e por plataforma ao mesmo tempo, e a consulta por plataforma é
 * limitada a ~15 pedidos por minuto. Por isso o sistema mantém um índice, por UF, das compras dos
 * últimos 12 meses e dos seus itens. A pesquisa de preço procura no índice e só consulta o
 * resultado (preço homologado) dos itens que casam, guardando a resposta.
 *
 * O índice e a leitura das atas trabalham "em vezes" (veja tarefas.ts): cada vez vai até o prazo
 * e guarda o progresso; a próxima continua.
 */
import { getDb, inserirVarios, transacao, type Banco } from "./db";
import { emParalelo } from "./http";
import { casaNoInicio, radicaisDe, variantes } from "./precos";
import { getConfig, getEmpresa, setConfig } from "./repo";
import { lerAtaDoProcesso, type AtaDoProcesso } from "./sources/atas";
import type { PrecoPraticado, SituacaoPreco } from "./sources/compras";
import {
  comprasDaPlataforma,
  itensDaCompra,
  limparDescricao,
  linkCompraPncp,
  MODALIDADES_PRECO,
  PLATAFORMAS,
  resultadosDoItem,
  siglaPlataforma,
  urlResultados,
  type CompraPlataforma,
  type ResultadoItem,
} from "./sources/plataformas";
import { comVez, estadoTarefa, falhouHaPouco, marcarFalha, type Vez } from "./tarefas";
import { normalizar } from "./text";

const DIA = 86_400_000;
const CH_UFS = "plataformas_ufs";
const CH_MARCAS = "plataformas_sync";
const CH_PROGRESSO = "plataformas_progresso";
const CH_ATUALIZADO = "plataformas_atualizado_em";
/** A consulta do PNCP aceita no máximo 365 dias por pedido. */
const DIAS_INDICE = 364;
const DIAS_GUARDAR = 400;
/** Atualiza o índice quando a última sincronização tem mais de 20 horas. */
const VELHO_MS = 20 * 3_600_000;
/** Itens consultados por pesquisa (os mais recentes) e, deles, quantos podem ir ao PNCP (o resto vem do cache). */
const MAX_ITENS = 150;
const MAX_CONSULTAS = 80;
const NOME_MODALIDADE: Record<number, string> = { 6: "pregão", 8: "dispensa", 4: "concorrência" };
const SITUACAO_VALIDA = "(c.situacao IS NULL OR (c.situacao NOT ILIKE '%revogad%' AND c.situacao NOT ILIKE '%anulad%'))";

export interface StatusIndice {
  ufs: string[];
  rodando: boolean;
  /** O que está sendo feito agora, para mostrar na tela. */
  etapa: string | null;
  feitas: number;
  total: number;
  atualizadoEm: string | null;
  erro: string | null;
  compras: number;
  itens: number;
  /** Compras cujos itens ainda não foram lidos. */
  pendentes: number;
  /** Leitura das atas de sessão (demais participantes, desclassificados e inabilitados). */
  atas: StatusAtas;
}

export interface StatusAtas {
  rodando: boolean;
  feitas: number;
  total: number;
  /** Compras com ata (ou propostas) já lida. */
  lidas: number;
  /** Compras que ainda esperam a leitura. */
  pendentes: number;
  /** Preços de participantes guardados (todas as situações). */
  precos: number;
  erro: string | null;
}

const hoje = () => new Date().toISOString().slice(0, 10);
const diasAtras = (n: number, base = hoje()) => new Date(new Date(`${base}T12:00:00Z`).getTime() - n * DIA).toISOString().slice(0, 10);
const limpa = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim() || null;
const marcadores = (n: number) => Array(n).fill("?").join(",");

/* --------------------------------- UFs do índice --------------------------------- */

/** UFs indexadas. Começa pela UF da empresa. */
export async function ufsDoIndice(): Promise<string[]> {
  const salvas = await getConfig<string[] | null>(CH_UFS, null);
  return salvas?.length ? salvas : [(await getEmpresa()).uf || "RJ"];
}

/** Inclui a UF; a leitura das compras dela começa na próxima vez do índice. */
export async function incluirUfNoIndice(uf: string): Promise<StatusIndice> {
  const atuais = await ufsDoIndice();
  if (!atuais.includes(uf)) await setConfig(CH_UFS, [...atuais, uf]);
  return statusIndice();
}

export async function statusIndice(): Promise<StatusIndice> {
  const d = await getDb();
  const ufs = await ufsDoIndice();
  const marc = marcadores(ufs.length);
  const [c, i, at, e, a, atualizadoEm, pendentesAtas] = await Promise.all([
    d.prepare(`SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE itens_em IS NULL) AS p FROM plataforma_compras WHERE uf IN (${marc})`).get<{ n: number; p: number }>(...ufs),
    d.prepare(`SELECT COUNT(*) AS n FROM plataforma_itens i JOIN plataforma_compras c ON c.id = i.compra_id WHERE c.uf IN (${marc})`).get<{ n: number }>(...ufs),
    d
      .prepare(
        `SELECT COUNT(*) AS n, (SELECT COUNT(*) FROM plataforma_lances l JOIN plataforma_compras x ON x.id = l.compra_id WHERE x.uf IN (${marc})) AS p
         FROM plataforma_atas a JOIN plataforma_compras c ON c.id = a.compra_id WHERE c.uf IN (${marc}) AND a.estado = 'ok'`,
      )
      .get<{ n: number; p: number }>(...ufs, ...ufs),
    estadoTarefa("indice"),
    estadoTarefa("atas"),
    getConfig<string | null>(CH_ATUALIZADO, null),
    contarAtasPendentes(),
  ]);
  return {
    ufs,
    rodando: e.rodando,
    etapa: e.etapa,
    feitas: e.feitas,
    total: e.total,
    atualizadoEm,
    erro: e.rodando ? null : e.erro,
    compras: c?.n ?? 0,
    itens: i?.n ?? 0,
    pendentes: c?.p ?? 0,
    atas: {
      rodando: a.rodando,
      feitas: a.feitas,
      total: a.total,
      lidas: at?.n ?? 0,
      pendentes: pendentesAtas,
      precos: at?.p ?? 0,
      erro: a.rodando ? null : a.erro,
    },
  };
}

/* --------------------------------- Sincronização --------------------------------- */

async function gravarCompras(db: Banco, plataforma: number, lista: CompraPlataforma[]) {
  const linhas = new Map<string, unknown[]>();
  for (const c of lista) {
    const cnpj = c.orgaoEntidade?.cnpj;
    if (!cnpj || !c.anoCompra || !c.sequencialCompra) continue;
    const id = c.numeroControlePNCP || `${cnpj}-${c.anoCompra}-${c.sequencialCompra}`;
    linhas.set(id, [
      id,
      plataforma,
      cnpj,
      c.anoCompra,
      c.sequencialCompra,
      c.numeroControlePNCP ?? null,
      c.unidadeOrgao?.ufSigla ?? null,
      c.unidadeOrgao?.municipioNome ?? null,
      limpa(c.orgaoEntidade?.razaoSocial),
      limpa(c.unidadeOrgao?.nomeUnidade),
      c.orgaoEntidade?.esferaId ?? null,
      limpa(c.objetoCompra),
      ` ${normalizar(c.objetoCompra)} `,
      c.modalidadeNome ?? null,
      c.srp ? 1 : 0,
      c.situacaoCompraNome ?? null,
      (c.dataPublicacaoPncp ?? "").slice(0, 10) || null,
      limpa(c.linkSistemaOrigem),
    ]);
  }
  // UPSERT (e não apagar e inserir): os itens já lidos da compra ficam.
  await inserirVarios(
    db,
    "plataforma_compras",
    ["id", "plataforma", "cnpj", "ano", "seq", "numero_controle", "uf", "municipio", "orgao", "unidade", "esfera", "objeto", "busca", "modalidade", "srp", "situacao", "data_publicacao", "link_origem"],
    Array.from(linhas.values()),
    `ON CONFLICT (id) DO UPDATE SET objeto = excluded.objeto, busca = excluded.busca, situacao = excluded.situacao, srp = excluded.srp,
      municipio = excluded.municipio, orgao = excluded.orgao, unidade = excluded.unidade, modalidade = excluded.modalidade,
      link_origem = COALESCE(excluded.link_origem, plataforma_compras.link_origem)`,
  );
}

/** Lê e guarda os itens de uma compra (descrição e se já tem resultado). */
async function indexarItens(c: { id: string; cnpj: string; ano: number; seq: number }): Promise<number> {
  const itens = await itensDaCompra(c.cnpj, c.ano, c.seq);
  const unicos = new Map<number, (typeof itens)[number]>();
  for (const i of itens) if (i.numeroItem) unicos.set(i.numeroItem, i);
  await transacao(async (d) => {
    await d.prepare("DELETE FROM plataforma_itens WHERE compra_id = ?").run(c.id);
    await inserirVarios(
      d,
      "plataforma_itens",
      ["compra_id", "numero", "descricao", "unidade", "quantidade", "tem_resultado", "busca"],
      Array.from(unicos.values(), (i) => [c.id, i.numeroItem, limpa(i.descricao), limpa(i.unidadeMedida), i.quantidade ?? null, i.temResultado ? 1 : 0, ` ${normalizar(i.descricao)} `]),
    );
    await d.prepare("UPDATE plataforma_compras SET itens_em = ? WHERE id = ?").run(new Date().toISOString(), c.id);
  });
  return itens.length;
}

/** O índice precisa de uma vez? (velho, UF nova ou uma atualização que ficou pela metade) */
export async function precisaIndice(): Promise<boolean> {
  const em = await getConfig<string | null>(CH_ATUALIZADO, null);
  if (!em || Date.now() - new Date(em).getTime() > VELHO_MS) return true;
  const marcas = await getConfig<Record<string, string>>(CH_MARCAS, {});
  const ufs = await ufsDoIndice();
  return ufs.some((uf) => PLATAFORMAS.some((p) => MODALIDADES_PRECO.some((m) => !marcas[`${p.id}|${uf}|${m}`])));
}

type Progresso = { chave: string; inicio: string; fim: string; pagina: number };

/** Uma vez do índice. Devolve true se terminou a atualização inteira. */
async function executarIndice(vez: Vez, log?: (msg: string) => void): Promise<boolean> {
  const d = await getDb();
  const ufs = await ufsDoIndice();
  const fim = hoje();
  const limite = diasAtras(DIAS_INDICE, fim);

  // 1) Compras publicadas por cada plataforma, por UF e modalidade (consulta espaçada: limite do PNCP).
  //    Cada página lida fica anotada: a próxima vez continua dali.
  const marcas = await getConfig<Record<string, string>>(CH_MARCAS, {});
  const prog = await getConfig<Progresso | null>(CH_PROGRESSO, null);
  const combos = PLATAFORMAS.flatMap((p) => ufs.flatMap((uf) => MODALIDADES_PRECO.map((m) => ({ p, uf, m, chave: `${p.id}|${uf}|${m}` }))));
  const faltam = combos.filter((x) => marcas[x.chave] !== fim);
  let feitas = combos.length - faltam.length;
  await vez.progresso({ etapa: "preparando…", feitas, total: combos.length }, true);
  for (const x of faltam) {
    const desde = marcas[x.chave] ? diasAtras(5, marcas[x.chave]) : limite;
    let inicio = desde > limite ? desde : limite;
    let pagina = 1;
    if (prog && prog.chave === x.chave && prog.fim === fim) {
      inicio = prog.inicio;
      pagina = prog.pagina;
    }
    await vez.progresso({ etapa: `lendo as compras do ${x.p.sigla} em ${x.uf} (${NOME_MODALIDADE[x.m]})` }, true);
    let lidas = 0;
    for (; ; pagina++) {
      if (!vez.temTempo(20_000)) {
        log?.(`${x.p.sigla} ${x.uf} ${NOME_MODALIDADE[x.m]}: parou na página ${pagina} (continua na próxima vez)`);
        return false;
      }
      const r = await comprasDaPlataforma({ plataforma: x.p.id, uf: x.uf, modalidade: x.m, inicio, fim, pagina });
      await gravarCompras(d, x.p.id, r.data);
      lidas += r.data.length;
      await vez.progresso({ etapa: `lendo as compras do ${x.p.sigla} em ${x.uf} (${NOME_MODALIDADE[x.m]}): página ${pagina} de ${Math.max(1, r.totalPaginas)}` });
      if (!r.data.length || pagina >= r.totalPaginas) break;
      await setConfig(CH_PROGRESSO, { chave: x.chave, inicio, fim, pagina: pagina + 1 } satisfies Progresso);
    }
    marcas[x.chave] = fim;
    await setConfig(CH_MARCAS, marcas);
    await setConfig(CH_PROGRESSO, null);
    await vez.progresso({ feitas: ++feitas });
    log?.(`${x.p.sigla} ${x.uf} ${NOME_MODALIDADE[x.m]}: ${lidas} compras desde ${inicio.split("-").reverse().join("/")}`);
  }

  // 2) Itens das compras novas, e de novo os das recentes que ainda esperavam resultado.
  const marc = marcadores(ufs.length);
  const pendentes = await d
    .prepare(
      `SELECT id, cnpj, ano, seq FROM plataforma_compras c
       WHERE uf IN (${marc}) AND data_publicacao >= ? AND ${SITUACAO_VALIDA}
         AND (itens_em IS NULL OR (data_publicacao >= ? AND itens_em < ?
              AND EXISTS (SELECT 1 FROM plataforma_itens i WHERE i.compra_id = c.id AND i.tem_resultado = 0)))
       ORDER BY data_publicacao DESC`,
    )
    .all<{ id: string; cnpj: string; ano: number; seq: number }>(...ufs, limite, diasAtras(120, fim), diasAtras(7, fim));
  await vez.progresso({ etapa: "lendo os itens das compras", feitas: 0, total: pendentes.length }, true);
  let falhas = 0;
  let lidas = 0;
  let semTempo = false;
  await emParalelo(pendentes, 2, async (c) => {
    if (!vez.temTempo(15_000)) {
      semTempo = true;
      return;
    }
    try {
      await indexarItens(c);
    } catch {
      falhas++; // fica sem itens_em e é tentada de novo na próxima vez
    }
    await vez.progresso({ feitas: ++lidas });
  });
  log?.(`Itens de ${lidas - falhas} compras lidos${falhas ? ` (${falhas} falharam e ficam para a próxima)` : ""}${semTempo ? ` (${pendentes.length - lidas} ficam para a próxima vez)` : ""}`);
  if (semTempo) return false;

  // 3) Limpeza: compras fora da janela e respostas vencidas do cache.
  const corte = diasAtras(DIAS_GUARDAR, fim);
  await d.prepare("DELETE FROM plataforma_compras WHERE data_publicacao < ?").run(corte);
  await d.prepare("DELETE FROM cache_pncp WHERE ate < ?").run(Date.now());
  await setConfig(CH_ATUALIZADO, new Date().toISOString());
  return true;
}

/**
 * Trabalha no índice por até `ms` (se ninguém estiver nele). Devolve true se terminou,
 * false se ficou para a próxima vez, null se outra execução já estava trabalhando.
 */
export function trabalharNoIndice(ms: number, log?: (msg: string) => void): Promise<boolean | null> {
  return comVez("indice", ms, (vez) => executarIndice(vez, log));
}

/* ------------------------- Atas: demais participantes da disputa ------------------------- */

/** A sessão não acontece antes de ~7 dias da publicação: antes disso não há ata nem propostas. */
const ATAS_ESPERA_DIAS = 7;
/** Processo em andamento: relê a ata a cada 5 dias, até 150 dias da publicação. */
const ATAS_RELER_DIAS = 5;
const ATAS_RELER_ATE_DIAS = 150;
const ATAS_ERRO_HORAS = 24;
/** Tantas falhas seguidas = a plataforma está recusando: para e tenta mais tarde. */
const ATAS_FALHAS_SEGUIDAS = 8;
/** Erros de conexão (sem internet, DNS, tempo esgotado): não são culpa da compra. */
const FALHA_DE_REDE = /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|UND_ERR|fetch failed|socket|network|timeout|aborted|tempo esgotado/i;

/** Ainda não lida, lida com processo em andamento (e já faz uns dias) ou lida com erro (e já faz um dia). */
function filtroAtaPendente() {
  const agora = Date.now();
  return {
    sql: `(a.compra_id IS NULL OR (a.parcial = 1 AND a.lida_em < ? AND c.data_publicacao >= ?) OR (a.estado = 'erro' AND a.lida_em < ?))`,
    params: [new Date(agora - ATAS_RELER_DIAS * DIA).toISOString(), diasAtras(ATAS_RELER_ATE_DIAS), new Date(agora - ATAS_ERRO_HORAS * 3_600_000).toISOString()],
  };
}

async function consultaAtasPendentes(colunas: string) {
  const ufs = await ufsDoIndice();
  const f = filtroAtaPendente();
  return {
    sql: `SELECT ${colunas} FROM plataforma_compras c LEFT JOIN plataforma_atas a ON a.compra_id = c.id
          WHERE c.uf IN (${marcadores(ufs.length)}) AND c.data_publicacao >= ? AND c.data_publicacao <= ? AND c.link_origem IS NOT NULL AND ${SITUACAO_VALIDA} AND ${f.sql}`,
    params: [...ufs, diasAtras(DIAS_INDICE), diasAtras(ATAS_ESPERA_DIAS), ...f.params],
  };
}

async function contarAtasPendentes(): Promise<number> {
  const q = await consultaAtasPendentes("COUNT(*) AS n");
  return (await (await getDb()).prepare(q.sql).get<{ n: number }>(...q.params))?.n ?? 0;
}

/** Há atas para ler (na fila geral ou pedidas por uma pesquisa)? */
export async function precisaAtas(): Promise<boolean> {
  const p = await (await getDb()).prepare("SELECT COUNT(*) AS n FROM atas_prioridade").get<{ n: number }>();
  return Boolean(p?.n) || (await contarAtasPendentes()) > 0;
}

async function gravarAta(compraId: string, r: AtaDoProcesso) {
  await transacao(async (d) => {
    await d.prepare("DELETE FROM plataforma_lances WHERE compra_id = ?").run(compraId);
    await inserirVarios(
      d,
      "plataforma_lances",
      ["compra_id", "ordem", "lote", "item", "descricao", "busca", "unidade", "quantidade", "participante", "doc", "me", "situacao", "posicao", "preco", "tipo", "marca", "status_lote"],
      r.precos.map((p, i) => {
        const desc = limparDescricao(p.descricao);
        return [compraId, i, p.lote, p.item, desc, ` ${normalizar(desc)} `, limpa(p.unidade), p.quantidade, limpa(p.participante), p.doc, p.me == null ? null : p.me ? 1 : 0, p.situacao, p.posicao, p.preco, p.tipo, limpa(p.marca), p.statusLote];
      }),
    );
    await d
      .prepare(
        `INSERT INTO plataforma_atas (compra_id, estado, parcial, lida_em, gerado_em, link_ata, link_propostas, lotes, erro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
         ON CONFLICT(compra_id) DO UPDATE SET estado = excluded.estado, parcial = excluded.parcial, lida_em = excluded.lida_em, gerado_em = excluded.gerado_em,
           link_ata = excluded.link_ata, link_propostas = excluded.link_propostas, lotes = excluded.lotes, erro = NULL`,
      )
      .run(compraId, r.estado, r.parcial ? 1 : 0, new Date().toISOString(), r.geradoEm, r.linkAta, r.linkPropostas, r.lotes);
  });
}

async function gravarErroAta(compraId: string, erro: string) {
  await (await getDb())
    .prepare(
      `INSERT INTO plataforma_atas (compra_id, estado, parcial, lida_em, erro) VALUES (?, 'erro', 1, ?, ?)
       ON CONFLICT(compra_id) DO UPDATE SET estado = 'erro', lida_em = excluded.lida_em, erro = excluded.erro`,
    )
    .run(compraId, new Date().toISOString(), erro.slice(0, 300));
}

async function executarAtas(vez: Vez, log?: (msg: string) => void) {
  const d = await getDb();
  const q = await consultaAtasPendentes("c.id, c.link_origem AS link");
  const fila = await d.prepare(`${q.sql} ORDER BY c.data_publicacao DESC LIMIT 5000`).all<{ id: string; link: string }>(...q.params);
  const naFrente = (await d.prepare("SELECT COUNT(*) AS n FROM atas_prioridade").get<{ n: number }>())?.n ?? 0;
  const feitos = new Set<string>();
  let total = fila.length + naFrente;
  let feitas = 0;
  await vez.progresso({ etapa: "lendo as atas de sessão", feitas: 0, total }, true);
  // Primeiro as compras que alguém acabou de pesquisar; depois as demais, das mais recentes para as mais antigas.
  const proxima = async (): Promise<{ id: string; link: string } | null> => {
    for (;;) {
      const p = await d
        .prepare(
          `DELETE FROM atas_prioridade WHERE compra_id = (SELECT compra_id FROM atas_prioridade ORDER BY criado_em LIMIT 1 FOR UPDATE SKIP LOCKED)
           RETURNING compra_id`,
        )
        .get<{ compra_id: string }>();
      if (!p) break;
      const c = await d.prepare("SELECT id, link_origem AS link FROM plataforma_compras WHERE id = ? AND link_origem IS NOT NULL").get<{ id: string; link: string }>(p.compra_id);
      if (c && !feitos.has(c.id)) return c;
    }
    while (fila.length) {
      const c = fila.shift()!;
      if (!feitos.has(c.id)) return c;
    }
    return null;
  };
  let seguidas = 0;
  let comPrecos = 0;
  await Promise.all(
    [0, 1].map(async () => {
      for (;;) {
        if (!vez.temTempo(10_000) || seguidas >= ATAS_FALHAS_SEGUIDAS) return;
        const c = await proxima();
        if (!c) return;
        feitos.add(c.id);
        try {
          const r = await lerAtaDoProcesso(c.link);
          await gravarAta(c.id, r);
          if (r.precos.length) comPrecos++;
          seguidas = 0;
        } catch (e) {
          const msg = (e as Error).message;
          // Sem internet (ou a plataforma fora do ar): não marca a compra; ela continua na fila.
          if (!FALHA_DE_REDE.test(msg)) await gravarErroAta(c.id, msg).catch(() => {});
          seguidas++;
        }
        total = Math.max(total, feitas + 1 + fila.length);
        await vez.progresso({ feitas: ++feitas, total });
      }
    }),
  );
  if (seguidas >= ATAS_FALHAS_SEGUIDAS) {
    await marcarFalha("atas", "A leitura das atas parou: o BLL/BNC não respondeu (sem internet ou a plataforma fora do ar). Tento de novo mais tarde.");
  }
  log?.(`Atas: ${feitas} compras lidas, ${comPrecos} com preços de participantes${fila.length ? ` (${fila.length} ficam para a próxima)` : ""}`);
}

/** Lê atas por até `ms` (se ninguém estiver lendo). null = outra execução já estava lendo. */
export function trabalharNasAtas(ms: number, log?: (msg: string) => void): Promise<void | null> {
  return comVez("atas", ms, (vez) => executarAtas(vez, log));
}

/* ------------------------------------ Pesquisa ------------------------------------ */

export interface ConsultaPlataformas {
  termo: string;
  uf?: string;
  meses: number;
}

export interface ResultadoPlataformas {
  itens: PrecoPraticado[];
  /** Itens com resultado que casam com o termo (antes do limite). */
  itensEncontrados: number;
  itensConsultados: number;
  comprasEncontradas: number;
  truncado: boolean;
  ufsPesquisadas: string[];
  /** Itens que só citam o termo no meio da descrição (ex.: notebook "com câmera"): ficam de fora. */
  itensForaDoFoco: number;
  /** A UF pedida não está no índice: precisa incluir. */
  ufForaDoIndice: boolean;
  /** Preços de participantes não vencedores (das atas) incluídos em `itens`. */
  participantes: number;
  /** Compras do termo cuja ata ainda vai ser lida (em segundo plano): a lista completa-se sozinha. */
  atasPendentes: number;
  periodo: { inicio: string; fim: string };
  indice: StatusIndice;
}

interface Linha {
  compra_id: string;
  numero: number;
  descricao: string | null;
  unidade: string | null;
  quantidade: number | null;
  busca_item: string;
  busca_compra: string;
  plataforma: number;
  cnpj: string;
  ano: number;
  seq: number;
  numero_controle: string | null;
  uf: string | null;
  municipio: string | null;
  orgao: string | null;
  unidade_compradora: string | null;
  esfera: string | null;
  objeto: string | null;
  modalidade: string | null;
  srp: number;
  data_publicacao: string | null;
}

type ResultadoGuardado = Pick<ResultadoItem, "sequencialResultado" | "dataResultado" | "niFornecedor" | "nomeRazaoSocialFornecedor" | "quantidadeHomologada" | "valorUnitarioHomologado" | "situacaoCompraItemResultadoNome">;

function inicioPeriodo(meses: number, fim: string) {
  const d = new Date(`${fim}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - meses);
  const s = d.toISOString().slice(0, 10);
  const limite = diasAtras(DIAS_INDICE, fim);
  return s < limite ? limite : s;
}

/** Palavras curtas (IP, LED, PVC) só valem inteiras; as demais casam pelo começo (câmer → câmera, câmeras). */
const padrao = (radical: string) => (radical.length <= 3 ? `% ${radical} %` : `% ${radical}%`);

export async function precosPlataformas(q: ConsultaPlataformas): Promise<ResultadoPlataformas> {
  const d = await getDb();
  const indexadas = await ufsDoIndice();
  const ufs = q.uf ? indexadas.filter((u) => u === q.uf) : indexadas;
  const fim = hoje();
  const inicio = inicioPeriodo(q.meses, fim);
  const buscas = variantes(q.termo)
    .map(radicaisDe)
    .filter((r) => r.length);
  const base: ResultadoPlataformas = {
    itens: [],
    itensEncontrados: 0,
    itensForaDoFoco: 0,
    itensConsultados: 0,
    comprasEncontradas: 0,
    truncado: false,
    ufsPesquisadas: ufs,
    ufForaDoIndice: Boolean(q.uf) && !ufs.length,
    participantes: 0,
    atasPendentes: 0,
    periodo: { inicio, fim },
    indice: await statusIndice(),
  };
  if (!ufs.length || !buscas.length) return base;
  const marc = marcadores(ufs.length);

  // Compras cujo objeto casa, mas ainda sem itens no índice: lê agora (poucas), sem esperar a sincronização.
  for (const rad of buscas) {
    const semItens = await d
      .prepare(
        `SELECT id, cnpj, ano, seq FROM plataforma_compras c
         WHERE uf IN (${marc}) AND data_publicacao >= ? AND itens_em IS NULL AND ${SITUACAO_VALIDA} AND ${rad.map(() => "c.busca LIKE ?").join(" AND ")}
         ORDER BY data_publicacao DESC LIMIT 8`,
      )
      .all<{ id: string; cnpj: string; ano: number; seq: number }>(...ufs, inicio, ...rad.map(padrao));
    await emParalelo(semItens, 3, (c) => indexarItens(c).catch(() => 0));
  }

  const colunas = `i.compra_id, i.numero, i.descricao, i.unidade, i.quantidade, i.busca AS busca_item, c.busca AS busca_compra, c.plataforma, c.cnpj, c.ano, c.seq, c.numero_controle, c.uf,
    c.municipio, c.orgao, c.unidade AS unidade_compradora, c.esfera, c.objeto, c.modalidade, c.srp, c.data_publicacao`;
  const de = `FROM plataforma_itens i JOIN plataforma_compras c ON c.id = i.compra_id
    WHERE c.uf IN (${marc}) AND c.data_publicacao >= ? AND i.tem_resultado = 1 AND ${SITUACAO_VALIDA}`;
  const achados = new Map<string, Linha>();
  const foraDoFoco = new Set<string>();
  for (const rad of buscas) {
    const [pelaDescricao, peloObjeto] = await Promise.all([
      d.prepare(`SELECT ${colunas} ${de} AND ${rad.map(() => "i.busca LIKE ?").join(" AND ")} ORDER BY c.data_publicacao DESC LIMIT 2000`).all<Linha>(...ufs, inicio, ...rad.map(padrao)),
      // Compra de item único cujo objeto casa: a descrição do item costuma ser genérica ("Serviço", "Item 1").
      d
        .prepare(
          `SELECT ${colunas} ${de} AND ${rad.map(() => "c.busca LIKE ?").join(" AND ")}
           AND (SELECT COUNT(*) FROM plataforma_itens x WHERE x.compra_id = c.id) = 1 ORDER BY c.data_publicacao DESC LIMIT 500`,
        )
        .all<Linha>(...ufs, inicio, ...rad.map(padrao)),
    ]);
    // Só vale se o termo está no começo do texto, onde fica o nome do item (ou do objeto).
    for (const r of pelaDescricao) {
      const k = `${r.compra_id}#${r.numero}`;
      if (casaNoInicio(rad, r.busca_item)) achados.set(k, r);
      else foraDoFoco.add(k);
    }
    for (const r of peloObjeto) {
      const k = `${r.compra_id}#${r.numero}`;
      if (casaNoInicio(rad, r.busca_compra)) achados.set(k, r);
      else foraDoFoco.add(k);
    }
  }
  for (const k of achados.keys()) foraDoFoco.delete(k);

  // Compras do termo, com ou sem resultado no PNCP (item fracassado também tem participantes na ata).
  const comprasDoTermo = new Set(Array.from(achados.values(), (r) => r.compra_id));
  for (const rad of buscas) {
    const todas = await d
      .prepare(
        `SELECT i.compra_id, i.busca FROM plataforma_itens i JOIN plataforma_compras c ON c.id = i.compra_id
         WHERE c.uf IN (${marc}) AND c.data_publicacao >= ? AND ${SITUACAO_VALIDA} AND ${rad.map(() => "i.busca LIKE ?").join(" AND ")} LIMIT 5000`,
      )
      .all<{ compra_id: string; busca: string }>(...ufs, inicio, ...rad.map(padrao));
    for (const r of todas) if (casaNoInicio(rad, r.busca)) comprasDoTermo.add(r.compra_id);
  }
  const lista = Array.from(achados.values()).sort((a, b) => (b.data_publicacao ?? "").localeCompare(a.data_publicacao ?? ""));
  const alvo = lista.slice(0, MAX_ITENS);
  let truncado = lista.length > alvo.length;

  // Resultado (preço homologado) de cada item: do cache (uma consulta só), ou do PNCP até o limite por pesquisa.
  const urls = alvo.map((r) => urlResultados(r.cnpj, r.ano, r.seq, r.numero));
  const cache = new Map<string, ResultadoGuardado[]>();
  if (urls.length) {
    const rows = await d.prepare(`SELECT url, valor FROM cache_pncp WHERE url IN (${marcadores(urls.length)}) AND ate > ?`).all<{ url: string; valor: string }>(...urls, Date.now());
    for (const r of rows) cache.set(r.url, JSON.parse(r.valor));
  }
  const novosNoCache: unknown[][] = [];
  let consultas = 0;
  const respostas = await emParalelo(alvo, 3, async (_r, k): Promise<ResultadoGuardado[] | null> => {
    const url = urls[k];
    const c = cache.get(url);
    if (c) return c;
    if (consultas >= MAX_CONSULTAS) {
      truncado = true;
      return null;
    }
    consultas++;
    try {
      const res: ResultadoGuardado[] = (await resultadosDoItem(url)).map((x) => ({
        sequencialResultado: x.sequencialResultado,
        dataResultado: x.dataResultado,
        niFornecedor: x.niFornecedor,
        nomeRazaoSocialFornecedor: x.nomeRazaoSocialFornecedor,
        quantidadeHomologada: x.quantidadeHomologada,
        valorUnitarioHomologado: x.valorUnitarioHomologado,
        situacaoCompraItemResultadoNome: x.situacaoCompraItemResultadoNome,
      }));
      novosNoCache.push([url, JSON.stringify(res), Date.now() + (res.length ? 60 : 2) * DIA]);
      return res;
    } catch {
      return null;
    }
  });
  await inserirVarios(d, "cache_pncp", ["url", "valor", "ate"], novosNoCache, "ON CONFLICT (url) DO UPDATE SET valor = excluded.valor, ate = excluded.ate");

  const itens: PrecoPraticado[] = [];
  alvo.forEach((r, k) => {
    for (const x of respostas[k] ?? []) {
      if (!x.valorUnitarioHomologado || x.valorUnitarioHomologado <= 0) continue;
      if (/cancelad/i.test(x.situacaoCompraItemResultadoNome ?? "")) continue;
      const controle = r.numero_controle ?? r.compra_id;
      itens.push({
        fonte: siglaPlataforma(r.plataforma),
        linkPncp: linkCompraPncp(r.cnpj, r.ano, r.seq),
        idCompra: controle,
        idItem: `${controle}#${r.numero}#${x.sequencialResultado}`,
        data: (x.dataResultado ?? r.data_publicacao ?? "").slice(0, 10) || null,
        descricao: limparDescricao(r.descricao) ?? `Item ${r.numero}`,
        codigoItem: null,
        marca: null,
        fornecedor: limpa(x.nomeRazaoSocialFornecedor),
        fornecedorCnpj: x.niFornecedor,
        quantidade: x.quantidadeHomologada ?? r.quantidade ?? 1,
        unidade: r.unidade,
        preco: x.valorUnitarioHomologado,
        orgao: r.orgao,
        uasg: r.unidade_compradora,
        municipio: r.municipio,
        uf: r.uf,
        esfera: r.esfera,
        modalidade: r.modalidade,
        srp: Boolean(r.srp),
        objeto: r.objeto,
        situacao: "vencedor",
        posicao: null,
        tipoPreco: "homologado",
        linkAta: null,
      });
    }
  });

  // Demais participantes, desclassificados e inabilitados (das atas já lidas).
  const lances = await lancesDoTermo(d, buscas, ufs, inicio, foraDoFoco);
  itens.push(...lances);
  const atasPendentes = await agendarAtas(comprasDoTermo);
  itens.sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));

  return {
    ...base,
    participantes: lances.length,
    atasPendentes,
    itens,
    itensEncontrados: lista.length,
    itensForaDoFoco: foraDoFoco.size,
    itensConsultados: alvo.length,
    comprasEncontradas: new Set(lista.map((r) => r.compra_id)).size,
    truncado,
    indice: await statusIndice(),
  };
}

interface LinhaLance {
  compra_id: string;
  ordem: number;
  lote: number;
  item: number;
  descricao: string | null;
  busca_item: string;
  busca_compra: string;
  unidade: string | null;
  quantidade: number | null;
  participante: string | null;
  doc: string | null;
  situacao: SituacaoPreco;
  posicao: number | null;
  preco: number;
  tipo: "final" | "inicial";
  marca: string | null;
  gerado_em: string | null;
  link_ata: string | null;
  link_propostas: string | null;
  plataforma: number;
  cnpj: string;
  ano: number;
  seq: number;
  numero_controle: string | null;
  uf: string | null;
  municipio: string | null;
  orgao: string | null;
  unidade_compradora: string | null;
  esfera: string | null;
  objeto: string | null;
  modalidade: string | null;
  srp: number;
  data_publicacao: string | null;
}

/** Máximo de preços de participantes por pesquisa (os mais recentes). */
const MAX_LANCES = 1500;

/**
 * Preços dos participantes que não venceram (o vencedor já vem do PNCP, com o preço homologado),
 * lidos das atas de sessão guardadas. Mesma regra de busca dos itens: o termo no começo da descrição.
 */
async function lancesDoTermo(d: Banco, buscas: string[][], ufs: string[], inicio: string, foraDoFoco: Set<string>): Promise<PrecoPraticado[]> {
  const marc = marcadores(ufs.length);
  const colunas = `l.compra_id, l.ordem, l.lote, l.item, l.descricao, l.busca AS busca_item, c.busca AS busca_compra, l.unidade, l.quantidade, l.participante, l.doc,
    l.situacao, l.posicao, l.preco, l.tipo, l.marca, a.gerado_em, a.link_ata, a.link_propostas, c.plataforma, c.cnpj, c.ano, c.seq, c.numero_controle, c.uf,
    c.municipio, c.orgao, c.unidade AS unidade_compradora, c.esfera, c.objeto, c.modalidade, c.srp, c.data_publicacao`;
  const de = `FROM plataforma_lances l JOIN plataforma_compras c ON c.id = l.compra_id LEFT JOIN plataforma_atas a ON a.compra_id = l.compra_id
    WHERE c.uf IN (${marc}) AND c.data_publicacao >= ? AND l.situacao <> 'vencedor' AND ${SITUACAO_VALIDA}`;
  const achados = new Map<string, LinhaLance>();
  for (const rad of buscas) {
    const [pelaDescricao, peloObjeto] = await Promise.all([
      d.prepare(`SELECT ${colunas} ${de} AND ${rad.map(() => "l.busca LIKE ?").join(" AND ")} ORDER BY c.data_publicacao DESC LIMIT 4000`).all<LinhaLance>(...ufs, inicio, ...rad.map(padrao)),
      d
        .prepare(
          `SELECT ${colunas} ${de} AND ${rad.map(() => "c.busca LIKE ?").join(" AND ")}
           AND (SELECT COUNT(*) FROM plataforma_itens x WHERE x.compra_id = c.id) = 1 ORDER BY c.data_publicacao DESC LIMIT 1000`,
        )
        .all<LinhaLance>(...ufs, inicio, ...rad.map(padrao)),
    ]);
    for (const r of pelaDescricao) {
      const k = `${r.compra_id}#${r.ordem}`;
      if (casaNoInicio(rad, r.busca_item)) achados.set(k, r);
      else foraDoFoco.add(`ata#${k}`);
    }
    for (const r of peloObjeto) {
      const k = `${r.compra_id}#${r.ordem}`;
      if (casaNoInicio(rad, r.busca_compra)) achados.set(k, r);
      else if (!achados.has(k)) foraDoFoco.add(`ata#${k}`);
    }
  }
  for (const k of achados.keys()) foraDoFoco.delete(`ata#${k}`);
  return Array.from(achados.values())
    .sort((a, b) => (b.gerado_em ?? b.data_publicacao ?? "").localeCompare(a.gerado_em ?? a.data_publicacao ?? ""))
    .slice(0, MAX_LANCES)
    .map((r): PrecoPraticado => {
      const controle = r.numero_controle ?? r.compra_id;
      return {
        fonte: siglaPlataforma(r.plataforma),
        linkPncp: linkCompraPncp(r.cnpj, r.ano, r.seq),
        idCompra: controle,
        idItem: `${controle}#ata#${r.ordem}`,
        data: r.gerado_em ?? r.data_publicacao,
        descricao: r.descricao ?? `Lote ${r.lote}, item ${r.item}`,
        codigoItem: null,
        marca: r.marca,
        fornecedor: r.participante,
        fornecedorCnpj: r.doc,
        quantidade: r.quantidade ?? 1,
        unidade: r.unidade,
        preco: r.preco,
        orgao: r.orgao,
        uasg: r.unidade_compradora,
        municipio: r.municipio,
        uf: r.uf,
        esfera: r.esfera,
        modalidade: r.modalidade,
        srp: Boolean(r.srp),
        objeto: r.objeto,
        situacao: r.situacao,
        posicao: r.posicao,
        tipoPreco: r.tipo,
        linkAta: r.link_ata ?? r.link_propostas,
      };
    });
}

/**
 * Põe na frente da fila as atas ainda não lidas das compras pesquisadas. Devolve quantas faltam
 * (quem chamou decide se começa a ler já — veja agendar.ts).
 */
async function agendarAtas(compras: Set<string>): Promise<number> {
  if (!compras.size) return 0;
  const d = await getDb();
  const f = filtroAtaPendente();
  const ids = Array.from(compras);
  const faltam: string[] = [];
  // A sessão pode ter acontecido há pouco: aqui a espera é menor que a da leitura geral.
  for (let i = 0; i < ids.length; i += 500) {
    const parte = ids.slice(i, i + 500);
    const rows = await d
      .prepare(
        `SELECT c.id FROM plataforma_compras c LEFT JOIN plataforma_atas a ON a.compra_id = c.id
         WHERE c.id IN (${marcadores(parte.length)}) AND c.link_origem IS NOT NULL AND c.data_publicacao <= ? AND ${f.sql}`,
      )
      .all<{ id: string }>(...parte, diasAtras(3), ...f.params);
    faltam.push(...rows.map((r) => r.id));
  }
  const agora = new Date().toISOString();
  await inserirVarios(d, "atas_prioridade", ["compra_id", "criado_em"], faltam.map((id) => [id, agora]), "ON CONFLICT (compra_id) DO NOTHING");
  return faltam.length;
}

/** Atas pedidas por pesquisas e ainda não lidas (para decidir se vale começar a ler agora). */
export async function atasNaFrente(): Promise<number> {
  return (await (await getDb()).prepare("SELECT COUNT(*) AS n FROM atas_prioridade").get<{ n: number }>())?.n ?? 0;
}

/** Falhou há pouco? (para não insistir a cada clique) */
export async function falhouHaPoucoIndiceOuAtas(): Promise<{ indice: boolean; atas: boolean }> {
  const [e, a] = await Promise.all([estadoTarefa("indice"), estadoTarefa("atas")]);
  return { indice: falhouHaPouco(e), atas: falhouHaPouco(a) };
}
