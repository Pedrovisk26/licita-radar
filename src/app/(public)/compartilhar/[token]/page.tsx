import { notFound } from "next/navigation";
import { Radar } from "lucide-react";
import { AnaliseView } from "@/components/AnaliseView";
import { CabecalhoLicitacao } from "@/components/CabecalhoLicitacao";
import { Cartao } from "@/components/ui";
import { obterLicitacao } from "@/lib/licitacoes";
import { getCompartilhamento, getEmpresa, ultimaAnalise } from "@/lib/repo";

export const dynamic = "force-dynamic";

async function carregar(token: string) {
  const c = await getCompartilhamento(token);
  if (!c) return null;
  const l = await obterLicitacao(c.licitacaoId);
  return l ? { l, usuarioId: c.usuarioId } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const l = (await carregar((await params).token))?.l;
  return { title: l ? (l.objeto || l.titulo).slice(0, 70) : "Link indisponível", robots: { index: false, follow: false } };
}

/** Página pública (somente leitura) de uma licitação compartilhada com cliente ou parceiro. */
export default async function CompartilharPage({ params }: { params: Promise<{ token: string }> }) {
  const c = await carregar((await params).token);
  if (!c) notFound();
  const { l, usuarioId } = c;
  const [analise, empresa] = await Promise.all([ultimaAnalise(usuarioId, l.id), getEmpresa(usuarioId)]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-2.5 px-4 py-3 sm:px-6">
          <Radar className="size-5 text-marca-600" />
          <p className="text-sm font-semibold text-slate-900">{empresa.nomeFantasia || empresa.razaoSocial || "Radar de Licitações"}</p>
          <span className="ml-auto text-xs text-slate-400">Oportunidade compartilhada</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <CabecalhoLicitacao l={l} />
        {analise ? (
          <AnaliseView analise={analise} compacto />
        ) : (
          <Cartao className="px-5 py-4 text-sm text-slate-500">A análise do edital ainda não foi feita para esta licitação.</Cartao>
        )}
        <p className="pb-6 text-center text-[11px] text-slate-400">
          Informações obtidas de fontes oficiais (PNCP / diários oficiais). Confira sempre o edital no portal do órgão antes de tomar decisões.
        </p>
      </main>
    </div>
  );
}
