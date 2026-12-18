/**
 * Monitor: executa os perfis, grava os resultados e marca o que é novo.
 * - "Atualizar agora": só os perfis do usuário (vez "monitor:<uid>", andamento visível só para ele).
 * - Agendador (uma vez por dia, veja segundoPlano.ts) e `npm run monitor`: perfis de todos os usuários
 *   (vez "monitor"), começando pelos que estão há mais tempo sem rodar.
 * O resultado da última varredura fica na configuração de cada usuário.
 */
import { executarBusca } from "./search";
import { getConfigUsuario, listarPerfis, listarTodosPerfis, marcarExecucaoPerfil, registrarMatches, setConfigUsuario } from "./repo";
import { comVez, estadoTarefa } from "./tarefas";
import type { Perfil } from "./types";

export interface StatusMonitor {
  rodando: boolean;
  inicio: string | null;
  fim: string | null;
  perfilAtual: string | null;
  concluidos: number;
  total: number;
  resultados: ResultadoPerfil[];
}

type ResultadoPerfil = { perfilId: number; nome: string; encontradas: number; novas: number; erros: string[] };

const CH_ULTIMA = "monitor_ultima_execucao";
const CH_RESULTADOS = "monitor_ultimos_resultados";
const CH_PARCIAIS = "monitor_resultados_parciais";
/** Um perfil é rodado de novo pelo agendador quando a última execução dele tem mais de 20 h. */
const VENCIDO_MS = 20 * 3_600_000;
/** Cada perfil leva até ~1 min: sem esse tempo sobrando, o resto fica para a próxima vez. */
const TEMPO_POR_PERFIL = 60_000;

export async function statusMonitor(uid: number): Promise<StatusMonitor> {
  const e = await estadoTarefa(`monitor:${uid}`);
  if (e.rodando) {
    return {
      rodando: true,
      inicio: e.inicio,
      fim: null,
      perfilAtual: e.etapa,
      concluidos: e.feitas,
      total: e.total,
      resultados: await getConfigUsuario<ResultadoPerfil[]>(uid, CH_PARCIAIS, []),
    };
  }
  return {
    rodando: false,
    inicio: null,
    fim: await getConfigUsuario<string | null>(uid, CH_ULTIMA, null),
    perfilAtual: null,
    concluidos: 0,
    total: 0,
    resultados: await getConfigUsuario<ResultadoPerfil[]>(uid, CH_RESULTADOS, []),
  };
}

export async function executarPerfil(perfil: Perfil) {
  const r = await executarBusca(perfil.filtros);
  const itens = [...r.licitacoes, ...r.diarios].map((l) => ({ id: l.id, termos: l.termosEncontrados ?? [] }));
  const novas = await registrarMatches(perfil.id, itens);
  await marcarExecucaoPerfil(perfil.id);
  return { encontradas: itens.length, novas, erros: r.erros.map((e) => `${e.fonte}: ${e.mensagem}`), resultado: r };
}

async function rodar(p: Perfil): Promise<ResultadoPerfil> {
  try {
    const r = await executarPerfil(p);
    return { perfilId: p.id, nome: p.nome, encontradas: r.encontradas, novas: r.novas, erros: r.erros };
  } catch (e) {
    return { perfilId: p.id, nome: p.nome, encontradas: 0, novas: 0, erros: [(e as Error).message] };
  }
}

const vencido = (p: Perfil) => !p.ultimaExecucao || Date.now() - new Date(p.ultimaExecucao).getTime() > VENCIDO_MS;

/** Algum perfil ativo está sem rodar há mais de 20 h? (o agendador só roda o monitor a partir das 6 h de Brasília) */
export async function monitorDevido(): Promise<boolean> {
  const horaBrasilia = (new Date().getUTCHours() + 21) % 24;
  if (horaBrasilia < 6) return false;
  return (await listarTodosPerfis()).some((p) => p.ativo && vencido(p));
}

/** "Atualizar agora": roda os perfis do usuário (os escolhidos, ou os ativos) por até `ms`. */
export async function executarMonitorUsuario(uid: number, perfilIds?: number[], opts: { ms?: number } = {}): Promise<StatusMonitor> {
  const perfis = (await listarPerfis(uid)).filter((p) => (perfilIds?.length ? perfilIds.includes(p.id) : p.ativo));
  if (!perfis.length) return statusMonitor(uid);
  await comVez(`monitor:${uid}`, opts.ms ?? 270_000, async (vez) => {
    const resultados: ResultadoPerfil[] = [];
    await setConfigUsuario(uid, CH_PARCIAIS, resultados);
    await vez.progresso({ etapa: perfis[0].nome, feitas: 0, total: perfis.length }, true);
    for (const p of perfis) {
      if (!vez.temTempo(TEMPO_POR_PERFIL)) break;
      await vez.progresso({ etapa: p.nome }, true);
      resultados.push(await rodar(p));
      await setConfigUsuario(uid, CH_PARCIAIS, resultados);
      await vez.progresso({ feitas: resultados.length }, true);
    }
    await setConfigUsuario(uid, CH_ULTIMA, new Date().toISOString());
    await setConfigUsuario(uid, CH_RESULTADOS, resultados);
  });
  return statusMonitor(uid);
}

/**
 * Agendador / `npm run monitor`: perfis ativos de todos os usuários por até `ms`, os mais atrasados primeiro.
 * Por padrão só os vencidos (mais de 20 h sem rodar); `todos` roda os ativos; `perfilIds` escolhe.
 */
export async function executarMonitorGeral(opts: { ms?: number; todos?: boolean; perfilIds?: number[] } = {}) {
  const perfis = (await listarTodosPerfis())
    .filter((p) => (opts.perfilIds?.length ? opts.perfilIds.includes(p.id) : p.ativo && (opts.todos || vencido(p))))
    .sort((a, b) => (a.ultimaExecucao ?? "").localeCompare(b.ultimaExecucao ?? ""));
  const feitos: (ResultadoPerfil & { usuarioId: number })[] = [];
  if (!perfis.length) return { rodou: false, resultados: feitos, pendentes: 0 };
  const r = await comVez("monitor", opts.ms ?? 270_000, async (vez) => {
    await vez.progresso({ etapa: perfis[0].nome, feitas: 0, total: perfis.length }, true);
    for (const p of perfis) {
      if (!vez.temTempo(TEMPO_POR_PERFIL)) break;
      await vez.progresso({ etapa: p.nome }, true);
      const res = await rodar(p);
      feitos.push({ ...res, usuarioId: p.usuarioId });
      // Na tela do dono, a última varredura passa a mostrar este perfil com o resultado novo.
      const anteriores = await getConfigUsuario<ResultadoPerfil[]>(p.usuarioId, CH_RESULTADOS, []);
      await setConfigUsuario(p.usuarioId, CH_RESULTADOS, [...anteriores.filter((x) => x.perfilId !== p.id), res]);
      await setConfigUsuario(p.usuarioId, CH_ULTIMA, new Date().toISOString());
      await vez.progresso({ feitas: feitos.length }, true);
    }
  });
  return { rodou: r !== null, resultados: feitos, pendentes: r === null ? perfis.length : perfis.length - feitos.length };
}
