/**
 * Tarefas em segundo plano (monitor dos perfis, índice do BLL/BNC, leitura das atas).
 *
 * Na Vercel não há um servidor sempre ligado: cada chamada tem um tempo máximo. Então cada tarefa
 * trabalha "em vezes": pega a vez na tabela `tarefas` (com prazo), trabalha até o prazo e guarda o
 * progresso no banco; a próxima chamada (agendador a cada 10 min, ou um clique na tela) continua.
 * O estado fica no banco para qualquer instância (e a tela) enxergar.
 */
import crypto from "node:crypto";
import { getDb } from "./db";

/** "monitor" = agendador (todos os usuários); "monitor:<id>" = "Atualizar agora" de um usuário. */
export type NomeTarefa = "monitor" | "indice" | "atas" | `monitor:${number}`;

export interface EstadoTarefa {
  rodando: boolean;
  inicio: string | null;
  etapa: string | null;
  feitas: number;
  total: number;
  erro: string | null;
  falhouEm: string | null;
  terminouEm: string | null;
}

export interface Vez {
  nome: NomeTarefa;
  /** Momento (ms) em que a vez acaba: a tarefa deve parar antes, deixando o resto para a próxima. */
  limite: number;
  /** Ainda dá tempo de começar algo que leva `ms`? */
  temTempo(ms?: number): boolean;
  /** Atualiza o progresso mostrado na tela (grava no máximo a cada 2 s). */
  progresso(p: { etapa?: string | null; feitas?: number; total?: number }, forcar?: boolean): Promise<void>;
}

const agora = () => new Date().toISOString();

/**
 * Executa `fn` se ninguém estiver com a vez desta tarefa. Devolve null se outra execução já está nela.
 * `ms` é quanto tempo esta execução pode trabalhar (a vez expira um pouco depois, se ela morrer no meio).
 */
export async function comVez<T>(nome: NomeTarefa, ms: number, fn: (vez: Vez) => Promise<T>): Promise<T | null> {
  const db = await getDb();
  const dono = crypto.randomUUID();
  const limite = Date.now() + ms;
  const ate = new Date(limite + 30_000).toISOString();
  await db.prepare("INSERT INTO tarefas (nome) VALUES (?) ON CONFLICT (nome) DO NOTHING").run(nome);
  const pegou = await db
    .prepare(
      `UPDATE tarefas SET dono = ?, ate = ?, inicio = ?, etapa = NULL, feitas = 0, total = 0, erro = NULL, atualizado_em = ?
       WHERE nome = ? AND (ate IS NULL OR ate < ?) RETURNING nome`,
    )
    .get(dono, ate, agora(), agora(), nome, agora());
  if (!pegou) return null;

  let gravadoEm = 0;
  const atual = { etapa: null as string | null, feitas: 0, total: 0 };
  const vez: Vez = {
    nome,
    limite,
    temTempo: (x = 0) => Date.now() + x < limite,
    async progresso(p, forcar = false) {
      if (p.etapa !== undefined) atual.etapa = p.etapa;
      if (p.feitas !== undefined) atual.feitas = p.feitas;
      if (p.total !== undefined) atual.total = p.total;
      if (!forcar && Date.now() - gravadoEm < 2000) return;
      gravadoEm = Date.now();
      await db.prepare("UPDATE tarefas SET etapa = ?, feitas = ?, total = ?, atualizado_em = ? WHERE nome = ? AND dono = ?").run(atual.etapa, atual.feitas, atual.total, agora(), nome, dono).catch(() => {});
    },
  };
  try {
    const r = await fn(vez);
    // O erro já foi zerado ao pegar a vez; se a tarefa registrou um aviso (marcarFalha), ele fica.
    await db.prepare("UPDATE tarefas SET ate = NULL, etapa = NULL, terminou_em = ?, atualizado_em = ? WHERE nome = ? AND dono = ?").run(agora(), agora(), nome, dono);
    return r;
  } catch (e) {
    const msg = (e as Error).message || String(e);
    await db
      .prepare("UPDATE tarefas SET ate = NULL, etapa = NULL, erro = ?, falhou_em = ?, terminou_em = ?, atualizado_em = ? WHERE nome = ? AND dono = ?")
      .run(msg.slice(0, 500), agora(), agora(), agora(), nome, dono)
      .catch(() => {});
    throw e;
  }
}

/** Registra um aviso de falha sem ser exceção (ex.: a plataforma parou de responder). */
export async function marcarFalha(nome: NomeTarefa, erro: string | null) {
  const db = await getDb();
  await db.prepare("INSERT INTO tarefas (nome) VALUES (?) ON CONFLICT (nome) DO NOTHING").run(nome);
  await db.prepare("UPDATE tarefas SET erro = ?, falhou_em = ? WHERE nome = ?").run(erro, erro ? agora() : null, nome);
}

export async function estadoTarefa(nome: NomeTarefa): Promise<EstadoTarefa> {
  const r = await (await getDb()).prepare("SELECT * FROM tarefas WHERE nome = ?").get<Record<string, unknown>>(nome);
  const rodando = Boolean(r?.ate && String(r.ate) > agora());
  return {
    rodando,
    inicio: rodando ? ((r?.inicio as string) ?? null) : null,
    etapa: rodando ? ((r?.etapa as string) ?? null) : null,
    feitas: rodando ? Number(r?.feitas ?? 0) : 0,
    total: rodando ? Number(r?.total ?? 0) : 0,
    erro: (r?.erro as string) ?? null,
    falhouEm: (r?.falhou_em as string) ?? null,
    terminouEm: (r?.terminou_em as string) ?? null,
  };
}

/** Falhou há menos de `ms`? (para não insistir logo em seguida) */
export function falhouHaPouco(e: EstadoTarefa, ms = 30 * 60_000) {
  return Boolean(e.falhouEm && Date.now() - new Date(e.falhouEm).getTime() < ms);
}
