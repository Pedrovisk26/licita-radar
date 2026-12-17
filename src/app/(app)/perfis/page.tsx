import { PerfisGestor } from "@/components/PerfisGestor";
import { Cabecalho } from "@/components/ui";
import { contagemPorPerfil, listarPerfis } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Perfis de busca" };

export default async function PerfisPage() {
  return (
    <>
      <Cabecalho
        titulo="Perfis de busca"
        descricao="Filtros salvos que o sistema verifica para você. Cada perfil junta palavras-chave, estados, modalidades, faixa de valor e fontes."
      />
      <PerfisGestor perfis={await listarPerfis()} contagem={await contagemPorPerfil()} />
    </>
  );
}
