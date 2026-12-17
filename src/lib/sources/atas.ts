/**
 * Atas de sessão e propostas das compras do BLL Compras e da BNC (Bolsa Nacional de Compras).
 *
 * O PNCP só recebe o vencedor de cada item. Os demais participantes (com o lance final de cada um),
 * os desclassificados e os inabilitados ficam nos relatórios que a própria plataforma publica na
 * página do processo, sem login: "ATA DE SESSÃO" e "PROPOSTAS DO PROCESSO". É assim que os bancos
 * de preços pagos montam a "mediana das propostas finais": lendo as atas de cada portal.
 *
 * Caminho (o mesmo do navegador, na aba "Relatórios"; nada aqui passa por captcha):
 *  1. linkSistemaOrigem da compra no PNCP → https://bllcompras.com/Process/ProcessView?param1=…
 *  2. a página traz o código interno do processo → /Process/ProcessReport?param1=… (lista dos relatórios)
 *  3. os PDFs ficam num armazenamento público (…blob.core.windows.net/processreports/…)
 *
 * Os PDFs são gerados pela plataforma sempre no mesmo leiaute, então são lidos pela posição do texto.
 */
import { getDocumentProxy } from "unpdf";
import { baixarArquivo, buscarComRetry, HttpErro } from "../http";
import { normalizar } from "../text";

const HOSTS = new Set(["bllcompras.com", "www.bllcompras.com", "bnccompras.com", "www.bnccompras.com"]);
/** Um pedido por segundo em cada servidor das plataformas; os PDFs (Azure) aguentam mais. */
const INTERVALO_MS = 1_000;
const INTERVALO_ARQUIVOS_MS = 300;
const LIMITE_PDF = 15 * 1024 * 1024;

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const g = globalThis as typeof globalThis & { __vezPorHost?: Map<string, number> };
const vezes = (g.__vezPorHost ??= new Map());

/** Reserva o próximo horário livre do servidor (vale para vários pedidos em paralelo). */
async function suaVez(host: string, intervalo: number) {
  const agora = Date.now();
  const hora = Math.max(agora, (vezes.get(host) ?? 0) + intervalo);
  vezes.set(host, hora);
  if (hora > agora) await espera(hora - agora);
}

export const ehLinkDePlataforma = (link: string | null | undefined) => {
  try {
    return Boolean(link) && HOSTS.has(new URL(link!).hostname) && /param1=/.test(link!);
  } catch {
    return false;
  }
};

/* ------------------------------ Lista de relatórios ------------------------------ */

export interface Relatorio {
  nome: string;
  url: string;
  /** dd/mm/aaaa hh:mm:ss, como a plataforma mostra. */
  geradoEm: string | null;
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const textoHtml = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, n) => ENTIDADES[n] ?? m)
    .replace(/\s+/g, " ")
    .trim();

/**
 * Relatórios públicos do processo. null = a página do processo não existe mais (ou mudou de formato);
 * [] = ainda não há relatórios (sessão não aconteceu).
 */
export async function relatoriosDoProcesso(linkOrigem: string): Promise<Relatorio[] | null> {
  if (!ehLinkDePlataforma(linkOrigem)) return null;
  const u = new URL(linkOrigem);
  let param = linkOrigem.slice(linkOrigem.indexOf("param1=") + 7).split("&")[0];
  try {
    param = decodeURIComponent(param);
  } catch {
    /* já está cru */
  }
  const base = `https://${u.hostname}`;

  await suaVez(u.hostname, INTERVALO_MS);
  const pag = await buscarComRetry(`${base}/Process/ProcessView?param1=${encodeURIComponent(param)}`, { accept: "text/html", tentativas: 3, timeoutMs: 30_000 });
  if (!pag.ok) throw new HttpErro(`HTTP ${pag.status} na página do processo`, pag.status);
  const html = await pag.text();
  const id = html.match(/'ProcessReport',\s*\['([^']+)'/)?.[1];
  if (!id) return null;

  await suaVez(u.hostname, INTERVALO_MS);
  const r = await buscarComRetry(`${base}/Process/ProcessReport?param1=${encodeURIComponent(id)}`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
    tentativas: 3,
    timeoutMs: 30_000,
  });
  if (!r.ok) throw new HttpErro(`HTTP ${r.status} nos relatórios do processo`, r.status);
  const j = (await r.json()) as { modal?: string; html?: string };
  if (j.modal === "error") throw new HttpErro(`A plataforma recusou a lista de relatórios: ${textoHtml(j.html ?? "").slice(0, 120)}`);
  const lista: Relatorio[] = [];
  for (const m of (j.html ?? "").matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>[\s\S]*?<\/td>\s*<td>([\s\S]*?)<\/td>\s*<td[^>]*>\s*<a href="(https:\/\/[^"]+\.pdf)"/g)) {
    lista.push({ nome: textoHtml(m[1]).toUpperCase(), geradoEm: textoHtml(m[2]) || null, url: m[3] });
  }
  return lista;
}

