import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CabecalhoLicitacao } from "@/components/CabecalhoLicitacao";
import { CrmControles } from "@/components/CrmControles";
import { PainelLicitacao } from "@/components/PainelLicitacao";
import { credencialConfigurada } from "@/lib/ai";
import { obterLicitacao } from "@/lib/licitacoes";
import { usoIa } from "@/lib/limites";
import { getCrm, listarCotacoes, listarDocumentos, listarEventos, marcarVistas, tokenDaLicitacao, ultimaAnalise, ultimaQualificacao } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = await obterLicitacao(decodeURIComponent(id));
  return { title: l ? (l.objeto || l.titulo).slice(0, 70) : "Licitação" };
}

export default async function LicitacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await exigirUsuario();
  const { id: bruto } = await params;
  const id = decodeURIComponent(bruto);
  const l = await obterLicitacao(id);
  if (!l) notFound();
  await marcarVistas(u.id, undefined, l.id);
  const [analise, qualificacao, eventos, documentos, card, token, cotacoes, uso] = await Promise.all([
    ultimaAnalise(u.id, l.id),
    ultimaQualificacao(u.id, l.id),
    listarEventos(u.id, l.id),
    listarDocumentos(u.id),
    getCrm(u.id, l.id),
    tokenDaLicitacao(u.id, l.id),
    listarCotacoes(u.id, l.id),
    usoIa(u),
  ]);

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
            analiseInicial={analise}
            qualificacaoInicial={qualificacao}
            eventosIniciais={eventos}
            usoIaInicial={uso}
            iaConfigurada={credencialConfigurada()}
            qtdDocumentos={documentos.length}
          />
        </div>
        <aside>
          <div className="xl:sticky xl:top-6">
            <CrmControles licitacaoId={l.id} cardInicial={card} tokenInicial={token} qtdCotacoes={cotacoes.length} />
          </div>
        </aside>
      </div>
    </>
  );
}
