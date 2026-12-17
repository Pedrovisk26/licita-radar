/**
 * Pesquisa de preços: catálogo local do Compras.gov.br (para achar o código pelo nome)
 * e consulta dos preços praticados. A API oficial não busca o catálogo por trecho de texto,
 * então ele é baixado (~18 mil códigos, poucos segundos) e atualizado a cada 30 dias.
 */
import { getDb, inserirVarios, transacao } from "./db";
import { getConfig, setConfig } from "./repo";
import { normalizar } from "./text";
import { baixarCatalogo, type NivelCatalogo, type TipoCatalogo } from "./sources/compras";

export interface OpcaoCatalogo {
  tipo: TipoCatalogo;
  codigo: number;
  nivel: NivelCatalogo;
  nome: string;
  classe: string;
}

const CHAVE_DATA = "catalogo_compras_em";
const VALIDADE_MS = 30 * 24 * 60 * 60_000;
const g = globalThis as typeof globalThis & { __catalogoAtualizando?: Promise<void> | null };

async function quantidade(): Promise<number> {
  return (await (await getDb()).prepare("SELECT COUNT(*) AS n FROM catalogo_compras").get<{ n: number }>())?.n ?? 0;
}

async function atualizar() {
  const lista = await baixarCatalogo();
  if (lista.length < 5000) throw new Error(`o catálogo veio incompleto (${lista.length} códigos)`);
  const unicos = Array.from(new Map(lista.map((e) => [`${e.tipo}${e.codigo}`, e])).values());
  await transacao(async (db) => {
    await db.prepare("DELETE FROM catalogo_compras").run();
    await inserirVarios(
      db,
      "catalogo_compras",
      ["tipo", "codigo", "nome", "classe", "busca"],
      unicos.map((e) => [e.tipo, e.codigo, e.nome, e.classe, ` ${normalizar(e.nome)} | ${normalizar(e.classe)} `]),
      "ON CONFLICT (tipo, codigo) DO NOTHING",
    );
  });
  await setConfig(CHAVE_DATA, new Date().toISOString());
}

/** Garante o catálogo local; baixa na primeira vez e a cada 30 dias. Se a atualização falhar, usa a cópia antiga. */
export async function garantirCatalogo(): Promise<{ atualizadoEm: string | null; aviso?: string }> {
  const em = await getConfig<string | null>(CHAVE_DATA, null);
  const n = await quantidade();
  if (n && em && Date.now() - new Date(em).getTime() < VALIDADE_MS) return { atualizadoEm: em };
  try {
    await (g.__catalogoAtualizando ??= atualizar().finally(() => (g.__catalogoAtualizando = null)));
    return { atualizadoEm: await getConfig<string | null>(CHAVE_DATA, null) };
  } catch (e) {
    const msg = `Não foi possível baixar o catálogo do Compras.gov.br: ${(e as Error).message}`;
    if (n) return { atualizadoEm: em, aviso: `${msg}. Usando a cópia de ${em ? new Date(em).toLocaleDateString("pt-BR") : "antes"}.` };
    throw new Error(msg);
  }
}

/** Termos comuns no mercado que o catálogo oficial escreve de outro jeito. */
const SINONIMOS: [RegExp, string][] = [
  [/\bcftv\b/, "circuito fechado"],
  [/\bno break\b/, "nobreak"],
  [/\bcabo utp\b|\butp\b/, "cabo rede"],
  [/\bsplit\b/, "ar condicionado"],
];

const STOP = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "em", "para", "com", "por", "no", "na", "nos", "nas", "tipo"]);

/** Radical que casa singular/plural e masculino/feminino: câmeras → camer, instalações → instalac, disjuntores → disjuntor. */
function radical(p: string): string {
  if (p.length <= 4) return p;
  let r = p;
  if (/coes$|cao$/.test(r)) return r.replace(/(oes|ao)$/, "");
  if (/(r|z)es$/.test(r)) r = r.slice(0, -2);
  else if (/ais$/.test(r)) r = r.slice(0, -1);
  else if (/s$/.test(r)) r = r.slice(0, -1);
  if (r.length > 4 && /[ao]$/.test(r)) r = r.slice(0, -1);
  return r;
}

/** A busca normalizada e as suas formas com sinônimos (cftv → circuito fechado…). */
export function variantes(q: string): string[] {
  const n = normalizar(q);
  const out = [n];
  for (const [re, troca] of SINONIMOS) if (re.test(n)) out.push(n.replace(re, troca));
  return out;
}

/** Radicais das palavras relevantes de uma busca já normalizada (sem preposições). */
export const radicaisDe = (v: string) => v.split(" ").filter((p) => p && !STOP.has(p)).map(radical);

/**
 * O texto (já normalizado) traz todas as palavras logo no começo, onde fica o nome do item?
 * Evita casar "câmera" com um notebook cuja especificação cita "câmera integrada" no meio.
 */
