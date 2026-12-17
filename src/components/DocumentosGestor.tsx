"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, CircleDashed, FileText, Paperclip, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { CATEGORIAS_DOCUMENTO, CATEGORIAS_EMITIDAS_NA_HORA, CATEGORIA_NOME } from "@/lib/constants";
import { dataBR, hojeISO } from "@/lib/text";
import type { DocumentoEmpresa } from "@/lib/types";
import { Aviso, AreaTexto, Badge, Botao, Campo, Cartao, CartaoTitulo, Rotulo, Selecao, Vazio, cx, type CorBadge } from "./ui";

const ALERTA_DIAS = 15;
/** Igual ao limite da rota /api/documentos (a Vercel aceita até 4,5 MB por requisição). */
const LIMITE_ARQUIVO_MB = 4;

function diasEntre(deISO: string, ateISO: string) {
  return Math.round((Date.parse(`${ateISO}T00:00:00Z`) - Date.parse(`${deISO}T00:00:00Z`)) / 86_400_000);
}

export function situacaoDocumento(d: Pick<DocumentoEmpresa, "validade">, hoje = hojeISO()): { rotulo: string; cor: CorBadge; nivel: 0 | 1 | 2 } {
  if (!d.validade) return { rotulo: "Sem validade", cor: "slate", nivel: 0 };
  const dias = diasEntre(hoje, d.validade);
  if (dias < 0) return { rotulo: `Vencido há ${-dias} dia${dias === -1 ? "" : "s"}`, cor: "rose", nivel: 2 };
  if (dias === 0) return { rotulo: "Vence hoje", cor: "rose", nivel: 2 };
  if (dias <= ALERTA_DIAS) return { rotulo: `Vence em ${dias} dia${dias === 1 ? "" : "s"}`, cor: "amber", nivel: 1 };
  return { rotulo: "Válido", cor: "emerald", nivel: 0 };
}

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

type Form = { id?: number; categoria: string; nome: string; emissor: string; numero: string; dataEmissao: string; validade: string; descricao: string; arquivoNome?: string | null };
const FORM_VAZIO: Form = { categoria: "regularidade_federal", nome: "", emissor: "", numero: "", dataEmissao: "", validade: "", descricao: "" };

