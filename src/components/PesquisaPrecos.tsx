"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Database, ExternalLink, FileSpreadsheet, FileText, Loader2, Search, Tags, X } from "lucide-react";
import { UFS } from "@/lib/constants";
import { estatisticas, faixaTipica } from "@/lib/estatistica";
import type { OpcaoCatalogo } from "@/lib/precos";
import type { ResultadoPlataformas, StatusIndice } from "@/lib/precosPlataformas";
import type { PrecoPraticado, ResultadoPrecos } from "@/lib/sources/compras";
import { brl, dataBR, normalizar } from "@/lib/text";
import { Aviso, Badge, Botao, Campo, Carregando, Cartao, CartaoTitulo, cx, Interruptor, Selecao, Vazio, type CorBadge } from "./ui";

export interface InicialPrecos {
  q?: string;
  tipo?: "M" | "S";
  codigo?: number;
  nivel?: "pdm" | "item";
  nome?: string;
  uf?: string;
  /** Termo procurado no BLL/BNC. */
  termo?: string;
}

type Selecionado = Pick<OpcaoCatalogo, "tipo" | "codigo" | "nivel" | "nome">;

const PERIODOS = [6, 12, 24, 36];
const POR_PAGINA = 100;
const ESFERA: Record<string, string> = { F: "Federal", E: "Estadual", M: "Municipal" };
const FONTES = ["Compras.gov.br", "BLL", "BNC"] as const;
const COR_FONTE: Record<string, "emerald" | "violet"> = { BLL: "emerald", BNC: "violet" };
/** Quem ofertou o preço. Os perdedores só existem no BLL e na BNC (atas de sessão). */
type Grupo = "vencedor" | "participante" | "eliminado";
const GRUPOS: { id: Grupo; rotulo: string; ajuda: string }[] = [
  { id: "vencedor", rotulo: "Vencedores", ajuda: "Preço homologado de quem ganhou o item (todas as fontes)." },
  {
    id: "participante",
    rotulo: "Demais participantes",
    ajuda: "Quem disputou e ficou em 2º, 3º… lugar: o último lance de cada um, lido da ata de sessão (só BLL e BNC; o Compras.gov.br não publica os perdedores sem captcha).",
  },
  {
    id: "eliminado",
    rotulo: "Desclassificados e inabilitados",
    ajuda: "Propostas recusadas pelo pregoeiro (preço inexequível, produto fora da especificação) ou de empresas que não comprovaram a habilitação. Ficam fora do cálculo, a não ser que você marque.",
  },
];
const grupoDe = (p: PrecoPraticado): Grupo => (p.situacao === "vencedor" ? "vencedor" : p.situacao === "desclassificado" || p.situacao === "inabilitado" ? "eliminado" : "participante");
const ROTULO_SITUACAO: Record<string, string> = { vencedor: "Vencedor", classificado: "Classificado", desclassificado: "Desclassificado", inabilitado: "Inabilitado", proposta: "Proposta (disputa em andamento)" };
const ROTULO_TIPO: Record<string, string> = { homologado: "homologado", final: "último lance", inicial: "proposta inicial" };

function etiquetaSituacao(p: PrecoPraticado): { texto: string; cor: CorBadge; ajuda: string } | null {
  if (p.situacao === "vencedor") return null;
  if (p.situacao === "desclassificado") return { texto: "Desclassificado", cor: "rose", ajuda: "Proposta recusada pelo pregoeiro (ex.: preço inexequível ou produto fora da especificação)." };
  if (p.situacao === "inabilitado") return { texto: "Inabilitado", cor: "amber", ajuda: "A empresa não comprovou a habilitação (documentos), mesmo com preço aceito." };
  if (p.situacao === "proposta") return { texto: "Proposta", cor: "slate", ajuda: "Proposta cadastrada; a disputa ainda não terminou." };
  return { texto: p.posicao ? `${p.posicao}º lugar` : "Participante", cor: "slate", ajuda: "Participou da disputa e não venceu." };
}

const STOP_TERMO = new Set(["de", "da", "do", "das", "dos", "e", "em", "para", "com", "por", "no", "na", "nos", "nas", "tipo", "a", "o", "os", "as"]);

function rotuloSelecionado(s: Selecionado) {
  if (s.tipo === "S") return `Serviço CATSER ${s.codigo}`;
  return s.nivel === "pdm" ? `Família de material (PDM ${s.codigo})` : `Item de material CATMAT ${s.codigo}`;
}

/**
 * Termo para o BLL/BNC, que não têm o código do catálogo: as palavras do que a pessoa digitou que
 * também estão no nome do catálogo escolhido ("instalação de câmera IP" + CÂMERA VÍDEO → "câmera").
 */
function sugerirTermo(q: string, nome?: string | null): string {
  const palavras = (s: string) => s.split(/[\s,;:/()\-–—.]+/).filter((p) => p.length >= 2 && !STOP_TERMO.has(normalizar(p)));
  const raiz = (p: string) => normalizar(p).slice(0, 5);
  const doQ = /^\s*\d+\s*$/.test(q) ? [] : palavras(q);
  if (doQ.length && nome) {
    const doNome = new Set(palavras(nome).map(raiz));
    const comuns = doQ.filter((p) => doNome.has(raiz(p)));
    if (comuns.length) return comuns.slice(0, 3).join(" ").toLowerCase();
  }
  if (doQ.length) return doQ.slice(0, 3).join(" ").toLowerCase();
  if (!nome || /^(item de material catmat|código)\b/i.test(nome)) return "";
  return palavras(nome).slice(0, 2).join(" ").toLowerCase();
}

/** Em serviço do Compras.gov.br a descrição é só o nome do catálogo; o que distingue uma compra da outra é o objeto. */
function textoItem(p: PrecoPraticado, sel: Selecionado | null): string {
  return sel?.tipo === "S" && p.fonte === "Compras.gov.br" && p.objeto ? p.objeto.replace(/^objeto:\s*/i, "") : p.descricao;
}

