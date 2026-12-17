import { erro, ok } from "@/lib/api";
import { CATEGORIAS_DOCUMENTO } from "@/lib/constants";
import { listarDocumentos, salvarDocumento } from "@/lib/repo";

/** Na Vercel o corpo de uma requisição vai até 4,5 MB. */
const LIMITE_MB = 4;

export async function GET() {
  return ok({ documentos: await listarDocumentos() });
}

const dataOuNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

/** multipart: id?, categoria, nome, descricao, emissor, numero, dataEmissao, validade, arquivo? */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return erro(`Formulário inválido (o arquivo pode ter mais de ${LIMITE_MB} MB)`);
  const categoria = String(form.get("categoria") || "");
  if (!CATEGORIAS_DOCUMENTO.some((c) => c.id === categoria)) return erro("Categoria inválida");
  const nome = String(form.get("nome") || "").trim();
  if (!nome) return erro("Informe o nome do documento");
  const id = form.get("id") ? Number(form.get("id")) : undefined;

  let arquivoNome: string | null = null;
  let conteudo: Uint8Array | undefined;
  const arquivo = form.get("arquivo");
  if (arquivo instanceof File && arquivo.size > 0) {
    if (arquivo.size > LIMITE_MB * 1024 * 1024) return erro(`Arquivo acima de ${LIMITE_MB} MB: comprima o PDF antes de enviar`);
    conteudo = new Uint8Array(await arquivo.arrayBuffer());
    arquivoNome = arquivo.name;
  }

  const doc = await salvarDocumento(
    {
      id,
      categoria,
      nome,
      descricao: String(form.get("descricao") || ""),
      emissor: String(form.get("emissor") || ""),
      numero: String(form.get("numero") || ""),
      dataEmissao: dataOuNull(form.get("dataEmissao")),
      validade: dataOuNull(form.get("validade")),
      arquivoNome,
      // Só marca que há arquivo (ele fica no banco, em documento_arquivos).
      arquivoPath: conteudo ? `banco:${arquivoNome}` : null,
    },
    conteudo,
  );
  return ok({ documento: doc });
}
