import { erro, ok } from "@/lib/api";
import { agendarTrabalho } from "@/lib/agendar";
import { UFS } from "@/lib/constants";
import { falhouHaPoucoIndiceOuAtas, incluirUfNoIndice, precisaIndice, statusIndice, type StatusIndice } from "@/lib/precosPlataformas";

export const maxDuration = 300;

/** Começa (depois de responder) o que estiver pendente e devolve a situação já marcando como "rodando". */
async function continuarSePreciso(st: StatusIndice, forcarIndice = false): Promise<StatusIndice> {
  const falhou = await falhouHaPoucoIndiceOuAtas();
  const indice = !st.rodando && (forcarIndice || (!falhou.indice && (await precisaIndice())));
  const atas = !st.atas.rodando && !falhou.atas && st.atas.pendentes > 0;
  if (indice || atas) agendarTrabalho({ indice, atas });
  return {
    ...st,
    rodando: st.rodando || indice,
    etapa: indice ? "começando…" : st.etapa,
    atas: { ...st.atas, rodando: st.atas.rodando || atas },
  };
}

/** Situação do índice do BLL/BNC (e atualiza se estiver velho). */
export async function GET() {
  return ok(await continuarSePreciso(await statusIndice()));
}

/** Inclui uma UF no índice e começa a ler as compras dela. */
export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => ({}))) as { uf?: string };
  const uf = String(corpo.uf ?? "").toUpperCase();
  if (!UFS.some((u) => u.sigla === uf)) return erro("UF inválida.");
  return ok(await continuarSePreciso(await incluirUfNoIndice(uf), true));
}