export async function baixarRelatorio(url: string): Promise<Uint8Array> {
  const host = new URL(url).hostname;
  if (!/\.blob\.core\.windows\.net$/.test(host)) throw new HttpErro("Endereço de relatório inesperado");
  await suaVez(host, INTERVALO_ARQUIVOS_MS);
  return (await baixarArquivo(url, LIMITE_PDF, 3)).bytes;
}

/* --------------------------------- Texto do PDF --------------------------------- */

interface Celula {
  x: number;
  s: string;
}
export interface LinhaPdf {
  pagina: number;
  y: number;
  c: Celula[];
  t: string;
}

/** Texto do PDF em linhas (agrupadas pela altura), na ordem de leitura, sem cabeçalho e rodapé das páginas. */
export async function linhasDoPdf(bytes: Uint8Array): Promise<LinhaPdf[]> {
  const pdf = await getDocumentProxy(bytes);
  const linhas: LinhaPdf[] = [];
  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const pagina = await pdf.getPage(p);
      const tc = await pagina.getTextContent();
      const grupos: { y: number; c: Celula[] }[] = [];
      for (const it of tc.items as { str: string; transform: number[] }[]) {
        const s = it.str?.trim();
        if (!s) continue;
        const y = it.transform[5];
        const x = it.transform[4];
        let gr = grupos.find((q) => Math.abs(q.y - y) <= 2.5);
        if (!gr) grupos.push((gr = { y, c: [] }));
        gr.c.push({ x, s });
      }
      for (const gr of grupos.sort((a, b) => b.y - a.y)) {
        if (gr.y > 715) continue; // nome do órgão e cidade, repetidos em toda página
        const c = gr.c.sort((a, b) => a.x - b.x);
        const t = c.map((q) => q.s).join(" ");
        if (/^Gerado em:/.test(t) || /^\d+ de \d+$/.test(t)) continue;
        linhas.push({ pagina: p, y: gr.y, c, t });
      }
      (pagina as { cleanup?: () => void }).cleanup?.();
    }
  } finally {
    await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  }
  return linhas;
}

const NUM = /^-?\d{1,3}(\.\d{3})*,\d{2,4}$|^-?\d+,\d{2,4}$/;
const numero = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const t = s.trim();
  if (!/^-?[\d.]*\d(,\d+)?$/.test(t)) return null;
  const v = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
};
const DOC = /^\d{2,3}\.\d{3}\.\d{3}([/-]\d{4}-\d{2}|-\d{2})$/;
/** Título centralizado (seções da ata): uma célula só, longe da margem. */
const titulo = (l: LinhaPdf, re: RegExp) => l.c.length === 1 && l.c[0].x > 150 && re.test(l.t);

/* ------------------------------------ Ata ------------------------------------ */

export interface ItemAta {
  numero: number;
  unidade: string | null;
  marca: string | null;
  modelo: string | null;
  descricao: string;
  quantidade: number | null;
  valorUnit: number | null;
  valorTotal: number | null;
}

export type GrupoAta = "classificado" | "desclassificado" | "inabilitado";

export interface ParticipanteAta {
  nome: string;
  doc: string | null;
  inicial: number | null;
  final: number | null;
  me: boolean | null;
  grupo: GrupoAta;
  posicao: number | null;
}

export interface LoteAta {
  numero: number;
  /** ADJUDICADO, HOMOLOGADO, FRACASSADO, JULGAMENTO… */
  status: string;
  itens: ItemAta[];
  participantes: ParticipanteAta[];
}

