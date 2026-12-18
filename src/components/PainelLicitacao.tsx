"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, CircleDashed, CircleX, Download, FileText, FileUp, History, ListOrdered, Paperclip, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import { CATEGORIA_NOME } from "@/lib/constants";
import { brl, dataBR } from "@/lib/text";
import type { AnaliseRegistro, Licitacao, QualificacaoRegistro, StatusQualificacao } from "@/lib/types";
import type { DadosPncpCompletos } from "@/lib/licitacoes";
import type { UsoIa } from "@/lib/limites";
import { AnaliseView } from "./AnaliseView";
import { AreaTexto, Aviso, Badge, Botao, BotaoLink, Carregando, Cartao, CartaoTitulo, cx, Vazio } from "./ui";

type Aba = "analise" | "qualificacao" | "itens" | "arquivos" | "historico";
const MAX = 3;
/** Limite do envio pelo navegador (a Vercel aceita até 4,5 MB por requisição). */
const LIMITE_ENVIO_MB = 4;

const STATUS_Q: Record<StatusQualificacao, { nome: string; cor: "emerald" | "amber" | "rose" | "slate" | "zinc" | "blue"; icone: React.ReactNode }> = {
  ok: { nome: "OK", cor: "emerald", icone: <CheckCircle2 className="size-3.5" /> },
  atencao: { nome: "Conferir", cor: "amber", icone: <CircleAlert className="size-3.5" /> },
  vencido: { nome: "Vencido", cor: "rose", icone: <CircleX className="size-3.5" /> },
  pendente: { nome: "Pendente", cor: "rose", icone: <CircleDashed className="size-3.5" /> },
  declaracao: { nome: "Emitir declaração", cor: "blue", icone: <FileText className="size-3.5" /> },
  nao_aplicavel: { nome: "Não se aplica", cor: "zinc", icone: <CircleDashed className="size-3.5" /> },
};

