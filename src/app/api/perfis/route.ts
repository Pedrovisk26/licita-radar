import { erro, ok, semLogin } from "@/lib/api";
import { LIMITE_PERFIS_ATIVOS } from "@/lib/limites";
import { contagemPorPerfil, listarPerfis, salvarPerfil } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

export async function GET() {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  return ok({ perfis: await listarPerfis(u.id), contagem: await contagemPorPerfil(u.id) });
}

export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => null);
  if (!body?.nome?.trim()) return erro("Dê um nome ao perfil.");
  if (!body.filtros?.termos?.length && !body.filtros?.ufs?.length) return erro("O perfil precisa de ao menos um termo ou UF.");
  const id = body.id ? Number(body.id) : undefined;
  const ativo = body.ativo !== false;
  if (ativo && !u.admin) {
    const ativos = (await listarPerfis(u.id)).filter((p) => p.ativo && p.id !== id).length;
    if (ativos >= LIMITE_PERFIS_ATIVOS) return erro(`O plano grátis permite até ${LIMITE_PERFIS_ATIVOS} perfis ativos. Desative um para ativar outro.`, 429);
  }
  const perfil = await salvarPerfil(u.id, {
    id,
    nome: String(body.nome).trim().slice(0, 120),
    descricao: String(body.descricao ?? "").slice(0, 500),
    cor: String(body.cor ?? "blue"),
    filtros: body.filtros,
    ativo,
  });
  if (!perfil) return erro("Perfil não encontrado", 404);
  return ok({ perfil });
}