/** Lê os lotes da "ATA DE SESSÃO": itens com o valor final, classificação, desclassificados e inabilitados. */
export function lerAta(linhas: LinhaPdf[]): LoteAta[] {
  const lotes: LoteAta[] = [];
  let lote: LoteAta | null = null;
  let modo: "fora" | "itens" | "descricao" | GrupoAta = "fora";
  let item: ItemAta | null = null;
  let ultimo: ParticipanteAta | null = null;

  for (const l of linhas) {
    const cab = l.t.match(/^LOTE\s+(\d+)\s+-\s+(.+)$/);
    if (cab && titulo(l, /^LOTE/)) {
      lote = { numero: Number(cab[1]), status: cab[2].trim().toUpperCase(), itens: [], participantes: [] };
      lotes.push(lote);
      modo = "fora";
      continue;
    }
    if (!lote) continue;
    if (titulo(l, /^VALORES UNIT/i)) {
      modo = "itens";
      continue;
    }
    if (titulo(l, /^CLASSIFICA/i)) {
      modo = "classificado";
      ultimo = null;
      continue;
    }
    if (titulo(l, /^DESCLASSIFICADOS$/i)) {
      modo = "desclassificado";
      ultimo = null;
      continue;
    }
    if (titulo(l, /^INABILITADOS$/i)) {
      modo = "inabilitado";
      ultimo = null;
      continue;
    }
    if (titulo(l, /^MOVIMENTOS DO/i)) {
      modo = "fora";
      continue;
    }

    if (modo === "itens" || modo === "descricao") {
      if (/^Item:/.test(l.c[0].s)) {
        const n = Number(l.c[0].s.replace(/\D/g, "") || l.c[1]?.s.replace(/\D/g, ""));
        const campo = (rot: string) => l.c.find((q) => q.s.startsWith(rot))?.s.slice(rot.length).trim() || null;
        item = { numero: n || lote.itens.length + 1, unidade: campo("Unidade:"), marca: campo("Marca:"), modelo: campo("Modelo:"), descricao: "", quantidade: null, valorUnit: null, valorTotal: null };
        lote.itens.push(item);
        modo = "itens";
      } else if (item && /^Descri/.test(l.t)) {
        item.descricao = l.t.replace(/^Descri\S*:\s*/, "");
        modo = "descricao";
      } else if (item && /^Quantidade:/.test(l.t)) {
        item.quantidade = numero(l.t.match(/Quantidade:\s*([\d.,]+)/)?.[1]);
        item.valorUnit = numero(l.t.match(/Valor Unit\.?:\s*([\d.,]+)/)?.[1]);
        item.valorTotal = numero(l.t.match(/Valor Total:\s*([\d.,]+)/)?.[1]);
        modo = "itens";
      } else if (item && modo === "descricao") {
        item.descricao += ` ${l.t}`;
      }
      continue;
    }

    if (modo === "classificado" || modo === "desclassificado" || modo === "inabilitado") {
      if (/^Raz.o Social/.test(l.t)) continue;
      const nomeC = l.c.filter((q) => q.x < 220).map((q) => q.s);
      const doc = l.c.find((q) => q.x >= 240 && q.x < 330 && DOC.test(q.s))?.s ?? null;
      const ini = l.c.find((q) => q.x >= 330 && q.x < 415 && NUM.test(q.s))?.s;
      const fin = l.c.find((q) => q.x >= 415 && q.x < 495 && NUM.test(q.s))?.s;
      const me = l.c.find((q) => q.x >= 535 && /^(Sim|N.o)$/.test(q.s))?.s;
      if (doc || ini || fin) {
        let nome = nomeC.join(" ");
        let posicao: number | null = null;
        if (modo === "classificado") {
          const m = nome.match(/^(\d{1,3})\s+(.+)$/);
          if (m) {
            posicao = Number(m[1]);
            nome = m[2];
          }
        }
        ultimo = { nome, doc, inicial: numero(ini), final: numero(fin), me: me ? me === "Sim" : null, grupo: modo, posicao };
        lote.participantes.push(ultimo);
      } else if (ultimo && nomeC.length && nomeC.length === l.c.length) {
        ultimo.nome = `${ultimo.nome} ${nomeC.join(" ")}`; // razão social que quebrou de linha
      }
    }
  }
  for (const lt of lotes) for (const it of lt.itens) it.descricao = it.descricao.replace(/\s+/g, " ").trim();
  return lotes;
}

/* --------------------------------- Propostas --------------------------------- */

export interface PropostaAutor {
  autor: string;
  marca: string | null;
  valor: number | null;
}