export function PainelLicitacao({
  licitacao,
  analiseInicial,
  qualificacaoInicial,
  eventosIniciais,
  iaConfigurada,
  qtdDocumentos,
  usoIaInicial,
}: {
  licitacao: Licitacao;
  analiseInicial: AnaliseRegistro | null;
  qualificacaoInicial: QualificacaoRegistro | null;
  eventosIniciais: { id: number; texto: string; createdAt: string }[];
  iaConfigurada: boolean;
  qtdDocumentos: number;
  usoIaInicial: UsoIa;
}) {
  const router = useRouter();
  const ehPncp = licitacao.fonte === "pncp";
  const [aba, setAba] = useState<Aba>("analise");
  const [pncp, setPncp] = useState<DadosPncpCompletos | null>(null);
  const [analise, setAnalise] = useState(analiseInicial);
  const [qualif, setQualif] = useState(qualificacaoInicial);
  const [eventos, setEventos] = useState(eventosIniciais);
  const [uso, setUso] = useState(usoIaInicial);

  useEffect(() => {
    if (!ehPncp) return;
    fetch(`/api/licitacoes/${encodeURIComponent(licitacao.id)}/pncp`)
      .then((r) => r.json())
      .then(setPncp)
      .catch(() => setPncp({ detalhe: null, itens: [], arquivos: [], erros: ["Falha ao consultar o PNCP"] }));
  }, [ehPncp, licitacao.id]);

  const abas: { id: Aba; nome: string; icone: React.ReactNode; n?: number }[] = [
    { id: "analise", nome: "Análise com IA", icone: <Sparkles className="size-4" /> },
    { id: "qualificacao", nome: "Qualificação", icone: <ShieldCheck className="size-4" /> },
    ...(ehPncp
      ? [
          { id: "itens" as Aba, nome: "Itens", icone: <ListOrdered className="size-4" />, n: pncp?.itens.length },
          { id: "arquivos" as Aba, nome: "Arquivos", icone: <Paperclip className="size-4" />, n: pncp?.arquivos.length },
        ]
      : []),
    { id: "historico", nome: "Histórico", icone: <History className="size-4" />, n: eventos.length },
  ];

  return (
    <div>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200">
        {abas.map((a) => (
          <button
            key={a.id}
            onClick={() => setAba(a.id)}
            className={cx(
              "-mb-px flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
              aba === a.id ? "border-marca-600 text-marca-700" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {a.icone}
            {a.nome}
            {a.n !== undefined && <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">{a.n}</span>}
          </button>
        ))}
      </div>

      {aba === "analise" && (
        <AbaAnalise
          licitacao={licitacao}
          pncp={pncp}
          analise={analise}
          iaConfigurada={iaConfigurada}
          uso={uso}
          aoConcluir={(a, novoUso) => {
            setAnalise(a);
            if (novoUso) setUso(novoUso);
            setQualif(null);
            router.refresh();
          }}
        />
      )}
      {aba === "qualificacao" && <AbaQualificacao licitacaoId={licitacao.id} analise={analise} qualif={qualif} setQualif={setQualif} qtdDocumentos={qtdDocumentos} uso={uso} setUso={setUso} irParaAnalise={() => setAba("analise")} />}
      {aba === "itens" && <AbaItens pncp={pncp} />}
      {aba === "arquivos" && <AbaArquivos pncp={pncp} />}
      {aba === "historico" && <AbaHistorico licitacaoId={licitacao.id} eventos={eventos} setEventos={setEventos} />}
    </div>
  );
}

/* ================================ Análise ================================ */

function AbaAnalise({
  licitacao,
  pncp,
  analise,
  iaConfigurada,
  uso,
  aoConcluir,
}: {
  licitacao: Licitacao;
  pncp: DadosPncpCompletos | null;
  analise: AnaliseRegistro | null;
  iaConfigurada: boolean;
  uso: UsoIa;
  aoConcluir: (a: AnaliseRegistro, uso?: UsoIa) => void;
}) {
  const ehPncp = licitacao.fonte === "pncp";
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [uploads, setUploads] = useState<File[]>([]);
  const [rodando, setRodando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [mostrarSeletor, setMostrarSeletor] = useState(!analise);
  const inputArquivo = useRef<HTMLInputElement>(null);
  const autoSelecionou = useRef(false);

  // Pré-seleciona edital / termo de referência
  useEffect(() => {
    if (!pncp?.arquivos.length || autoSelecionou.current) return;
    autoSelecionou.current = true;
    const prioridade = (t: string) => (/edital/i.test(t) ? 0 : /termo de refer|\btr\b|projeto b[aá]sico/i.test(t) ? 1 : /planilha|or[cç]amento|memorial/i.test(t) ? 2 : 3);
    const ordenados = [...pncp.arquivos].sort((a, b) => prioridade(`${a.tipoDocumentoNome} ${a.titulo}`) - prioridade(`${b.tipoDocumentoNome} ${b.titulo}`));
    setSelecionados(ordenados.slice(0, Math.min(2, ordenados.length)).map((a) => a.url));
  }, [pncp]);

  const total = selecionados.length + uploads.length;

  function alternar(url: string) {
    setSelecionados((s) => (s.includes(url) ? s.filter((x) => x !== url) : s.length + uploads.length >= MAX ? s : [...s, url]));
  }

  async function analisar() {
    // Na Vercel o corpo de uma requisição vai até 4,5 MB; os arquivos do PNCP são baixados pelo servidor (sem esse limite).
    const enviados = uploads.reduce((s, f) => s + f.size, 0);
    if (enviados > LIMITE_ENVIO_MB * 1024 * 1024) {
      setErro(`Os arquivos enviados somam ${(enviados / 1048576).toFixed(1)} MB; o limite é ${LIMITE_ENVIO_MB} MB por análise. Use os arquivos do PNCP (sem limite) ou comprima o PDF.`);
      return;
    }
    setRodando(true);
    setErro(null);
    setSegundos(0);
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    try {
      const fd = new FormData();
      fd.set("licitacaoId", licitacao.id);
      fd.set(
        "pncp",
        JSON.stringify(
          selecionados.map((url) => {
            const a = pncp?.arquivos.find((x) => x.url === url);
            return { url, titulo: a?.titulo || a?.tipoDocumentoNome || "arquivo" };
          }),
        ),
      );
      uploads.forEach((f) => fd.append("arquivos", f));
      const r = await fetch("/api/analise", { method: "POST", body: fd });
      if (r.status === 413) throw new Error(`Arquivos grandes demais: o limite é ${LIMITE_ENVIO_MB} MB por análise.`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro || "Falha na análise");
      setMostrarSeletor(false);
      setUploads([]);
      aoConcluir(d.analise, d.uso);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      clearInterval(t);
      setRodando(false);
    }
  }

  const etapa = segundos < 8 ? "Baixando e lendo os arquivos…" : segundos < 25 ? "Extraindo o texto do edital…" : "A IA está analisando o edital (costuma levar de 1 a 3 minutos)…";

  return (
    <div className="space-y-5">
      {!iaConfigurada && (
        <Aviso tipo="alerta">
          A IA ainda não está configurada: falta a chave no arquivo <code>.env.local</code> (veja <code>.env.example</code>). A tela <strong>Empresa</strong>, no quadro
          “Inteligência artificial”, mostra o provedor escolhido e o que falta.
        </Aviso>
      )}

      <MedidorIa uso={uso} />

      {analise && !mostrarSeletor && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            Última análise em {new Date(analise.createdAt).toLocaleString("pt-BR")} · {analise.tokensEntrada.toLocaleString("pt-BR")} tokens lidos
          </p>
          <Botao tamanho="sm" icone={<Sparkles className="size-3.5" />} onClick={() => setMostrarSeletor(true)}>
            Nova análise
          </Botao>
        </div>
      )}

      {mostrarSeletor && (
        <Cartao>
          <CartaoTitulo
            titulo="Analisar edital com IA"
            descricao={`Escolha até ${MAX} arquivos (edital, termo de referência, projeto básico, planilha…). A IA gera resumo, complexidade, especificações, regras de julgamento e o checklist de documentos.`}
            icone={<Sparkles className="size-4" />}
            acao={
              analise ? (
                <button onClick={() => setMostrarSeletor(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="size-4" />
                </button>
              ) : undefined
            }
          />
          <div className="space-y-4 p-5">
            {ehPncp && (
              <div>
                <p className="mb-2 text-xs font-medium text-slate-600">Arquivos publicados no PNCP</p>
                {!pncp ? (
                  <Carregando texto="Consultando arquivos no PNCP…" />
                ) : pncp.arquivos.length === 0 ? (
                  <p className="text-xs text-slate-500">Nenhum arquivo publicado no PNCP. Baixe o edital no portal de disputa e envie abaixo.</p>
                ) : (
                  <div className="space-y-1.5">
                    {pncp.arquivos.map((a) => {
                      const sel = selecionados.includes(a.url);
                      const bloqueado = !sel && total >= MAX;
                      return (
                        <label
                          key={a.url}
                          className={cx(
                            "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors",
                            sel ? "border-marca-400 bg-marca-50" : "border-slate-200 hover:bg-slate-50",
                            bloqueado && "cursor-not-allowed opacity-50",
                          )}
                        >
                          <input type="checkbox" className="accent-marca-600" checked={sel} disabled={bloqueado} onChange={() => alternar(a.url)} />
                          <FileText className="size-4 shrink-0 text-slate-400" />
                          <span className="min-w-0 flex-1 truncate text-slate-800">{a.titulo}</span>
                          <Badge>{a.tipoDocumentoNome}</Badge>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-medium text-slate-600">{ehPncp ? "Ou envie arquivos do seu computador" : "Envie o edital (PDF, DOCX ou ZIP)"}</p>
              <input
                ref={inputArquivo}
                type="file"
                multiple
                accept=".pdf,.docx,.zip,.txt,.html,.htm"
                className="hidden"
                onChange={(e) => {
                  const novos = Array.from(e.target.files ?? []);
                  setUploads((u) => [...u, ...novos].slice(0, MAX - selecionados.length));
                  e.target.value = "";
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Botao tamanho="sm" icone={<Upload className="size-3.5" />} onClick={() => inputArquivo.current?.click()} disabled={total >= MAX}>
                  Escolher arquivos
                </Botao>
                {uploads.map((f, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">
                    <FileUp className="size-3.5" />
                    {f.name}
                    <button onClick={() => setUploads((u) => u.filter((_, j) => j !== i))} className="text-slate-400 hover:text-rose-600">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">ZIPs são abertos automaticamente. PDFs digitalizados (imagem) são lidos visualmente.</p>
            </div>

            {erro && <Aviso tipo="erro">{erro}</Aviso>}

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
              <Botao variante="primario" icone={<Sparkles className="size-4" />} carregando={rodando} disabled={!total || esgotado(uso)} onClick={analisar}>
                {rodando ? "Analisando…" : `Analisar ${total || ""} arquivo${total === 1 ? "" : "s"}`}
              </Botao>
              <span className="text-xs text-slate-500">{rodando ? `${etapa} ${segundos}s` : `${total}/${MAX} selecionados`}</span>
            </div>
          </div>
        </Cartao>
      )}

      {analise && (
        <>
          {(analise.avisos.length > 0 || analise.arquivos.some((a) => a.observacao)) && (
            <Aviso tipo="alerta" className="text-xs">
              <ul className="list-disc space-y-0.5 pl-4">
                {analise.avisos.map((a, i) => (
                  <li key={`a${i}`}>{a}</li>
                ))}
                {analise.arquivos
                  .filter((a) => a.observacao)
                  .map((a, i) => (
                    <li key={`o${i}`}>
                      {a.nome}: {a.observacao}
                    </li>
                  ))}
              </ul>
            </Aviso>
          )}
          <AnaliseView analise={analise} />
        </>
      )}

      {!analise && !mostrarSeletor && (
        <Cartao>
          <Vazio icone={<Sparkles className="size-6" />} titulo="Edital ainda não analisado" />
        </Cartao>
      )}
    </div>
  );
}

/* ============================== Qualificação ============================== */

function AbaQualificacao({
  licitacaoId,
  analise,
  qualif,
  setQualif,
  qtdDocumentos,
  uso,
  setUso,
  irParaAnalise,
}: {
  licitacaoId: string;
  analise: AnaliseRegistro | null;
  qualif: QualificacaoRegistro | null;
  setQualif: (q: QualificacaoRegistro) => void;
  qtdDocumentos: number;
  uso: UsoIa;
  setUso: (u: UsoIa) => void;
  irParaAnalise: () => void;
}) {
  const [rodando, setRodando] = useState<"ia" | "cat" | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function verificar(usarIA: boolean) {
    setRodando(usarIA ? "ia" : "cat");
    setErro(null);
    const r = await fetch("/api/qualificacao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ licitacaoId, usarIA }) });
    const d = await r.json();
    setRodando(null);
    if (!r.ok) return setErro(d.erro);
    setQualif(d.qualificacao);
    if (d.uso) setUso(d.uso);
  }

  const resumo = useMemo(() => {
    const c: Partial<Record<StatusQualificacao, number>> = {};
    for (const i of qualif?.itens ?? []) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [qualif]);

  if (!analise) {
    return (
      <Cartao>
        <Vazio
          icone={<ShieldCheck className="size-6" />}
          titulo="Analise o edital primeiro"
          descricao="A qualificação usa o checklist de documentos extraído pela IA e compara com os documentos que você cadastrou."
          acao={<Botao onClick={irParaAnalise}>Ir para a análise</Botao>}
        />
      </Cartao>
    );
  }

  return (
    <div className="space-y-4">
      <Cartao className="flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Qualificação da empresa</p>
          <p className="text-xs text-slate-500">
            Compara as {analise.resultado.documentos_exigidos?.length ?? 0} exigências do edital com os {qtdDocumentos} documentos cadastrados. Validades são conferidas contra a
            data da sessão.
          </p>
        </div>
        <BotaoLink href="/documentos" tamanho="sm" variante="fantasma">
          Documentos da empresa
        </BotaoLink>
        <Botao tamanho="sm" onClick={() => verificar(false)} carregando={rodando === "cat"} disabled={!!rodando}>
          Conferir por categoria
        </Botao>
        <Botao
          tamanho="sm"
          variante="primario"
          icone={<Sparkles className="size-3.5" />}
          onClick={() => verificar(true)}
          carregando={rodando === "ia"}
          disabled={!!rodando || !qtdDocumentos || esgotado(uso)}
          title={esgotado(uso) ? "Limite mensal de uso da IA atingido. Use “Conferir por categoria”, que não conta no limite." : undefined}
        >
          Qualificar com IA
        </Botao>
      </Cartao>
      <MedidorIa uso={uso} nota="“Conferir por categoria” não usa IA e não conta no limite." />

      {!qtdDocumentos && (
        <Aviso tipo="info">
          Nenhum documento cadastrado ainda. <Link href="/documentos" className="font-medium underline">Cadastre suas certidões, atestados e registros</Link> para a conferência
          automática.
        </Aviso>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {qualif && (
        <Cartao>
          <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3">
            {(Object.keys(STATUS_Q) as StatusQualificacao[])
              .filter((s) => resumo[s])
              .map((s) => (
                <Badge key={s} cor={STATUS_Q[s].cor} className="text-xs">
                  {STATUS_Q[s].icone} {resumo[s]} {STATUS_Q[s].nome}
                </Badge>
              ))}
            <span className="ml-auto text-[11px] text-slate-400">
              {qualif.metodo === "ia" ? "Conferido com IA" : "Conferido por categoria"} em {new Date(qualif.createdAt).toLocaleString("pt-BR")}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] tracking-wide text-slate-500 uppercase">
                  <th className="px-5 py-2 font-medium">Situação</th>
                  <th className="px-3 py-2 font-medium">Exigência do edital</th>
                  <th className="px-3 py-2 font-medium">Documento da empresa</th>
                  <th className="px-5 py-2 font-medium">Observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {qualif.itens.map((it) => (
                  <tr key={it.indice} className="align-top">
                    <td className="px-5 py-2.5">
                      <Badge cor={STATUS_Q[it.status]?.cor ?? "slate"}>
                        {STATUS_Q[it.status]?.icone} {STATUS_Q[it.status]?.nome ?? it.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-slate-800">{it.documento}</p>
                      <p className="text-[11px] text-slate-500">{CATEGORIA_NOME[it.categoria] ?? it.categoria}</p>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-700">
                      {it.documentosIds.length ? (
                        it.documentosIds.map((id, i) => (
                          <a key={id} href={`/api/documentos/${id}`} target="_blank" className="block text-marca-700 hover:underline">
                            {it.documentosNomes[i]}
                          </a>
                        ))
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-xs leading-relaxed text-slate-600">{it.observacao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Cartao>
      )}
    </div>
  );
}

/* ================================ Itens ================================ */

type ItemDoPncp = DadosPncpCompletos["itens"][number];

/** Pesquisa de preços do item: pelo código CATMAT/CATSER quando o PNCP traz, senão pelas primeiras palavras da descrição. */
function linkPrecos(i: ItemDoPncp): string {
  const codigo = Number(i.catalogoCodigoItem);
  const tipo = i.materialOuServico === "S" || i.materialOuServico === "M" ? i.materialOuServico : null;
  const nome = (i.descricao ?? "").replace(/\s+/g, " ").trim().slice(0, 90);
  if (i.catalogo?.id === 1 && tipo && Number.isInteger(codigo) && codigo > 0) return `/precos?${new URLSearchParams({ tipo, codigo: String(codigo), nivel: "item", nome })}`;
  return `/precos?${new URLSearchParams({ q: nome.split(" ").slice(0, 6).join(" ") })}`;
}

function AbaItens({ pncp }: { pncp: DadosPncpCompletos | null }) {
  if (!pncp) return <Carregando texto="Consultando itens no PNCP…" />;
  if (!pncp.itens.length) return <Cartao><Vazio titulo="Nenhum item publicado" descricao={pncp.erros.join(" ")} /></Cartao>;
  const total = pncp.itens.reduce((s, i) => s + (i.valorTotal || 0), 0);
  return (
    <Cartao>
      <CartaoTitulo titulo={`${pncp.itens.length} itens`} descricao={total ? `Total estimado: ${brl(total)}` : "Valores sigilosos ou não informados"} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-[11px] tracking-wide text-slate-500 uppercase">
              <th className="px-5 py-2 font-medium">Nº</th>
              <th className="px-3 py-2 font-medium">Descrição</th>
              <th className="px-3 py-2 text-right font-medium">Qtd.</th>
              <th className="px-3 py-2 font-medium">Un.</th>
              <th className="px-3 py-2 text-right font-medium">Valor unit.</th>
              <th className="px-3 py-2 text-right font-medium">Total</th>
              <th className="px-5 py-2 font-medium">Benefício</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pncp.itens.map((i) => (
              <tr key={i.numeroItem} className="align-top">
                <td className="px-5 py-2 text-xs text-slate-500">{i.numeroItem}</td>
                <td className="px-3 py-2 text-slate-800">
                  <span className="wrap-break-word">{i.descricao}</span>
                  <span className="block text-[11px] text-slate-400">
                    {i.materialOuServicoNome} · {i.criterioJulgamentoNome} · {i.situacaoCompraItemNome} ·{" "}
                    <Link href={linkPrecos(i)} target="_blank" className="font-medium text-marca-700 hover:underline">
                      preços praticados{i.catalogo?.id === 1 && i.catalogoCodigoItem ? ` (${i.materialOuServico === "S" ? "CATSER" : "CATMAT"} ${i.catalogoCodigoItem})` : ""}
                    </Link>
                  </span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{i.quantidade?.toLocaleString("pt-BR")}</td>
                <td className="px-3 py-2 text-xs text-slate-500">{i.unidadeMedida}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{i.orcamentoSigiloso ? "Sigiloso" : brl(i.valorUnitarioEstimado)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{i.orcamentoSigiloso ? "—" : brl(i.valorTotal)}</td>
                <td className="px-5 py-2 text-xs text-slate-500">{i.tipoBeneficioNome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}

/* =============================== Arquivos =============================== */

function AbaArquivos({ pncp }: { pncp: DadosPncpCompletos | null }) {
  if (!pncp) return <Carregando texto="Consultando arquivos no PNCP…" />;
  if (!pncp.arquivos.length) return <Cartao><Vazio titulo="Nenhum arquivo publicado no PNCP" descricao="Consulte o portal de disputa para baixar o edital." /></Cartao>;
  return (
    <Cartao>
      <ul className="divide-y divide-slate-100">
        {pncp.arquivos.map((a) => (
          <li key={a.url} className="flex items-center gap-3 px-5 py-3">
            <FileText className="size-5 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-slate-800">{a.titulo}</p>
              <p className="text-[11px] text-slate-500">
                {a.tipoDocumentoNome} · publicado em {dataBR(a.dataPublicacaoPncp, true)}
              </p>
            </div>
            <BotaoLink href={a.url} externo tamanho="sm" icone={<Download className="size-3.5" />}>
              Baixar
            </BotaoLink>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

/* =============================== Histórico =============================== */

function AbaHistorico({
  licitacaoId,
  eventos,
  setEventos,
}: {
  licitacaoId: string;
  eventos: { id: number; texto: string; createdAt: string }[];
  setEventos: (e: { id: number; texto: string; createdAt: string }[]) => void;
}) {
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  async function comentar() {
    if (!texto.trim()) return;
    setSalvando(true);
    const r = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ licitacaoId, comentario: texto }) });
    const d = await r.json();
    setSalvando(false);
    if (r.ok) {
      setEventos(d.eventos);
      setTexto("");
    }
  }
  return (
    <Cartao>
      <div className="flex gap-2 border-b border-slate-100 p-4">
        <AreaTexto rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Anotação (ex.: liguei para o órgão, visita marcada dia 15…)" />
        <Botao variante="primario" onClick={comentar} carregando={salvando} className="self-end">
          Anotar
        </Botao>
      </div>
      {eventos.length === 0 ? (
        <p className="px-5 py-6 text-center text-xs text-slate-500">Sem registros ainda.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {eventos.map((e) => (
            <li key={e.id} className="flex gap-3 px-5 py-2.5 text-sm">
              <span className="w-32 shrink-0 text-xs text-slate-400">{new Date(e.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              <span className="text-slate-700">{e.texto}</span>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

/* ============================ Limite mensal da IA ============================ */

const esgotado = (u: UsoIa) => !u.ilimitado && u.usados >= u.limite;

/** Contador do uso mensal da IA (análises de edital + qualificações com IA). */
function MedidorIa({ uso, nota }: { uso: UsoIa; nota?: string }) {
  if (uso.ilimitado) return null;
  const restam = Math.max(0, uso.limite - uso.usados);
  const renova = new Date(uso.renovaEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <div className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-xs", restam ? "border-slate-200 bg-white text-slate-600" : "border-amber-200 bg-amber-50 text-amber-800")}>
      <span className="flex items-center gap-1.5 font-medium">
        <Sparkles className="size-3.5" />
        IA: {uso.usados} de {uso.limite} usos este mês
      </span>
      <span className="flex gap-0.5" aria-hidden>
        {Array.from({ length: uso.limite }, (_, i) => (
          <span key={i} className={cx("h-1.5 w-4 rounded-full", i < uso.usados ? "bg-marca-500" : "bg-slate-200")} />
        ))}
      </span>
      <span className="text-slate-500">{restam ? `Renova em ${renova}.` : `Limite atingido. Renova em ${renova}.`}</span>
      {nota && <span className="text-slate-400">{nota}</span>}
    </div>
  );
}
