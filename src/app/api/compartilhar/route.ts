import { baseUrl, erro, ok, semLogin } from "@/lib/api";
import { obterLicitacao } from "@/lib/licitacoes";
import { criarCompartilhamento, revogarCompartilhamento } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => ({}));
  const lic = await obterLicitacao(String(body.licitacaoId || ""));
  if (!lic) return erro("Licitação não encontrada", 404);
  const token = await criarCompartilhamento(u.id, lic.id);
  return ok({ token, url: `${baseUrl(req)}/compartilhar/${token}` });
}

export async function DELETE(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const id = new URL(req.url).searchParams.get("licitacaoId");
  if (!id) return erro("licitacaoId obrigatório");
  await revogarCompartilhamento(u.id, id);
  return ok({ ok: true });
}