export interface ItemPropostas {
  lote: number;
  item: number;
  quantidade: number | null;
  unidade: string | null;
  valorRef: number | null;
  descricao: string;
  propostas: PropostaAutor[];
}

/** Lê o "PROPOSTAS DO PROCESSO": a proposta inicial de cada participante, item a item (com marca/modelo). */
export function lerPropostas(linhas: LinhaPdf[]): ItemPropostas[] {
  const itens: ItemPropostas[] = [];
  let lote = 0;
  let item: ItemPropostas | null = null;
  let modo: "fora" | "descricao" | "tabela" = "fora";
  let ultima: PropostaAutor | null = null;
  for (const l of linhas) {
    const lt = l.t.match(/^LOTE\s+(\d+)$/);
    if (lt && titulo(l, /^LOTE/)) {
      lote = Number(lt[1]);
      modo = "fora";
      continue;
    }
    // Fim das propostas: vêm os documentos e arquivos anexados (nome, "Horário:", "Endereço:").
    if (titulo(l, /^(DOCUMENTOS|ARQUIVOS|ANEXOS|DECLARA)/)) {
      item = null;
      modo = "fora";
      continue;
    }
    if (/^(Horário|Endereço|Documento):/.test(l.t)) continue;
    if (/^Item:/.test(l.t) && /Quant\.?:/.test(l.t)) {
      item = {
        lote,
        item: Number(l.t.match(/^Item:\s*(\d+)/)?.[1] ?? 0),
        quantidade: numero(l.t.match(/Quant\.?:\s*([\d.,]+)/)?.[1]),
        unidade: l.t.match(/Unidade:\s*(.+?)(?:\s+Val\.|$)/)?.[1]?.trim() ?? null,
        valorRef: numero(l.t.match(/Val\.\s*Ref\.?:\s*([\d.,]+)/)?.[1]),
        descricao: "",
        propostas: [],
      };
      itens.push(item);
      modo = "fora";
      continue;
    }
    if (!item) continue;
    if (/^Descri/.test(l.t)) {
      item.descricao = l.t.replace(/^Descri\S*:\s*/, "");
      modo = "descricao";
      continue;
    }
    if (/^Autor\b/.test(l.t) && /Valor/.test(l.t)) {
      modo = "tabela";
      ultima = null;
      continue;
    }
    if (modo === "descricao") {
      item.descricao += ` ${l.t}`;
      continue;
    }
    if (modo !== "tabela") continue;
    const valorC = [...l.c].reverse().find((q) => q.x > 400 && NUM.test(q.s));
    const autor = l.c.filter((q) => q.x < 220).map((q) => q.s).join(" ");
    const marca = l.c.filter((q) => q.x >= 220 && q !== valorC && (!valorC || q.x < valorC.x)).map((q) => q.s).join(" ");
    if (valorC && autor) {
      ultima = { autor, marca: marca || null, valor: numero(valorC.s) };
      item.propostas.push(ultima);
    } else if (ultima) {
      if (autor) ultima.autor = `${ultima.autor} ${autor}`;
      if (marca) ultima.marca = ultima.marca ? `${ultima.marca} ${marca}` : marca;
    }
  }
  for (const it of itens) it.descricao = it.descricao.replace(/\s+/g, " ").trim();
  return itens;
}

/* ------------------------------ Preço por participante ------------------------------ */

export type SituacaoParticipante = "vencedor" | "classificado" | "desclassificado" | "inabilitado" | "proposta";

export interface PrecoParticipante {
  lote: number;
  item: number;
  descricao: string;
  unidade: string | null;
  quantidade: number | null;
  participante: string;
  doc: string | null;
  me: boolean | null;
  situacao: SituacaoParticipante;
  /** Colocação na disputa (só para classificados). */
  posicao: number | null;
  /** Preço unitário. */
  preco: number;
  /** "final" = último lance/valor negociado; "inicial" = proposta cadastrada antes da disputa. */
  tipo: "final" | "inicial";
  marca: string | null;
  statusLote: string | null;
}

const LOTE_ENCERRADO = /ADJUDICAD|HOMOLOGAD/;
/** Lote que não vai mudar mais (a ata pode ser relida enquanto houver lote em andamento). */
export const LOTE_DEFINIDO = /ADJUDICAD|HOMOLOGAD|FRACASSAD|DESERT|CANCELAD|REVOGAD|ANULAD/;

const chaveNome = (s: string) => normalizar(s).replace(/[^a-z0-9]/g, "");
const perto = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.005);

