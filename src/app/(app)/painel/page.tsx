import Link from "next/link";
import { Bell, CalendarClock, FolderOpen, Radar, Search, SquareKanban } from "lucide-react";
import { LicitacaoCard } from "@/components/LicitacaoCard";
import { MonitorBotao } from "@/components/MonitorBotao";
import { Prazo } from "@/components/Prazo";
import { Aviso, Badge, BotaoLink, Cabecalho, Cartao, CartaoTitulo, corPonto, type CorBadge, cx, Metrica, Vazio } from "@/components/ui";
import { marcarTodasVistas } from "@/app/actions";
import { ETAPAS_CRM } from "@/lib/constants";
import { statusMonitor } from "@/lib/monitor";
import { contagemPorPerfil, getEmpresa, idsComAnalise, listarCrm, listarDocumentos, listarMatches, listarPerfis } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";
import { brlCurto, diasAte, hojeISO } from "@/lib/text";

export const dynamic = "force-dynamic";

export default async function PainelPage() {
  const u = await exigirUsuario();
  const [perfis, contagem, status, crm, analisadas, novas, docs, empresa] = await Promise.all([
    listarPerfis(u.id),
    contagemPorPerfil(u.id),
    statusMonitor(u.id),
    listarCrm(u.id),
    idsComAnalise(u.id),
    listarMatches(u.id, { somenteNovas: true, somenteAbertas: true, limite: 30 }),
    listarDocumentos(u.id),
    getEmpresa(u.id),
  ]);
  const crmIds = new Set(crm.map((c) => c.licitacaoId));
  const novasUnicas = Array.from(new Map(novas.map((n) => [n.id, n])).values());
  const totalNovas = Object.values(contagem).reduce((s, c) => s + c.novas, 0);
  const abertasCrm = crm.filter((c) => !["ganha", "perdida", "descartada"].includes(c.etapa));
  const proximos = abertasCrm
    .filter((c) => {
      const d = diasAte(c.licitacao?.dataEncerramentoPropostas);
      return d !== null && d >= 0;
    })
    .slice(0, 8);
  const em7dias = proximos.filter((c) => (diasAte(c.licitacao?.dataEncerramentoPropostas) ?? 99) <= 7).length;
  const hoje = hojeISO();
  const docsVencidos = docs.filter((d) => d.validade && d.validade < hoje).length;
  const nomePerfil = new Map(perfis.map((p) => [p.id, p.nome]));
  const primeiraVez = perfis.length > 0 && !status.fim && !status.rodando;
  const semEmpresa = !empresa.razaoSocial && !empresa.areaAtuacao;

  return (
    <>
      <Cabecalho
        titulo="Painel de oportunidades"
        descricao="Seus perfis de busca são verificados no PNCP e nos Diários Oficiais; o que aparecer pela primeira vez fica marcado como novo."
        acoes={<MonitorBotao inicial={status} />}
      />

      {perfis.length === 0 && (
        <Aviso tipo="info" className="mb-6">
          <strong>Bem-vindo, {u.nome.split(" ")[0]}!</strong> Para começar:
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {semEmpresa && (
              <li>
                Preencha os <Link href="/empresa" className="font-medium underline">dados da sua empresa</Link>: a IA usa a área de atuação para dizer se vale a pena
                disputar cada edital.
              </li>
            )}
            <li>
              Crie seus <Link href="/perfis" className="font-medium underline">perfis de busca</Link> (ou use os modelos prontos): o sistema verifica todo dia o
              PNCP e os Diários Oficiais e mostra aqui o que surgir.
            </li>
            <li>
              Ou pesquise na hora em <Link href="/buscar" className="font-medium underline">Buscar licitações</Link>.
            </li>
          </ol>
        </Aviso>
      )}

      {primeiraVez && (
        <Aviso tipo="info" className="mb-6">
          <strong>Primeiro passo:</strong> clique em <strong>Atualizar agora</strong> para rodar os {perfis.length} perfis de busca. A primeira verificação
          registra o que já está publicado; a partir da segunda, tudo que surgir aparece aqui como <Badge cor="dark">Nova</Badge>.
        </Aviso>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metrica rotulo="Novas oportunidades" valor={totalNovas} detalhe="desde a última vez que você marcou como vistas" icone={<Bell className="size-5" />} cor="blue" />
        <Metrica
          rotulo="Abertas nos perfis"
          valor={Object.values(contagem).reduce((s, c) => s + c.abertas, 0)}
          detalhe={`${perfis.filter((p) => p.ativo).length} perfis ativos`}
          icone={<Radar className="size-5" />}
          cor="emerald"
        />
        <Metrica rotulo="Em andamento no CRM" valor={abertasCrm.length} detalhe={`${crm.filter((c) => c.etapa === "ganha").length} ganhas`} icone={<SquareKanban className="size-5" />} cor="slate" />
        <Metrica
          rotulo="Prazos em 7 dias"
          valor={em7dias}
          detalhe={docsVencidos ? `${docsVencidos} documento(s) vencido(s)` : "documentos em dia"}
          icone={<CalendarClock className="size-5" />}
          cor={em7dias || docsVencidos ? "amber" : "slate"}
        />
      </div>

      <h2 className="mb-3 text-sm font-semibold text-slate-900">Perfis monitorados</h2>
      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {perfis.map((p) => {
          const c = contagem[p.id] ?? { total: 0, novas: 0, abertas: 0 };
          return (
            <Cartao key={p.id} className={cx("flex flex-col p-4", !p.ativo && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cx("size-2.5 shrink-0 rounded-full", corPonto(p.cor))} />
                    <h3 className="truncate text-sm font-semibold text-slate-900">{p.nome}</h3>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">{p.descricao}</p>
                </div>
                {c.novas > 0 && <Badge cor="dark">{c.novas} nova{c.novas > 1 ? "s" : ""}</Badge>}
              </div>
              <div className="mt-3 flex items-end gap-5">
                <div>
                  <p className="text-2xl font-semibold text-slate-900 tabular-nums">{c.abertas}</p>
                  <p className="text-[11px] text-slate-500">abertas</p>
                </div>
                <div>
                  <p className="text-lg font-semibold text-slate-500 tabular-nums">{c.total}</p>
                  <p className="text-[11px] text-slate-500">registradas</p>
                </div>
                <div className="ml-auto flex flex-wrap justify-end gap-1">
                  {p.filtros.ufs.length ? p.filtros.ufs.slice(0, 3).map((u) => <Badge key={u}>{u}</Badge>) : <Badge>Brasil</Badge>}
                  {p.filtros.fontes.includes("diario") && <Badge cor="violet">Diários</Badge>}
                </div>
              </div>
              <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                <BotaoLink href={`/perfis/${p.id}`} tamanho="sm" variante="secundario" icone={<FolderOpen className="size-3.5" />}>
                  Resultados
                </BotaoLink>
                <BotaoLink href={`/buscar?perfil=${p.id}`} tamanho="sm" variante="fantasma" icone={<Search className="size-3.5" />}>
                  Buscar ao vivo
                </BotaoLink>
              </div>
            </Cartao>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Novas oportunidades</h2>
            {totalNovas > 0 && <MarcarVistasLink />}
          </div>
          {novasUnicas.length === 0 ? (
            <Cartao>
              <Vazio
                icone={<Bell className="size-6" />}
                titulo="Nenhuma oportunidade nova no momento"
                descricao="Rode a verificação periodicamente (ou agende o script de monitoramento) para ser avisado do que surgir."
              />
            </Cartao>
          ) : (
            <div className="space-y-3">
              {novasUnicas.slice(0, 15).map((l) => (
                <div key={l.id}>
                  <p className="mb-1 text-[11px] font-medium text-slate-500">{nomePerfil.get(l.perfilId)}</p>
                  <LicitacaoCard l={l} termos={l.termosEncontrados ?? []} noCrm={crmIds.has(l.id)} analisada={analisadas.has(l.id)} />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <Cartao>
            <CartaoTitulo titulo="Prazos próximos" descricao="Licitações em andamento no CRM" icone={<CalendarClock className="size-4" />} acao={<BotaoLink href="/crm" tamanho="sm" variante="fantasma">Abrir CRM</BotaoLink>} />
            {proximos.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">Adicione licitações ao CRM para acompanhar os prazos aqui.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {proximos.map((c) => {
                  const etapa = ETAPAS_CRM.find((e) => e.id === c.etapa);
                  return (
                    <li key={c.licitacaoId}>
                      <Link href={`/licitacao/${encodeURIComponent(c.licitacaoId)}`} className="block px-5 py-3 hover:bg-slate-50">
                        <p className="line-clamp-2 text-[13px] text-slate-800">{c.licitacao?.objeto}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge cor={(etapa?.cor as CorBadge) ?? "slate"}>{etapa?.nome}</Badge>
                          <Prazo data={c.licitacao?.dataEncerramentoPropostas ?? null} compacto />
                          {c.licitacao?.valorEstimado ? <span className="text-xs text-slate-500">{brlCurto(c.licitacao.valorEstimado)}</span> : null}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>

          <Cartao className="p-5">
            <p className="text-sm font-semibold text-slate-900">Documentos da empresa</p>
            <p className="mt-1 text-xs text-slate-500">
              {docs.length} cadastrado(s){docsVencidos ? ` · ${docsVencidos} vencido(s)` : ""}. Eles são cruzados com as exigências dos editais na qualificação.
            </p>
            <BotaoLink href="/documentos" tamanho="sm" className="mt-3">
              Gerenciar documentos
            </BotaoLink>
          </Cartao>
        </aside>
      </div>
    </>
  );
}

function MarcarVistasLink() {
  return (
    <form action={marcarTodasVistas}>
      <button className="text-xs font-medium text-marca-600 hover:underline">Marcar todas como vistas</button>
    </form>
  );
}
