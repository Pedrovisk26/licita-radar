/**
 * Copia os dados do banco local antigo (data/licitacoes.db, SQLite) para o Postgres do Supabase.
 * Uso único: node scripts/migrar-sqlite.mjs            (recusa se o Postgres já tiver dados)
 *            node scripts/migrar-sqlite.mjs --substituir (apaga o que houver no Postgres e copia de novo)
 * O arquivo local não é alterado (fica como cópia de segurança).
 */
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";

for (const arquivo of [".env.local", ".env"]) if (fs.existsSync(arquivo)) process.loadEnvFile(arquivo);
const ORIGEM = process.env.SQLITE_PATH || "data/licitacoes.db";
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não definida (.env.local)");
if (!fs.existsSync(ORIGEM)) throw new Error(`Não achei ${ORIGEM}`);
const substituir = process.argv.includes("--substituir");

// Ordem das chaves estrangeiras. `pai`: só copia linhas cujo pai existe (o SQLite não conferia).
const TABELAS = [
  { nome: "licitacoes" },
  { nome: "perfis", identidade: true },
  { nome: "perfil_matches", pai: [["perfil_id", "perfis", "id"], ["licitacao_id", "licitacoes", "id"]] },
  { nome: "crm", pai: [["licitacao_id", "licitacoes", "id"]] },
  { nome: "crm_eventos", identidade: true },
  { nome: "analises", identidade: true },
  { nome: "qualificacoes", identidade: true },
  { nome: "documentos", identidade: true },
  { nome: "compartilhamentos" },
  { nome: "cotacoes", identidade: true },
  // plataformas_erro virou a tabela tarefas.
  { nome: "config", onde: "chave <> 'plataformas_erro'" },
  { nome: "catalogo_compras" },
  { nome: "plataforma_compras" },
  { nome: "plataforma_itens", pai: [["compra_id", "plataforma_compras", "id"]] },
  { nome: "cache_pncp" },
  { nome: "plataforma_atas", pai: [["compra_id", "plataforma_compras", "id"]] },
  { nome: "plataforma_lances", pai: [["compra_id", "plataforma_compras", "id"]] },
];
const LOTE = 1000;

const local = new DatabaseSync(ORIGEM, { readOnly: true });
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });

async function main() {
  const existentes = new Set((await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'radar'`).map((r) => r.table_name));
  const faltam = TABELAS.filter((t) => !existentes.has(t.nome)).map((t) => t.nome);
  if (faltam.length) throw new Error(`Tabelas ausentes no Postgres: ${faltam.join(", ")} (rode supabase/schema.sql)`);

  const comDados = [];
  for (const t of TABELAS) {
    const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM ${sql("radar")}.${sql(t.nome)}`;
    if (n) comDados.push(`${t.nome} (${n})`);
  }
  if (comDados.length && !substituir) {
    throw new Error(`O Postgres já tem dados: ${comDados.join(", ")}. Rode com --substituir para apagar e copiar de novo.`);
  }

  const t0 = Date.now();
  await sql.begin(async (tx) => {
    await tx.unsafe(`TRUNCATE ${[...TABELAS.map((t) => t.nome), "documento_arquivos", "atas_prioridade", "tarefas"].map((n) => `radar.${n}`).join(", ")}`);
    for (const t of TABELAS) {
      const colunasPg = new Set(
        (await tx`SELECT column_name FROM information_schema.columns WHERE table_schema = 'radar' AND table_name = ${t.nome}`).map((r) => r.column_name),
      );
      const colunas = local
        .prepare(`PRAGMA table_info(${t.nome})`)
        .all()
        .map((c) => c.name)
        .filter((c) => colunasPg.has(c));
      const filtros = [t.onde, ...(t.pai ?? []).map(([col, tab, ref]) => `${col} IN (SELECT ${ref} FROM ${tab})`)].filter(Boolean);
      const linhas = local.prepare(`SELECT ${colunas.join(", ")} FROM ${t.nome}${filtros.length ? ` WHERE ${filtros.join(" AND ")}` : ""}`).all();
      for (let i = 0; i < linhas.length; i += LOTE) {
        await tx`INSERT INTO ${tx("radar")}.${tx(t.nome)} ${tx(linhas.slice(i, i + LOTE), colunas)}`;
      }
      const [{ total }] = await tx.unsafe(`SELECT COUNT(*) AS total FROM ${t.nome}`);
      const deixadas = local.prepare(`SELECT COUNT(*) AS n FROM ${t.nome}`).get().n - linhas.length;
      console.log(`  ${t.nome}: ${Number(total).toLocaleString("pt-BR")} linhas${deixadas ? ` (${deixadas} deixadas de fora: obsoletas ou sem o registro pai)` : ""}`);
      if (t.identidade) {
        await tx.unsafe(
          `SELECT setval(pg_get_serial_sequence('radar.${t.nome}', 'id'), COALESCE((SELECT MAX(id) FROM radar.${t.nome}), 1), (SELECT MAX(id) FROM radar.${t.nome}) IS NOT NULL)`,
        );
      }
    }
  });
  console.log(`Pronto em ${Math.round((Date.now() - t0) / 1000)} s.`);
}

main()
  .catch((e) => {
    console.error(`Falhou: ${e.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    local.close();
    await sql.end({ timeout: 5 });
  });
