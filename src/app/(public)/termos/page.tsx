import Link from "next/link";
import { Contato, PaginaTexto } from "@/components/PaginaPublica";
import { LIMITE_ARQUIVOS_MB, LIMITE_DOCUMENTOS, LIMITE_IA_MENSAL, LIMITE_PERFIS_ATIVOS } from "@/lib/limites";

export const metadata = { title: "Termos de uso" };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="pt-4 text-base font-semibold text-slate-900">{children}</h2>;
const L = ({ children }: { children: React.ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;

export default function Termos() {
  return (
    <PaginaTexto titulo="Termos de uso" atualizado="14/12/2026">
      <p>
        Estes termos regem o uso do <strong>Radar de Licitações</strong>. Ao entrar com a sua conta, você concorda com eles e com a{" "}
        <Link href="/privacidade" className="text-marca-700 underline">
          Política de privacidade
        </Link>
        .
      </p>

      <H>1. O serviço</H>
      <p>
        O Radar é uma ferramenta de apoio para encontrar e acompanhar licitações públicas. Ele reúne informações de fontes públicas (PNCP, Diários Oficiais pelo Querido Diário,
        Compras.gov.br, BLL e BNC), gera análises com inteligência artificial e organiza o seu trabalho (perfis, documentos, CRM, cotação e proposta).
      </p>
      <p>
        <strong>As informações vêm de terceiros e podem estar incompletas, atrasadas ou erradas.</strong> O edital e as publicações oficiais sempre prevalecem. Confira prazos,
        exigências e valores no portal oficial antes de qualquer decisão.
      </p>

      <H>2. Conta</H>
      <p>
        O acesso é feito com uma conta Google. A conta é pessoal: não compartilhe o acesso. Você é responsável pelo que for feito com ela e pela veracidade dos dados cadastrados.
      </p>

      <H>3. Plano grátis e limites</H>
      <p>O uso é gratuito e mantido por anúncios. Para manter o serviço no ar para todos, o plano grátis tem limites:</p>
      <L>
        <li>{LIMITE_IA_MENSAL} usos de IA por mês (cada análise de edital ou qualificação com IA conta um uso). O contador zera no 1º dia de cada mês;</li>
        <li>até {LIMITE_PERFIS_ATIVOS} perfis de busca ativos ao mesmo tempo;</li>
        <li>
          até {LIMITE_DOCUMENTOS} documentos da empresa, somando até {LIMITE_ARQUIVOS_MB} MB em arquivos.
        </li>
      </L>
      <p>Os limites e os recursos gratuitos podem mudar, com aviso no site.</p>

      <H>4. Inteligência artificial</H>
      <p>
        As análises e qualificações feitas por IA podem conter erros e omissões. Elas não são parecer jurídico nem técnico. A decisão de participar, o preço e os documentos
        apresentados são de sua responsabilidade. Não envie arquivos que você não tenha o direito de compartilhar com o provedor de IA (veja a Política de privacidade).
      </p>

      <H>5. Uso permitido</H>
      <p>Você concorda em não:</p>
      <L>
        <li>usar robôs, scripts ou acesso automatizado ao site, nem tentar contornar os limites do plano;</li>
        <li>tentar acessar dados de outros usuários ou explorar falhas de segurança;</li>
        <li>enviar conteúdo ilegal, falso, que viole direitos de terceiros ou contenha vírus;</li>
        <li>revender o serviço ou usá-lo de forma que prejudique a sua disponibilidade para os demais.</li>
      </L>
      <p>Podemos suspender ou encerrar contas que violem estes termos.</p>

      <H>6. Seu conteúdo</H>
      <p>
        Os dados e arquivos que você cadastra continuam sendo seus. Você nos autoriza a guardá-los e processá-los somente para prestar o serviço, como descrito na Política de
        privacidade. Você pode apagá-los ou excluir a conta quando quiser.
      </p>

      <H>7. Publicidade</H>
      <p>
        O site exibe anúncios do Google AdSense em espaços que não atrapalham o uso. Não controlamos o conteúdo de cada anúncio e não nos responsabilizamos por produtos ou
        serviços anunciados por terceiros.
      </p>

      <H>8. Disponibilidade</H>
      <p>
        O serviço é oferecido “no estado em que se encontra”, sem garantia de funcionamento contínuo. As fontes públicas podem ficar fora do ar ou mudar sem aviso. Podemos
        alterar, suspender ou encerrar recursos a qualquer momento.
      </p>

      <H>9. Responsabilidade</H>
      <p>
        Na medida permitida pela lei, não respondemos por perdas decorrentes de informação incompleta ou atrasada das fontes, de erros da análise por IA, de prazos perdidos ou de
        decisões tomadas com base no serviço.
      </p>

      <H>10. Encerramento</H>
      <p>Você pode excluir a sua conta a qualquer momento em Empresa → Excluir minha conta. Os dados são apagados conforme a Política de privacidade.</p>

      <H>11. Lei aplicável e contato</H>
      <p>
        Estes termos seguem a legislação brasileira. Dúvidas e pedidos: <Contato />.
      </p>
    </PaginaTexto>
  );
}
