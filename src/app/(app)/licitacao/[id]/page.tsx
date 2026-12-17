import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CabecalhoLicitacao } from "@/components/CabecalhoLicitacao";
import { CrmControles } from "@/components/CrmControles";
import { PainelLicitacao } from "@/components/PainelLicitacao";
import { credencialConfigurada } from "@/lib/ai";
import { obterLicitacao } from "@/lib/licitacoes";
import { getCrm, listarCotacoes, listarDocumentos, listarEventos, marcarVistas, tokenDaLicitacao, ultimaAnalise, ultimaQualificacao } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = await obterLicitacao(decodeURIComponent(id));
  return { title: l ? (l.objeto || l.titulo).slice(0, 70) : "Licitação" };
}

export default async function LicitacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: bruto } = await params;
  const id = decodeURIComponent(bruto);
  const l = await obterLicitacao(id);
  if (!l) notFound();
  await marcarVistas(undefined, l.id);

  return (
    <>
      <Link href="/buscar" className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-3.5" /> Voltar
      </Link>
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <CabecalhoLicitacao l={l} />
          <PainelLicitacao
            licitacao={l}
            analiseInicial={await ultimaAnalise(l.id)}
            qualificacaoInicial={await ultimaQualificacao(l.id)}
            eventosIniciais={await listarEventos(l.id)}
            iaConfigurada={credencialConfigurada()}
            qtdDocumentos={(await listarDocumentos()).length}
          />
        </div>
        <aside>
          <div className="xl:sticky xl:top-6">
            <CrmControles licitacaoId={l.id} cardInicial={await getCrm(l.id)} tokenInicial={await tokenDaLicitacao(l.id)} qtdCotacoes={(await listarCotacoes(l.id)).length} />
          </div>
        </aside>
      </div>
    </>
  );
}
