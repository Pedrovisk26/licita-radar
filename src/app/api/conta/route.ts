import { erro, ok, semLogin } from "@/lib/api";
import { getDb } from "@/lib/db";
import { encerrarSessao, usuarioAtual } from "@/lib/sessao";

/**
 * Exclui a conta do usuário logado e todos os dados dele (perfis, CRM, análises, documentos,
 * cotações, links, configurações e sessões: tudo em cascata a partir de usuarios).
 */
export async function DELETE(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const body = await req.json().catch(() => ({}));
  if (String(body?.confirmacao ?? "").trim().toUpperCase() !== "EXCLUIR") return erro("Digite EXCLUIR para confirmar.");
  await encerrarSessao();
  await (await getDb()).prepare("DELETE FROM usuarios WHERE id = ?").run(u.id);
  return ok({ ok: true });
}
