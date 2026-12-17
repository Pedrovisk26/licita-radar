import { BuscaCliente } from "@/components/BuscaCliente";
import { idsComAnalise, listarCrm, listarPerfis } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buscar licitações" };

export default async function BuscarPage({ searchParams }: { searchParams: Promise<{ perfil?: string; q?: string }> }) {
  const sp = await searchParams;
  return (
    <BuscaCliente
      perfis={await listarPerfis()}
      crmIds={(await listarCrm()).map((c) => c.licitacaoId)}
      analisadas={Array.from(await idsComAnalise())}
      perfilInicial={sp.perfil ? Number(sp.perfil) : null}
      termoInicial={sp.q ?? ""}
    />
  );
}
