import { erro, ok, semLogin } from "@/lib/api";
import { usuarioAtual } from "@/lib/sessao";
import { compraNoPncp } from "@/lib/sources/compras";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

/** Link da compra no PNCP a partir do idCompra do Compras.gov.br. */
export async function GET(req: Request) {
  if (!(await usuarioAtual())) return semLogin();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^\d{10,20}$/.test(id)) return erro("Compra inválida.");
  try {
    const c = await compraNoPncp(id);
    if (!c) return erro("Esta compra não foi encontrada no PNCP. Procure pelo órgão (UASG) e número no Compras.gov.br.", 404);
    return ok({ linkPncp: `https://pncp.gov.br/app/editais/${c.cnpj}/${c.ano}/${c.seq}`, numeroControle: c.numeroControle });
  } catch (e) {
    return erro((e as Error).message, 502);
  }
}
