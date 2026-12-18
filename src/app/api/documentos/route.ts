import { erro, ok, semLogin } from "@/lib/api";
import { CATEGORIAS_DOCUMENTO } from "@/lib/constants";
import { LIMITE_ARQUIVOS_MB, LIMITE_DOCUMENTOS } from "@/lib/limites";
import { listarDocumentos, salvarDocumento, usoDocumentos } from "@/lib/repo";
import { usuarioAtual } from "@/lib/sessao";

/** Na Vercel o corpo de uma requisição vai até 4,5 MB. */
const LIMITE_MB = 4;

export async function GET() {
  const u = await usuarioAtual();
  if (!u) return semLogin();
  return ok({ documentos: await listarDocumentos(u.id) });
}

const dataOuNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

/** multipart: id?, categoria, nome, descricao, emissor, numero, dataEmissao, validade, arquivo? */
export async function POST(req: Request) {
  const u = await usuarioAtual();
  if (!u) return semLogin();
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
    arquivoNome = arquivo.name.slice(0, 200);
  }

  // Limites do plano grátis: quantidade de documentos e espaço dos arquivos.
  if (!u.admin) {
    const uso = await usoDocumentos(u.id, id ?? 0);
    if (!id && uso.documentos >= LIMITE_DOCUMENTOS) return erro(`O plano grátis guarda até ${LIMITE_DOCUMENTOS} documentos. Exclua os vencidos para cadastrar novos.`, 429);
    if (conteudo && uso.bytes + conteudo.byteLength > LIMITE_ARQUIVOS_MB * 1024 * 1024) {
      return erro(`Os arquivos anexados passariam de ${LIMITE_ARQUIVOS_MB} MB. Exclua arquivos antigos ou comprima o PDF.`, 429);
    }
  }

  const doc = await salvarDocumento(
    u.id,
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
  if (!doc) return erro("Documento não encontrado", 404);
  return ok({ documento: doc });
}
