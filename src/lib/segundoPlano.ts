/**
 * O que roda sem ninguém olhando: chamado pelo agendador (Supabase a cada 10 min, Vercel uma vez por dia)
 * em /api/tarefas, e pelo `npm run monitor`. Cada chamada trabalha até o prazo e para; a próxima continua.
 */
import { executarMonitorGeral, monitorDevido } from "./monitor";
import { falhouHaPoucoIndiceOuAtas, precisaAtas, precisaIndice, trabalharNasAtas, trabalharNoIndice } from "./precosPlataformas";

export interface ResumoTarefas {
  monitor: string;
  indice: string;
  atas: string;
  segundos: number;
}

const texto = (r: unknown, feito: string) => (r === null ? "outra execução já estava nela" : r === false ? "parcial (continua na próxima vez)" : feito);

export async function rodarPendentes(ms: number, log?: (msg: string) => void, opts: { monitor?: boolean } = {}): Promise<ResumoTarefas> {
  const t0 = Date.now();
  const fim = t0 + ms;
  const resto = () => Math.max(0, fim - Date.now());
  const resumo: ResumoTarefas = { monitor: "em dia", indice: "em dia", atas: "nada a ler", segundos: 0 };

  // 1) Perfis (uma vez por dia).
  if (opts.monitor !== false && (await monitorDevido())) {
    try {
      const st = await executarMonitorGeral({ ms: Math.min(resto() - 10_000, 180_000) });
      resumo.monitor = !st.rodou
        ? "outra execução já estava nele"
        : `${st.resultados.length} perfis, ${st.resultados.reduce((s, r) => s + r.novas, 0)} novas${st.pendentes ? ` (${st.pendentes} ficam para a próxima)` : ""}`;
      log?.(`Monitor: ${resumo.monitor}`);
    } catch (e) {
      resumo.monitor = `falhou: ${(e as Error).message}`;
    }
  }

  // 2) Índice do BLL/BNC (PNCP) e atas (sites do BLL/BNC) ao mesmo tempo: são servidores diferentes.
  const falhou = await falhouHaPoucoIndiceOuAtas();
  await Promise.all([
    (async () => {
      if (!(await precisaIndice())) return;
      if (falhou.indice) return void (resumo.indice = "falhou há pouco; espera 30 min");
      try {
        resumo.indice = texto(await trabalharNoIndice(resto() - 5_000, log), "atualizado");
      } catch (e) {
        resumo.indice = `falhou: ${(e as Error).message}`;
      }
    })(),
    (async () => {
      if (!(await precisaAtas())) return;
      if (falhou.atas) return void (resumo.atas = "falhou há pouco; espera 30 min");
      try {
        resumo.atas = texto(await trabalharNasAtas(resto() - 5_000, log), "lidas");
      } catch (e) {
        resumo.atas = `falhou: ${(e as Error).message}`;
      }
    })(),
  ]);
  resumo.segundos = Math.round((Date.now() - t0) / 1000);
  return resumo;
}
