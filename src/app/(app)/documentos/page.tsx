import { DocumentosGestor } from "@/components/DocumentosGestor";
import { Cabecalho } from "@/components/ui";
import { listarDocumentos } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documentos da empresa" };

export default async function DocumentosPage() {
  return (
    <>
      <Cabecalho titulo="Documentos da empresa" descricao="Certidões, atestados e registros com validade — base da qualificação automática." />
      <DocumentosGestor documentosIniciais={await listarDocumentos()} />
    </>
  );
}