export function DocumentosGestor({ documentosIniciais }: { documentosIniciais: DocumentoEmpresa[] }) {
  const router = useRouter();
  const [docs, setDocs] = useState(documentosIniciais);
  const [form, setForm] = useState<Form | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const inputArquivo = useRef<HTMLInputElement>(null);
  const hoje = hojeISO();

  const porCategoria = useMemo(() => {
    const m = new Map<string, DocumentoEmpresa[]>();
    for (const d of docs) m.set(d.categoria, [...(m.get(d.categoria) ?? []), d]);
    return m;
  }, [docs]);

  const checklist = CATEGORIAS_DOCUMENTO.filter((c) => !CATEGORIAS_EMITIDAS_NA_HORA.includes(c.id) && c.id !== "outros").map((c) => {
    const lista = porCategoria.get(c.id) ?? [];
    const valido = lista.some((d) => situacaoDocumento(d, hoje).nivel < 2);
    return { ...c, estado: !lista.length ? "falta" : valido ? "ok" : "vencido" } as const;
  });
  const faltam = checklist.filter((c) => c.estado !== "ok").length;
  const alertas = docs.filter((d) => situacaoDocumento(d, hoje).nivel > 0).length;

  function abrir(f: Form) {
    setForm(f);
    setArquivo(null);
    setErro(null);
  }

  function mudar(p: Partial<Form>) {
    setForm((f) => {
      if (!f) return f;
      const novo = { ...f, ...p };
      const cat = CATEGORIAS_DOCUMENTO.find((c) => c.id === novo.categoria);
      // Sugere a validade típica da certidão quando a emissão é informada.
      if ((p.dataEmissao || p.categoria) && cat?.validadeDias && novo.dataEmissao && !f.validade) novo.validade = somarDias(novo.dataEmissao, cat.validadeDias);
      if (p.categoria && !f.nome) novo.nome = cat?.nome ?? "";
      return novo;
    });
  }

  async function salvar() {
    if (!form) return;
    if (arquivo && arquivo.size > LIMITE_ARQUIVO_MB * 1024 * 1024) {
      setErro(`Arquivo de ${(arquivo.size / 1048576).toFixed(1)} MB: o limite é ${LIMITE_ARQUIVO_MB} MB. Comprima o PDF antes de enviar.`);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const fd = new FormData();
      for (const [k, v] of Object.entries(form)) if (v !== undefined && v !== null && k !== "arquivoNome") fd.set(k, String(v));
      if (arquivo) fd.set("arquivo", arquivo);
      const r = await fetch("/api/documentos", { method: "POST", body: fd });
      if (r.status === 413) throw new Error(`Arquivo grande demais: o limite é ${LIMITE_ARQUIVO_MB} MB.`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setDocs((ds) => [...ds.filter((x) => x.id !== d.documento.id), d.documento]);
      setForm(null);
      router.refresh();
    } catch (e) {
      setErro((e as Error).message || "Erro ao salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(d: DocumentoEmpresa) {
    if (!confirm(`Excluir "${d.nome}"${d.arquivoNome ? " e o arquivo anexado" : ""}?`)) return;
    await fetch(`/api/documentos/${d.id}`, { method: "DELETE" });
    setDocs((ds) => ds.filter((x) => x.id !== d.id));
    router.refresh();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-4">
        {alertas > 0 && (
          <Aviso tipo="alerta">
            {alertas} documento{alertas > 1 ? "s" : ""} vencido{alertas > 1 ? "s" : ""} ou vencendo nos próximos {ALERTA_DIAS} dias.
          </Aviso>
        )}

        {form && (
          <Cartao className="border-marca-200 ring-4 ring-marca-50">
            <CartaoTitulo
              titulo={form.id ? "Editar documento" : "Novo documento"}
              acao={
                <button onClick={() => setForm(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="size-4" />
                </button>
              }
            />
            <div className="grid gap-4 p-5 md:grid-cols-2">
              <div>
                <Rotulo>Categoria</Rotulo>
                <Selecao value={form.categoria} onChange={(e) => mudar({ categoria: e.target.value })}>
                  {CATEGORIAS_DOCUMENTO.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Selecao>
                <p className="mt-1 text-[11px] text-slate-400">{CATEGORIAS_DOCUMENTO.find((c) => c.id === form.categoria)?.exemplos}</p>
              </div>
              <div>
                <Rotulo>Nome do documento</Rotulo>
                <Campo value={form.nome} onChange={(e) => mudar({ nome: e.target.value })} placeholder="Ex.: CND Federal" />
              </div>
              <div>
                <Rotulo>Órgão emissor</Rotulo>
                <Campo value={form.emissor} onChange={(e) => mudar({ emissor: e.target.value })} placeholder="Ex.: Receita Federal / PGFN" />
              </div>
              <div>
                <Rotulo>Número / código</Rotulo>
                <Campo value={form.numero} onChange={(e) => mudar({ numero: e.target.value })} />
              </div>
              <div>
                <Rotulo>Data de emissão</Rotulo>
                <Campo type="date" value={form.dataEmissao} onChange={(e) => mudar({ dataEmissao: e.target.value })} />
              </div>
              <div>
                <Rotulo>Validade</Rotulo>
                <Campo type="date" value={form.validade} onChange={(e) => mudar({ validade: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <Rotulo>Observações</Rotulo>
                <AreaTexto rows={2} value={form.descricao} onChange={(e) => mudar({ descricao: e.target.value })} placeholder="Ex.: atestado de reforma de 1.200 m² para a Prefeitura X; CAT nº…" />
              </div>
              <div className="md:col-span-2">
                <Rotulo>Arquivo (PDF ou imagem)</Rotulo>
                <input ref={inputArquivo} type="file" accept=".pdf,.png,.jpg,.jpeg,.zip,.docx" className="hidden" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
                <div className="flex flex-wrap items-center gap-3">
                  <Botao tamanho="sm" icone={<Upload className="size-3.5" />} onClick={() => inputArquivo.current?.click()}>
                    {arquivo || form.arquivoNome ? "Trocar arquivo" : "Escolher arquivo"}
                  </Botao>
                  <span className="truncate text-xs text-slate-500">{arquivo?.name ?? form.arquivoNome ?? "Nenhum arquivo"}</span>
                </div>
              </div>
            </div>
            {erro && <Aviso tipo="erro" className="mx-5 mb-4">{erro}</Aviso>}
            <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <Botao variante="fantasma" onClick={() => setForm(null)}>
                Cancelar
              </Botao>
              <Botao variante="primario" carregando={salvando} onClick={salvar}>
                Salvar documento
              </Botao>
            </div>
          </Cartao>
        )}

        <Cartao>
          <CartaoTitulo
            titulo={`Documentos (${docs.length})`}
            descricao="Usados na qualificação: a IA compara o que o edital exige com o que está aqui."
            acao={
              !form && (
                <Botao variante="primario" tamanho="sm" icone={<Plus className="size-3.5" />} onClick={() => abrir({ ...FORM_VAZIO, nome: CATEGORIA_NOME[FORM_VAZIO.categoria] })}>
                  Adicionar
                </Botao>
              )
            }
          />
          {docs.length === 0 ? (
            <Vazio icone={<FileText className="size-6" />} titulo="Nenhum documento cadastrado" descricao="Cadastre certidões, atestados, contrato social, registro no CREA/CAU etc., com as datas de validade." />
          ) : (
            <div className="divide-y divide-slate-100">
              {CATEGORIAS_DOCUMENTO.filter((c) => porCategoria.has(c.id)).map((c) => (
                <div key={c.id} className="px-5 py-3">
                  <p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{c.nome}</p>
                  <ul className="space-y-2">
                    {porCategoria.get(c.id)!.map((d) => {
                      const s = situacaoDocumento(d, hoje);
                      return (
                        <li key={d.id} className="group flex flex-wrap items-center gap-x-3 gap-y-1">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-800">{d.nome}</p>
                            <p className="truncate text-xs text-slate-500">
                              {[d.emissor, d.numero && `nº ${d.numero}`, d.dataEmissao && `emitido ${dataBR(d.dataEmissao)}`, d.validade && `válido até ${dataBR(d.validade)}`].filter(Boolean).join(" · ") || "—"}
                            </p>
                          </div>
                          <Badge cor={s.cor}>{s.rotulo}</Badge>
                          {d.arquivoNome ? (
                            <a href={`/api/documentos/${d.id}`} target="_blank" className="inline-flex max-w-40 items-center gap-1 truncate text-xs text-marca-600 hover:underline" title={d.arquivoNome}>
                              <Paperclip className="size-3.5 shrink-0" />
                              <span className="truncate">{d.arquivoNome}</span>
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">sem arquivo</span>
                          )}
                          <div className="flex gap-1">
                            <button
                              className="p-1 text-slate-400 hover:text-slate-700"
                              title="Editar"
                              onClick={() =>
                                abrir({ id: d.id, categoria: d.categoria, nome: d.nome, emissor: d.emissor, numero: d.numero, dataEmissao: d.dataEmissao ?? "", validade: d.validade ?? "", descricao: d.descricao, arquivoNome: d.arquivoNome })
                              }
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button className="p-1 text-slate-400 hover:text-rose-600" title="Excluir" onClick={() => excluir(d)}>
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Cartao>
      </div>

      <aside>
        <Cartao className="xl:sticky xl:top-6">
          <CartaoTitulo titulo="Checklist de habilitação" descricao={faltam ? `${faltam} item${faltam > 1 ? "s" : ""} para providenciar` : "Tudo em dia"} />
          <ul className="divide-y divide-slate-100">
            {checklist.map((c) => (
              <li key={c.id} className="flex items-center gap-2.5 px-4 py-2">
                {c.estado === "ok" ? (
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                ) : c.estado === "vencido" ? (
                  <CircleAlert className="size-4 shrink-0 text-rose-500" />
                ) : (
                  <CircleDashed className="size-4 shrink-0 text-slate-300" />
                )}
                <span className={cx("flex-1 text-xs", c.estado === "ok" ? "text-slate-700" : "text-slate-500")}>{c.nome}</span>
                {c.estado !== "ok" && (
                  <button className="text-[11px] text-marca-600 hover:underline" onClick={() => abrir({ ...FORM_VAZIO, categoria: c.id, nome: c.nome })}>
                    {c.estado === "vencido" ? "renovar" : "adicionar"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="border-t border-slate-100 px-4 py-3 text-[11px] leading-snug text-slate-400">Declarações, proposta, garantia e visita técnica são preparadas para cada licitação e não entram aqui.</p>
        </Cartao>
      </aside>
    </div>
  );
}