function valorDaProposta(it: ItemPropostas | undefined, nome: string): { valor: number; marca: string | null } | null {
  if (!it) return null;
  const k = chaveNome(nome);
  const p = it.propostas.find((x) => chaveNome(x.autor) === k) ?? it.propostas.find((x) => {
    const a = chaveNome(x.autor);
    return a.length >= 12 && k.length >= 12 && (a.startsWith(k) || k.startsWith(a));
  });
  if (!p?.valor || p.valor <= 0) return null;
  // O valor da proposta é unitário (como o valor de referência ao lado). Longe demais da referência,
  // não é preço: percentual de desconto ou erro de digitação.
  if (it.valorRef && it.valorRef > 0) {
    const r = p.valor / it.valorRef;
    if (r < 0.02 || r > 50) return null;
  }
  return { valor: p.valor, marca: p.marca };
}

/**
 * Proposta que só repete o valor estimado pelo órgão e não foi disputada (na BNC é comum todos
 * cadastrarem o valor de referência e disputarem só o total do lote): não diz nada sobre o mercado.
 */
const repeteReferencia = (ref: number | null | undefined, preco: number, semLance: boolean) => Boolean(ref && ref > 0 && semLance && perto(preco, ref));

/**
 * Preço unitário de cada participante, item a item.
 *  - Lote de um item só: o lance final de cada um (a oferta é unitária ou do total do item; descobre comparando com o vencedor).
 *  - Lote com vários itens: a disputa é pelo total do lote, então o preço de cada item vem da proposta inicial.
 *  - Sem ata (sessão ainda não terminou): só as propostas iniciais.
 */
export function precosDosParticipantes(lotes: LoteAta[] | null, propostas: ItemPropostas[] | null): PrecoParticipante[] {
  const saida: PrecoParticipante[] = [];
  const porLote = new Map<number, ItemPropostas[]>();
  for (const it of propostas ?? []) porLote.set(it.lote, [...(porLote.get(it.lote) ?? []), it]);
  const lotesDaAta = new Set<number>();

  for (const lote of lotes ?? []) {
    lotesDaAta.add(lote.numero);
    const itensP = porLote.get(lote.numero) ?? [];
    const itens =
      itensP.length > 0
        ? itensP.map((p) => ({ numero: p.item, descricao: p.descricao, unidade: p.unidade, quantidade: p.quantidade, prop: p as ItemPropostas | undefined }))
        : lote.itens.map((a) => ({ numero: a.numero, descricao: a.descricao, unidade: a.unidade, quantidade: a.quantidade, prop: undefined }));
    if (!itens.length) continue;
    const vencedor = LOTE_ENCERRADO.test(lote.status) ? lote.participantes.find((p) => p.grupo === "classificado" && p.posicao === 1) : undefined;
    const base = (p: ParticipanteAta) => ({
      lote: lote.numero,
      participante: p.nome,
      doc: p.doc,
      me: p.me,
      situacao: (p === vencedor ? "vencedor" : p.grupo) as SituacaoParticipante,
      posicao: p.posicao,
      statusLote: lote.status,
    });

    if (itens.length === 1) {
      const it = itens[0];
      const q = it.quantidade && it.quantidade > 0 ? it.quantidade : 1;
      // A oferta é unitária ou do total do item?
      let modo: "unit" | "total" | null = q === 1 ? "unit" : null;
      const ai = lote.itens[0];
      if (!modo && vencedor?.final && ai?.valorUnit && ai.valorTotal) modo = perto(vencedor.final, ai.valorUnit) ? "unit" : perto(vencedor.final, ai.valorTotal) ? "total" : null;
      if (!modo) {
        for (const p of lote.participantes) {
          const pv = p.inicial ? valorDaProposta(it.prop, p.nome) : null;
          if (!pv || !p.inicial) continue;
          modo = perto(p.inicial, pv.valor) ? "unit" : perto(p.inicial, pv.valor * q) ? "total" : null;
          if (modo) break;
        }
      }
      for (const p of lote.participantes) {
        const v = p.final ?? p.inicial;
        const pv = valorDaProposta(it.prop, p.nome);
        const marca = pv?.marca ?? (p === vencedor && ai ? [ai.marca, ai.modelo].filter(Boolean).join(" / ") || null : null);
        const ref = it.prop?.valorRef;
        if (modo && v && v > 0) {
          const preco = modo === "total" ? v / q : v;
          const semLance = p !== vencedor && (!p.final || (p.inicial != null && perto(p.final, p.inicial)));
          if (!repeteReferencia(ref, preco, semLance))
            saida.push({ ...base(p), item: it.numero, descricao: it.descricao, unidade: it.unidade, quantidade: it.quantidade, preco, tipo: p.final ? "final" : "inicial", marca });
        } else if (pv && !repeteReferencia(ref, pv.valor, p !== vencedor)) {
          saida.push({ ...base(p), item: it.numero, descricao: it.descricao, unidade: it.unidade, quantidade: it.quantidade, preco: pv.valor, tipo: "inicial", marca });
        }
      }
    } else {
      for (const p of lote.participantes) {
        for (const it of itens) {
          const final = p === vencedor ? lote.itens.find((a) => a.numero === it.numero) : undefined;
          if (final?.valorUnit && final.valorUnit > 0) {
            saida.push({ ...base(p), item: it.numero, descricao: it.descricao, unidade: it.unidade, quantidade: it.quantidade, preco: final.valorUnit, tipo: "final", marca: [final.marca, final.modelo].filter(Boolean).join(" / ") || null });
            continue;
          }
          const pv = valorDaProposta(it.prop, p.nome);
          if (pv && !repeteReferencia(it.prop?.valorRef, pv.valor, true))
            saida.push({ ...base(p), item: it.numero, descricao: it.descricao, unidade: it.unidade, quantidade: it.quantidade, preco: pv.valor, tipo: "inicial", marca: pv.marca });
        }
      }
    }
  }

  // Lotes que ainda não estão na ata: só as propostas iniciais, sem situação.
  for (const it of propostas ?? []) {
    if (lotesDaAta.has(it.lote)) continue;
    for (const p of it.propostas) {
      const pv = valorDaProposta(it, p.autor);
      if (!pv || repeteReferencia(it.valorRef, pv.valor, true)) continue;
      saida.push({ lote: it.lote, item: it.item, descricao: it.descricao, unidade: it.unidade, quantidade: it.quantidade, participante: p.autor, doc: null, me: null, situacao: "proposta", posicao: null, preco: pv.valor, tipo: "inicial", marca: pv.marca, statusLote: null });
    }
  }
  return saida.filter((s) => s.preco > 0 && Number.isFinite(s.preco)).map((s) => ({ ...s, preco: Math.round(s.preco * 10_000) / 10_000 }));
}

