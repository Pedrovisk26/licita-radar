import { erro, ok, semLogin } from "@/lib/api";
import { usuarioAtual } from "@/lib/sessao";
import { UFS } from "@/lib/constants";
import { precosPraticados } from "@/lib/sources/compras";

/** Chamadas longas (IA, PNCP, Compras.gov.br): até 5 min na Vercel. */
export const maxDuration = 300;

/** Preços praticados no Compras.gov.br para um código do catálogo. */
export async function GET(req: Request) {
  if (!(await usuarioAtual())) return semLogin();
  const p = new URL(req.url).searchParams;
  const tipo = p.get("tipo");
  const codigo = Number(p.get("codigo"));
  const nivel = p.get("nivel") === "item" ? "item" : "pdm";
  const uf = (p.get("uf") ?? "").toUpperCase();
  const meses = Number(p.get("meses")) || 12;
  if ((tipo !== "M" && tipo !== "S") || !Number.isInteger(codigo) || codigo <= 0) return erro("Informe o tipo (M ou S) e o código do catálogo.");
  if (uf && !UFS.some((u) => u.sigla === uf)) return erro("UF inválida.");
  if (![3, 6, 12, 24, 36].includes(meses)) return erro("Período inválido.");
  try {
    return ok(await precosPraticados({ tipo, codigo, nivel, uf: uf || undefined, meses }));
  } catch (e) {
    return erro(`Não foi possível consultar os preços no Compras.gov.br: ${(e as Error).message}`, 502);
  }
}
