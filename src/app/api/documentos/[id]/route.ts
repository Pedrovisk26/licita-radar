import { erro, ok, semLogin } from "@/lib/api";
import { arquivoDoDocumento, excluirDocumento, getDocumento } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

/** Baixa o arquivo do documento (só o dono). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const { id } = await ctx.params;
  const doc = await getDocumento(u.id, Number(id));
  const conteudo = doc?.arquivoPath ? await arquivoDoDocumento(u.id, Number(id)) : null;
  if (!doc || !conteudo) return erro("Arquivo não encontrado", 404);
  const nome = doc.arquivoNome || `documento-${id}`;
  const ext = nome.split(".").pop()?.toLowerCase();
  const tipo = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "application/octet-stream";
  return new Response(new Uint8Array(conteudo), {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  const { id } = await ctx.params;
  await excluirDocumento(u.id, Number(id));
  return ok({ ok: true });
}
