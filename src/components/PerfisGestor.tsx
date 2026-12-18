"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FolderOpen, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { FILTROS_PADRAO, MODALIDADES, STATUS_OPCOES } from "@/lib/constants";
import type { Perfil } from "@/lib/types";
import { PainelFiltros } from "./PainelFiltros";
import { Aviso, Badge, Botao, BotaoLink, Campo, Cartao, CORES_PERFIL, corPonto, cx, Interruptor, Rotulo, Vazio } from "./ui";

type Edicao = Omit<Perfil, "id" | "createdAt" | "ultimaExecucao"> & { id?: number };

export function PerfisGestor({
  perfis,
  contagem,
  ufEmpresa,
  limiteAtivos,
}: {
  perfis: Perfil[];
  contagem: Record<number, { total: number; novas: number; abertas: number }>;
  ufEmpresa: string | null;
  /** Limite de perfis ativos do plano grátis (null = sem limite). */
  limiteAtivos: number | null;
}) {
  const router = useRouter();
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [criandoModelos, setCriandoModelos] = useState(false);
  const ativos = perfis.filter((p) => p.ativo).length;

  async function criarModelos() {
    setCriandoModelos(true);
    setErroLista(null);
    const r = await fetch("/api/perfis/modelos", { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setCriandoModelos(false);
    if (!r.ok) return setErroLista(d.erro || "Não foi possível criar os perfis sugeridos.");
    router.refresh();
  }

  async function salvar() {
    if (!edicao) return;
    setSalvando(true);
    setErro(null);
    const r = await fetch("/api/perfis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edicao) });
    const d = await r.json();
    setSalvando(false);
    if (!r.ok) return setErro(d.erro);
    setEdicao(null);
    router.refresh();
  }

  async function alternarAtivo(p: Perfil) {
    setErroLista(null);
    const r = await fetch(`/api/perfis/${p.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo: !p.ativo }) });
    if (!r.ok) setErroLista((await r.json().catch(() => ({}))).erro || "Não foi possível alterar o perfil.");
    router.refresh();
  }

  async function excluir(p: Perfil) {
    if (!confirm(`Excluir o perfil "${p.nome}"? Os resultados já registrados dele serão apagados.`)) return;
    await fetch(`/api/perfis/${p.id}`, { method: "DELETE" });
    router.refresh();
  }

  const resumo = (p: Perfil) => {
    const f = p.filtros;
    const partes = [
      f.ufs.length ? f.ufs.join(", ") : "Brasil todo",
      STATUS_OPCOES.find((s) => s.id === f.status)?.nome,
      f.modalidades.length ? `${f.modalidades.length} modalidade(s)` : "todas as modalidades",
      f.ocultarSrp ? "sem registro de preços" : null,
      f.valorMin || f.valorMax ? `R$ ${f.valorMin ?? 0} a ${f.valorMax ?? "∞"}` : null,
    ];
    return partes.filter(Boolean).join(" · ");
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        {limiteAtivos !== null && (
          <span className="mr-auto text-xs text-slate-500">
            {ativos} de {limiteAtivos} perfis ativos no plano grátis
          </span>
        )}
        {perfis.length > 0 && (
          <Botao icone={<Sparkles className="size-4" />} carregando={criandoModelos} onClick={criarModelos}>
            Perfis sugeridos
          </Botao>
        )}
        <Botao
          variante="primario"
          icone={<Plus className="size-4" />}
          onClick={() =>
            setEdicao({
              nome: "",
              descricao: "",
              cor: "blue",
              ativo: limiteAtivos === null || ativos < limiteAtivos,
              filtros: { ...FILTROS_PADRAO, ufs: ufEmpresa ? [ufEmpresa] : [], fontes: ["pncp", "diario"] },
            })
          }
        >
          Novo perfil
        </Botao>
      </div>
      {erroLista && (
        <Aviso tipo="erro" className="mb-4">
          {erroLista}
        </Aviso>
      )}
      {perfis.length === 0 && !edicao && (
        <Cartao className="mb-6">
          <Vazio
            icone={<Sparkles className="size-6" />}
            titulo="Nenhum perfil ainda"
            descricao={`Comece pelos perfis sugeridos para engenharia (reformas, CFTV, instalações elétricas e hidráulicas, manutenção predial e projetos)${
              ufEmpresa ? `, já filtrados para ${ufEmpresa}` : ""
            }, ou crie o seu do zero. Você pode editar tudo depois.`}
            acao={
              <Botao variante="primario" icone={<Sparkles className="size-4" />} carregando={criandoModelos} onClick={criarModelos}>
                Criar perfis sugeridos
              </Botao>
            }
          />
        </Cartao>
      )}

      {edicao && (
        <Cartao className="mb-6 overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
            <p className="text-sm font-semibold text-slate-900">{edicao.id ? "Editar perfil" : "Novo perfil"}</p>
          </div>
          <div className="grid gap-6 p-5 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              <div>
                <Rotulo>Nome</Rotulo>
                <Campo value={edicao.nome} onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })} placeholder="Ex.: Pintura e impermeabilização — RJ" />
              </div>
              <div>
                <Rotulo>Descrição</Rotulo>
                <Campo value={edicao.descricao} onChange={(e) => setEdicao({ ...edicao, descricao: e.target.value })} placeholder="Para que serve este perfil" />
              </div>
              <div>
                <Rotulo>Cor</Rotulo>
                <div className="flex gap-2">
                  {CORES_PERFIL.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEdicao({ ...edicao, cor: c })}
                      className={cx("size-7 rounded-full ring-offset-2", corPonto(c), edicao.cor === c && "ring-2 ring-slate-800")}
                      aria-label={c}
                    />
                  ))}
                </div>
              </div>
              <Interruptor marcado={edicao.ativo} aoMudar={(v) => setEdicao({ ...edicao, ativo: v })} rotulo="Monitorar este perfil no Painel" />
              <Aviso tipo="info" className="text-xs">
                Cada palavra-chave vira uma consulta no PNCP. Use aspas para frase exata (<code>&quot;projeto executivo&quot;</code>). A palavra é comparada sem acento e aceita
                plural (instalação ≈ instalações). As exclusões cortam o resultado se aparecerem no objeto.
              </Aviso>
              {erro && <Aviso tipo="erro">{erro}</Aviso>}
              <div className="flex gap-2">
                <Botao variante="primario" carregando={salvando} onClick={salvar}>
                  Salvar perfil
                </Botao>
                <Botao variante="fantasma" onClick={() => setEdicao(null)}>
                  Cancelar
                </Botao>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200">
              <PainelFiltros filtros={edicao.filtros} aoMudar={(f) => setEdicao({ ...edicao, filtros: f })} />
            </div>
          </div>
        </Cartao>
      )}

      <div className="space-y-3">
        {perfis.map((p) => {
          const c = contagem[p.id] ?? { total: 0, novas: 0, abertas: 0 };
          return (
            <Cartao key={p.id} className={cx("p-4", !p.ativo && "bg-slate-50")}>
              <div className="flex flex-wrap items-start gap-4">
                <span className={cx("mt-1.5 size-3 shrink-0 rounded-full", corPonto(p.cor))} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{p.nome}</h3>
                    {!p.ativo && <Badge cor="zinc">Pausado</Badge>}
                    {c.novas > 0 && <Badge cor="dark">{c.novas} novas</Badge>}
                    <span className="text-xs text-slate-500">
                      {c.abertas} abertas · {c.total} registradas
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{p.descricao}</p>
                  <p className="mt-1.5 text-xs text-slate-600">{resumo(p)}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {p.filtros.termos.map((t) => (
                      <Badge key={t} cor="sky">
                        {t}
                      </Badge>
                    ))}
                    {p.filtros.excluir.map((t) => (
                      <Badge key={t} cor="rose">
                        − {t}
                      </Badge>
                    ))}
                    {p.filtros.modalidades.length > 0 &&
                      p.filtros.modalidades.map((m) => (
                        <Badge key={m} cor="blue">
                          {MODALIDADES.find((x) => x.id === m)?.curto}
                        </Badge>
                      ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Interruptor marcado={p.ativo} aoMudar={() => alternarAtivo(p)} rotulo={<span className="text-xs">Ativo</span>} />
                  <BotaoLink href={`/perfis/${p.id}`} tamanho="sm" icone={<FolderOpen className="size-3.5" />}>
                    Resultados
                  </BotaoLink>
                  <BotaoLink href={`/buscar?perfil=${p.id}`} tamanho="sm" icone={<Search className="size-3.5" />}>
                    Buscar
                  </BotaoLink>
                  <Botao tamanho="sm" variante="fantasma" icone={<Pencil className="size-3.5" />} onClick={() => setEdicao({ ...p })}>
                    Editar
                  </Botao>
                  <Botao tamanho="sm" variante="fantasma" className="text-rose-600" icone={<Trash2 className="size-3.5" />} onClick={() => excluir(p)} aria-label="Excluir" />
                </div>
              </div>
            </Cartao>
          );
        })}
      </div>
    </>
  );
}