export function casaNoInicio(radicais: string[], texto: string, janela = 12): boolean {
  const inicio = texto
    .split(" ")
    .filter((p) => p && !STOP.has(p))
    .slice(0, janela);
  return radicais.every((r) => inicio.some((p) => (r.length <= 3 ? p === r : p.startsWith(r))));
}

/** Busca no catálogo local por trecho do nome (todas as palavras, em qualquer ordem) ou pelo código. */
export async function buscarNoCatalogo(q: string, limite = 40): Promise<OpcaoCatalogo[]> {
  const db = await getDb();
  const linha = (r: { tipo: TipoCatalogo; codigo: number; nome: string; classe: string | null }): OpcaoCatalogo => ({
    tipo: r.tipo,
    codigo: r.codigo,
    nivel: r.tipo === "M" ? "pdm" : "item",
    nome: r.nome,
    classe: r.classe ?? "",
  });

  const codigo = q.trim().match(/^\d{1,9}$/) ? Number(q.trim()) : null;
  if (codigo) {
    const achados = (await db.prepare("SELECT tipo, codigo, nome, classe FROM catalogo_compras WHERE codigo = ?").all<Parameters<typeof linha>[0]>(codigo)).map(linha);
    // Códigos de item CATMAT (ex.: 604559) não estão na cópia local, que guarda as famílias (PDM).
    return [...achados, { tipo: "M", codigo, nivel: "item", nome: `Item de material CATMAT ${codigo}`, classe: "Código digitado" }];
  }

  // principal: o nome tem a 1ª palavra da busca (em "câmera IP bullet 4MP" o item é a câmera).
  type Achado = { o: OpcaoCatalogo; nota: number; acertos: number; principal: boolean };
  const ordenar = (m: Map<string, Achado>) =>
    Array.from(m.values())
      .sort((a, b) => b.acertos - a.acertos || Number(b.principal) - Number(a.principal) || a.nota - b.nota || a.o.nome.length - b.o.nome.length || a.o.nome.localeCompare(b.o.nome))
      .slice(0, limite)
      .map((x) => x.o);
  const guardar = (m: Map<string, Achado>, r: Parameters<typeof linha>[0], v: string, radicais: string[]) => {
    const nome = ` ${normalizar(r.nome)} `;
    const acertos = radicais.filter((x) => nome.includes(` ${x}`) || ` ${normalizar(r.classe)} `.includes(` ${x}`)).length;
    const principal = nome.includes(` ${radicais[0]}`);
    // 0: nome começa pela busca; 1: todas as palavras no nome; 2: achou com ajuda da classe.
    const nota = nome.startsWith(` ${v}`) ? 0 : radicais.every((x) => nome.includes(` ${x}`)) ? 1 : 2;
    const chave = `${r.tipo}${r.codigo}`;
    const atual = m.get(chave);
    if (!atual || acertos > atual.acertos || (acertos === atual.acertos && nota < atual.nota)) m.set(chave, { o: linha(r), nota, acertos, principal });
  };

  // 1ª tentativa: todas as palavras.
  const exatos = new Map<string, Achado>();
  const consultas = variantes(q)
    .map((v) => ({ v, radicais: v.split(" ").filter((p) => p && !STOP.has(p)).map(radical) }))
    .filter((c) => c.radicais.length);
  for (const { v, radicais } of consultas) {
    const sql = `SELECT tipo, codigo, nome, classe FROM catalogo_compras WHERE ${radicais.map(() => "busca LIKE ?").join(" AND ")} LIMIT 400`;
    for (const r of await db.prepare(sql).all<Parameters<typeof linha>[0]>(...radicais.map((x) => `% ${x}%`))) guardar(exatos, r, v, radicais);
  }
  if (exatos.size) return ordenar(exatos);

  // 2ª tentativa (textos longos, com especificação: "câmera IP bullet 4MP"): fica com o que casa mais palavras.
  const parciais = new Map<string, Achado>();
  for (const { v, radicais } of consultas) {
    const uteis = radicais.filter((x) => x.length >= 3 && !/\d/.test(x)).slice(0, 8);
    if (!uteis.length) continue;
    const sql = `SELECT tipo, codigo, nome, classe FROM catalogo_compras WHERE ${uteis.map(() => "busca LIKE ?").join(" OR ")} LIMIT 2000`;
    for (const r of await db.prepare(sql).all<Parameters<typeof linha>[0]>(...uteis.map((x) => `% ${x}%`))) guardar(parciais, r, v, uteis);
  }
  const melhor = Math.max(0, ...Array.from(parciais.values()).map((x) => x.acertos));
  for (const [k, x] of parciais) if (x.acertos < melhor) parciais.delete(k);
  return ordenar(parciais);
}
