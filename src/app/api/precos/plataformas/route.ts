import { erro, ok, semLogin } from "@/lib/api";
import { usuarioAtual } from "@/lib/sessao";
import { agendarTrabalho } from "@/lib/agendar";
import { UFS } from "@/lib/constants";
import { falhouHaPoucoIndiceOuAtas, precisaIndice, precosPlataformas } from "@/lib/precosPlataformas";

export const maxDuration = 300;

/** Preços praticados no BLL e na BNC (via PNCP) para um termo, a partir do índice. */
export async function GET(req: Request) {
  if (!(await usuarioAtual())) return semLogin();
  const p = new URL(req.url).searchParams;
  const termo = (p.get("termo") ?? "").trim();
  const uf = (p.get("uf") ?? "").toUpperCase();
  const meses = Number(p.get("meses")) || 12;
  if (termo.length < 2) return erro("Informe o que pesquisar no BLL/BNC (ao menos 2 letras).");
  if (uf && !UFS.some((u) => u.sigla === uf)) return erro("UF inválida.");
  if (![3, 6, 12, 24, 36].includes(meses)) return erro("Período inválido.");
  try {
    const r = await precosPlataformas({ termo, uf: uf || undefined, meses });
    // Atas das compras pesquisadas ainda não lidas: começa a ler já (a tela pesquisa de novo sozinha).
    const falhou = await falhouHaPoucoIndiceOuAtas();
    const atas = r.atasPendentes > 0 && !r.indice.atas.rodando && !falhou.atas;
    const indice = !r.indice.rodando && !falhou.indice && (await precisaIndice());
    if (atas || indice) agendarTrabalho({ atas, indice });
    return ok({
      ...r,
      indice: { ...r.indice, rodando: r.indice.rodando || indice, atas: { ...r.indice.atas, rodando: r.indice.atas.rodando || atas } },
    });
  } catch (e) {
    return erro(`Não foi possível consultar os preços do BLL/BNC: ${(e as Error).message}`, 502);
  }
}
