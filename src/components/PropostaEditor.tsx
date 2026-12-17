"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Download, FileDown, ListPlus, Plus, Save, Sparkles, Tags, Trash2, X } from "lucide-react";
import { gerarPdf, precoComBdi, totalItens } from "@/lib/pdf";
import { brl, dataBR, valorPorExtenso } from "@/lib/text";
import type { Cotacao, Empresa, ItemProposta, Licitacao } from "@/lib/types";
import { PesquisaPrecos } from "./PesquisaPrecos";
import { Aviso, AreaTexto, Badge, Botao, Campo, Cartao, CartaoTitulo, Rotulo, cx } from "./ui";

type Rascunho = Pick<Cotacao, "tipo" | "titulo" | "dados"> & { id?: number };
type Especificacao = { item: string; descricao: string; quantidade: string; unidade: string };

const ITEM_VAZIO: ItemProposta = { descricao: "", unidade: "un", quantidade: 1, valorUnitario: 0 };

function novo(tipo: Cotacao["tipo"], itens: ItemProposta[] = [{ ...ITEM_VAZIO }]): Rascunho {
  return tipo === "proposta"
    ? { tipo, titulo: "Proposta de preços", dados: { itens, validadeDias: 60, bdi: 0, prazoExecucao: "", condicoesPagamento: "Conforme edital", observacoes: "", local: "" } }
    : { tipo, titulo: "Cotação", dados: { itens, fornecedorNome: "", fornecedorEmail: "", prazoResposta: "", observacoes: "" } };
}

