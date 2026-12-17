"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, MapPin, Search } from "lucide-react";
import { ETAPAS_CRM } from "@/lib/constants";
import { brlCurto, normalizar } from "@/lib/text";
import type { CrmCard, EtapaCrm } from "@/lib/types";
import { Prazo } from "./Prazo";
import { Badge, Campo, corPonto, cx, type CorBadge } from "./ui";

const PRIORIDADE: Record<CrmCard["prioridade"], { nome: string; cor: CorBadge }> = {
  alta: { nome: "Alta", cor: "rose" },
  media: { nome: "Média", cor: "amber" },
  baixa: { nome: "Baixa", cor: "slate" },
};

export function CrmBoard({ cardsIniciais }: { cardsIniciais: CrmCard[] }) {
  const [cards, setCards] = useState(cardsIniciais);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<EtapaCrm | null>(null);
  const [filtro, setFiltro] = useState("");
  const [mostrarFechadas, setMostrarFechadas] = useState(false);

  const visiveis = useMemo(() => {
    const f = normalizar(filtro);
    return f ? cards.filter((c) => normalizar(`${c.licitacao?.objeto} ${c.licitacao?.orgao} ${c.licitacao?.municipio} ${c.responsavel} ${c.notas}`).includes(f)) : cards;
  }, [cards, filtro]);

  const etapas = ETAPAS_CRM.filter((e) => mostrarFechadas || !["perdida", "descartada"].includes(e.id));

  async function mover(id: string, etapa: EtapaCrm) {
    const antes = cards;
    setCards((cs) => cs.map((c) => (c.licitacaoId === id ? { ...c, etapa } : c)));
    const r = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ licitacaoId: id, etapa }) });
    if (!r.ok) setCards(antes);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
          <Campo className="pl-9" placeholder="Filtrar por objeto, órgão, cidade…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={mostrarFechadas} onChange={(e) => setMostrarFechadas(e.target.checked)} className="accent-marca-600" />
          Mostrar perdidas e descartadas
        </label>
        <p className="ml-auto text-xs text-slate-400">Arraste os cartões entre as colunas para mudar a etapa.</p>
      </div>

      <div className="rolagem-fina -mx-1 flex gap-3 overflow-x-auto px-1 pb-4">
        {etapas.map((e) => {
          const lista = visiveis.filter((c) => c.etapa === e.id);
          const soma = lista.reduce((s, c) => s + (c.valorProposta ?? c.licitacao?.valorEstimado ?? 0), 0);
          return (
            <section
              key={e.id}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                const id = ev.dataTransfer.getData("text/plain") || arrastando;
                setSobre(null);
                setArrastando(null);
                if (id && cards.find((c) => c.licitacaoId === id)?.etapa !== e.id) mover(id, e.id);
              }}
              className={cx("flex w-72 shrink-0 flex-col rounded-xl border bg-slate-100/70 transition-colors", sobre === e.id ? "border-marca-400 bg-marca-50" : "border-transparent")}
            >
              <header className="flex items-center gap-2 px-3 pt-3 pb-2">
                <span className={cx("size-2 rounded-full", corPonto(e.cor))} />
                <h2 className="text-sm font-semibold text-slate-800">{e.nome}</h2>
                <span className="rounded-full bg-white px-1.5 text-xs font-medium text-slate-500">{lista.length}</span>
                {soma > 0 && <span className="ml-auto text-[11px] text-slate-500">{brlCurto(soma)}</span>}
              </header>
              <div className="flex min-h-32 flex-1 flex-col gap-2 px-2 pb-2">
                {lista.map((c) => {
                  const l = c.licitacao;
                  return (
                    <article
                      key={c.licitacaoId}
                      draggable
                      onDragStart={(ev) => {
                        ev.dataTransfer.setData("text/plain", c.licitacaoId);
                        ev.dataTransfer.effectAllowed = "move";
                        setArrastando(c.licitacaoId);
                      }}
                      onDragEnd={() => setArrastando(null)}
                      className={cx("cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-sm active:cursor-grabbing", arrastando === c.licitacaoId && "opacity-50")}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-1">
                        <Badge cor={PRIORIDADE[c.prioridade].cor}>{PRIORIDADE[c.prioridade].nome}</Badge>
                        {l?.modalidade && <Badge>{l.modalidade}</Badge>}
                        {l?.fonte === "diario" && <Badge cor="violet">Diário</Badge>}
                      </div>
                      <Link href={`/licitacao/${encodeURIComponent(c.licitacaoId)}`} className="line-clamp-3 text-[13px] leading-snug font-medium text-slate-900 hover:text-marca-700">
                        {l?.objeto || l?.titulo || c.licitacaoId}
                      </Link>
                      <p className="mt-1.5 flex items-center gap-1 truncate text-[11px] text-slate-500">
                        <Building2 className="size-3 shrink-0" />
                        <span className="truncate">{l?.orgao}</span>
                      </p>
                      {l?.municipio && (
                        <p className="flex items-center gap-1 text-[11px] text-slate-500">
                          <MapPin className="size-3" /> {l.municipio}/{l.uf}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        {l?.fonte === "pncp" ? <Prazo data={l.dataEncerramentoPropostas} compacto /> : <span />}
                        <span className="text-[11px] font-medium text-slate-600">{c.valorProposta ? brlCurto(c.valorProposta) : l?.valorEstimado ? brlCurto(l.valorEstimado) : ""}</span>
                      </div>
                      {c.responsavel && <p className="mt-1 text-[11px] text-slate-400">Resp.: {c.responsavel}</p>}
                    </article>
                  );
                })}
                {lista.length === 0 && <p className="px-2 py-6 text-center text-xs text-slate-400">Solte aqui</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
