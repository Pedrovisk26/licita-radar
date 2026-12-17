import postgres from "postgres";
import { PERFIS_INICIAIS, normalizarFiltros } from "./constants";

/**
 * Banco: Postgres do Supabase (esquema "radar"), pelo pooler em modo transação.
 * O esquema está em supabase/schema.sql. A conexão vem de DATABASE_URL (.env.local / Vercel).
 *
 * Para o código continuar parecido com o de antes (SQLite), as consultas usam "?" como marcador
 * e a mesma forma prepare(sql).all/get/run — só que assíncrona.
 */

export type Row = Record<string, unknown>;

export interface Consulta {
  all<T = Row>(...params: unknown[]): Promise<T[]>;
  get<T = Row>(...params: unknown[]): Promise<T | undefined>;
  run(...params: unknown[]): Promise<{ changes: number }>;
}

export interface Banco {
  prepare(sql: string): Consulta;
}

type Sql = postgres.Sql<Record<string, never>>;
type GlobalDb = typeof globalThis & { __pg?: Sql; __pgSemeado?: Promise<void> };
const g = globalThis as GlobalDb;

function cliente(): Sql {
  if (!g.__pg) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Banco não configurado: defina DATABASE_URL (Supabase) no .env.local ou nas variáveis da Vercel.");
    g.__pg = postgres(url, {
      prepare: false, // pooler em modo transação não guarda prepared statements
      max: Number(process.env.DATABASE_POOL_MAX) || 5,
      idle_timeout: 20,
      connect_timeout: 20,
      onnotice: () => {},
      // COUNT/SUM e colunas BIGINT voltam como número (o padrão do driver é texto).
      types: {
        inteiro: { to: 20, from: [20, 1700], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
      },
    }) as unknown as Sql;
  }
  return g.__pg;
}

/** "?" → $1, $2… (fora de textos entre aspas). */
const convertidas = new Map<string, string>();
function marcadores(sql: string): string {
  let r = convertidas.get(sql);
  if (r !== undefined) return r;
  let n = 0;
  let aspas = false;
  r = "";
  for (const ch of sql) {
    if (ch === "'") aspas = !aspas;
    r += ch === "?" && !aspas ? `$${++n}` : ch;
  }
  if (convertidas.size < 2000) convertidas.set(sql, r);
  return r;
}

/** Parâmetro aceito pelo Postgres: boolean vira 0/1 (as colunas são BIGINT), objeto vira JSON. */
export function v(x: unknown): string | number | null | Uint8Array {
  if (x === undefined || x === null) return null;
  if (typeof x === "boolean") return x ? 1 : 0;
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  if (x instanceof Uint8Array) return x;
  if (typeof x === "object") return JSON.stringify(x);
  return String(x);
}

function adaptar(sql: Sql): Banco {
  const exec = (q: string, params: unknown[]) => sql.unsafe(marcadores(q), params.map(v) as never[]);
  return {
    prepare(q: string): Consulta {
      return {
        async all<T>(...p: unknown[]) {
          return (await exec(q, p)) as unknown as T[];
        },
        async get<T>(...p: unknown[]) {
          return ((await exec(q, p)) as unknown as T[])[0];
        },
        async run(...p: unknown[]) {
          const r = await exec(q, p);
          return { changes: r.count ?? 0 };
        },
      };
    },
  };
}

/** Conexão do processo. Na primeira vez, cria os perfis iniciais se o banco estiver vazio. */
export async function getDb(): Promise<Banco> {
  const db = adaptar(cliente());
  await (g.__pgSemeado ??= semear(db).catch((e) => {
    g.__pgSemeado = undefined;
    throw e;
  }));
  return db;
}

async function semear(db: Banco) {
  const qtd = await db.prepare("SELECT COUNT(*) AS n FROM perfis").get<{ n: number }>();
  if (qtd?.n) return;
  const agora = new Date().toISOString();
  for (const p of PERFIS_INICIAIS) {
    await db.prepare("INSERT INTO perfis (nome, descricao, cor, filtros, ativo, created_at) VALUES (?, ?, ?, ?, 1, ?)").run(p.nome, p.descricao, p.cor, JSON.stringify(normalizarFiltros(p.filtros)), agora);
  }
}

/** Executa tudo numa transação (mesma conexão). */
export async function transacao<T>(fn: (db: Banco) => Promise<T>): Promise<T> {
  await getDb();
  return (await cliente().begin((tx) => fn(adaptar(tx as unknown as Sql)))) as T;
}

/**
 * INSERT de muitas linhas de uma vez (bem mais rápido que uma por uma).
 * `fim` é o resto do comando, ex.: "ON CONFLICT (id) DO NOTHING".
 */
export async function inserirVarios(db: Banco, tabela: string, colunas: string[], linhas: unknown[][], fim = ""): Promise<void> {
  if (!linhas.length) return;
  const porLote = Math.max(1, Math.min(1000, Math.floor(30_000 / colunas.length)));
  for (let i = 0; i < linhas.length; i += porLote) {
    const parte = linhas.slice(i, i + porLote);
    const valores = parte.map(() => `(${colunas.map(() => "?").join(",")})`).join(",");
    await db.prepare(`INSERT INTO ${tabela} (${colunas.join(", ")}) VALUES ${valores} ${fim}`).run(...parte.flat());
  }
}

/** Fecha a conexão (scripts de linha de comando). */
export async function fecharDb() {
  if (g.__pg) {
    await g.__pg.end({ timeout: 5 });
    g.__pg = undefined;
    g.__pgSemeado = undefined;
  }
}
