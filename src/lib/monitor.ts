/**
 * Monitor: executa os perfis ativos, grava os resultados e marca o que é novo.
 * Disparado pelo botão "Atualizar agora", pelo agendador (uma vez por dia, veja segundoPlano.ts)
 * ou pelo script `npm run monitor`. O andamento fica no banco (tabela tarefas) para a tela acompanhar.
 */
import { executarBusca } from "./search";
import { listarPerfis, marcarExecucaoPerfil, registrarMatches, setConfig, getConfig } from "./repo";
import { comVez, estadoTarefa } from "./tarefas";
import type { Perfil } from "./types";

export interface StatusMonitor {
  rodando: boolean;
  inicio: string | null;
  fim: string | null;
  perfilAtual: string | null;
  concluidos: number;
  total: number;
  resultados: { perfilId: number; nome: string; encontradas: number; novas: number; erros: string[] }[];
}

const CH_ULTIMA = "monitor_ultima_execucao";
const CH_RESULTADOS = "monitor_ultimos_resultados";
const CH_PARCIAIS = "monitor_resultados_parciais";
/** Um perfil é rodado de novo pelo agendador quando a última execução dele tem mais de 20 h. */
const VENCIDO_MS = 20 * 3_600_000;

export async function statusMonitor(): Promise<StatusMonitor> {
  const e = await estadoTarefa("monitor");
  if (e.rodando) {
    return {
      rodando: true,
      inicio: e.inicio,
      fim: null,
      perfilAtual: e.etapa,
      concluidos: e.feitas,
      total: e.total,
      resultados: await getConfig<StatusMonitor["resultados"]>(CH_PARCIAIS, []),
    };
  }
  return {
    rodando: false,
    inicio: null,
    fim: await getConfig<string | null>(CH_ULTIMA, null),
    perfilAtual: null,
    concluidos: 0,
    total: 0,
    resultados: await getConfig<StatusMonitor["resultados"]>(CH_RESULTADOS, []),
  };
}

export async function executarPerfil(perfil: Perfil) {
  const r = await executarBusca(perfil.filtros);
  const itens = [...r.licitacoes, ...r.diarios].map((l) => ({ id: l.id, termos: l.termosEncontrados ?? [] }));
  const novas = await registrarMatches(perfil.id, itens);
  await marcarExecucaoPerfil(perfil.id);
  return { encontradas: itens.length, novas, erros: r.erros.map((e) => `${e.fonte}: ${e.mensagem}`), resultado: r };
}

const vencido = (p: Perfil) => !p.ultimaExecucao || Date.now() - new Date(p.ultimaExecucao).getTime() > VENCIDO_MS;

/** Algum perfil ativo está sem rodar há mais de 20 h? (o agendador só roda o monitor a partir das 6 h de Brasília) */
export async function monitorDevido(): Promise<boolean> {
  const horaBrasilia = (new Date().getUTCHours() + 21) % 24;
  if (horaBrasilia < 6) return false;
  return (await listarPerfis()).some((p) => p.ativo && vencido(p));
}

/**
 * Roda os perfis (os escolhidos, ou os ativos) por até `ms`. Com `soVencidos`, só os que não rodam
 * há mais de 20 h (uso do agendador). Se outra execução já estiver rodando, só devolve o andamento.
 */
export async function executarMonitor(perfilIds?: number[], opts: { ms?: number; soVencidos?: boolean } = {}): Promise<StatusMonitor> {
  const todos = await listarPerfis();
  const perfis = todos.filter((p) => (perfilIds?.length ? perfilIds.includes(p.id) : p.ativo && (!opts.soVencidos || vencido(p))));
  if (!perfis.length) return statusMonitor();
  await comVez("monitor", opts.ms ?? 270_000, async (vez) => {
    const resultados: StatusMonitor["resultados"] = [];
    await setConfig(CH_PARCIAIS, resultados);
    await vez.progresso({ etapa: perfis[0].nome, feitas: 0, total: perfis.length }, true);
    for (const p of perfis) {
      // Cada perfil leva até ~1 min; sem tempo, o resto fica para a próxima vez do agendador.
      if (!vez.temTempo(60_000)) break;
      await vez.progresso({ etapa: p.nome }, true);
      try {
        const r = await executarPerfil(p);
        resultados.push({ perfilId: p.id, nome: p.nome, encontradas: r.encontradas, novas: r.novas, erros: r.erros });
      } catch (e) {
        resultados.push({ perfilId: p.id, nome: p.nome, encontradas: 0, novas: 0, erros: [(e as Error).message] });
      }
      await setConfig(CH_PARCIAIS, resultados);
      await vez.progresso({ feitas: resultados.length }, true);
    }
    await setConfig(CH_ULTIMA, new Date().toISOString());
    await setConfig(CH_RESULTADOS, resultados);
  });
  return statusMonitor();
}
