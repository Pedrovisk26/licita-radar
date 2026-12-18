import { DocumentosGestor } from "@/components/DocumentosGestor";
import { Cabecalho } from "@/components/ui";
import { listarDocumentos } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documentos da empresa" };

export default async function DocumentosPage() {
  const u = await exigirUsuario();
  return (
    <>
      <Cabecalho titulo="Documentos da empresa" descricao="Certidões, atestados e registros com validade — base da qualificação automática." />
      <DocumentosGestor documentosIniciais={await listarDocumentos(u.id)} />
    </>
  );
}
