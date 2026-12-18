import { PerfisGestor } from "@/components/PerfisGestor";
import { Cabecalho } from "@/components/ui";
import { contagemPorPerfil, getEmpresa, listarPerfis } from "@/lib/repo";
import { LIMITE_PERFIS_ATIVOS } from "@/lib/limites";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Perfis de busca" };

export default async function PerfisPage() {
  const u = await exigirUsuario();
  return (
    <>
      <Cabecalho
        titulo="Perfis de busca"
        descricao="Filtros salvos que o sistema verifica para você. Cada perfil junta palavras-chave, estados, modalidades, faixa de valor e fontes."
      />
      <PerfisGestor perfis={await listarPerfis(u.id)} contagem={await contagemPorPerfil(u.id)} ufEmpresa={(await getEmpresa(u.id)).uf || null}
        limiteAtivos={u.admin ? null : LIMITE_PERFIS_ATIVOS}
      />
    </>
  );
}
