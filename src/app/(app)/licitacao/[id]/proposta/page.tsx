import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PropostaEditor } from "@/components/PropostaEditor";
import { Cabecalho } from "@/components/ui";
import { obterLicitacao } from "@/lib/licitacoes";
import { getEmpresa, listarCotacoes, ultimaAnalise } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cotação e proposta" };

export default async function PropostaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: bruto } = await params;
  const l = await obterLicitacao(decodeURIComponent(bruto));
  if (!l) notFound();
  const analise = await ultimaAnalise(l.id);

  return (
    <>
      <Link href={`/licitacao/${encodeURIComponent(l.id)}`} className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-3.5" /> Voltar à licitação
      </Link>
      <Cabecalho titulo="Cotação e proposta" descricao={<span className="line-clamp-2">{`${l.orgao} — ${l.objeto || l.titulo}`}</span>} />
      <PropostaEditor licitacao={l} empresa={await getEmpresa()} cotacoesIniciais={await listarCotacoes(l.id)} especificacoes={analise?.resultado.especificacoes_tecnicas ?? []} />
    </>
  );
}
