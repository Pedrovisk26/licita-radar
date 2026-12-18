import { PesquisaPrecos } from "@/components/PesquisaPrecos";
import { Cabecalho } from "@/components/ui";
import { getEmpresa } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pesquisa de preços" };

type Params = { q?: string; tipo?: string; codigo?: string; nivel?: string; nome?: string; uf?: string; termo?: string };

export default async function PrecosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const u = await exigirUsuario();
  const sp = await searchParams;
  const codigo = Number(sp.codigo);
  const tipo = sp.tipo === "M" || sp.tipo === "S" ? sp.tipo : undefined;
  return (
    <div>
      <Cabecalho
        titulo="Pesquisa de preços"
        descricao="Quanto o governo pagou por cada material ou serviço, com fornecedor, órgão e data. Fontes oficiais: Compras.gov.br (dados abertos) e as compras do BLL e da BNC publicadas no PNCP, com os lances de quem perdeu e as propostas desclassificadas e inabilitadas lidos das atas de sessão."
      />
      <PesquisaPrecos
        sincronizarUrl
        ufEmpresa={(await getEmpresa(u.id)).uf || null}
        podeIncluirUf={u.admin}
        inicial={{
          q: sp.q,
          tipo: tipo && codigo > 0 ? tipo : undefined,
          codigo: tipo && codigo > 0 ? codigo : undefined,
          nivel: sp.nivel === "item" ? "item" : sp.nivel === "pdm" ? "pdm" : undefined,
          nome: sp.nome,
          uf: sp.uf,
          termo: sp.termo,
        }}
      />
    </div>
  );
}
