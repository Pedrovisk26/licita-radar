/** Utilitários de texto e formatação (usados no servidor e no navegador). */

export function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function normalizar(s: string | null | undefined): string {
  return semAcento(String(s ?? ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Radical simples em português: corta as últimas letras para casar singular/plural/gênero. */
function radical(palavra: string): string {
  if (palavra.length <= 4) return palavra;
  const corte = palavra.length >= 8 ? 3 : 2;
  return palavra.slice(0, Math.max(4, palavra.length - corte));
}

const STOP = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "em", "para", "com", "por", "no", "na", "nos", "nas"]);

/**
 * Verifica se um termo aparece no texto. Todas as palavras relevantes do termo
 * precisam aparecer (em qualquer ordem), aceitando variações de plural/gênero.
 */
export function termoNoTexto(termo: string, textoNormalizado: string): boolean {
  const palavras = normalizar(termo.replace(/"/g, ""))
    .split(" ")
    .filter((p) => p && !STOP.has(p));
  if (!palavras.length) return false;
  const tokens = textoNormalizado.split(" ");
  return palavras.every((p) => {
    if (p.length <= 4) return tokens.includes(p);
    const r = radical(p);
    return tokens.some((t) => t.startsWith(r));
  });
}

/** Exclusões: comparação por trecho, sem acento (ex.: "odontológ" corta "odontológico"). */
export function contemExclusao(textoNormalizado: string, excluir: string[]): string | null {
  const alvo = ` ${textoNormalizado} `;
  for (const e of excluir) {
    const n = normalizar(e);
    if (n && alvo.includes(` ${n}`)) return e;
  }
  return null;
}

/** Divide o texto em partes marcando onde os termos aparecem (para destacar na tela). */
export function destacar(texto: string, termos: string[]): { t: string; m: boolean }[] {
  if (!texto) return [];
  const palavras = Array.from(
    new Set(
      termos
        .flatMap((t) => normalizar(t.replace(/"/g, "")).split(" "))
        .filter((p) => p && !STOP.has(p) && p.length >= 3)
        .map((p) => (p.length <= 4 ? p : radical(p))),
    ),
  );
  if (!palavras.length) return [{ t: texto, m: false }];
  const partes: { t: string; m: boolean }[] = [];
  const re = /([\p{L}\p{N}]+)|([^\p{L}\p{N}]+)/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    const pedaco = m[0];
    let marca = false;
    if (m[1]) {
      const n = normalizar(pedaco);
      marca = palavras.some((p) => (p.length <= 4 ? n === p : n.startsWith(p)));
    }
    const ultimo = partes[partes.length - 1];
    if (ultimo && ultimo.m === marca) ultimo.t += pedaco;
    else partes.push({ t: pedaco, m: marca });
  }
  return partes;
}

/** "reforma, \"projeto executivo\"; pintura" -> ["reforma", "\"projeto executivo\"", "pintura"] */
export function parseTermos(entrada: string): string[] {
  return entrada
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export const brl = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v)
    ? "—"
    : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

export function brlCurto(v: number | null | undefined): string {
  if (!v) return "—";
  if (v >= 1_000_000_000) return `R$ ${(v / 1_000_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`;
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (v >= 10_000) return `R$ ${(v / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return brl(v);
}

/** Datas do PNCP vêm sem fuso (horário de Brasília). */
export function parseData(s: string | null | undefined): Date | null {
  if (!s) return null;
  let iso = String(s).trim();
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso += "T00:00:00";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(iso)) iso = iso.replace(/(\.\d{3})\d+$/, "$1") + "-03:00";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dataBR(s: string | null | undefined, comHora = false): string {
  const d = parseData(s);
  if (!d) return "—";
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(comHora ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

/** Dias (fracionados) até a data; negativo se já passou. */
export function diasAte(s: string | null | undefined): number | null {
  const d = parseData(s);
  if (!d) return null;
  return (d.getTime() - Date.now()) / 86_400_000;
}

export function prazoTexto(s: string | null | undefined): string {
  const dias = diasAte(s);
  if (dias === null) return "";
  if (dias < 0) {
    const p = Math.abs(dias);
    return p < 1 ? "encerrou hoje" : `encerrou há ${Math.round(p)} dia${Math.round(p) === 1 ? "" : "s"}`;
  }
  if (dias < 1) {
    const h = Math.max(1, Math.round(dias * 24));
    return `em ${h} hora${h === 1 ? "" : "s"}`;
  }
  const n = Math.floor(dias);
  return `em ${n} dia${n === 1 ? "" : "s"}`;
}

export function hojeISO(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

export function cnpjFormatado(c: string | null | undefined): string {
  const d = String(c ?? "").replace(/\D/g, "");
  if (d.length !== 14) return c ?? "";
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

/* ---------- Valor por extenso (propostas) ---------- */

const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CENTENAS[c]);
  if (r) {
    if (r < 20) partes.push(UNIDADES[r]);
    else {
      const d = Math.floor(r / 10);
      const u = r % 10;
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return "zero";
  const grupos: [number, string, string][] = [
    [1_000_000_000, "bilhão", "bilhões"],
    [1_000_000, "milhão", "milhões"],
    [1_000, "mil", "mil"],
    [1, "", ""],
  ];
  const partes: string[] = [];
  let resto = n;
  for (const [base, sing, plur] of grupos) {
    const q = Math.floor(resto / base);
    resto = resto % base;
    if (!q) continue;
    if (base === 1000) partes.push(q === 1 ? "mil" : `${ate999(q)} mil`);
    else if (base === 1) partes.push(ate999(q));
    else partes.push(`${ate999(q)} ${q === 1 ? sing : plur}`);
  }
  if (partes.length === 1) return partes[0];
  const ultimo = partes[partes.length - 1];
  const ultimoValor = n % 1000;
  const conectorE = ultimoValor > 0 && (ultimoValor < 100 || ultimoValor % 100 === 0);
  return partes.slice(0, -1).join(", ") + (conectorE ? " e " : ", ") + ultimo;
}

export function valorPorExtenso(valor: number): string {
  const centavosTotal = Math.round(Math.abs(valor) * 100);
  const reais = Math.floor(centavosTotal / 100);
  const centavos = centavosTotal % 100;
  const partes: string[] = [];
  if (reais > 0) {
    const ext = inteiroPorExtenso(reais);
    const de = reais >= 1_000_000 && reais % 1_000_000 === 0 ? " de" : "";
    partes.push(`${ext}${de} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos > 0) partes.push(`${inteiroPorExtenso(centavos)} centavo${centavos === 1 ? "" : "s"}`);
  if (!partes.length) return "zero real";
  return partes.join(" e ");
}
