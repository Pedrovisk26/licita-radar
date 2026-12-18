import { SquareKanban } from "lucide-react";
import { CrmBoard } from "@/components/CrmBoard";
import { BotaoLink, Cabecalho, Cartao, Vazio } from "@/components/ui";
import { listarCrm } from "@/lib/repo";
import { exigirUsuario } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = { title: "CRM" };

export default async function CrmPage() {
  const u = await exigirUsuario();
  const cards = await listarCrm(u.id);
  return (
    <>
      <Cabecalho titulo="CRM de oportunidades" descricao="Acompanhe cada licitação da triagem até o resultado. O valor da coluna soma sua proposta (ou o estimado)." />
      {cards.length === 0 ? (
        <Cartao>
          <Vazio
            icone={<SquareKanban className="size-6" />}
            titulo="Nenhuma licitação no CRM ainda"
            descricao="Na busca ou nos perfis, clique em “Adicionar ao CRM” nas oportunidades que interessam."
            acao={<BotaoLink href="/buscar" variante="primario">Buscar licitações</BotaoLink>}
          />
        </Cartao>
      ) : (
        <CrmBoard cardsIniciais={cards} />
      )}
    </>
  );
}
