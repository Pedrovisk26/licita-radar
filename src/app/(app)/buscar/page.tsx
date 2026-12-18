import { BuscaCliente } from "@/components/BuscaCliente";
import { idsComAnalise, listarCrm, listarPerfis } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buscar licitações" };

export default async function BuscarPage({ searchParams }: { searchParams: Promise<{ perfil?: string; q?: string }> }) {
  const u = await exigirUsuario();
  const sp = await searchParams;
  const [perfis, crm, analisadas] = await Promise.all([listarPerfis(u.id), listarCrm(u.id), idsComAnalise(u.id)]);
  return (
    <BuscaCliente
      perfis={perfis}
      crmIds={crm.map((c) => c.licitacaoId)}
      analisadas={Array.from(analisadas)}
      perfilInicial={sp.perfil ? Number(sp.perfil) : null}
      termoInicial={sp.q ?? ""}
    />
  );
}