/* ----------------------------------- Tudo junto ----------------------------------- */

export interface AtaDoProcesso {
  /** ok = leu a ata e/ou as propostas; sem_ata = ainda não há relatórios; sem_link = página do processo indisponível. */
  estado: "ok" | "sem_ata" | "sem_link";
  /** Algum lote ainda em andamento (vale reler depois). */
  parcial: boolean;
  geradoEm: string | null;
  linkAta: string | null;
  linkPropostas: string | null;
  lotes: number;
  precos: PrecoParticipante[];
}

const dataIso = (s: string | null) => {
  const m = s?.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

export async function lerAtaDoProcesso(linkOrigem: string): Promise<AtaDoProcesso> {
  const rel = await relatoriosDoProcesso(linkOrigem);
  if (!rel) return { estado: "sem_link", parcial: false, geradoEm: null, linkAta: null, linkPropostas: null, lotes: 0, precos: [] };
  const ata = rel.find((r) => /^ATA DE SESS/.test(r.nome));
  const prop = rel.find((r) => /^PROPOSTAS DO PROCESSO/.test(r.nome));
  if (!ata && !prop) return { estado: "sem_ata", parcial: true, geradoEm: null, linkAta: null, linkPropostas: null, lotes: 0, precos: [] };
  const lotes = ata ? lerAta(await linhasDoPdf(await baixarRelatorio(ata.url))) : null;
  const propostas = prop ? lerPropostas(await linhasDoPdf(await baixarRelatorio(prop.url))) : null;
  return {
    estado: "ok",
    parcial: !lotes || !lotes.length || lotes.some((l) => !LOTE_DEFINIDO.test(l.status)),
    geradoEm: dataIso(ata?.geradoEm ?? prop?.geradoEm ?? null),
    linkAta: ata?.url ?? null,
    linkPropostas: prop?.url ?? null,
    lotes: lotes?.length ?? 0,
    precos: precosDosParticipantes(lotes, propostas),
  };
}
