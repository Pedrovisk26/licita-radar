"use client";

import { useState } from "react";
import { Save, Sparkles } from "lucide-react";
import { UFS } from "@/lib/constants";
import type { StatusIA } from "@/lib/ai";
import type { UsoIa } from "@/lib/limites";
import { ExcluirConta } from "./ExcluirConta";
import type { Empresa } from "@/lib/types";
import { Aviso, AreaTexto, Botao, Campo, Cartao, CartaoTitulo, Rotulo, Selecao } from "./ui";

type Chave = keyof Empresa;

const SECOES: { titulo: string; descricao: string; campos: { k: Chave; rotulo: string; placeholder?: string; largo?: boolean }[] }[] = [
  {
    titulo: "Identificação",
    descricao: "Aparece no cabeçalho das propostas e cotações.",
    campos: [
      { k: "razaoSocial", rotulo: "Razão social", largo: true },
      { k: "nomeFantasia", rotulo: "Nome fantasia" },
      { k: "cnpj", rotulo: "CNPJ", placeholder: "00.000.000/0000-00" },
      { k: "inscricaoEstadual", rotulo: "Inscrição estadual" },
      { k: "inscricaoMunicipal", rotulo: "Inscrição municipal" },
    ],
  },
  {
    titulo: "Endereço e contato",
    descricao: "",
    campos: [
      { k: "endereco", rotulo: "Endereço", placeholder: "Rua, número, complemento, bairro", largo: true },
      { k: "cidade", rotulo: "Cidade" },
      { k: "cep", rotulo: "CEP" },
      { k: "telefone", rotulo: "Telefone" },
      { k: "email", rotulo: "E-mail" },
      { k: "site", rotulo: "Site" },
    ],
  },
  {
    titulo: "Representante legal e responsável técnico",
    descricao: "Quem assina as propostas e o RT indicado nos atestados.",
    campos: [
      { k: "representanteNome", rotulo: "Representante legal" },
      { k: "representanteCargo", rotulo: "Cargo" },
      { k: "representanteCpf", rotulo: "CPF do representante" },
      { k: "responsavelTecnicoNome", rotulo: "Responsável técnico" },
      { k: "responsavelTecnicoRegistro", rotulo: "Registro (CREA/CAU)", placeholder: "Ex.: CREA-RJ 2012345678" },
    ],
  },
  {
    titulo: "Dados bancários",
    descricao: "Incluídos na proposta de preços quando preenchidos.",
    campos: [
      { k: "banco", rotulo: "Banco" },
      { k: "agencia", rotulo: "Agência" },
      { k: "conta", rotulo: "Conta" },
      { k: "pix", rotulo: "Chave PIX" },
    ],
  },
];

/** `ia` (provedor, modelo, credencial) só vai para o administrador; os demais veem o uso mensal. */
export function EmpresaForm({ inicial, ia, uso }: { inicial: Empresa; ia: StatusIA | null; uso: UsoIa }) {
  const [e, setE] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const set = (k: Chave, v: string) => setE((x) => ({ ...x, [k]: v }));

  async function salvar() {
    setSalvando(true);
    setMsg(null);
    try {
      const r = await fetch("/api/empresa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(e) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setE(d.empresa);
      setMsg({ ok: true, texto: "Dados salvos." });
    } catch (err) {
      setMsg({ ok: false, texto: (err as Error).message || "Erro ao salvar" });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-4">
        {SECOES.map((s) => (
          <Cartao key={s.titulo}>
            <CartaoTitulo titulo={s.titulo} descricao={s.descricao || undefined} />
            <div className="grid gap-4 p-5 md:grid-cols-2">
              {s.campos.map((c) => (
                <div key={c.k} className={c.largo ? "md:col-span-2" : ""}>
                  <Rotulo htmlFor={c.k}>{c.rotulo}</Rotulo>
                  <Campo id={c.k} value={e[c.k]} placeholder={c.placeholder} onChange={(ev) => set(c.k, ev.target.value)} />
                </div>
              ))}
              {s.titulo === "Endereço e contato" && (
                <div>
                  <Rotulo>UF</Rotulo>
                  <Selecao value={e.uf} onChange={(ev) => set("uf", ev.target.value)}>
                    {UFS.map((u) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </Selecao>
                </div>
              )}
            </div>
          </Cartao>
        ))}

        <Cartao>
          <CartaoTitulo titulo="Perfil para a IA" descricao="A análise de edital usa isto para recomendar participar ou não." />
          <div className="grid gap-4 p-5 md:grid-cols-[1fr_200px]">
            <div>
              <Rotulo>Área de atuação e experiência</Rotulo>
              <AreaTexto rows={4} value={e.areaAtuacao} onChange={(ev) => set("areaAtuacao", ev.target.value)} />
            </div>
            <div>
              <Rotulo>Porte</Rotulo>
              <Selecao value={e.porte} onChange={(ev) => set("porte", ev.target.value)}>
                {["MEI", "ME/EPP", "Médio porte", "Grande porte"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Selecao>
              <p className="mt-1.5 text-[11px] leading-snug text-slate-400">ME/EPP tem benefícios da LC 123 (cotas exclusivas, empate ficto, prazo extra para regularidade fiscal).</p>
            </div>
          </div>
        </Cartao>

        <div className="sticky bottom-4 flex items-center justify-end gap-3 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 shadow-lg backdrop-blur">
          {msg && <span className={msg.ok ? "text-sm text-emerald-600" : "text-sm text-rose-600"}>{msg.texto}</span>}
          <Botao variante="primario" icone={<Save className="size-4" />} carregando={salvando} onClick={salvar}>
            Salvar dados da empresa
          </Botao>
        </div>
      </div>

      <aside className="space-y-4">
        {!ia && (
          <Cartao>
            <CartaoTitulo titulo="Inteligência artificial" icone={<Sparkles className="size-4" />} />
            <div className="space-y-2 p-4 text-sm text-slate-600">
              <p>
                <strong className="text-slate-900">
                  {uso.usados} de {uso.limite}
                </strong>{" "}
                usos de IA neste mês (análise de edital ou qualificação com IA).
              </p>
              <p className="text-xs text-slate-500">O contador zera em {new Date(uso.renovaEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.</p>
            </div>
          </Cartao>
        )}
        {ia && (
        <Cartao>
          <CartaoTitulo titulo="Inteligência artificial" />
          <div className="space-y-3 p-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-slate-500">Provedor</dt>
              <dd className="font-medium text-slate-800">{ia.provedor}</dd>
              <dt className="text-slate-500">Modelo</dt>
              <dd>
                <code className="text-xs">{ia.modelo}</code>
              </dd>
            </dl>
            {ia.configurada ? (
              <Aviso tipo="ok">Credencial encontrada: análise de editais e qualificação por IA ativas.</Aviso>
            ) : (
              <Aviso tipo="alerta">Nenhuma credencial encontrada: análise de editais e qualificação por IA ficam desativadas. Para ativar, {ia.comoConfigurar} e reinicie o servidor.</Aviso>
            )}
            <p className="text-xs leading-relaxed text-slate-500">
              Para trocar de IA, mude a linha <code className="rounded bg-slate-100 px-1">IA_PROVEDOR=gemini</code> (ou <code className="rounded bg-slate-100 px-1">claude</code>) no arquivo{" "}
              <code className="rounded bg-slate-100 px-1">.env.local</code> e reinicie o servidor.
            </p>
          </div>
        </Cartao>
        )}
        <ExcluirConta />
      </aside>
    </div>
  );
}
