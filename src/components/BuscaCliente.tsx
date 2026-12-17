"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BookmarkPlus, Filter, Newspaper, Save, Search, SearchX, X } from "lucide-react";
import { FILTROS_PADRAO, normalizarFiltros } from "@/lib/constants";
import { parseTermos } from "@/lib/text";
import type { Filtros, Licitacao, Perfil, ResultadoBusca } from "@/lib/types";
import { LicitacaoCard } from "./LicitacaoCard";
import { PainelFiltros } from "./PainelFiltros";
import { Aviso, Badge, Botao, Cabecalho, Campo, Cartao, cx, Interruptor, Selecao, Vazio } from "./ui";

type Ordem = "recentes" | "prazo" | "valor";

function ordenar(lista: Licitacao[], ordem: Ordem) {
  const c = [...lista];
  if (ordem === "prazo") c.sort((a, b) => (a.dataEncerramentoPropostas ?? "9999").localeCompare(b.dataEncerramentoPropostas ?? "9999"));
  else if (ordem === "valor") c.sort((a, b) => (b.valorEstimado ?? -1) - (a.valorEstimado ?? -1));
  else c.sort((a, b) => (b.dataPublicacao ?? "").localeCompare(a.dataPublicacao ?? ""));
  return c;
}

export function BuscaCliente({
  perfis,
  crmIds,
  analisadas,
  perfilInicial,
  termoInicial,
}: {
  perfis: Perfil[];
  crmIds: string[];
  analisadas: string[];
  perfilInicial: number | null;
  termoInicial: string;
}) {
  const router = useRouter();
  const [filtros, setFiltros] = useState<Filtros>(() => {
    const p = perfis.find((x) => x.id === perfilInicial);
    if (p) return p.filtros;
    return { ...FILTROS_PADRAO, termos: parseTermos(termoInicial) };
  });
  const [perfilAtivo, setPerfilAtivo] = useState<number | null>(perfilInicial);
  const [texto, setTexto] = useState(filtros.termos.join(", "));
  const [resultado, setResultado] = useState<ResultadoBusca | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<"pncp" | "diario">("pncp");
  const [ordem, setOrdem] = useState<Ordem>("recentes");
  const [limite, setLimite] = useState(40);
  const [refino, setRefino] = useState("");
  const [filtrosMobile, setFiltrosMobile] = useState(false);
  const [salvar, setSalvar] = useState<{ aberto: boolean; nome: string; salvando: boolean; msg?: string }>({ aberto: false, nome: "", salvando: false });
  const crm = useMemo(() => new Set(crmIds), [crmIds]);
  const jaAnalisadas = useMemo(() => new Set(analisadas), [analisadas]);
  const iniciou = useRef(false);

  async function executar(f: Filtros) {
    const fin = normalizarFiltros(f);
    setFiltros(fin);
    if (!fin.termos.length && !fin.numero && !fin.ufs.length) {
      setErro("Digite ao menos uma palavra-chave, um número ou escolha um estado.");
      return;
    }
    setCarregando(true);
    setErro(null);
    setSegundos(0);
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    try {
      const r = await fetch("/api/busca", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filtros: fin }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro || "Falha na busca");
      setResultado(d);
      setLimite(40);
      setAba(d.licitacoes.length || !d.diarios.length ? "pncp" : "diario");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      clearInterval(t);
      setCarregando(false);
    }
  }

  /** Busca com os filtros da tela e as palavras digitadas no campo principal. */
  const buscar = () => executar({ ...filtros, termos: parseTermos(texto) });

  useEffect(() => {
    if (iniciou.current) return;
    iniciou.current = true;
    if (perfilInicial || termoInicial) void buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function carregarPerfil(p: Perfil) {
    setPerfilAtivo(p.id);
    setTexto(p.filtros.termos.join(", "));
    router.replace(`/buscar?perfil=${p.id}`, { scroll: false });
    void executar(p.filtros);
  }

  async function salvarPerfil(atualizar: boolean) {
    const fin = normalizarFiltros({ ...filtros, termos: parseTermos(texto) });
    const atual = perfis.find((p) => p.id === perfilAtivo);
    const nome = atualizar ? atual?.nome : salvar.nome.trim();
    if (!nome) return setSalvar((s) => ({ ...s, msg: "Dê um nome ao perfil" }));
    setSalvar((s) => ({ ...s, salvando: true, msg: undefined }));
    const r = await fetch("/api/perfis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: atualizar ? perfilAtivo : undefined, nome, descricao: atual && atualizar ? atual.descricao : "", cor: atual?.cor ?? "blue", filtros: fin }),
    });
    const d = await r.json();
    if (!r.ok) return setSalvar((s) => ({ ...s, salvando: false, msg: d.erro }));
    setSalvar({ aberto: false, nome: "", salvando: false, msg: atualizar ? "Perfil atualizado" : "Perfil criado" });
    setPerfilAtivo(d.perfil.id);
    router.refresh();
  }

  const lista = useMemo(() => {
    if (!resultado) return [];
    const base = aba === "pncp" ? resultado.licitacoes : resultado.diarios;
    const r = refino.trim().toLowerCase();
    const filtrada = r
      ? base.filter((l) => `${l.objeto} ${l.orgao} ${l.municipio} ${l.trechos.join(" ")}`.toLowerCase().includes(r))
      : base;
    return ordenar(filtrada, ordem);
  }, [resultado, aba, ordem, refino]);

  const perfilAtual = perfis.find((p) => p.id === perfilAtivo);

  return (
    <>
      <Cabecalho
        titulo="Buscar licitações"
        descricao="Consulta ao vivo no PNCP (todos os portais integrados) e nos Diários Oficiais municipais."
      />

      {perfis.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Perfis:</span>
          {perfis.map((p) => (
            <button
              key={p.id}
              onClick={() => carregarPerfil(p)}
              disabled={carregando}
              className={cx(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-60",
                perfilAtivo === p.id ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-marca-400",
              )}
            >
              {p.nome}
            </button>
          ))}
        </div>
      )}

      <Cartao className="mb-5 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void buscar();
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Campo
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder='Palavras-chave separadas por vírgula — ex.: reforma, "instalações elétricas", cftv'
              className="h-11 pl-9 text-[15px]"
              autoFocus={!perfilInicial}
            />
          </div>
          <div className="flex gap-2">
            <Botao type="button" variante="secundario" tamanho="lg" className="lg:hidden" icone={<Filter className="size-4" />} onClick={() => setFiltrosMobile((v) => !v)}>
              Filtros
            </Botao>
            <Botao type="submit" variante="primario" tamanho="lg" carregando={carregando} icone={<Search className="size-4" />}>
              Buscar
            </Botao>
          </div>
        </form>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <span className="shrink-0 text-xs text-slate-500">Excluir:</span>
            <Campo
              key={filtros.excluir.join("|")}
              defaultValue={filtros.excluir.join(", ")}
              onBlur={(e) => setFiltros({ ...filtros, excluir: parseTermos(e.target.value) })}
              placeholder="termos que eliminam o resultado (ex.: reforma tributária)"
              className="h-8 text-[13px]"
            />
          </div>
          <Interruptor marcado={filtros.exigirTermoNoObjeto} aoMudar={(v) => setFiltros({ ...filtros, exigirTermoNoObjeto: v })} rotulo={<span className="text-xs">Palavra precisa estar no objeto</span>} />
        </div>
      </Cartao>

      <div className="flex gap-6">
        <aside className={cx("w-72 shrink-0", filtrosMobile ? "fixed inset-0 z-40 block w-full overflow-y-auto bg-slate-900/30 p-4" : "hidden lg:block")}>
          <Cartao className={cx("sticky top-6", filtrosMobile && "mx-auto max-w-sm")}>
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="text-sm font-semibold text-slate-800">Filtros</p>
              <div className="flex items-center gap-1">
                <button className="text-xs text-slate-500 hover:text-slate-800" onClick={() => setFiltros({ ...FILTROS_PADRAO, termos: filtros.termos })}>
                  Limpar
                </button>
                {filtrosMobile && (
                  <button onClick={() => setFiltrosMobile(false)} className="ml-2 p-1 text-slate-500">
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </div>
            <PainelFiltros filtros={filtros} aoMudar={setFiltros} portaisExtras={resultado?.portaisEncontrados} mostrarTermos={false} />
            <div className="border-t border-slate-100 p-3">
              <Botao
                variante="primario"
                className="w-full"
                carregando={carregando}
                onClick={() => {
                  setFiltrosMobile(false);
                  void buscar();
                }}
              >
                Aplicar filtros
              </Botao>
            </div>
          </Cartao>
        </aside>

        <section className="min-w-0 flex-1">
          {erro && (
            <Aviso tipo="erro" className="mb-4">
              {erro}
            </Aviso>
          )}

          {carregando && (
            <Cartao className="mb-4 flex items-center gap-3 px-5 py-4 text-sm text-slate-600">
              <span className="relative flex size-3">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-marca-500 opacity-60" />
                <span className="relative inline-flex size-3 rounded-full bg-marca-600" />
              </span>
              Consultando {filtros.fontes.includes("pncp") && `PNCP (${Math.max(filtros.termos.length, 1)} consulta${filtros.termos.length > 1 ? "s" : ""})`}
              {filtros.fontes.length > 1 && " e "}
              {filtros.fontes.includes("diario") && "Diários Oficiais"}… {segundos}s
              <span className="text-xs text-slate-400">O PNCP às vezes demora; o sistema repete as tentativas automaticamente.</span>
            </Cartao>
          )}

          {!resultado && !carregando && (
            <Cartao>
              <Vazio
                icone={<Search className="size-6" />}
                titulo="Escolha um perfil ou digite palavras-chave"
                descricao="Cada palavra vira uma consulta no PNCP, que recebe as licitações de todos os portais (Compras.gov.br, SIGA-RJ, Licitações-e, BNC, BLL, Licitanet, BBMNET…). Use aspas para frase exata."
              />
            </Cartao>
          )}

          {resultado && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
                  {(
                    [
                      ["pncp", `Licitações (${resultado.licitacoes.length})`],
                      ["diario", `Diários Oficiais (${resultado.diarios.length})`],
                    ] as const
                  ).map(([id, nome]) => (
                    <button
                      key={id}
                      onClick={() => {
                        setAba(id);
                        setLimite(40);
                      }}
                      className={cx("rounded-md px-3 py-1.5 text-xs font-medium", aba === id ? "bg-marca-600 text-white" : "text-slate-600 hover:bg-slate-50")}
                    >
                      {id === "diario" && <Newspaper className="mr-1 inline size-3.5" />}
                      {nome}
                    </button>
                  ))}
                </div>
                <Campo value={refino} onChange={(e) => setRefino(e.target.value)} placeholder="Filtrar nos resultados…" className="h-8 w-52 text-xs" />
                <Selecao value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} className="h-8 w-auto text-xs">
                  <option value="recentes">Mais recentes</option>
                  <option value="prazo">Prazo mais próximo</option>
                  <option value="valor">Maior valor</option>
                </Selecao>
                <div className="ml-auto flex items-center gap-2">
                  {perfilAtual && (
                    <Botao tamanho="sm" variante="secundario" icone={<Save className="size-3.5" />} carregando={salvar.salvando} onClick={() => salvarPerfil(true)}>
                      Atualizar perfil
                    </Botao>
                  )}
                  <Botao tamanho="sm" variante="secundario" icone={<BookmarkPlus className="size-3.5" />} onClick={() => setSalvar((s) => ({ ...s, aberto: !s.aberto }))}>
                    Salvar como perfil
                  </Botao>
                </div>
              </div>

              {salvar.aberto && (
                <Cartao className="mb-3 flex flex-wrap items-center gap-2 p-3">
                  <Campo autoFocus value={salvar.nome} onChange={(e) => setSalvar((s) => ({ ...s, nome: e.target.value }))} placeholder="Nome do perfil (ex.: Pintura predial — RJ)" className="h-8 max-w-sm text-sm" />
                  <Botao tamanho="sm" variante="primario" carregando={salvar.salvando} onClick={() => salvarPerfil(false)}>
                    Salvar
                  </Botao>
                  <span className="text-xs text-slate-500">O perfil passa a ser monitorado no Painel.</span>
                </Cartao>
              )}
              {salvar.msg && !salvar.aberto && <p className="mb-2 text-xs text-emerald-700">{salvar.msg}</p>}

              <p className="mb-3 text-xs text-slate-500">
                {resultado.consultas} consultas em {(resultado.duracaoMs / 1000).toFixed(1).replace(".", ",")}s · {resultado.descartadas} descartadas pelos filtros
                {resultado.portaisEncontrados.length > 0 && <> · portais: {resultado.portaisEncontrados.length}</>}
              </p>

              {resultado.erros.length > 0 && (
                <Aviso tipo="alerta" className="mb-3">
                  <p className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="size-4" /> Algumas consultas falharam (os demais resultados estão abaixo):
                  </p>
                  <ul className="mt-1 list-disc pl-6 text-xs">
                    {resultado.erros.slice(0, 6).map((e, i) => (
                      <li key={i}>
                        {e.fonte}: {e.mensagem}
                      </li>
                    ))}
                  </ul>
                </Aviso>
              )}

              {lista.length === 0 ? (
                <Cartao>
                  <Vazio
                    icone={<SearchX className="size-6" />}
                    titulo="Nenhum resultado com esses filtros"
                    descricao={aba === "diario" ? "Marque a fonte Diários Oficiais nos filtros ou amplie o período." : "Tente outras palavras, mais estados ou desligue “Palavra precisa estar no objeto”."}
                  />
                </Cartao>
              ) : (
                <div className="space-y-3">
                  {lista.slice(0, limite).map((l) => (
                    <LicitacaoCard key={l.id} l={l} termos={filtros.termos} noCrm={crm.has(l.id)} analisada={jaAnalisadas.has(l.id)} />
                  ))}
                  {lista.length > limite && (
                    <div className="flex justify-center pt-2">
                      <Botao onClick={() => setLimite((n) => n + 40)}>Mostrar mais ({lista.length - limite} restantes)</Botao>
                    </div>
                  )}
                </div>
              )}
              {aba === "pncp" && resultado.licitacoes.some((l) => l.srp) && !filtros.ocultarSrp && (
                <p className="mt-4 text-center text-xs text-slate-400">
                  <Badge cor="amber">Registro de preços</Badge> aparece nos resultados — ative “Ocultar registro de preços” nos filtros para escondê-los.
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