/** "1.234,5 m²" → 1234.5 */
function numeroDe(s: string): number {
  const m = String(s ?? "").match(/[\d.,]+/);
  if (!m) return 1;
  const t = m[0].includes(",") ? m[0].replace(/\./g, "").replace(",", ".") : m[0];
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function PropostaEditor({ licitacao: l, empresa, cotacoesIniciais, especificacoes }: { licitacao: Licitacao; empresa: Empresa; cotacoesIniciais: Cotacao[]; especificacoes: Especificacao[] }) {
  const [salvas, setSalvas] = useState(cotacoesIniciais);
  const [atual, setAtual] = useState<Rascunho>(() => cotacoesIniciais[0] ?? novo("proposta"));
  const [salvando, setSalvando] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  /** Índice do item cuja pesquisa de preços está aberta. */
  const [precoDoItem, setPrecoDoItem] = useState<number | null>(null);

  useEffect(() => {
    if (precoDoItem === null) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setPrecoDoItem(null);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [precoDoItem]);

  const d = atual.dados;
  const proposta = atual.tipo === "proposta";
  const bdi = proposta ? d.bdi || 0 : 0;
  const total = useMemo(() => totalItens(d.itens, bdi), [d.itens, bdi]);
  const empresaIncompleta = !empresa.razaoSocial || !empresa.cnpj || !empresa.representanteNome;

  const setDados = (p: Partial<Rascunho["dados"]>) => setAtual((a) => ({ ...a, dados: { ...a.dados, ...p } }));
  const setItem = (k: number, p: Partial<ItemProposta>) => setDados({ itens: d.itens.map((i, j) => (j === k ? { ...i, ...p } : i)) });
  const adicionarItens = (novos: ItemProposta[]) => {
    const atuais = d.itens.filter((i) => i.descricao.trim());
    setDados({ itens: [...atuais, ...novos] });
  };

  async function importarPncp() {
    setImportando(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/licitacoes/${encodeURIComponent(l.id)}/pncp`);
      const dados = await r.json();
      const itens = (dados.itens ?? []) as { descricao: string; unidadeMedida: string; quantidade: number; valorUnitarioEstimado: number }[];
      if (!itens.length) {
        setMsg({ tipo: "info", texto: "O PNCP não tem itens cadastrados para esta licitação (comum em obras com planilha anexa)." });
        return;
      }
      adicionarItens(
        itens.map((i) => ({
          descricao: i.descricao,
          unidade: i.unidadeMedida || "un",
          quantidade: i.quantidade || 1,
          valorUnitario: proposta ? i.valorUnitarioEstimado || 0 : 0,
        })),
      );
      setMsg({ tipo: "ok", texto: `${itens.length} itens importados do PNCP${proposta ? " — preços preenchidos com o valor estimado pelo órgão; ajuste para o seu preço." : "."}` });
    } catch {
      setMsg({ tipo: "erro", texto: "Não foi possível consultar o PNCP agora. Tente de novo." });
    } finally {
      setImportando(false);
    }
  }

  function importarAnalise() {
    adicionarItens(especificacoes.map((e) => ({ descricao: e.item ? `${e.item}${e.descricao ? ` — ${e.descricao}` : ""}` : e.descricao, unidade: e.unidade || "un", quantidade: numeroDe(e.quantidade), valorUnitario: 0 })));
    setMsg({ tipo: "ok", texto: `${especificacoes.length} itens importados da análise do edital.` });
  }

  async function salvar(): Promise<Cotacao | null> {
    setSalvando(true);
    try {
      const r = await fetch("/api/cotacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...atual, licitacaoId: l.id }) });
      const res = await r.json();
      if (!r.ok) throw new Error(res.erro);
      const c = res.cotacao as Cotacao;
      setAtual(c);
      setSalvas((s) => [c, ...s.filter((x) => x.id !== c.id)]);
      setMsg({ tipo: "ok", texto: "Salvo." });
      return c;
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message || "Erro ao salvar" });
      return null;
    } finally {
      setSalvando(false);
    }
  }

  async function baixarPdf() {
    setGerando(true);
    try {
      await salvar();
      await gerarPdf(atual, l, empresa);
    } finally {
      setGerando(false);
    }
  }

  async function excluir(id: number) {
    if (!confirm("Excluir este documento?")) return;
    await fetch(`/api/cotacoes?id=${id}`, { method: "DELETE" });
    setSalvas((s) => s.filter((x) => x.id !== id));
    if (atual.id === id) setAtual(novo("proposta"));
  }

  function duplicarComo(tipo: Cotacao["tipo"]) {
    const base = novo(tipo, d.itens.map((i) => ({ ...i, valorUnitario: tipo === "cotacao" ? 0 : i.valorUnitario })));
    setAtual(base);
    setMsg({ tipo: "info", texto: tipo === "cotacao" ? "Itens copiados para uma nova cotação. Informe o fornecedor e salve." : "Itens copiados para uma nova proposta." });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[240px_1fr]">
      <aside className="space-y-3">
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-1">
          <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setAtual(novo("proposta", d.itens.filter((i) => i.descricao.trim()).length ? d.itens : undefined))}>
            Nova proposta
          </Botao>
          <Botao icone={<Plus className="size-4" />} onClick={() => setAtual(novo("cotacao", d.itens.filter((i) => i.descricao.trim()).length ? d.itens.map((i) => ({ ...i, valorUnitario: 0 })) : undefined))}>
            Nova cotação
          </Botao>
        </div>
        <Cartao>
          <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-500">Salvos ({salvas.length})</p>
          {salvas.length === 0 && <p className="px-4 py-3 text-xs text-slate-400">Nada salvo ainda.</p>}
          <ul className="divide-y divide-slate-100">
            {salvas.map((c) => (
              <li key={c.id} className={cx("group flex items-start gap-2 px-4 py-2.5", atual.id === c.id && "bg-marca-50/60")}>
                <button className="min-w-0 flex-1 text-left" onClick={() => setAtual(c)}>
                  <Badge cor={c.tipo === "proposta" ? "blue" : "amber"}>{c.tipo === "proposta" ? "Proposta" : "Cotação"}</Badge>
                  <p className="mt-1 truncate text-sm text-slate-800">{c.tipo === "cotacao" ? c.dados.fornecedorNome || c.titulo : c.titulo}</p>
                  <p className="text-[11px] text-slate-400">
                    {c.dados.itens.length} itens · {dataBR(c.updatedAt)}
                  </p>
                </button>
                <button onClick={() => excluir(c.id)} className="mt-1 text-slate-300 opacity-0 group-hover:opacity-100 hover:text-rose-600" title="Excluir">
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      </aside>

      <div className="min-w-0 space-y-4">
        {empresaIncompleta && (
          <Aviso tipo="alerta">
            Complete os dados da sua empresa (razão social, CNPJ e representante) em{" "}
            <a href="/empresa" className="font-medium underline">
              Empresa
            </a>{" "}
            — eles vão no cabeçalho e na assinatura do PDF.
          </Aviso>
        )}
        {msg && (
          <Aviso tipo={msg.tipo === "erro" ? "erro" : msg.tipo === "ok" ? "ok" : "info"} className="flex items-start justify-between gap-3">
            <span>{msg.texto}</span>
            <button onClick={() => setMsg(null)}>
              <X className="size-4" />
            </button>
          </Aviso>
        )}

        <Cartao>
          <CartaoTitulo
            titulo={
              <span className="flex items-center gap-2">
                <span className="inline-flex rounded-lg bg-slate-100 p-0.5">
                  {(["proposta", "cotacao"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setAtual((a) => ({ ...a, tipo: t, dados: { ...novo(t).dados, ...a.dados } }))}
                      className={cx("rounded-md px-3 py-1 text-xs font-medium", atual.tipo === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500")}
                    >
                      {t === "proposta" ? "Proposta ao órgão" : "Cotação a fornecedor"}
                    </button>
                  ))}
                </span>
                {atual.id && <span className="text-xs font-normal text-slate-400">#{atual.id}</span>}
              </span>
            }
            descricao={proposta ? "Proposta de preços com valor global por extenso, condições e assinatura." : "Pedido de preço para fornecedores, com colunas em branco para preenchimento."}
            acao={
              <div className="flex gap-2">
                <Botao tamanho="sm" icone={<Save className="size-3.5" />} carregando={salvando} onClick={salvar}>
                  Salvar
                </Botao>
                <Botao tamanho="sm" variante="primario" icone={<FileDown className="size-3.5" />} carregando={gerando} onClick={baixarPdf} disabled={!d.itens.some((i) => i.descricao.trim())}>
                  Baixar PDF
                </Botao>
              </div>
            }
          />
          <div className="grid gap-4 p-5 md:grid-cols-2">
            <div>
              <Rotulo>Título interno</Rotulo>
              <Campo value={atual.titulo} onChange={(e) => setAtual((a) => ({ ...a, titulo: e.target.value }))} />
            </div>
            {proposta ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Rotulo>Validade (dias)</Rotulo>
                    <Campo type="number" min={1} value={d.validadeDias ?? 60} onChange={(e) => setDados({ validadeDias: Number(e.target.value) || 60 })} />
                  </div>
                  <div>
                    <Rotulo ajuda="Percentual aplicado sobre o custo unitário. Deixe 0 se os preços já incluem BDI.">BDI (%)</Rotulo>
                    <Campo type="number" min={0} step="0.01" value={d.bdi ?? 0} onChange={(e) => setDados({ bdi: Number(e.target.value) || 0 })} />
                  </div>
                </div>
                <div>
                  <Rotulo>Prazo de execução / entrega</Rotulo>
                  <Campo value={d.prazoExecucao ?? ""} onChange={(e) => setDados({ prazoExecucao: e.target.value })} placeholder="Ex.: 90 dias corridos a partir da ordem de serviço" />
                </div>
                <div>
                  <Rotulo>Condições de pagamento</Rotulo>
                  <Campo value={d.condicoesPagamento ?? ""} onChange={(e) => setDados({ condicoesPagamento: e.target.value })} placeholder="Conforme edital" />
                </div>
                <div className="md:col-span-2">
                  <Rotulo>Local de execução</Rotulo>
                  <Campo value={d.local ?? ""} onChange={(e) => setDados({ local: e.target.value })} placeholder={[l.municipio, l.uf].filter(Boolean).join("/")} />
                </div>
              </>
            ) : (
              <>
                <div>
                  <Rotulo>Fornecedor</Rotulo>
                  <Campo value={d.fornecedorNome ?? ""} onChange={(e) => setDados({ fornecedorNome: e.target.value })} placeholder="Nome do fornecedor" />
                </div>
                <div>
                  <Rotulo>E-mail do fornecedor</Rotulo>
                  <Campo type="email" value={d.fornecedorEmail ?? ""} onChange={(e) => setDados({ fornecedorEmail: e.target.value })} placeholder="vendas@fornecedor.com.br" />
                </div>
                <div>
                  <Rotulo>Responder até</Rotulo>
                  <Campo type="date" value={d.prazoResposta ?? ""} onChange={(e) => setDados({ prazoResposta: e.target.value })} />
                </div>
              </>
            )}
            <div className="md:col-span-2">
              <Rotulo>Observações (vão no PDF)</Rotulo>
              <AreaTexto rows={2} value={d.observacoes ?? ""} onChange={(e) => setDados({ observacoes: e.target.value })} />
            </div>
          </div>
        </Cartao>

        <Cartao>
          <CartaoTitulo
            titulo={`Itens (${d.itens.filter((i) => i.descricao.trim()).length})`}
            descricao="Importe do PNCP ou da análise do edital, ou digite. Valores unitários sem BDI."
            acao={
              <div className="flex flex-wrap justify-end gap-2">
                {l.fonte === "pncp" && (
                  <Botao tamanho="sm" icone={<Download className="size-3.5" />} carregando={importando} onClick={importarPncp}>
                    Itens do PNCP
                  </Botao>
                )}
                {especificacoes.length > 0 && (
                  <Botao tamanho="sm" icone={<Sparkles className="size-3.5" />} onClick={importarAnalise}>
                    Da análise IA
                  </Botao>
                )}
                <Botao tamanho="sm" icone={<ListPlus className="size-3.5" />} onClick={() => setDados({ itens: [...d.itens, { ...ITEM_VAZIO }] })}>
                  Linha
                </Botao>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="w-10 px-3 py-2">#</th>
                  <th className="px-2 py-2">Descrição</th>
                  <th className="w-20 px-2 py-2">Unid.</th>
                  <th className="w-24 px-2 py-2 text-right">Qtd.</th>
                  {proposta && <th className="w-32 px-2 py-2 text-right">Custo unit.</th>}
                  {proposta && <th className="w-32 px-2 py-2 text-right">Total{bdi ? " c/ BDI" : ""}</th>}
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.itens.map((i, k) => (
                  <tr key={k} className="align-top">
                    <td className="px-3 py-2 text-xs text-slate-400">{k + 1}</td>
                    <td className="px-2 py-1.5">
                      <AreaTexto rows={1} className="min-h-9 resize-y text-[13px]" value={i.descricao} onChange={(e) => setItem(k, { descricao: e.target.value })} placeholder="Descrição do item / serviço" />
                    </td>
                    <td className="px-2 py-1.5">
                      <Campo className="text-[13px]" value={i.unidade} onChange={(e) => setItem(k, { unidade: e.target.value })} />
                    </td>
                    <td className="px-2 py-1.5">
                      <Campo type="number" min={0} step="any" className="text-right text-[13px]" value={i.quantidade} onChange={(e) => setItem(k, { quantidade: Number(e.target.value) || 0 })} />
                    </td>
                    {proposta && (
                      <td className="px-2 py-1.5">
                        <Campo type="number" min={0} step="0.01" className="text-right text-[13px]" value={i.valorUnitario} onChange={(e) => setItem(k, { valorUnitario: Number(e.target.value) || 0 })} />
                        <button
                          onClick={() => setPrecoDoItem(k)}
                          disabled={!i.descricao.trim()}
                          className="mt-1 inline-flex w-full items-center justify-end gap-1 text-[11px] font-medium text-marca-700 hover:underline disabled:text-slate-300 disabled:no-underline"
                          title="Ver quanto o governo pagou por este item (Compras.gov.br)"
                        >
                          <Tags className="size-3" /> preço de referência
                        </button>
                      </td>
                    )}
                    {proposta && <td className="px-2 py-2.5 text-right text-[13px] text-slate-700 tabular-nums">{brl(precoComBdi(i, bdi) * i.quantidade)}</td>}
                    <td className="py-2 pr-2">
                      <button onClick={() => setDados({ itens: d.itens.filter((_, j) => j !== k) })} className="p-1 text-slate-300 hover:text-rose-600" title="Remover">
                        <Trash2 className="size-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {proposta && (
            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 px-5 py-4">
              <p className="max-w-xl text-xs text-slate-500 first-letter:uppercase">{valorPorExtenso(total)}</p>
              <div className="text-right">
                <p className="text-xs text-slate-500">Valor global{bdi ? ` (BDI ${bdi}%)` : ""}</p>
                <p className="text-xl font-semibold text-slate-900 tabular-nums">{brl(total)}</p>
                {l.valorEstimado ? (
                  <p className={cx("text-xs", total > l.valorEstimado ? "text-rose-600" : "text-emerald-600")}>
                    {total > l.valorEstimado ? "Acima" : "Abaixo"} do estimado ({brl(l.valorEstimado)}) em {Math.abs(((total - l.valorEstimado) / l.valorEstimado) * 100).toFixed(1)}%
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </Cartao>

        {precoDoItem !== null && d.itens[precoDoItem] && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 p-4" onClick={() => setPrecoDoItem(null)}>
            <div className="mx-auto my-6 max-w-6xl rounded-xl bg-slate-100 p-4 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Preço de referência — item {precoDoItem + 1}</p>
                  <p className="line-clamp-2 text-xs text-slate-500">{d.itens[precoDoItem].descricao}</p>
                </div>
                <button onClick={() => setPrecoDoItem(null)} className="rounded-lg p-1 text-slate-500 hover:bg-white" aria-label="Fechar">
                  <X className="size-5" />
                </button>
              </div>
              <PesquisaPrecos
                inicial={{
                  q: d.itens[precoDoItem].descricao
                    .replace(/^\s*[\d.]+\s*[—–-]\s*/, "")
                    .replace(/\s+/g, " ")
                    .trim()
                    .split(" ")
                    .slice(0, 6)
                    .join(" "),
                }}
                ufEmpresa={l.uf || empresa.uf || null}
                onUsarPreco={(valor, origem) => {
                  const k = precoDoItem;
                  setItem(k, { valorUnitario: valor });
                  setPrecoDoItem(null);
                  setMsg({
                    tipo: "ok",
                    texto: `Item ${k + 1}: custo unitário ${brl(valor)} — ${origem}. O preço praticado já inclui o lucro de quem vendeu: se usar BDI, confira se o total não ficou alto.`,
                  });
                }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {proposta ? (
            <Botao tamanho="sm" variante="fantasma" icone={<Copy className="size-3.5" />} onClick={() => duplicarComo("cotacao")}>
              Usar estes itens numa cotação para fornecedor
            </Botao>
          ) : (
            <Botao tamanho="sm" variante="fantasma" icone={<Copy className="size-3.5" />} onClick={() => duplicarComo("proposta")}>
              Usar estes itens na proposta
            </Botao>
          )}
        </div>
      </div>
    </div>
  );
}
