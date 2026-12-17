"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, FileSpreadsheet, Link2, Link2Off, Plus } from "lucide-react";
import { ETAPAS_CRM } from "@/lib/constants";
import type { CrmCard } from "@/lib/types";
import { AreaTexto, Botao, BotaoLink, Campo, Cartao, CartaoTitulo, Rotulo, Selecao } from "./ui";

export function CrmControles({ licitacaoId, cardInicial, tokenInicial, qtdCotacoes }: { licitacaoId: string; cardInicial: CrmCard | null; tokenInicial: string | null; qtdCotacoes: number }) {
  const router = useRouter();
  const [card, setCard] = useState(cardInicial);
  const [salvo, setSalvo] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  // A origem só existe no navegador: monta o link depois da hidratação.
  useEffect(() => {
    if (tokenInicial) setLink(`${window.location.origin}/compartilhar/${tokenInicial}`);
  }, [tokenInicial]);

  async function salvar(dados: Partial<CrmCard>) {
    const r = await fetch("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ licitacaoId, ...dados }) });
    const d = await r.json();
    if (r.ok) {
      setCard(d.card);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 1500);
      router.refresh();
    }
  }

  async function remover() {
    if (!confirm("Remover esta licitação do CRM?")) return;
    await fetch(`/api/crm?licitacaoId=${encodeURIComponent(licitacaoId)}`, { method: "DELETE" });
    setCard(null);
    router.refresh();
  }

  async function compartilhar() {
    const r = await fetch("/api/compartilhar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ licitacaoId }) });
    const d = await r.json();
    if (r.ok) {
      setLink(d.url);
      await navigator.clipboard?.writeText(d.url).catch(() => {});
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    }
  }

  async function revogar() {
    if (!confirm("Desativar o link? Quem tiver o link antigo perde o acesso.")) return;
    await fetch(`/api/compartilhar?licitacaoId=${encodeURIComponent(licitacaoId)}`, { method: "DELETE" });
    setLink(null);
  }

  return (
    <div className="space-y-4">
      <Cartao>
        <CartaoTitulo titulo="CRM" descricao={card ? "Acompanhamento desta oportunidade" : "Ainda não está no seu funil"} acao={salvo ? <span className="text-xs text-emerald-600">Salvo</span> : undefined} />
        <div className="space-y-3 p-4">
          {!card ? (
            <Botao variante="primario" className="w-full" icone={<Plus className="size-4" />} onClick={() => salvar({ etapa: "triagem" })}>
              Adicionar ao CRM
            </Botao>
          ) : (
            <>
              <div>
                <Rotulo>Etapa</Rotulo>
                <Selecao value={card.etapa} onChange={(e) => salvar({ etapa: e.target.value as CrmCard["etapa"] })}>
                  {ETAPAS_CRM.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </Selecao>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Rotulo>Prioridade</Rotulo>
                  <Selecao value={card.prioridade} onChange={(e) => salvar({ prioridade: e.target.value as CrmCard["prioridade"] })}>
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="baixa">Baixa</option>
                  </Selecao>
                </div>
                <div>
                  <Rotulo>Responsável</Rotulo>
                  <Campo defaultValue={card.responsavel} onBlur={(e) => e.target.value !== card.responsavel && salvar({ responsavel: e.target.value })} placeholder="Nome" />
                </div>
              </div>
              <div>
                <Rotulo>Valor da nossa proposta (R$)</Rotulo>
                <Campo
                  type="number"
                  step="0.01"
                  defaultValue={card.valorProposta ?? ""}
                  onBlur={(e) => salvar({ valorProposta: e.target.value === "" ? null : Number(e.target.value) })}
                  placeholder="0,00"
                />
              </div>
              <div>
                <Rotulo>Notas</Rotulo>
                <AreaTexto rows={4} defaultValue={card.notas} onBlur={(e) => e.target.value !== card.notas && salvar({ notas: e.target.value })} placeholder="Estratégia, contatos, fornecedores…" />
              </div>
              <button onClick={remover} className="text-xs text-slate-400 hover:text-rose-600">
                Remover do CRM
              </button>
            </>
          )}
        </div>
      </Cartao>

      <Cartao>
        <CartaoTitulo titulo="Proposta e cotação" descricao="Gere PDF de cotação para fornecedores ou a proposta de preços." />
        <div className="p-4">
          <BotaoLink href={`/licitacao/${encodeURIComponent(licitacaoId)}/proposta`} variante="secundario" className="w-full" icone={<FileSpreadsheet className="size-4" />}>
            {qtdCotacoes ? `Abrir (${qtdCotacoes} salva${qtdCotacoes > 1 ? "s" : ""})` : "Montar cotação / proposta"}
          </BotaoLink>
        </div>
      </Cartao>

      <Cartao>
        <CartaoTitulo titulo="Compartilhar" descricao="Link somente leitura com os dados e a análise — para clientes ou parceiros." />
        <div className="space-y-2 p-4">
          {link ? (
            <>
              <div className="flex gap-1.5">
                <Campo readOnly value={link} className="h-8 text-xs" onFocus={(e) => e.target.select()} />
                <Botao
                  tamanho="sm"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(link).catch(() => {});
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                  }}
                  icone={copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                />
              </div>
              <div className="flex justify-between">
                <a href={link} target="_blank" className="text-xs text-marca-600 hover:underline">
                  Abrir página
                </a>
                <button onClick={revogar} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600">
                  <Link2Off className="size-3" /> Desativar link
                </button>
              </div>
              <p className="text-[11px] leading-snug text-slate-400">Para quem está fora da sua rede abrir, o sistema precisa estar publicado na internet (veja o README).</p>
            </>
          ) : (
            <Botao className="w-full" icone={<Link2 className="size-4" />} onClick={compartilhar}>
              {copiado ? "Link copiado!" : "Gerar link compartilhável"}
            </Botao>
          )}
        </div>
      </Cartao>
    </div>
  );
}
