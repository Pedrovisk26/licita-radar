"use client";

import { useEffect, useState } from "react";
import { FONTES, MODALIDADES, MODALIDADES_COMPETITIVAS, PORTAIS_CONHECIDOS, STATUS_OPCOES, UFS } from "@/lib/constants";
import { parseTermos } from "@/lib/text";
import type { Filtros } from "@/lib/types";
import { AreaTexto, Campo, cx, Interruptor, Rotulo } from "./ui";

function Secao({ titulo, children, acao }: { titulo: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <div className="border-b border-slate-100 px-4 py-3.5 last:border-b-0">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{titulo}</p>
        {acao}
      </div>
      {children}
    </div>
  );
}

function LinkAcao({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="text-[11px] font-medium text-marca-600 hover:underline">
      {children}
    </button>
  );
}

/** Campo de lista (termos separados por vírgula/linha) que só converte ao sair do campo. */
function CampoLista({ valor, aoMudar, placeholder, linhas = 3 }: { valor: string[]; aoMudar: (v: string[]) => void; placeholder: string; linhas?: number }) {
  const [texto, setTexto] = useState(valor.join(", "));
  useEffect(() => setTexto(valor.join(", ")), [valor]);
  return (
    <AreaTexto
      rows={linhas}
      value={texto}
      placeholder={placeholder}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => aoMudar(parseTermos(texto))}
      className="text-[13px]"
    />
  );
}

