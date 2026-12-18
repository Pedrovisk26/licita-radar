import { erro, ok, semLogin } from "@/lib/api";
import { usuarioAtual } from "@/lib/sessao";
import { buscarNoCatalogo, garantirCatalogo } from "@/lib/precos";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

/** Busca o código do catálogo do Compras.gov.br pelo nome (ex.: "câmera", "reforma predial"). */
export async function GET(req: Request) {
  if (!(await usuarioAtual())) return semLogin();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) return erro("Digite ao menos 2 letras.");
  try {
    const { atualizadoEm, aviso } = await garantirCatalogo();
    return ok({ opcoes: await buscarNoCatalogo(q), atualizadoEm, aviso: aviso ?? null });
  } catch (e) {
    return erro((e as Error).message, 502);
  }
}
