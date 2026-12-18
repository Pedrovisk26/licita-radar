import Link from "next/link";
import { redirect } from "next/navigation";
import { BellRing, Building2, CircleAlert, FileSearch, Search, ShieldCheck, SquareKanban, Tags } from "lucide-react";
import { ScriptAnuncios } from "@/components/Anuncio";
import { BotaoGoogle, RodapePublico, TopoPublico } from "@/components/PaginaPublica";
import { LIMITE_DOCUMENTOS, LIMITE_IA_MENSAL, LIMITE_PERFIS_ATIVOS } from "@/lib/limites";
import { destinoSeguro, usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";
export const metadata = {
  title: { absolute: "Radar de Licitações — licitações de engenharia, análise de edital com IA e pesquisa de preços" },
  description:
    "Ferramenta gratuita para empresas de engenharia: busca de licitações no PNCP e nos Diários Oficiais, alertas por perfil, análise de edital com IA, qualificação, CRM e pesquisa de preços praticados.",
};

const RECURSOS = [
  {
    icone: Search,
    titulo: "Busca em fontes oficiais",
    texto:
      "Uma busca só no PNCP, que recebe as licitações de todos os portais (Compras.gov.br, BLL, BNC, Licitanet, Licitações-e…), e nos Diários Oficiais municipais pelo Querido Diário. Filtre por palavra-chave, estado, modalidade, valor e situação.",
  },
  {
    icone: BellRing,
    titulo: "Perfis que trabalham por você",
    texto:
      "Salve filtros como “Reformas no RJ” ou “CFTV e controle de acesso” e o sistema verifica as fontes sozinho, várias vezes ao dia. As oportunidades novas aparecem no seu painel.",
  },
  {
    icone: FileSearch,
    titulo: "Análise de edital com IA",
    texto:
      "Envie o edital, o termo de referência e a planilha. A IA resume o objeto, aponta a complexidade, as regras de julgamento, as especificações técnicas e monta o checklist de documentos de habilitação.",
  },
  {
    icone: ShieldCheck,
    titulo: "Qualificação da empresa",
    texto:
      "Cadastre certidões, atestados e registros uma vez. O sistema compara com as exigências de cada edital e avisa o que está vencido, o que falta e o que é só declaração.",
  },
  {
    icone: Tags,
    titulo: "Pesquisa de preços praticados",
    texto:
      "Preços homologados do Compras.gov.br e das sessões do BLL e da BNC, incluindo os lances dos participantes que não venceram, para formar preço com base no que o mercado realmente oferta.",
  },
  {
    icone: SquareKanban,
    titulo: "CRM e proposta",
    texto:
      "Acompanhe cada licitação do interesse à disputa num quadro, registre o histórico, faça a cotação e gere a proposta. Compartilhe uma página somente leitura com sócios e parceiros.",
  },
];

export default async function Inicio({ searchParams }: { searchParams: Promise<{ voltar?: string; erro_login?: string }> }) {
  const sp = await searchParams;
  const voltar = destinoSeguro(sp.voltar);
  if (await usuarioAtual()) redirect(voltar);
  const erroLogin = sp.erro_login?.slice(0, 300);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <ScriptAnuncios />
      <TopoPublico voltar={voltar} />

      <main className="flex-1">
        <section className="border-b border-slate-200 bg-gradient-to-b from-white to-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <p className="text-xs font-semibold tracking-wider text-marca-600 uppercase">Para empresas de engenharia</p>
            <h1 className="mt-3 max-w-3xl text-3xl leading-tight font-semibold text-slate-900 sm:text-4xl">
              Encontre, analise e dispute licitações de obras e serviços de engenharia num só lugar.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              Reformas, instalações elétricas e hidráulicas, CFTV, manutenção predial, projetos: o Radar busca nas fontes oficiais, avisa das oportunidades novas, lê o edital
              com IA e mostra quanto o mercado cobra. Grátis.
            </p>
            {erroLogin && (
              <div className="mt-6 flex max-w-xl items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <span>Não foi possível entrar: {erroLogin}</span>
              </div>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <BotaoGoogle voltar={voltar} grande />
              <p className="max-w-xs text-xs text-slate-500">
                Sem senha nova: entre com sua conta Google. Ao continuar, você concorda com os{" "}
                <Link href="/termos" className="underline">
                  Termos de uso
                </Link>{" "}
                e a{" "}
                <Link href="/privacidade" className="underline">
                  Política de privacidade
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-xl font-semibold text-slate-900">O que você encontra</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {RECURSOS.map(({ icone: Icone, titulo, texto }) => (
              <div key={titulo} className="rounded-xl border border-slate-200 bg-white p-5">
                <span className="inline-flex rounded-lg bg-marca-50 p-2 text-marca-700">
                  <Icone className="size-5" />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{titulo}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{texto}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Como funciona</h2>
              <ol className="mt-5 space-y-4">
                {[
                  ["Entre com o Google", "Sua conta é criada na hora. Os seus perfis, documentos, análises e CRM ficam só com você."],
                  ["Cadastre a empresa e os perfis", "Diga em que estado atua e o que faz. Há perfis prontos para os principais serviços de engenharia."],
                  ["Acompanhe pelo painel", "As oportunidades novas chegam sozinhas. Abra a licitação, analise o edital, confira a habilitação e leve para o CRM."],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-marca-600 text-xs font-semibold text-white">{i + 1}</span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t}</p>
                      <p className="text-sm text-slate-600">{d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <div className="flex items-center gap-2">
                <Building2 className="size-5 text-marca-600" />
                <h2 className="text-base font-semibold text-slate-900">Plano grátis</h2>
              </div>
              <p className="mt-2 text-sm text-slate-600">O Radar é gratuito e mantido por anúncios discretos, que não ficam no meio do seu trabalho.</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li>• Busca ilimitada no PNCP e nos Diários Oficiais</li>
                <li>• Até {LIMITE_PERFIS_ATIVOS} perfis de busca ativos, verificados automaticamente</li>
                <li>• {LIMITE_IA_MENSAL} usos de IA por mês (análise de edital ou qualificação com IA)</li>
                <li>• Até {LIMITE_DOCUMENTOS} documentos da empresa guardados</li>
                <li>• Pesquisa de preços, CRM, cotação e proposta sem limite</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-xl font-semibold text-slate-900">De onde vêm os dados</h2>
          <div className="mt-4 grid gap-6 text-sm leading-relaxed text-slate-600 md:grid-cols-2">
            <p>
              As licitações vêm do <strong>PNCP</strong> (Portal Nacional de Contratações Públicas), onde todos os órgãos publicam suas contratações desde a Lei 14.133/2021, e
              dos <strong>Diários Oficiais municipais</strong> reunidos pelo projeto Querido Diário, que alcança avisos de prefeituras que nem sempre chegam ao PNCP.
            </p>
            <p>
              Os preços vêm dos dados abertos do <strong>Compras.gov.br</strong> e das atas públicas das sessões do <strong>BLL</strong> e da <strong>BNC</strong>. Nessas atas
              aparecem também os lances de quem não venceu, o que mostra a faixa real de preços da disputa. Confira sempre o edital no portal oficial antes de participar.
            </p>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-4 rounded-xl border border-marca-200 bg-marca-50 p-6">
            <p className="flex-1 text-sm font-medium text-marca-900">Pronto para ver as licitações abertas da sua área?</p>
            <BotaoGoogle voltar={voltar} grande />
          </div>
        </section>
      </main>

      <RodapePublico />
    </div>
  );
}
