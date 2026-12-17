import { EmpresaForm } from "@/components/EmpresaForm";
import { Cabecalho } from "@/components/ui";
import { statusIA } from "@/lib/ai";
import { getEmpresa } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Empresa" };

export default async function EmpresaPage() {
  return (
    <>
      <Cabecalho titulo="Dados da empresa" descricao="Usados nas propostas em PDF, nas cotações e na análise de editais pela IA." />
      <EmpresaForm inicial={await getEmpresa()} ia={statusIA()} />
    </>
  );
}
