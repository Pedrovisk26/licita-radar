import { AlertTriangle, CalendarDays, ClipboardList, Gavel, HelpCircle, ListChecks, Scale, Sparkles } from "lucide-react";
import { CATEGORIAS_DOCUMENTO } from "@/lib/constants";
import type { AnaliseRegistro } from "@/lib/types";
import { Badge, Cartao, CartaoTitulo, cx } from "./ui";

const COMPLEXIDADE = {
  baixa: { nome: "Baixa", cor: "emerald" },
  media: { nome: "Média", cor: "amber" },
  alta: { nome: "Alta", cor: "rose" },
} as const;

const DECISAO = {
  participar: { nome: "Participar", cor: "bg-emerald-600" },
  avaliar: { nome: "Avaliar com cuidado", cor: "bg-amber-500" },
  nao_participar: { nome: "Não participar", cor: "bg-rose-600" },
} as const;

const ROTULOS_DADOS: [keyof AnaliseRegistro["resultado"]["dados_gerais"], string][] = [
  ["orgao", "Órgão"],
  ["modalidade", "Modalidade"],
  ["numero_edital", "Nº do edital"],
  ["criterio_julgamento", "Critério de julgamento"],
  ["regime_execucao", "Regime de execução"],
  ["valor_estimado", "Valor estimado"],
  ["prazo_execucao", "Prazo de execução"],
  ["local_execucao", "Local de execução"],
  ["data_sessao", "Sessão pública"],
  ["data_limite_propostas", "Limite para propostas"],
  ["visita_tecnica", "Visita técnica"],
  ["garantia_proposta", "Garantia de proposta"],
  ["garantia_contratual", "Garantia contratual"],
  ["participacao_consorcio", "Consórcio"],
  ["exclusividade_me_epp", "Exclusivo ME/EPP"],
  ["subcontratacao", "Subcontratação"],
  ["registro_precos", "Registro de preços"],
];

