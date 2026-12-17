/**
 * Cliente HTTP para as APIs públicas. O PNCP derruba conexões com frequência
 * (reset/timeout), então toda chamada tem novas tentativas com espera crescente,
 * limite de concorrência e cache curto em memória.
 */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) BuscaLicitacao/1.0";

type Cache = Map<string, { exp: number; valor: unknown }>;
const g = globalThis as typeof globalThis & { __httpCache?: Cache; __httpFila?: { ativos: number; fila: (() => void)[] } };
const cache: Cache = (g.__httpCache ??= new Map());
const fila = (g.__httpFila ??= { ativos: 0, fila: [] });
const MAX_CONCORRENTES = 3;
const DEBUG = Boolean(process.env.DEBUG_HTTP);

async function comVaga<T>(fn: () => Promise<T>): Promise<T> {
  if (fila.ativos >= MAX_CONCORRENTES) await new Promise<void>((ok) => fila.fila.push(ok));
  fila.ativos++;
  try {
    return await fn();
  } finally {
    fila.ativos--;
    fila.fila.shift()?.();
  }
}

export class HttpErro extends Error {
  constructor(
    msg: string,
    public status?: number,
  ) {
    super(msg);
  }
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function buscarComRetry(
  url: string,
  opts: { tentativas?: number; timeoutMs?: number; accept?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  const tentativas = opts.tentativas ?? 6;
  let ultimoErro: unknown;
  for (let i = 0; i < tentativas; i++) {
    const t0 = Date.now();
    try {
      const r = await comVaga(() =>
        fetch(url, {
          headers: { "User-Agent": UA, Accept: opts.accept ?? "application/json", ...opts.headers },
          signal: AbortSignal.timeout(opts.timeoutMs ?? 45_000),
          cache: "no-store",
        }),
      );
      if (DEBUG) console.log(`[http] ${r.status} ${Date.now() - t0}ms tentativa ${i + 1} ${url.slice(0, 140)}`);
      if (r.status === 429 || r.status >= 500) {
        ultimoErro = new HttpErro(`HTTP ${r.status}`, r.status);
        await r.body?.cancel();
      } else return r;
    } catch (e) {
      ultimoErro = e;
      if (DEBUG) console.log(`[http] ERRO ${Date.now() - t0}ms tentativa ${i + 1} ${(e as Error).cause ?? (e as Error).message} ${url.slice(0, 140)}`);
    }
    await espera(600 * 2 ** i + Math.random() * 400);
  }
  const msg = ultimoErro instanceof Error ? (ultimoErro.cause as Error)?.message || ultimoErro.message : String(ultimoErro);
  throw new HttpErro(`Falha ao acessar ${new URL(url).host}: ${msg}`);
}

export async function getJson<T>(
  url: string,
  opts: { cacheMs?: number; tentativas?: number; timeoutMs?: number; /** Ajusta o texto antes do JSON.parse (ex.: números grandes demais para o JS). */ transformarTexto?: (t: string) => string } = {},
): Promise<T> {
  const cacheMs = opts.cacheMs ?? 10 * 60_000;
  const c = cache.get(url);
  if (c && c.exp > Date.now()) return c.valor as T;
  const r = await buscarComRetry(url, opts);
  if (r.status === 204) return null as T;
  if (!r.ok) throw new HttpErro(`HTTP ${r.status} em ${new URL(url).host}`, r.status);
  let txt = await r.text();
  if (opts.transformarTexto) txt = opts.transformarTexto(txt);
  const valor = (txt ? JSON.parse(txt) : null) as T;
  if (cacheMs > 0) {
    cache.set(url, { exp: Date.now() + cacheMs, valor });
    if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  }
  return valor;
}

export async function baixarArquivo(url: string, limiteBytes = 60 * 1024 * 1024, tentativas = 4): Promise<{ bytes: Uint8Array; tipo: string; nome: string | null }> {
  const r = await buscarComRetry(url, { accept: "*/*", timeoutMs: 120_000, tentativas });
  if (!r.ok) throw new HttpErro(`HTTP ${r.status} ao baixar arquivo`, r.status);
  const tam = Number(r.headers.get("content-length") || 0);
  if (tam > limiteBytes) throw new HttpErro(`Arquivo muito grande (${Math.round(tam / 1048576)} MB)`);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.byteLength > limiteBytes) throw new HttpErro(`Arquivo muito grande (${Math.round(buf.byteLength / 1048576)} MB)`);
  const cd = r.headers.get("content-disposition") || "";
  const m = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  let nome: string | null = null;
  if (m) {
    try {
      nome = decodeURIComponent(m[1]);
    } catch {
      nome = m[1];
    }
  }
  return { bytes: buf, tipo: r.headers.get("content-type") || "", nome };
}

/** Executa tarefas com limite de paralelismo, preservando a ordem. */
export async function emParalelo<T, R>(itens: T[], limite: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const res: R[] = new Array(itens.length);
  let prox = 0;
  const workers = Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (prox < itens.length) {
      const i = prox++;
      res[i] = await fn(itens[i], i);
    }
  });
  await Promise.all(workers);
  return res;
}