export function PainelFiltros({
  filtros: f,
  aoMudar,
  portaisExtras = [],
  mostrarTermos = true,
}: {
  filtros: Filtros;
  aoMudar: (f: Filtros) => void;
  portaisExtras?: string[];
  mostrarTermos?: boolean;
}) {
  const set = <K extends keyof Filtros>(k: K, v: Filtros[K]) => aoMudar({ ...f, [k]: v });
  const alterna = <T,>(lista: T[], item: T) => (lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item]);
  const portais = Array.from(new Set([...PORTAIS_CONHECIDOS, ...portaisExtras, ...f.portais])).sort((a, b) => a.localeCompare(b));

  return (
    <div className="text-sm">
      {mostrarTermos && (
        <Secao titulo="Palavras-chave">
          <Rotulo>Encontrar (qualquer uma)</Rotulo>
          <CampoLista valor={f.termos} aoMudar={(v) => set("termos", v)} placeholder='reforma, "projeto executivo", cftv' />
          <div className="mt-2.5">
            <Rotulo>Excluir se contiver</Rotulo>
            <CampoLista valor={f.excluir} aoMudar={(v) => set("excluir", v)} placeholder="reforma tributária, veículo" linhas={2} />
          </div>
          <div className="mt-2.5">
            <Interruptor
              marcado={f.exigirTermoNoObjeto}
              aoMudar={(v) => set("exigirTermoNoObjeto", v)}
              rotulo="Exigir a palavra no objeto"
              ajuda="Remove resultados em que a palavra só aparece em anexos ou itens (menos ruído)"
            />
          </div>
        </Secao>
      )}

      <Secao titulo="Número">
        <Campo value={f.numero} onChange={(e) => set("numero", e.target.value)} placeholder="Nº do edital, processo ou controle PNCP" className="text-[13px]" />
      </Secao>

      <Secao titulo="Situação">
        <div className="grid grid-cols-2 gap-1">
          {STATUS_OPCOES.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.ajuda}
              onClick={() => set("status", s.id)}
              className={cx(
                "rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                f.status === s.id ? "border-marca-500 bg-marca-50 text-marca-700" : "border-slate-200 text-slate-600 hover:bg-slate-50",
                s.id === "abertas_futuras" && "col-span-2",
              )}
            >
              {s.nome}
            </button>
          ))}
        </div>
      </Secao>

      <Secao titulo="Estados" acao={f.ufs.length ? <LinkAcao onClick={() => set("ufs", [])}>Brasil todo</LinkAcao> : <span className="text-[11px] text-slate-400">Brasil todo</span>}>
        <div className="grid grid-cols-7 gap-1">
          {UFS.map((u) => (
            <button
              key={u.sigla}
              type="button"
              title={u.nome}
              onClick={() => set("ufs", alterna(f.ufs, u.sigla))}
              className={cx(
                "rounded-md border py-1 text-[11px] font-semibold transition-colors",
                f.ufs.includes(u.sigla) ? "border-marca-600 bg-marca-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50",
              )}
            >
              {u.sigla}
            </button>
          ))}
        </div>
        <div className="mt-2.5">
          <Rotulo>Municípios (opcional)</Rotulo>
          <CampoLista valor={f.municipios} aoMudar={(v) => set("municipios", v)} placeholder="Rio de Janeiro, Niterói" linhas={1} />
        </div>
      </Secao>

      <Secao
        titulo="Modalidades"
        acao={
          <span className="flex gap-2">
            <LinkAcao onClick={() => set("modalidades", MODALIDADES_COMPETITIVAS)}>Só disputa</LinkAcao>
            <LinkAcao onClick={() => set("modalidades", [])}>Todas</LinkAcao>
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-1">
          {MODALIDADES.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
              <input type="checkbox" className="accent-marca-600" checked={f.modalidades.includes(m.id)} onChange={() => set("modalidades", alterna(f.modalidades, m.id))} />
              {m.nome}
            </label>
          ))}
        </div>
        {!f.modalidades.length && <p className="mt-1.5 text-[11px] text-slate-400">Nenhuma marcada = todas</p>}
      </Secao>

      <Secao titulo="Valor estimado (R$)">
        <div className="grid grid-cols-2 gap-2">
          <Campo type="number" min={0} placeholder="Mínimo" value={f.valorMin ?? ""} onChange={(e) => set("valorMin", e.target.value === "" ? null : Number(e.target.value))} />
          <Campo type="number" min={0} placeholder="Máximo" value={f.valorMax ?? ""} onChange={(e) => set("valorMax", e.target.value === "" ? null : Number(e.target.value))} />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">Licitações sem valor publicado (ex.: sigiloso) continuam aparecendo.</p>
      </Secao>

      <Secao titulo="Registro de preços">
        <Interruptor
          marcado={f.ocultarSrp}
          aoMudar={(v) => set("ocultarSrp", v)}
          rotulo="Ocultar registro de preços"
          ajuda="Atas de registro de preços não garantem contratação — oculte para focar em demanda firme"
        />
      </Secao>

      <Secao titulo="Portais de disputa" acao={f.portais.length ? <LinkAcao onClick={() => set("portais", [])}>Todos</LinkAcao> : undefined}>
        <div className="max-h-44 space-y-1 overflow-y-auto pr-1 rolagem-fina">
          {portais.map((p) => (
            <label key={p} className="flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
              <input type="checkbox" className="accent-marca-600" checked={f.portais.includes(p)} onChange={() => set("portais", alterna(f.portais, p))} />
              <span className="truncate" title={p}>
                {p}
              </span>
            </label>
          ))}
        </div>
        {!f.portais.length && <p className="mt-1.5 text-[11px] text-slate-400">Nenhum marcado = todos</p>}
      </Secao>

      <Secao titulo="Fontes">
        <div className="space-y-2">
          {FONTES.map((fo) => (
            <label key={fo.id} className="flex cursor-pointer items-start gap-2 text-[13px] text-slate-700" title={fo.descricao}>
              <input
                type="checkbox"
                className="mt-0.5 accent-marca-600"
                checked={f.fontes.includes(fo.id)}
                onChange={() => {
                  const nova = alterna(f.fontes, fo.id);
                  if (nova.length) set("fontes", nova);
                }}
              />
              <span>
                <span className="font-medium">{fo.nome}</span>
                <span className="block text-[11px] leading-snug text-slate-500">{fo.descricao}</span>
              </span>
            </label>
          ))}
          {f.fontes.includes("diario") && (
            <div className="flex items-center gap-2 pl-6 text-xs text-slate-600">
              Diários dos últimos
              <Campo type="number" min={1} max={90} value={f.diasDiario} onChange={(e) => set("diasDiario", Number(e.target.value) || 15)} className="h-7 w-16 px-2 text-xs" />
              dias
            </div>
          )}
        </div>
      </Secao>
    </div>
  );
}
