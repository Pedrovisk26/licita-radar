/**
 * Roda pelo computador o mesmo trabalho que o agendador da nuvem faz aos poucos, sem o limite de 5 min:
 * os perfis, a atualização do índice de preços do BLL/BNC e a leitura das atas de sessão.
 * Grava no mesmo banco do site (DATABASE_URL do .env.local).
 * Uso: npm run monitor            (todos os perfis ativos)
 *      npm run monitor -- 1 3     (só os perfis 1 e 3)
 */
import fs from "node:fs";

for (const arquivo of [".env.local", ".env"]) {
  if (fs.existsSync(arquivo)) process.loadEnvFile(arquivo);
}

const log = (m: string) => console.log(`  • ${m}`);
const segundos = (t0: number) => Math.round((Date.now() - t0) / 1000);

async function main() {
  const { executarMonitorGeral } = await import("../src/lib/monitor");
  const { statusIndice, trabalharNasAtas, trabalharNoIndice } = await import("../src/lib/precosPlataformas");
  const { fecharDb } = await import("../src/lib/db");

  try {
    const ids = process.argv.slice(2).map(Number).filter(Boolean);
    const inicio = Date.now();
    console.log(`[${new Date().toLocaleString("pt-BR")}] Monitor iniciado${ids.length ? ` (perfis ${ids.join(", ")})` : " (perfis ativos de todos os usuários)"}`);
    const st = await executarMonitorGeral({ ms: 60 * 60_000, todos: true, perfilIds: ids.length ? ids : undefined });
    if (!st.rodou) console.log("  O agendador da nuvem já está rodando os perfis agora; fica com ele.");
    for (const r of st.resultados) {
      console.log(`  • ${r.nome}: ${r.encontradas} encontradas, ${r.novas} novas${r.erros.length ? ` — ${r.erros.length} erro(s): ${r.erros.join(" | ")}` : ""}`);
    }
    const novas = st.resultados.reduce((s, r) => s + r.novas, 0);
    console.log(`Concluído em ${segundos(inicio)}s — ${novas} licitações novas${st.pendentes ? ` (${st.pendentes} perfis ficaram para a próxima)` : ""}.`);

    const t0 = Date.now();
    console.log("Atualizando o índice de preços do BLL e da BNC…");
    try {
      const r = await trabalharNoIndice(60 * 60_000, log);
      const s = await statusIndice();
      if (r === null) console.log("  A nuvem já está atualizando o índice agora; fica com ela.");
      else console.log(`Índice ${r ? "em dia" : "parcial (continua na próxima)"} em ${segundos(t0)}s — ${s.compras} compras e ${s.itens} itens (${s.ufs.join(", ")}).`);
    } catch (e) {
      console.error(`  Falhou (tenta de novo na próxima execução): ${(e as Error).message}`);
    }

    // Atas de sessão: demais participantes, desclassificados e inabilitados (cerca de 2 s por compra).
    const t1 = Date.now();
    console.log("Lendo as atas de sessão do BLL e da BNC…");
    try {
      const r = await trabalharNasAtas(20 * 60_000, log);
      const a = (await statusIndice()).atas;
      if (r === null) console.log("  A nuvem já está lendo as atas agora; fica com ela.");
      else console.log(`Atas em ${segundos(t1)}s — ${a.lidas} compras lidas, ${a.precos} preços de participantes, ${a.pendentes} compras esperando.`);
    } catch (e) {
      console.error(`  Falhou (tenta de novo na próxima execução): ${(e as Error).message}`);
    }
  } finally {
    await fecharDb();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