function baixarCsv(nome: string, linhas: PrecoPraticado[], foraDaCurva: Set<string>) {
  const q = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const num = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false });
  const cab = ["Fonte", "Data", "Descrição", "Marca", "Fornecedor", "CNPJ fornecedor", "Situação", "Colocação", "Tipo de preço", "Órgão", "Unidade compradora", "Município", "UF", "Esfera", "Modalidade", "Quantidade", "Unidade", "Preço unitário (R$)", "Fora da curva", "Objeto da compra", "Compra (ID no Compras.gov.br ou nº de controle PNCP)", "Link PNCP", "Link da ata"];
  const corpo = linhas.map((p) =>
    [p.fonte, dataBR(p.data), p.descricao, p.marca, p.fornecedor, p.fornecedorCnpj, ROTULO_SITUACAO[p.situacao] ?? p.situacao, p.posicao ? `${p.posicao}º` : "", ROTULO_TIPO[p.tipoPreco] ?? p.tipoPreco, p.orgao, p.uasg, p.municipio, p.uf, ESFERA[p.esfera ?? ""] ?? p.esfera, p.modalidade, String(p.quantidade).replace(".", ","), p.unidade, num(p.preco), foraDaCurva.has(p.idItem) ? "sim" : "", p.objeto, p.idCompra, p.linkPncp, p.linkAta]
      .map(q)
      .join(";"),
  );
  const blob = new Blob(["﻿" + [cab.map(q).join(";"), ...corpo].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `precos-${normalizar(nome).replace(/ /g, "-").slice(0, 50) || "pesquisa"}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function PesquisaPrecos({
  inicial,
  ufEmpresa,
  onUsarPreco,
  sincronizarUrl = false,
  podeIncluirUf = false,
}: {
  inicial?: InicialPrecos;
  ufEmpresa?: string | null;
  /** Administrador: pode incluir UFs no índice do BLL/BNC (que é de todos os usuários). */
  podeIncluirUf?: boolean;
  /** Quando presente (editor de proposta), mostra botões para usar o preço. */
  onUsarPreco?: (valor: number, origem: string) => void;
  /** Mantém a URL da página com a pesquisa atual, para poder voltar ou compartilhar. */
  sincronizarUrl?: boolean;
}) {
  const selInicial: Selecionado | null =
    inicial?.tipo && inicial.codigo ? { tipo: inicial.tipo, codigo: inicial.codigo, nivel: inicial.nivel ?? (inicial.tipo === "M" ? "pdm" : "item"), nome: inicial.nome || `Código ${inicial.codigo}` } : null;
  const termoInicial = inicial?.termo ?? (selInicial ? sugerirTermo(inicial?.q ?? "", selInicial.nome) : "");

  const [q, setQ] = useState(inicial?.q ?? "");
  const [opcoes, setOpcoes] = useState<OpcaoCatalogo[] | null>(null);
  const [buscandoCatalogo, setBuscandoCatalogo] = useState(false);
  const [avisoCatalogo, setAvisoCatalogo] = useState<string | null>(null);
  const [sel, setSel] = useState<Selecionado | null>(selInicial);
  const [uf, setUf] = useState(inicial?.uf ?? "");
  const [meses, setMeses] = useState(12);
  const [dados, setDados] = useState<ResultadoPrecos | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [filtroTexto, setFiltroTexto] = useState("");
  const [itemCatalogo, setItemCatalogo] = useState<number | null>(null);
  const [excluirForaCurva, setExcluirForaCurva] = useState(true);
  const [ordem, setOrdem] = useState<"data" | "preco_asc" | "preco_desc">("data");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const pedido = useRef(0);

  // BLL e BNC (pelo índice local das compras que publicam no PNCP).
  const [termo, setTermo] = useState(termoInicial);
  const [termoAplicado, setTermoAplicado] = useState(termoInicial);
  const [plat, setPlat] = useState<ResultadoPlataformas | null>(null);
  const [carregandoPlat, setCarregandoPlat] = useState(false);
  const [erroPlat, setErroPlat] = useState<string | null>(null);
  const [indice, setIndice] = useState<StatusIndice | null>(null);
  const [versaoIndice, setVersaoIndice] = useState(0);
  const [fontesDesligadas, setFontesDesligadas] = useState<Set<string>>(new Set());
  // Desclassificados e inabilitados começam fora: o preço deles foi recusado.
  const [gruposDesligados, setGruposDesligados] = useState<Set<Grupo>>(new Set(["eliminado"]));
  const [recarga, setRecarga] = useState(0);
  const silencioso = useRef(false);
  const voltas = useRef(0);
  const pedidoPlat = useRef(0);

  const ativo = Boolean(sel || termoAplicado);

  async function buscarCatalogo(texto = q) {
    const t = texto.trim();
    if (t.length < 2) return;
    setBuscandoCatalogo(true);
    setErro(null);
    try {
      const r = await fetch(`/api/precos/catalogo?q=${encodeURIComponent(t)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setOpcoes(d.opcoes);
      setAvisoCatalogo(d.aviso);
    } catch (e) {
      setErro((e as Error).message || "Falha ao consultar o catálogo.");
    } finally {
      setBuscandoCatalogo(false);
    }
  }

  function escolher(o: Selecionado) {
    const t = sugerirTermo(q, o.nome);
    setSel(o);
    setTermo(t);
    setTermoAplicado(t);
  }

  function pesquisarSoPorTexto() {
    const t = sugerirTermo(q);
    setSel(null);
    setDados(null);
    setTermo(t);
    setTermoAplicado(t);
  }

  // Pesquisa inicial vinda da URL ou do editor de proposta.
  useEffect(() => {
    if (!sel && !termoAplicado && inicial?.q) buscarCatalogo(inicial.q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Compras.gov.br: recarrega ao trocar o código, a UF ou o período.
  useEffect(() => {
    if (!sel) return;
    const n = ++pedido.current;
    setCarregando(true);
    setErro(null);
    setItemCatalogo(null);
    setLimite(POR_PAGINA);
    const params = new URLSearchParams({ tipo: sel.tipo, codigo: String(sel.codigo), nivel: sel.nivel, meses: String(meses), ...(uf ? { uf } : {}) });
    fetch(`/api/precos?${params}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro);
        if (n === pedido.current) setDados(d);
      })
      .catch((e) => n === pedido.current && (setErro((e as Error).message || "Falha ao consultar os preços."), setDados(null)))
      .finally(() => n === pedido.current && setCarregando(false));
  }, [sel, uf, meses]);

  // BLL/BNC: recarrega ao trocar o termo, a UF, o período ou quando o índice termina de atualizar.
  // A recarga "silenciosa" (atas sendo lidas) troca a lista sem limpar a tela.
  useEffect(() => {
    const n = ++pedidoPlat.current;
    const quieto = silencioso.current;
    silencioso.current = false;
    if (!quieto) {
      setPlat(null);
      setErroPlat(null);
    }
    if (!termoAplicado) {
      setCarregandoPlat(false);
      return;
    }
    if (!quieto) {
      setCarregandoPlat(true);
      setLimite(POR_PAGINA);
    }
    const params = new URLSearchParams({ termo: termoAplicado, meses: String(meses), ...(uf ? { uf } : {}) });
    fetch(`/api/precos/plataformas?${params}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro);
        if (n === pedidoPlat.current) {
          setPlat(d);
          setIndice(d.indice);
        }
      })
      .catch((e) => n === pedidoPlat.current && !quieto && setErroPlat((e as Error).message || "Falha ao consultar o BLL/BNC."))
      .finally(() => n === pedidoPlat.current && setCarregandoPlat(false));
  }, [termoAplicado, uf, meses, versaoIndice, recarga]);

  // Atas das compras deste termo sendo lidas em segundo plano: pesquisa de novo, em silêncio, até terminar.
  useEffect(() => {
    voltas.current = 0;
  }, [termoAplicado, uf, meses]);
  useEffect(() => {
    if (!plat?.atasPendentes || voltas.current >= 45) return;
    const t = setTimeout(() => {
      voltas.current++;
      silencioso.current = true;
      setRecarga((v) => v + 1);
    }, 8000);
    return () => clearTimeout(t);
  }, [plat]);

  // Situação do índice: lê ao abrir e acompanha enquanto ele é montado.
  useEffect(() => {
    if (!ativo || indice) return;
    fetch("/api/precos/plataformas/indice")
      .then((r) => r.json())
      .then((d: StatusIndice) => d?.ufs && setIndice(d))
      .catch(() => {});
  }, [ativo, indice]);
  const indiceRodando = Boolean(indice?.rodando);
  const atasRodando = Boolean(indice?.atas?.rodando);
  const indiceAtual = useRef(indice);
  indiceAtual.current = indice;
  useEffect(() => {
    if (!indiceRodando && !atasRodando) return;
    const t = setInterval(async () => {
      try {
        const d: StatusIndice = await (await fetch("/api/precos/plataformas/indice")).json();
        // Terminou de montar o índice: pesquisa de novo. (A leitura das atas só atualiza o contador.)
        if (indiceAtual.current?.rodando && !d.rodando) setVersaoIndice((v) => v + 1);
        setIndice(d);
      } catch {
        /* tenta de novo no próximo ciclo */
      }
    }, 5000);
    return () => clearInterval(t);
  }, [indiceRodando, atasRodando]);

  useEffect(() => {
    if (!sincronizarUrl || !ativo) return;
    const u = new URLSearchParams({
      ...(sel ? { tipo: sel.tipo, codigo: String(sel.codigo), nivel: sel.nivel, nome: sel.nome } : {}),
      ...(termoAplicado ? { termo: termoAplicado } : {}),
      ...(uf ? { uf } : {}),
    });
    window.history.replaceState(null, "", `?${u}`);
  }, [sel, termoAplicado, uf, ativo, sincronizarUrl]);

  async function incluirUf(sigla: string) {
    setErroPlat(null);
    try {
      const r = await fetch("/api/precos/plataformas/indice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uf: sigla }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setIndice(d);
    } catch (e) {
      setErroPlat((e as Error).message || "Não foi possível incluir a UF.");
    }
  }

  /* ------------------------------ Derivados ------------------------------ */

  const daFonte = useMemo(() => {
    const lista = [...(sel ? (dados?.itens ?? []) : []), ...(plat?.itens ?? [])];
    return lista.filter((p) => !fontesDesligadas.has(p.fonte));
  }, [sel, dados, plat, fontesDesligadas]);
  const todas = useMemo(() => daFonte.filter((p) => !gruposDesligados.has(grupoDe(p))), [daFonte, gruposDesligados]);

  const contagem = useMemo(() => {
    const c: Record<string, number> = { "Compras.gov.br": sel ? (dados?.itens.length ?? 0) : 0, BLL: 0, BNC: 0 };
    for (const p of plat?.itens ?? []) c[p.fonte] = (c[p.fonte] ?? 0) + 1;
    return c;
  }, [sel, dados, plat]);
  const contagemGrupo = useMemo(() => {
    const c: Record<Grupo, number> = { vencedor: 0, participante: 0, eliminado: 0 };
    for (const p of daFonte) c[grupoDe(p)]++;
    return c;
  }, [daFonte]);

  const termosFiltro = useMemo(() => normalizar(filtroTexto).split(" ").filter(Boolean), [filtroTexto]);
  const filtrados = useMemo(() => {
    return todas.filter((p) => {
      if (itemCatalogo && p.codigoItem !== itemCatalogo) return false;
      if (termosFiltro.length) {
        const t = normalizar(`${p.descricao} ${p.objeto ?? ""} ${p.marca ?? ""} ${p.fornecedor ?? ""} ${p.orgao ?? ""} ${p.uasg ?? ""} ${p.municipio ?? ""}`);
        if (!termosFiltro.every((x) => t.includes(x))) return false;
      }
      return true;
    });
  }, [todas, itemCatalogo, termosFiltro]);

  const faixa = useMemo(() => faixaTipica(filtrados.map((p) => p.preco)), [filtrados]);
  const foraDaCurva = useMemo(() => new Set(faixa ? filtrados.filter((p) => p.preco < faixa.baixo || p.preco > faixa.alto).map((p) => p.idItem) : []), [filtrados, faixa]);
  const considerados = excluirForaCurva ? filtrados.filter((p) => !foraDaCurva.has(p.idItem)) : filtrados;
  const est = useMemo(() => estatisticas(considerados.map((p) => p.preco)), [considerados]);
  const fontesNoCalculo = FONTES.filter((f) => considerados.some((p) => p.fonte === f));

  const itensDoCatalogo = useMemo(() => {
    if (sel?.nivel !== "pdm" || !dados) return [];
    const m = new Map<number, { codigo: number; descricao: string; n: number }>();
    for (const p of dados.itens) {
      if (!p.codigoItem) continue;
      const x = m.get(p.codigoItem) ?? { codigo: p.codigoItem, descricao: p.descricao, n: 0 };
      x.n++;
      m.set(p.codigoItem, x);
    }
    return Array.from(m.values()).sort((a, b) => b.n - a.n);
  }, [sel, dados]);

  const ordenados = useMemo(() => {
    const l = [...filtrados];
    if (ordem === "preco_asc") l.sort((a, b) => a.preco - b.preco);
    else if (ordem === "preco_desc") l.sort((a, b) => b.preco - a.preco);
    else l.sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
    return l;
  }, [filtrados, ordem]);

  const ufs = useMemo(() => {
    const e = UFS.find((u) => u.sigla === ufEmpresa);
    return e ? [e, ...UFS.filter((u) => u.sigla !== e.sigla)] : UFS;
  }, [ufEmpresa]);

  async function abrirNoPncp(p: PrecoPraticado) {
    setAbrindo(p.idItem);
    // Abre a aba já no clique (senão o navegador bloqueia) e depois aponta para o PNCP.
    const aba = window.open("about:blank", "_blank");
    if (aba) aba.opener = null;
    try {
      const r = await fetch(`/api/precos/compra?id=${p.idCompra}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      if (aba) aba.location.href = d.linkPncp;
      else window.open(d.linkPncp, "_blank", "noopener");
    } catch (e) {
      aba?.close();
      setErro((e as Error).message || "Não foi possível abrir a compra.");
    } finally {
      setAbrindo(null);
    }
  }

  const nomePesquisa = sel?.nome ?? termoAplicado;
  const gruposNoCalculo = GRUPOS.filter((gr) => considerados.some((p) => grupoDe(p) === gr.id)).map((gr) => gr.rotulo.toLowerCase());
  const usar = (valor: number, como: string) =>
    onUsarPreco?.(
      Math.round(valor * 100) / 100,
      `${como} de ${est?.n ?? 0} preços praticados — ${nomePesquisa}${uf ? ` (${uf})` : ""}, ${fontesNoCalculo.join(" + ")}${gruposNoCalculo.length > 1 || gruposNoCalculo[0] !== "vencedores" ? ` (${gruposNoCalculo.join(", ")})` : ""}, últimos ${meses} meses`,
    );

  // Espera inicial: só some quando a fonte principal da pesquisa responde.
  const aguardando = sel ? carregando : carregandoPlat && !plat;
  const temResposta = Boolean((sel && dados) || plat);
  const periodo = (sel && dados?.periodo) || plat?.periodo;

  /* -------------------------------- Tela -------------------------------- */

  const materiais = opcoes?.filter((o) => o.tipo === "M") ?? [];
  const servicos = opcoes?.filter((o) => o.tipo === "S") ?? [];

  function situacaoFonte(f: (typeof FONTES)[number]): string {
    if (f === "Compras.gov.br") {
      if (!sel) return "escolha um código do catálogo";
      if (carregando) return "consultando…";
      return erro && !dados ? "falhou" : `${contagem[f].toLocaleString("pt-BR")}`;
    }
    if (!termoAplicado) return "informe o termo";
    if (carregandoPlat) return "consultando…";
    if (erroPlat) return "falhou";
    if (plat?.ufForaDoIndice) return `${uf} fora do índice`;
    return `${(contagem[f] ?? 0).toLocaleString("pt-BR")}`;
  }

  return (
    <div className="space-y-4">
      <Cartao>
        <form
          className="flex flex-wrap gap-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSel(null);
            setDados(null);
            setTermoAplicado("");
            buscarCatalogo();
          }}
        >
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <Campo className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="O que você quer cotar? Ex.: câmera, disjuntor, cabo de rede, reforma predial, ou o código CATMAT/CATSER" />
          </div>
          <Botao type="submit" variante="primario" carregando={buscandoCatalogo} icone={<Search className="size-4" />}>
            Pesquisar
          </Botao>
        </form>

        {sel && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
            <Badge cor={sel.tipo === "M" ? "blue" : "violet"}>{sel.tipo === "M" ? "Material" : "Serviço"}</Badge>
            <span className="min-w-0 text-sm font-medium text-slate-900 wrap-break-word">{sel.nome}</span>
            <span className="text-xs text-slate-400">{rotuloSelecionado(sel)}</span>
            {opcoes && opcoes.length > 1 && (
              <button
                className="ml-auto text-xs font-medium text-marca-700 hover:underline"
                onClick={() => {
                  setSel(null);
                  setTermoAplicado("");
                }}
              >
                Trocar código
              </button>
            )}
          </div>
        )}

        {!sel && termoAplicado && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3">
            <Badge cor="slate">Texto</Badge>
            <span className="min-w-0 text-sm font-medium text-slate-900 wrap-break-word">Pesquisa por texto no BLL e na BNC: “{termoAplicado}”</span>
            {opcoes && opcoes.length > 0 && (
              <button className="ml-auto text-xs font-medium text-marca-700 hover:underline" onClick={() => setTermoAplicado("")}>
                Escolher um código do catálogo
              </button>
            )}
          </div>
        )}

        {!sel && !termoAplicado && opcoes && (
          <div className="border-t border-slate-100 px-4 py-3">
            {avisoCatalogo && <Aviso tipo="alerta" className="mb-3">{avisoCatalogo}</Aviso>}
            {!opcoes.length ? (
              <p className="text-sm text-slate-500">Nada no catálogo do Compras.gov.br com esse nome. Tente uma palavra mais genérica (ex.: “câmera” em vez de “câmera bullet 4MP”).</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {[
                  { titulo: "Materiais (famílias do catálogo)", lista: materiais },
                  { titulo: "Serviços", lista: servicos },
                ]
                  .filter((g) => g.lista.length)
                  .map((g) => (
                    <div key={g.titulo} className="min-w-0">
                      <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{g.titulo}</p>
                      <ul className="max-h-80 space-y-0.5 overflow-y-auto pr-1">
                        {g.lista.map((o) => (
                          <li key={`${o.tipo}${o.codigo}${o.nivel}`}>
                            <button onClick={() => escolher(o)} className="w-full rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-marca-50">
                              <span className="block text-sm text-slate-800 wrap-break-word">{o.nome}</span>
                              <span className="block text-[11px] text-slate-400">
                                {o.classe ? `${o.classe} · ` : ""}
                                {o.tipo === "S" ? "CATSER" : o.nivel === "pdm" ? "PDM" : "CATMAT"} {o.codigo}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            )}
            {sugerirTermo(q) && (
              <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                Não achou no catálogo?{" "}
                <button className="font-medium text-marca-700 hover:underline" onClick={pesquisarSoPorTexto}>
                  Pesquisar “{sugerirTermo(q)}” direto no BLL e na BNC
                </button>
              </p>
            )}
          </div>
        )}
      </Cartao>

      {erro && (
        <Aviso tipo="erro" className="flex items-start justify-between gap-3">
          <span>{erro}</span>
          <button onClick={() => setErro(null)}>
            <X className="size-4" />
          </button>
        </Aviso>
      )}

      {!ativo && !opcoes && !buscandoCatalogo && (
        <Cartao>
          <Vazio
            icone={<Tags className="size-5" />}
            titulo="Pesquise quanto o governo pagou"
            descricao="Preços homologados nas compras do Compras.gov.br (governo federal e estados e municípios que usam o sistema) e nas plataformas BLL e BNC (muito usadas por prefeituras): fornecedor, órgão e data. No BLL e na BNC aparecem também os lances de quem perdeu e as propostas desclassificadas e inabilitadas, lidos das atas de sessão. Use como referência para a sua proposta ou para conferir o preço estimado do edital."
          />
        </Cartao>
      )}

      {ativo && (
        <>
          <Cartao className="grid gap-3 p-4 md:grid-cols-[230px_190px_1fr_auto] md:items-end">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Onde</label>
              <Selecao value={uf} onChange={(e) => setUf(e.target.value)}>
                <option value="">Todo o Brasil</option>
                {ufs.map((u) => (
                  <option key={u.sigla} value={u.sigla}>
                    {u.sigla} — {u.nome}
                  </option>
                ))}
              </Selecao>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Período</label>
              <Selecao value={meses} onChange={(e) => setMeses(Number(e.target.value))}>
                {PERIODOS.map((m) => (
                  <option key={m} value={m}>
                    Últimos {m} meses
                  </option>
                ))}
              </Selecao>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Filtrar resultados</label>
              <Campo value={filtroTexto} onChange={(e) => setFiltroTexto(e.target.value)} placeholder={sel?.tipo === "S" ? "Ex.: manutenção preventiva, instalação, Niterói" : "Ex.: PTZ, 4MP, Intelbras, Niterói"} />
            </div>
            <Interruptor
              marcado={excluirForaCurva}
              aoMudar={setExcluirForaCurva}
              rotulo="Excluir fora da curva"
              ajuda="Tira do cálculo os preços muito abaixo ou muito acima da faixa típica (intervalo interquartil), como pede a IN SEGES 65/2021 para preços inexequíveis ou excessivos."
            />
          </Cartao>

          {/* Fontes: liga/desliga cada uma e define o termo procurado no BLL/BNC */}
          <Cartao className="space-y-3 p-4">
            <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-600">Fontes</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {FONTES.map((f) => {
                    const sem = f === "Compras.gov.br" ? !sel : !termoAplicado;
                    return (
                      <label key={f} className={cx("inline-flex items-center gap-1.5 text-sm", sem ? "text-slate-400" : "text-slate-800")}>
                        <input
                          type="checkbox"
                          className="size-4 accent-marca-600"
                          checked={!fontesDesligadas.has(f)}
                          disabled={sem}
                          onChange={(e) =>
                            setFontesDesligadas((s) => {
                              const n = new Set(s);
                              if (e.target.checked) n.delete(f);
                              else n.add(f);
                              return n;
                            })
                          }
                        />
                        {f}
                        <span className="text-xs text-slate-400 tabular-nums">({situacaoFonte(f)})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-600">Quem ofertou</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {GRUPOS.map((gr) => (
                    <label key={gr.id} className="inline-flex items-center gap-1.5 text-sm text-slate-800" title={gr.ajuda}>
                      <input
                        type="checkbox"
                        className="size-4 accent-marca-600"
                        checked={!gruposDesligados.has(gr.id)}
                        onChange={(e) =>
                          setGruposDesligados((s) => {
                            const n = new Set(s);
                            if (e.target.checked) n.delete(gr.id);
                            else n.add(gr.id);
                            return n;
                          })
                        }
                      />
                      {gr.rotulo}
                      <span className="text-xs text-slate-400 tabular-nums">({contagemGrupo[gr.id].toLocaleString("pt-BR")})</span>
                    </label>
                  ))}
                </div>
              </div>
              <form
                className="flex min-w-64 flex-1 items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const t = termo.trim();
                  if (t.length >= 2) {
                    if (t === termoAplicado) setVersaoIndice((v) => v + 1);
                    else setTermoAplicado(t);
                  }
                }}
              >
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-medium text-slate-600" title="O BLL e a BNC não usam o código do catálogo: o termo é procurado na descrição dos itens. Poucas palavras funcionam melhor.">
                    Procurar no BLL e na BNC
                  </label>
                  <Campo value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Ex.: câmera, disjuntor, cftv" />
                </div>
                <Botao type="submit" carregando={carregandoPlat} icone={<Search className="size-4" />}>
                  Buscar
                </Botao>
              </form>
            </div>

            <div className="flex items-start gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
              {indice?.rodando ? <Loader2 className="mt-px size-3.5 shrink-0 animate-spin text-marca-600" /> : <Database className="mt-px size-3.5 shrink-0 text-slate-400" />}
              {indice?.rodando ? (
                <span className="min-w-0 flex-1">
                  Atualizando o índice do BLL/BNC ({indice.ufs.join(", ")}): {indice.etapa} — {indice.feitas.toLocaleString("pt-BR")} de {indice.total.toLocaleString("pt-BR")}.{" "}
                  {indice.atualizadoEm ? "Os preços já indexados continuam valendo." : "O PNCP limita as consultas, então a primeira vez leva alguns minutos; os preços aparecem quando terminar."}
                </span>
              ) : indice ? (
                <span className="min-w-0 flex-1">
                  Índice BLL/BNC: {indice.ufs.join(", ")} · {indice.compras.toLocaleString("pt-BR")} compras e {indice.itens.toLocaleString("pt-BR")} itens dos últimos 12 meses
                  {indice.atualizadoEm ? ` · atualizado em ${dataBR(indice.atualizadoEm, true)}` : " · ainda não montado"}
                  {!uf && indice.ufs.length < 27 ? ". Em “Todo o Brasil”, BLL/BNC cobrem só as UFs do índice." : "."}
                  {meses > 12 ? " Nessas plataformas a pesquisa vai até 12 meses." : ""}
                </span>
              ) : (
                <span className="min-w-0 flex-1">Lendo a situação do índice do BLL/BNC…</span>
              )}
              {podeIncluirUf && uf && indice && !indice.ufs.includes(uf) && (
                <Botao tamanho="sm" variante="secundario" className="-my-1 shrink-0" onClick={() => incluirUf(uf)}>
                  Incluir {uf} no índice
                </Botao>
              )}
            </div>
            {indice?.atas && (indice.atas.rodando || indice.atas.lidas > 0 || indice.atas.pendentes > 0) && (
              <div className="flex items-start gap-2 text-xs text-slate-500">
                {indice.atas.rodando ? <Loader2 className="mt-px size-3.5 shrink-0 animate-spin text-marca-600" /> : <FileText className="mt-px size-3.5 shrink-0 text-slate-400" />}
                <span className="min-w-0 flex-1">
                  {indice.atas.rodando
                    ? `Lendo as atas de sessão do BLL/BNC (demais participantes, desclassificados e inabilitados): ${indice.atas.feitas.toLocaleString("pt-BR")} de ${indice.atas.total.toLocaleString("pt-BR")} compras. `
                    : "Atas de sessão do BLL/BNC: "}
                  {indice.atas.lidas.toLocaleString("pt-BR")} compras lidas, {indice.atas.precos.toLocaleString("pt-BR")} preços de participantes
                  {!indice.atas.rodando && indice.atas.pendentes > 0 ? ` · ${indice.atas.pendentes.toLocaleString("pt-BR")} compras na fila (a leitura continua sozinha)` : ""}.
                </span>
              </div>
            )}
            {indice?.atas?.erro && !indice.atas.rodando && <Aviso tipo="alerta">{indice.atas.erro}</Aviso>}
            {plat && plat.atasPendentes > 0 && (
              <p className="text-xs text-marca-800">
                <Loader2 className="mr-1 inline size-3.5 animate-spin align-[-3px]" />
                Lendo as atas de {plat.atasPendentes.toLocaleString("pt-BR")} {plat.atasPendentes === 1 ? "compra" : "compras"} com “{termoAplicado}” para trazer os demais participantes. A lista se completa sozinha.
              </p>
            )}
            {indice?.erro && !indice.rodando && <Aviso tipo="alerta">{indice.erro}. Tenta de novo sozinho mais tarde.</Aviso>}
            {erroPlat && <Aviso tipo="erro">{erroPlat}</Aviso>}
            {plat && !plat.ufForaDoIndice && !plat.itensEncontrados && !indice?.rodando && (
              <p className="text-xs text-slate-500">
                Nada no BLL/BNC com “{termoAplicado}” no nome do item{uf ? ` em ${uf}` : ""}. Use menos palavras ou o nome mais comum do item (ex.: “câmera” em vez de “câmera bullet 4MP”).
              </p>
            )}
            {plat && plat.itensForaDoFoco > 0 && (
              <p className="text-xs text-slate-500">
                {plat.itensForaDoFoco.toLocaleString("pt-BR")} {plat.itensForaDoFoco === 1 ? "item só cita" : "itens só citam"} “{termoAplicado}” no meio da especificação (ex.: um notebook “com câmera”) e {plat.itensForaDoFoco === 1 ? "ficou" : "ficaram"} de fora.
              </p>
            )}
            {plat?.ufForaDoIndice && (
              <p className="text-xs text-slate-500">
                {podeIncluirUf
                  ? `O índice do BLL/BNC ainda não tem ${uf}. Clique em “Incluir ${uf} no índice”: as compras de ${uf} são lidas em segundo plano (alguns minutos) e ficam atualizadas todo dia.`
                  : `O índice do BLL/BNC ainda não cobre ${uf} (hoje: ${indice?.ufs.join(", ") ?? "—"}). Os preços do Compras.gov.br, acima, valem para todo o Brasil.`}
              </p>
            )}
          </Cartao>

          {aguardando ? (
            <Cartao className="p-5">
              <Carregando texto={sel ? "Consultando preços no Compras.gov.br…" : "Consultando preços no BLL e na BNC…"} />
            </Cartao>
          ) : !todas.length && indice?.rodando && !indice.atualizadoEm && (!sel || !dados?.itens.length) ? (
            <Cartao>
              <Vazio
                icone={<Loader2 className="size-5 animate-spin" />}
                titulo="Montando o índice do BLL e da BNC"
                descricao="Na primeira vez o sistema lê as compras dos últimos 12 meses da sua UF no PNCP, que limita as consultas por minuto: leva alguns minutos. Esta tela atualiza sozinha quando terminar."
              />
            </Cartao>
          ) : temResposta && !todas.length && !carregandoPlat ? (
            <Cartao>
              <Vazio titulo="Nenhum preço homologado no período" descricao={uf ? "Tente “Todo o Brasil”, um período maior ou outro termo no BLL/BNC." : "Tente um período maior, outro código do catálogo ou outro termo no BLL/BNC."} />
            </Cartao>
          ) : temResposta ? (
            <>
              {itensDoCatalogo.length > 1 && dados && (
                <Cartao className="p-4">
                  <p className="mb-2 text-xs font-medium text-slate-600">Esta família tem itens bem diferentes entre si. Escolha o mais parecido com o seu para um preço mais justo (vale para o Compras.gov.br):</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button onClick={() => setItemCatalogo(null)} className={cx("rounded-full border px-2.5 py-1 text-xs", !itemCatalogo ? "border-marca-600 bg-marca-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50")}>
                      Todos ({dados.itens.length})
                    </button>
                    {itensDoCatalogo.slice(0, 12).map((i) => (
                      <button
                        key={i.codigo}
                        title={i.descricao}
                        onClick={() => setItemCatalogo(i.codigo === itemCatalogo ? null : i.codigo)}
                        className={cx("max-w-full truncate rounded-full border px-2.5 py-1 text-left text-xs sm:max-w-md", itemCatalogo === i.codigo ? "border-marca-600 bg-marca-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50")}
                      >
                        {i.descricao.replace(/^[^,]+,\s*/, "").slice(0, 70) || i.descricao} ({i.n})
                      </button>
                    ))}
                  </div>
                </Cartao>
              )}

              {est ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {[
                    { rotulo: "Mediana", valor: est.mediana, destaque: true, ajuda: "Metade pagou menos, metade pagou mais. É a referência mais segura." },
                    { rotulo: "Média", valor: est.media },
                    { rotulo: "Menor preço", valor: est.min },
                    { rotulo: "Maior preço", valor: est.max },
                  ].map((m) => (
                    <Cartao key={m.rotulo} className={cx("px-4 py-3", m.destaque && "border-marca-200 bg-marca-50/50")}>
                      <p className="text-xs font-medium text-slate-500" title={m.ajuda}>
                        {m.rotulo}
                      </p>
                      <p className={cx("text-lg font-semibold tracking-tight tabular-nums", m.destaque ? "text-marca-800" : "text-slate-900")}>{brl(m.valor)}</p>
                      {onUsarPreco && (
                        <button onClick={() => usar(m.valor, m.rotulo)} className="mt-0.5 text-xs font-medium text-marca-700 hover:underline">
                          Usar este valor
                        </button>
                      )}
                    </Cartao>
                  ))}
                  <Cartao className="col-span-2 px-4 py-3 md:col-span-1">
                    <p className="text-xs font-medium text-slate-500">Preços no cálculo</p>
                    <p className="text-lg font-semibold tracking-tight text-slate-900 tabular-nums">{est.n.toLocaleString("pt-BR")}</p>
                    <p className="text-[11px] text-slate-500">
                      {excluirForaCurva && foraDaCurva.size ? `${foraDaCurva.size} fora da curva excluídos` : `de ${filtrados.length.toLocaleString("pt-BR")} encontrados`}
                    </p>
                  </Cartao>
                </div>
              ) : (
                <Aviso>Nenhum preço com esses filtros.</Aviso>
              )}

              {sel && dados?.truncado && !fontesDesligadas.has("Compras.gov.br") && (
                <Aviso tipo="info">
                  O Compras.gov.br tem {dados.total.toLocaleString("pt-BR")} preços para esta pesquisa; aqui estão os {dados.itens.length.toLocaleString("pt-BR")} mais recentes. Para focar, escolha a UF ou um período menor.
                </Aviso>
              )}
              {plat?.truncado && (
                <Aviso tipo="info">
                  No BLL/BNC o termo “{termoAplicado}” casou com {plat.itensEncontrados.toLocaleString("pt-BR")} itens; aqui estão os preços dos mais recentes. Use um termo mais específico para focar.
                </Aviso>
              )}
              {sel?.tipo === "S" && (
                <Aviso tipo="alerta">
                  Em serviços o preço costuma ser o valor do contrato inteiro (quantidade 1), então varia com o tamanho da obra. Abra as compras parecidas com a sua e compare o objeto antes de usar como referência.
                </Aviso>
              )}
              {plat && plat.itens.length > 0 && (!fontesDesligadas.has("BLL") || !fontesDesligadas.has("BNC")) && (
                <p className="px-1 text-xs text-slate-500">
                  BLL e BNC: o termo é procurado na descrição dos itens, então confira se cada linha é mesmo o que você vai cotar (e a unidade) antes de usar o valor. Use “Filtrar resultados” para refinar.
                  {plat.participantes > 0 &&
                    " Os demais participantes vêm da ata de sessão: é o último lance de cada um. Quando o lote tinha vários itens, a ata só traz o total do lote, então vale a proposta inicial de cada item (as que só repetem o valor estimado pelo órgão ficam de fora)."}
                </p>
              )}
              {est && est.cv > 50 && sel?.tipo !== "S" && (
                <Aviso tipo="alerta">
                  Os preços estão muito dispersos (variação de {Math.round(est.cv)}%). {itensDoCatalogo.length > 1 ? "Escolha o item mais parecido acima ou filtre" : "Filtre"} pela descrição para uma referência confiável.
                </Aviso>
              )}

              <Cartao>
                <CartaoTitulo
                  titulo={`${filtrados.length.toLocaleString("pt-BR")} preços`}
                  descricao={`${FONTES.filter((f) => contagem[f] && !fontesDesligadas.has(f)).join(" + ") || "—"}${periodo ? ` · ${dataBR(periodo.inicio)} a ${dataBR(periodo.fim)}` : ""}${uf ? ` · ${uf}` : " · Brasil"}${carregandoPlat ? " · consultando BLL/BNC…" : ""}`}
                  acao={
                    <Botao tamanho="sm" icone={<FileSpreadsheet className="size-3.5" />} onClick={() => baixarCsv(nomePesquisa, ordenados, foraDaCurva)} disabled={!filtrados.length}>
                      Exportar CSV
                    </Botao>
                  }
                />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[880px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-left text-[11px] tracking-wide text-slate-500 uppercase">
                        <th className="px-4 py-2 font-medium">Data</th>
                        <th className="px-3 py-2 font-medium">{sel?.tipo === "S" ? "Objeto / item" : "Item"}</th>
                        <th className="px-3 py-2 font-medium">Comprador</th>
                        <th className="px-3 py-2 font-medium">Fornecedor</th>
                        <th className="px-3 py-2 text-right font-medium">Qtd.</th>
                        <th className="px-3 py-2 text-right font-medium">
                          <button className="inline-flex items-center gap-1 uppercase hover:text-slate-800" onClick={() => setOrdem((o) => (o === "preco_asc" ? "preco_desc" : o === "preco_desc" ? "data" : "preco_asc"))}>
                            Preço unit. <ArrowUpDown className="size-3" />
                          </button>
                        </th>
                        <th className="px-4 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ordenados.slice(0, limite).map((p) => {
                        const fora = foraDaCurva.has(p.idItem);
                        const texto = textoItem(p, sel);
                        return (
                          <tr key={p.idItem} className={cx("align-top", fora && "bg-slate-50/80 text-slate-400")}>
                            <td className="px-4 py-2 text-xs whitespace-nowrap">{dataBR(p.data)}</td>
                            <td className="max-w-md px-3 py-2">
                              <span className={cx("line-clamp-3 text-[13px] wrap-break-word", !fora && "text-slate-800")} title={p.objeto && p.objeto !== texto ? `${texto}\n\nObjeto da compra: ${p.objeto}` : texto}>
                                {texto}
                              </span>
                              <span className="mt-0.5 flex flex-wrap gap-1">
                                {COR_FONTE[p.fonte] && <Badge cor={COR_FONTE[p.fonte]}>{p.fonte}</Badge>}
                                {(() => {
                                  const e = etiquetaSituacao(p);
                                  return e ? (
                                    <Badge cor={e.cor} title={e.ajuda}>
                                      {e.texto}
                                      {p.tipoPreco !== "homologado" ? ` · ${ROTULO_TIPO[p.tipoPreco]}` : ""}
                                    </Badge>
                                  ) : null;
                                })()}
                                {p.marca && <Badge>{p.marca}</Badge>}
                                {p.srp && <Badge cor="sky">Registro de preços</Badge>}
                                {fora && <Badge cor="amber">fora da curva</Badge>}
                              </span>
                            </td>
                            <td className="max-w-56 px-3 py-2 text-xs">
                              <span className={cx("block wrap-break-word", !fora && "text-slate-700")}>{p.uasg || p.orgao}</span>
                              <span className="text-slate-400">
                                {[p.municipio, p.uf].filter(Boolean).join("/")}
                                {p.modalidade ? ` · ${p.modalidade}` : ""}
                              </span>
                            </td>
                            <td className="max-w-48 px-3 py-2 text-xs wrap-break-word">
                              {p.fornecedor ?? "—"}
                              {p.fornecedorCnpj && p.situacao !== "vencedor" && <span className="block text-slate-400 tabular-nums">{p.fornecedorCnpj}</span>}
                            </td>
                            <td className="px-3 py-2 text-right text-xs whitespace-nowrap tabular-nums">
                              {p.quantidade.toLocaleString("pt-BR")} {p.unidade?.toLowerCase() ?? ""}
                            </td>
                            <td className={cx("px-3 py-2 text-right font-medium whitespace-nowrap tabular-nums", !fora && "text-slate-900")}>{brl(p.preco)}</td>
                            <td className="px-4 py-2 text-right whitespace-nowrap">
                              <div className="flex justify-end gap-2">
                                {p.linkAta && (
                                  <a className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-marca-700" title="Abrir a ata de sessão (PDF) de onde saiu este preço" href={p.linkAta} target="_blank" rel="noopener noreferrer">
                                    Ata <FileText className="size-3" />
                                  </a>
                                )}
                                {onUsarPreco && (
                                  <button className="text-xs font-medium text-marca-700 hover:underline" onClick={() =>
                                      onUsarPreco(
                                        p.preco,
                                        p.situacao === "vencedor"
                                          ? `Preço pago por ${p.uasg || p.orgao} em ${dataBR(p.data)} (${p.fonte}, compra ${p.idCompra})`
                                          : `${ROTULO_TIPO[p.tipoPreco]} de ${p.fornecedor ?? "participante"} (${etiquetaSituacao(p)?.texto.toLowerCase()}) na compra de ${p.uasg || p.orgao} em ${dataBR(p.data)} (${p.fonte}, ${p.idCompra})`,
                                      )
                                    }>
                                    Usar
                                  </button>
                                )}
                                {p.linkPncp ? (
                                  <a className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-marca-700" title="Abrir a compra no PNCP" href={p.linkPncp} target="_blank" rel="noopener noreferrer">
                                    PNCP <ExternalLink className="size-3" />
                                  </a>
                                ) : (
                                  <button className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-marca-700" title="Abrir a compra no PNCP" onClick={() => abrirNoPncp(p)} disabled={abrindo === p.idItem}>
                                    {abrindo === p.idItem ? "Abrindo…" : "PNCP"} <ExternalLink className="size-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {ordenados.length > limite && (
                  <div className="border-t border-slate-100 p-3 text-center">
                    <Botao tamanho="sm" variante="fantasma" onClick={() => setLimite((l) => l + POR_PAGINA)}>
                      Mostrar mais ({(ordenados.length - limite).toLocaleString("pt-BR")} restantes)
                    </Botao>
                  </div>
                )}
              </Cartao>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