function Lista({ itens, vazio = "Nada identificado." }: { itens: string[]; vazio?: string }) {
  if (!itens?.length) return <p className="px-5 py-4 text-xs text-slate-500">{vazio}</p>;
  return (
    <ul className="space-y-2 px-5 py-4">
      {itens.map((t, i) => (
        <li key={i} className="flex gap-2 text-sm leading-relaxed text-slate-700">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-slate-300" />
          <span className="min-w-0 wrap-break-word">{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function AnaliseView({ analise, compacto = false }: { analise: AnaliseRegistro; compacto?: boolean }) {
  const r = analise.resultado;
  const cx1 = COMPLEXIDADE[r.complexidade?.nivel] ?? COMPLEXIDADE.media;
  const dec = DECISAO[r.recomendacao?.decisao] ?? DECISAO.avaliar;
  const porCategoria = CATEGORIAS_DOCUMENTO.map((c) => ({ ...c, docs: (r.documentos_exigidos ?? []).filter((d) => d.categoria === c.id) })).filter((c) => c.docs.length);

  return (
    <div className="space-y-5">
      <Cartao className="overflow-hidden">
        <div className="grid md:grid-cols-[1fr_260px]">
          <div className="p-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-marca-700 uppercase">
              <Sparkles className="size-3.5" /> Resumo executivo
            </div>
            <p className="text-sm leading-relaxed text-slate-800">{r.resumo_executivo}</p>
            {r.objeto && (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                <strong className="text-slate-600">Objeto:</strong> {r.objeto}
              </p>
            )}
          </div>
          <div className="space-y-4 border-t border-slate-100 bg-slate-50/70 p-5 md:border-t-0 md:border-l">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Recomendação</p>
              <span className={cx("mt-1 inline-block rounded-md px-2.5 py-1 text-sm font-semibold text-white", dec.cor)}>{dec.nome}</span>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{r.recomendacao?.justificativa}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Complexidade</p>
              <Badge cor={cx1.cor} className="mt-1 text-xs">
                {cx1.nome}
              </Badge>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{r.complexidade?.justificativa}</p>
            </div>
          </div>
        </div>
      </Cartao>

      <Cartao>
        <CartaoTitulo titulo="Dados do edital" icone={<Gavel className="size-4" />} />
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-2 xl:grid-cols-3">
          {ROTULOS_DADOS.map(([k, nome]) => (
            <div key={k}>
              <dt className="text-[11px] font-medium text-slate-500">{nome}</dt>
              <dd className={cx("text-sm text-slate-800 wrap-break-word",/não informado/i.test(r.dados_gerais?.[k] ?? "") && "text-slate-400")}>{r.dados_gerais?.[k] || "—"}</dd>
            </div>
          ))}
        </dl>
      </Cartao>

      <Cartao>
        <CartaoTitulo
          titulo="Checklist de documentos exigidos"
          descricao={`${r.documentos_exigidos?.length ?? 0} exigências extraídas do edital`}
          icone={<ListChecks className="size-4" />}
        />
        <div className="divide-y divide-slate-100">
          {porCategoria.map((c) => (
            <div key={c.id} className="px-5 py-3">
              <p className="mb-1.5 text-xs font-semibold text-slate-700">{c.nome}</p>
              <ul className="space-y-1.5">
                {c.docs.map((d, i) => (
                  <li key={i} className="flex gap-2.5 text-sm">
                    <span className="mt-1 size-3.5 shrink-0 rounded border border-slate-300" />
                    <span className="min-w-0">
                      <span className="text-slate-800">{d.documento}</span>
                      {!d.obrigatorio && <Badge className="ml-1.5">opcional</Badge>}
                      {d.detalhes && <span className="block text-xs leading-relaxed text-slate-500">{d.detalhes}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Cartao>

      <Cartao>
        <CartaoTitulo titulo="Especificações técnicas" descricao="Itens e serviços principais" icone={<ClipboardList className="size-4" />} />
        {r.especificacoes_tecnicas?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] tracking-wide text-slate-500 uppercase">
                  <th className="px-5 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 font-medium">Descrição</th>
                  <th className="px-3 py-2 text-right font-medium">Qtd.</th>
                  <th className="px-5 py-2 font-medium">Un.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.especificacoes_tecnicas.map((e, i) => (
                  <tr key={i} className="align-top">
                    <td className="px-5 py-2 text-xs whitespace-nowrap text-slate-500">{e.item}</td>
                    <td className="px-3 py-2 text-slate-800">{e.descricao}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{e.quantidade}</td>
                    <td className="px-5 py-2 text-xs text-slate-500">{e.unidade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-4 text-xs text-slate-500">Sem itens identificados.</p>
        )}
      </Cartao>

      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Cartao>
          <CartaoTitulo titulo="Regras de julgamento" icone={<Scale className="size-4" />} />
          <Lista itens={r.regras_julgamento} />
        </Cartao>
        <Cartao>
          <CartaoTitulo titulo="Prazos importantes" icone={<CalendarDays className="size-4" />} />
          {r.prazos_importantes?.length ? (
            <ul className="divide-y divide-slate-100">
              {r.prazos_importantes.map((p, i) => {
                // Data curta ("05/01/2027 09:00") fica à direita; texto longo ("Até 3 dias úteis antes…") vai para baixo do evento.
                const curta = (p.data ?? "").length <= 22;
                return (
                  <li key={i} className={cx("px-5 py-2.5 text-sm", curta && "flex items-baseline justify-between gap-4")}>
                    <span className={cx("block min-w-0 text-slate-700 wrap-break-word", curta && "flex-1")}>{p.evento}</span>
                    <span className={cx("font-medium text-slate-900 tabular-nums", curta ? "shrink-0 whitespace-nowrap" : "mt-0.5 block wrap-break-word")}>{p.data}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Lista itens={[]} />
          )}
        </Cartao>
        <Cartao>
          <CartaoTitulo titulo="Riscos e pontos de atenção" icone={<AlertTriangle className="size-4" />} />
          <Lista itens={r.riscos_pontos_atencao} />
        </Cartao>
        <Cartao>
          <CartaoTitulo titulo="Penalidades" icone={<Gavel className="size-4" />} />
          <Lista itens={r.penalidades} />
        </Cartao>
      </div>

      {!compacto && (
        <Cartao>
          <CartaoTitulo titulo="Sugestões de pedidos de esclarecimento / impugnação" icone={<HelpCircle className="size-4" />} />
          <Lista itens={r.perguntas_esclarecimento} vazio="Nenhuma sugestão." />
        </Cartao>
      )}

      <p className="text-[11px] text-slate-400">
        Análise gerada por IA ({analise.modelo}) em {new Date(analise.createdAt).toLocaleString("pt-BR")} a partir de: {analise.arquivos.map((a) => a.nome).join("; ")}. Confira
        sempre no edital original antes de decidir.
      </p>
    </div>
  );
}
