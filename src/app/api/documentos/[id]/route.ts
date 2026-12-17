import { erro, ok } from "@/lib/api";
import { arquivoDoDocumento, excluirDocumento, getDocumento } from "@/lib/repo";

/** Baixa o arquivo do documento */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const doc = await getDocumento(Number(id));
  const conteudo = doc?.arquivoPath ? await arquivoDoDocumento(Number(id)) : null;
  if (!doc || !conteudo) return erro("Arquivo não encontrado", 404);
  const nome = doc.arquivoNome || `documento-${id}`;
  const ext = nome.split(".").pop()?.toLowerCase();
  const tipo = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "application/octet-stream";
  return new Response(new Uint8Array(conteudo), {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nome)}`,
    },
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await excluirDocumento(Number(id));
  return ok({ ok: true });
}
