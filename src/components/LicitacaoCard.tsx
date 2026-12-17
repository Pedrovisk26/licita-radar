"use client";

import Link from "next/link";
import { useState } from "react";
import { Building2, CalendarDays, Check, ExternalLink, FileSearch, FileText, MapPin, Plus } from "lucide-react";
import { brl, dataBR } from "@/lib/text";
import type { Licitacao } from "@/lib/types";
import { Destaque } from "./Destaque";
import { Prazo } from "./Prazo";
import { Badge, Botao, BotaoLink, Cartao } from "./ui";

export function LicitacaoCard({
  l,
  termos,
  noCrm: noCrmInicial = false,
  analisada = false,
}: {
  l: Licitacao;
  termos: string[];
  noCrm?: boolean;
  analisada?: boolean;
}) {
  const [noCrm, setNoCrm] = useState(noCrmInicial);
  const [salvando, setSalvando] = useState(false);
  const href = `/licitacao/${encodeURIComponent(l.id)}`;
  const diario = l.fonte === "diario";

  async function addCrm() {
    setSalvando(true);
    const r = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ licitacaoId: l.id }) });
    setSalvando(false);
    if (r.ok) setNoCrm(true);
  }

  return (
    <Cartao className="group px-5 py-4 transition-shadow hover:shadow-md">
      <div className="flex flex-wrap items-center gap-1.5">
        {l.nova && <Badge cor="dark">Nova</Badge>}
        {diario ? <Badge cor="violet">Diário Oficial</Badge> : l.modalidade && <Badge cor="blue">{l.modalidade}</Badge>}
        {l.srp && (
          <Badge cor="amber" title="Sistema de Registro de Preços — contratação eventual, sem garantia de demanda">
            Registro de preços
          </Badge>
        )}
        {l.orcamentoSigiloso && !l.valorEstimado && <Badge cor="zinc">Orçamento sigiloso</Badge>}
        {l.portal && !diario && (
          <Badge cor="slate" title="Portal onde a disputa acontece">
            {l.portal}
          </Badge>
        )}
        {analisada && <Badge cor="emerald">Edital analisado</Badge>}
        {l.termosEncontrados?.slice(0, 3).map((t) => (
          <Badge key={t} cor="sky">
            {t.replace(/"/g, "")}
          </Badge>
        ))}
        <span className="ml-auto text-sm font-semibold text-slate-900 tabular-nums">{l.valorEstimado ? brl(l.valorEstimado) : ""}</span>
      </div>

      <Link href={href} className="mt-2 block">
        <h3 className="text-[13px] font-semibold text-slate-500">{l.titulo}</h3>
        {!diario && (
          <p className="mt-0.5 line-clamp-3 text-sm leading-relaxed text-slate-800 group-hover:text-marca-700">
            <Destaque texto={l.objeto || "Sem descrição"} termos={termos} />
          </p>
        )}
      </Link>

      {diario && l.trechos.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {l.trechos.slice(0, 2).map((t, i) => (
            <p key={i} className="line-clamp-4 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
              … <Destaque texto={t} termos={termos} /> …
            </p>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
        {l.orgao && (
          <span className="inline-flex max-w-md items-center gap-1 truncate">
            <Building2 className="size-3.5 shrink-0" />
            <span className="truncate">{l.orgao}</span>
          </span>
        )}
        {(l.municipio || l.uf) && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" />
            {[l.municipio, l.uf].filter(Boolean).join(" / ")}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5" />
          Publicado {dataBR(l.dataPublicacao)}
        </span>
        {!diario && <Prazo data={l.dataEncerramentoPropostas} abertura={l.dataAberturaPropostas} />}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <BotaoLink href={href} tamanho="sm" variante="secundario" icone={<FileSearch className="size-3.5" />}>
          {diario ? "Detalhes" : "Detalhes e análise IA"}
        </BotaoLink>
        <Botao tamanho="sm" variante={noCrm ? "fantasma" : "secundario"} onClick={addCrm} disabled={noCrm} carregando={salvando} icone={noCrm ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}>
          {noCrm ? "No CRM" : "Adicionar ao CRM"}
        </Botao>
        {diario ? (
          l.arquivoUrl && (
            <BotaoLink href={l.arquivoUrl} externo tamanho="sm" variante="fantasma" icone={<FileText className="size-3.5" />}>
              Abrir diário (PDF)
            </BotaoLink>
          )
        ) : (
          <>
            {l.linkOrigem && (
              <BotaoLink href={l.linkOrigem} externo tamanho="sm" variante="fantasma" icone={<ExternalLink className="size-3.5" />}>
                Portal de disputa
              </BotaoLink>
            )}
            {l.linkPncp && (
              <BotaoLink href={l.linkPncp} externo tamanho="sm" variante="fantasma" icone={<ExternalLink className="size-3.5" />}>
                PNCP
              </BotaoLink>
            )}
          </>
        )}
      </div>
    </Cartao>
  );
}
