import { normalizarFiltros } from "./constants";
import { emParalelo } from "./http";
import { salvarLicitacoes } from "./repo";
import { buscarDiarios } from "./sources/diarios";
import { buscarPncp, detalhePncp, parseNumeroControle } from "./sources/pncp";
import { contemExclusao, normalizar, parseData, termoNoTexto } from "./text";
import type { ErroFonte, Filtros, Licitacao, ResultadoBusca } from "./types";

function paginasPorTermo(f: Filtros): number {
  if (!f.termos.length) return 5;
  if (f.status === "encerradas" || f.status === "todas") return 1;
  return f.termos.length > 10 ? 2 : 3;
}

/** Filtros aplicados localmente (o PNCP não oferece todos). */
function filtrarLocal(lista: Licitacao[], f: Filtros, descartes: { n: number }): Licitacao[] {
  const agora = Date.now();
  const municipios = new Set(f.municipios.map(normalizar));
  const portais = new Set(f.portais);
  return lista.filter((l) => {
    const texto = normalizar(`${l.titulo} ${l.objeto}`);
    const fora = () => {
      descartes.n++;
      return false;
    };
    if (f.excluir.length && contemExclusao(texto, f.excluir)) return fora();
    if (f.termos.length) {
      const achados = f.termos.filter((t) => termoNoTexto(t, texto));
      if (achados.length) l.termosEncontrados = achados;
      else if (f.exigirTermoNoObjeto) return fora();
    }
    if (municipios.size && !municipios.has(normalizar(l.municipio))) return fora();
    if (portais.size && !portais.has(l.portal ?? "")) return fora();
    if (f.ocultarSrp && l.srp) return fora();
    if (l.valorEstimado !== null) {
      if (f.valorMin !== null && l.valorEstimado < f.valorMin) return fora();
      if (f.valorMax !== null && l.valorEstimado > f.valorMax) return fora();
    }
    if (f.numero) {
      const n = normalizar(f.numero);
      const alvo = normalizar(`${l.numero} ${l.numeroControle} ${l.processo} ${l.titulo}`);
      if (!alvo.includes(n)) return fora();
    }
    const abertura = parseData(l.dataAberturaPropostas)?.getTime();
    const encerramento = parseData(l.dataEncerramentoPropostas)?.getTime();
    if (f.status !== "todas" && f.status !== "encerradas") {
      if (l.situacao === "Cancelada") return fora();
      if (encerramento && encerramento < agora) return fora();
      if (f.status === "futuras" && !(abertura && abertura > agora)) return fora();
      if (f.status === "abertas" && abertura && abertura > agora) return fora();
    }
    return true;
  });
}

export async function executarBusca(entrada: Partial<Filtros>): Promise<ResultadoBusca> {
  const inicio = Date.now();
  const f = normalizarFiltros(entrada);
  const erros: ErroFonte[] = [];
  let consultas = 0;
  const descartes = { n: 0 };
  const porId = new Map<string, Licitacao>();

  /* ---------------------------- PNCP ---------------------------- */
  if (f.fontes.includes("pncp")) {
    // Busca direta por nº de controle PNCP (ex.: 42515882000330-1-000063/2026)
    const nc = f.numero ? parseNumeroControle(f.numero) : null;
    if (nc) {
      try {
        const d = await detalhePncp(nc.cnpj, nc.ano, nc.seq);
        consultas++;
        if (d) porId.set(d.licitacao.id, d.licitacao);
      } catch (e) {
        erros.push({ fonte: "PNCP", mensagem: (e as Error).message });
      }
    } else {
      const consultasTermo = f.termos.length ? f.termos : [f.numero || ""];
      const maxPaginas = paginasPorTermo(f);
      const consultar = (termo: string) => buscarPncp({ q: termo, status: f.status, ufs: f.ufs, modalidades: f.modalidades, maxPaginas });
      const falhas: string[] = [];
      const resultados = await emParalelo(consultasTermo, 3, async (termo) => {
        try {
          return { termo, ...(await consultar(termo)) };
        } catch {
          falhas.push(termo);
          return { termo, itens: [] as Licitacao[], total: 0, consultas: 1 };
        }
      });
      // O PNCP derruba conexões em rajadas: os termos que falharam são refeitos um por vez, após uma pausa.
      if (falhas.length) await new Promise((r) => setTimeout(r, 3000));
      for (const termo of falhas) {
        try {
          resultados.push({ termo, ...(await consultar(termo)) });
        } catch (e) {
          erros.push({ fonte: "PNCP", mensagem: `Termo "${termo}": ${(e as Error).message}` });
        }
      }
      for (const r of resultados) {
        consultas += r.consultas;
        for (const l of r.itens) {
          const ja = porId.get(l.id);
          if (ja) ja.termosEncontrados = Array.from(new Set([...(ja.termosEncontrados ?? []), r.termo]));
          else porId.set(l.id, { ...l, termosEncontrados: r.termo ? [r.termo] : [] });
        }
      }
    }
  }

  const brutos = Array.from(porId.values());
  const portaisEncontrados = Array.from(new Set(brutos.map((l) => l.portal).filter(Boolean) as string[])).sort();
  const licitacoes = filtrarLocal(brutos, f, descartes);

  /* ----------------------- Diários Oficiais ----------------------- */
  let diarios: Licitacao[] = [];
  if (f.fontes.includes("diario") && f.termos.length) {
    try {
      const r = await buscarDiarios({ termos: f.termos, excluir: f.excluir, ufs: f.ufs, municipios: f.municipios, dias: f.diasDiario });
      consultas += r.consultas;
      diarios = r.itens.filter((d) => {
        const texto = normalizar(d.trechos.join(" "));
        if (f.excluir.length && contemExclusao(texto, f.excluir)) return false;
        const achados = f.termos.filter((t) => termoNoTexto(t, texto));
        d.termosEncontrados = achados;
        return achados.length > 0 || !f.exigirTermoNoObjeto;
      });
    } catch (e) {
      erros.push({ fonte: "Diários Oficiais", mensagem: (e as Error).message });
    }
  }

  /* -------------------------- Persistência -------------------------- */
  const vistos = await salvarLicitacoes([...licitacoes, ...diarios]);
  const umDia = Date.now() - 86_400_000;
  for (const l of [...licitacoes, ...diarios]) {
    l.firstSeenAt = vistos.get(l.id);
    l.nova = l.firstSeenAt ? new Date(l.firstSeenAt).getTime() > umDia : false;
  }

  licitacoes.sort((a, b) => (b.dataPublicacao ?? "").localeCompare(a.dataPublicacao ?? ""));
  diarios.sort((a, b) => (b.dataPublicacao ?? "").localeCompare(a.dataPublicacao ?? ""));

  return {
    licitacoes,
    diarios,
    erros,
    portaisEncontrados,
    consultas,
    descartadas: descartes.n,
    duracaoMs: Date.now() - inicio,
  };
}
