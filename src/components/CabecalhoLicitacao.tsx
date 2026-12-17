import { ExternalLink, FileText } from "lucide-react";
import { brl, cnpjFormatado, dataBR } from "@/lib/text";
import type { Licitacao } from "@/lib/types";
import { Prazo } from "./Prazo";
import { Badge, BotaoLink, Cartao } from "./ui";

function Fato({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-slate-500">{rotulo}</dt>
      <dd className="text-sm break-words text-slate-800">{children || "—"}</dd>
    </div>
  );
}

/** Cabeçalho com os dados cadastrais da licitação (usado no detalhe e na página compartilhada). */
export function CabecalhoLicitacao({ l, mostrarLinks = true }: { l: Licitacao; mostrarLinks?: boolean }) {
  const diario = l.fonte === "diario";
  return (
    <Cartao className="p-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {diario ? <Badge cor="violet">Diário Oficial</Badge> : l.modalidade && <Badge cor="blue">{l.modalidade}</Badge>}
        {l.situacao && <Badge>{l.situacao}</Badge>}
        {l.srp && <Badge cor="amber">Registro de preços</Badge>}
        {l.portal && <Badge cor="slate">{l.portal}</Badge>}
      </div>
      <h1 className="mt-2 text-sm font-semibold text-slate-500">{l.titulo}</h1>
      {!diario && <p className="mt-1 text-base leading-relaxed font-medium text-slate-900">{l.objeto}</p>}
      {diario && (
        <div className="mt-2 space-y-2">
          {l.trechos.map((t, i) => (
            <p key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">
              … {t} …
            </p>
          ))}
        </div>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-slate-100 pt-4 md:grid-cols-3 xl:grid-cols-4">
        <Fato rotulo="Órgão">
          {l.orgao}
          {l.orgaoCnpj && <span className="block text-[11px] text-slate-400">{cnpjFormatado(l.orgaoCnpj)}</span>}
        </Fato>
        {l.unidade && <Fato rotulo="Unidade">{l.unidade}</Fato>}
        <Fato rotulo="Local">{[l.municipio, l.uf].filter(Boolean).join(" / ")}</Fato>
        {!diario && (
          <>
            <Fato rotulo="Valor estimado">{l.valorEstimado ? brl(l.valorEstimado) : l.orcamentoSigiloso ? "Sigiloso" : "Não informado"}</Fato>
            <Fato rotulo="Nº / Processo">
              {l.numero}
              {l.processo && <span className="block text-[11px] text-slate-400">Proc. {l.processo}</span>}
            </Fato>
            <Fato rotulo="Controle PNCP">{l.numeroControle}</Fato>
            <Fato rotulo="Abertura das propostas">{dataBR(l.dataAberturaPropostas, true)}</Fato>
            <Fato rotulo="Prazo das propostas">
              <Prazo data={l.dataEncerramentoPropostas} compacto />
            </Fato>
          </>
        )}
        <Fato rotulo="Publicação">{dataBR(l.dataPublicacao, !diario)}</Fato>
      </dl>

      {mostrarLinks && (
        <div className="mt-4 flex flex-wrap gap-2">
          {l.linkOrigem && !diario && (
            <BotaoLink href={l.linkOrigem} externo variante="primario" tamanho="sm" icone={<ExternalLink className="size-3.5" />}>
              Abrir no portal de disputa
            </BotaoLink>
          )}
          {l.linkPncp && (
            <BotaoLink href={l.linkPncp} externo tamanho="sm" icone={<ExternalLink className="size-3.5" />}>
              Ver no PNCP
            </BotaoLink>
          )}
          {diario && l.arquivoUrl && (
            <BotaoLink href={l.arquivoUrl} externo tamanho="sm" variante="primario" icone={<FileText className="size-3.5" />}>
              Abrir diário oficial (PDF)
            </BotaoLink>
          )}
        </div>
      )}
    </Cartao>
  );
}
