import { erro, ok } from "@/lib/api";
import { contagemPorPerfil, listarPerfis, salvarPerfil } from "@/lib/repo";

export async function GET() {
  return ok({ perfis: await listarPerfis(), contagem: await contagemPorPerfil() });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.nome?.trim()) return erro("Dê um nome ao perfil.");
  if (!body.filtros?.termos?.length && !body.filtros?.ufs?.length) return erro("O perfil precisa de ao menos um termo ou UF.");
  const perfil = await salvarPerfil({
    id: body.id ? Number(body.id) : undefined,
    nome: String(body.nome).trim(),
    descricao: String(body.descricao ?? ""),
    cor: String(body.cor ?? "blue"),
    filtros: body.filtros,
    ativo: body.ativo !== false,
  });
  return ok({ perfil });
}
