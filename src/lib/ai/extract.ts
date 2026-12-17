/**
 * Extração de conteúdo de editais e anexos (PDF, DOCX, ZIP, TXT/HTML).
 * Padrão: extrair o texto (barato e cabe muito mais conteúdo). PDFs escaneados
 * (sem texto) são enviados como PDF para a IA ler as imagens das páginas.
 */
import { unzipSync } from "fflate";

export interface ParteDocumento {
  nome: string;
  modo: "texto" | "pdf";
  texto?: string;
  base64?: string;
  paginas?: number;
  caracteres?: number;
  observacao?: string;
}

const LIMITE_PDF_NATIVO_BYTES = 20 * 1024 * 1024;
const LIMITE_PDF_NATIVO_PAGINAS = 150;

function extensao(nome: string) {
  return (nome.split(".").pop() || "").toLowerCase();
}

function tipoPorAssinatura(b: Uint8Array): "pdf" | "zip" | "rar" | "7z" | null {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "pdf";
  if (b[0] === 0x50 && b[1] === 0x4b) return "zip";
  if (b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72) return "rar";
  if (b[0] === 0x37 && b[1] === 0x7a) return "7z";
  return null;
}

async function textoPdf(bytes: Uint8Array): Promise<{ texto: string; paginas: number }> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const texto = text
    .map((t, i) => `\n[Página ${i + 1}]\n${t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()}`)
    .join("\n");
  return { texto, paginas: totalPages };
}

async function textoDocx(bytes: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  const r = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return r.value;
}

function textoHtml(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>|<\/p>|<\/tr>|<\/li>|<\/h\d>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

function decodificarTexto(bytes: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  // Muitos sistemas públicos ainda geram arquivos em Latin-1
  if (utf8.includes("�")) return new TextDecoder("latin1").decode(bytes);
  return utf8;
}

export async function extrairConteudo(nome: string, bytes: Uint8Array, profundidade = 0): Promise<ParteDocumento[]> {
  const ext = extensao(nome);
  const assinatura = tipoPorAssinatura(bytes);

  if (assinatura === "pdf" || ext === "pdf") {
    try {
      const { texto, paginas } = await textoPdf(bytes);
      const util = texto.replace(/\[Página \d+\]|\s+/g, "");
      if (util.length / Math.max(paginas, 1) >= 120) {
        return [{ nome, modo: "texto", texto, paginas, caracteres: texto.length }];
      }
      // Pouco texto: provavelmente digitalizado — manda o PDF para leitura visual
      if (bytes.byteLength <= LIMITE_PDF_NATIVO_BYTES && paginas <= LIMITE_PDF_NATIVO_PAGINAS) {
        return [{ nome, modo: "pdf", base64: Buffer.from(bytes).toString("base64"), paginas, observacao: "PDF digitalizado: enviado para leitura visual" }];
      }
      return [{ nome, modo: "texto", texto, paginas, caracteres: texto.length, observacao: "PDF digitalizado grande demais para leitura visual; texto pode estar incompleto" }];
    } catch (e) {
      if (bytes.byteLength <= LIMITE_PDF_NATIVO_BYTES) {
        return [{ nome, modo: "pdf", base64: Buffer.from(bytes).toString("base64"), observacao: `Texto não extraído (${(e as Error).message}); enviado como PDF` }];
      }
      return [{ nome, modo: "texto", texto: "", observacao: `Não foi possível ler o PDF: ${(e as Error).message}` }];
    }
  }

  if (assinatura === "zip" && ext !== "docx" && ext !== "xlsx" && ext !== "odt") {
    if (profundidade > 1) return [];
    let arquivos: Record<string, Uint8Array>;
    try {
      arquivos = unzipSync(bytes);
    } catch (e) {
      return [{ nome, modo: "texto", texto: "", observacao: `ZIP ilegível: ${(e as Error).message}` }];
    }
    const partes: ParteDocumento[] = [];
    const ordenados = Object.entries(arquivos)
      .filter(([n, b]) => b.byteLength > 0 && !n.endsWith("/") && !n.split("/").pop()!.startsWith("."))
      .sort(([a], [b]) => a.localeCompare(b));
    for (const [n, b] of ordenados) {
      const e = extensao(n);
      if (!["pdf", "docx", "txt", "html", "htm", "zip", "csv", "xml"].includes(e)) {
        partes.push({ nome: `${nome} › ${n}`, modo: "texto", texto: "", observacao: `Formato .${e} ignorado` });
        continue;
      }
      partes.push(...(await extrairConteudo(`${nome} › ${n}`, b, profundidade + 1)));
    }
    return partes;
  }

  if (ext === "docx" || (assinatura === "zip" && ext === "docx")) {
    try {
      const texto = await textoDocx(bytes);
      return [{ nome, modo: "texto", texto, caracteres: texto.length }];
    } catch (e) {
      return [{ nome, modo: "texto", texto: "", observacao: `DOCX ilegível: ${(e as Error).message}` }];
    }
  }

  if (assinatura === "rar" || assinatura === "7z") {
    return [{ nome, modo: "texto", texto: "", observacao: "Arquivo RAR/7z não suportado — extraia e envie os PDFs" }];
  }

  if (["txt", "csv", "xml", "json", "md"].includes(ext)) {
    const texto = decodificarTexto(bytes);
    return [{ nome, modo: "texto", texto, caracteres: texto.length }];
  }

  if (["html", "htm"].includes(ext)) {
    const texto = textoHtml(decodificarTexto(bytes));
    return [{ nome, modo: "texto", texto, caracteres: texto.length }];
  }

  if (["doc", "xls", "xlsx", "odt", "ods"].includes(ext)) {
    return [{ nome, modo: "texto", texto: "", observacao: `Formato .${ext} não suportado — salve como PDF ou DOCX` }];
  }

  // Desconhecido: tenta como texto se parecer texto
  const amostra = decodificarTexto(bytes.slice(0, 4000));
  if (/^[\x09\x0a\x0d\x20-\x7e -ſ]*$/.test(amostra.slice(0, 2000))) {
    const texto = decodificarTexto(bytes);
    return [{ nome, modo: "texto", texto, caracteres: texto.length }];
  }
  return [{ nome, modo: "texto", texto: "", observacao: "Formato não reconhecido" }];
}
