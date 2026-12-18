import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Inbox } from "lucide-react";
import { marcarPerfilVisto } from "@/app/actions";
import { LicitacaoCard } from "@/components/LicitacaoCard";
import { MonitorBotao } from "@/components/MonitorBotao";
import { Botao, BotaoLink, Cabecalho, Cartao, cx, Vazio } from "@/components/ui";
import { statusMonitor } from "@/lib/monitor";
import { getPerfil, idsComAnalise, listarCrm, listarMatches } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export default async function PerfilResultadosPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ver?: string; fonte?: string }>;
}) {
  const u = await exigirUsuario();
  const { id } = await params;
  const sp = await searchParams;
  const perfil = await getPerfil(u.id, Number(id));
  if (!perfil) notFound();
  const ver = sp.ver === "todas" ? "todas" : sp.ver === "novas" ? "novas" : "abertas";
  const fonte = sp.fonte === "diario" ? "diario" : "pncp";
  const lista = await listarMatches(u.id, { perfilId: perfil.id, somenteAbertas: ver === "abertas", somenteNovas: ver === "novas", fonte, limite: 1000 });
  const crmIds = new Set((await listarCrm(u.id)).map((c) => c.licitacaoId));
  const analisadas = await idsComAnalise(u.id);
  const novas = lista.filter((l) => !l.vista).length;
  const marcar = marcarPerfilVisto.bind(null, perfil.id);

  const aba = (v: string, f: string, nome: string) => (
    <Link
      href={`/perfis/${perfil.id}?ver=${v}&fonte=${f}`}
      className={cx("rounded-md px-3 py-1.5 text-xs font-medium", ver === v && fonte === f ? "bg-marca-600 text-white" : "text-slate-600 hover:bg-slate-50")}
    >
      {nome}
    </Link>
  );

  return (
    <>
      <Link href="/perfis" className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-3.5" /> Perfis
      </Link>
      <Cabecalho
        titulo={perfil.nome}
        descricao={`${perfil.descricao} — resultados registrados nas verificações. Para consultar ao vivo, use “Buscar ao vivo”.`}
        acoes={
          <>
            <BotaoLink href={`/buscar?perfil=${perfil.id}`}>Buscar ao vivo</BotaoLink>
            <MonitorBotao inicial={await statusMonitor(u.id)} perfilIds={[perfil.id]} rotulo="Verificar este perfil" />
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {aba("abertas", "pncp", "Abertas")}
          {aba("novas", "pncp", "Novas")}
          {aba("todas", "pncp", "Todas")}
          {perfil.filtros.fontes.includes("diario") && aba("todas", "diario", "Diários Oficiais")}
        </div>
        <span className="text-xs text-slate-500">{lista.length} resultado(s)</span>
        {novas > 0 && (
          <form action={marcar} className="ml-auto">
            <Botao tamanho="sm" variante="fantasma">
              Marcar {novas} como vistas
            </Botao>
          </form>
        )}
      </div>

      {lista.length === 0 ? (
        <Cartao>
          <Vazio
            icone={<Inbox className="size-6" />}
            titulo="Nada registrado nesta visão"
            descricao={perfil.ultimaExecucao ? "Troque a aba acima ou verifique o perfil novamente." : "Este perfil ainda não foi verificado. Clique em “Verificar este perfil”."}
          />
        </Cartao>
      ) : (
        <div className="space-y-3">
          {lista.map((l) => (
            <LicitacaoCard key={l.id} l={l} termos={perfil.filtros.termos} noCrm={crmIds.has(l.id)} analisada={analisadas.has(l.id)} />
          ))}
        </div>
      )}
    </>
  );
}
