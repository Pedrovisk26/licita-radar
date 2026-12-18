/**
 * Começa um trabalho de fundo logo depois de responder (after), dentro do tempo máximo da rota.
 * Só pode ser chamado de rotas/ações do Next (que devem exportar `maxDuration = 300`).
 * Se o tempo acabar, o agendador (a cada 10 min) continua de onde parou.
 */
import { after } from "next/server";
import { executarMonitorUsuario } from "./monitor";
import { trabalharNasAtas, trabalharNoIndice } from "./precosPlataformas";

/** Folga para terminar antes do limite da função (300 s na Vercel). */
const PRAZO_MS = 270_000;

/** `monitor`: perfis de um usuário ("Atualizar agora"); sem `perfis`, todos os ativos dele. */
export function agendarTrabalho(oque: { indice?: boolean; atas?: boolean; monitor?: { uid: number; perfis?: number[] } }) {
  const fim = Date.now() + PRAZO_MS;
  after(async () => {
    const ms = () => Math.max(0, fim - Date.now());
    if (oque.monitor) {
      const { uid, perfis } = oque.monitor;
      await executarMonitorUsuario(uid, perfis, { ms: ms() }).catch((e) => console.error("[monitor]", (e as Error).message));
    }
    await Promise.all([
      oque.indice ? trabalharNoIndice(ms()).catch((e) => console.error("[indice]", (e as Error).message)) : null,
      oque.atas ? trabalharNasAtas(ms()).catch((e) => console.error("[atas]", (e as Error).message)) : null,
    ]);
  });
}
