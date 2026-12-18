import { EmpresaForm } from "@/components/EmpresaForm";
import { Cabecalho } from "@/components/ui";
import { statusIA } from "@/lib/ai";
import { usoIa } from "@/lib/limites";
import { getEmpresa } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Empresa" };

export default async function EmpresaPage() {
  const u = await exigirUsuario();
  return (
    <>
      <Cabecalho titulo="Dados da empresa" descricao="Usados nas propostas em PDF, nas cotações e na análise de editais pela IA." />
      <EmpresaForm inicial={await getEmpresa(u.id)} ia={u.admin ? statusIA() : null} uso={await usoIa(u)} />
    </>
  );
}
