import Link from "next/link";
import { Contato, PaginaTexto } from "@/components/PaginaPublica";

export const metadata = { title: "Política de privacidade" };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="pt-4 text-base font-semibold text-slate-900">{children}</h2>;
const L = ({ children }: { children: React.ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;

export default function Privacidade() {
  return (
    <PaginaTexto titulo="Política de privacidade" atualizado="14/12/2026">
      <p>
        Esta política explica quais dados pessoais o <strong>Radar de Licitações</strong> trata, para quê, com quem compartilha e como você exerce os seus direitos, nos termos
        da Lei Geral de Proteção de Dados (Lei 13.709/2018, LGPD). Ao criar uma conta você declara ter lido esta política.
      </p>

      <H>1. Quem é o responsável</H>
      <p>
        O controlador dos dados é o responsável pelo Radar de Licitações. Pedidos e dúvidas sobre dados pessoais podem ser enviados para <Contato />. Esse é o nosso canal de
        atendimento ao titular.
      </p>

      <H>2. Quais dados tratamos</H>
      <L>
        <li>
          <strong>Dados da conta Google</strong>: nome, e-mail, foto do perfil e o identificador da conta. Não recebemos nem guardamos a sua senha do Google.
        </li>
        <li>
          <strong>Dados que você cadastra</strong>: dados da empresa (razão social, CNPJ, endereço, responsáveis), perfis de busca, cartões e anotações do CRM, cotações e
          propostas, e os documentos da empresa que você enviar (certidões, atestados, registros).
        </li>
        <li>
          <strong>Arquivos enviados para análise</strong>: editais, termos de referência e planilhas que você envia ou escolhe no PNCP para a análise com IA, e o resultado da
          análise.
        </li>
        <li>
          <strong>Registros de uso</strong>: data do último acesso, data de cada uso da IA (para o limite mensal) e registros técnicos de acesso mantidos pelos provedores de
          hospedagem (como endereço IP e navegador), usados para segurança.
        </li>
      </L>
      <p>Não pedimos dados sensíveis. Evite enviar documentos com dados pessoais de terceiros além do necessário para a licitação.</p>

      <H>3. Para que usamos e com qual base legal</H>
      <L>
        <li>Criar e manter a sua conta e prestar o serviço que você pediu (buscas, alertas, análises, CRM): execução de contrato (art. 7º, V).</li>
        <li>Segurança, prevenção de fraude e abuso e controle dos limites do plano grátis: legítimo interesse (art. 7º, IX).</li>
        <li>Exibir anúncios que mantêm o serviço gratuito: legítimo interesse e, para anúncios personalizados, o seu consentimento, pedido na mensagem de cookies.</li>
        <li>Cumprir obrigações legais e atender a ordens de autoridades: art. 7º, II.</li>
      </L>

      <H>4. Com quem compartilhamos</H>
      <p>Não vendemos dados pessoais. Eles são tratados por fornecedores que operam o serviço em nosso nome:</p>
      <L>
        <li>
          <strong>Google</strong>: login (Google Identity) e, quando ativados, anúncios (Google AdSense).
        </li>
        <li>
          <strong>Provedor de inteligência artificial</strong> (Google Gemini ou Anthropic Claude): recebe os arquivos que você envia para análise e o perfil de atuação da
          empresa e, na qualificação com IA, a descrição dos seus documentos (categoria, nome, emissor e número), somente para gerar a resposta. Os arquivos dos documentos não
          são enviados.
        </li>
        <li>
          <strong>Supabase</strong>: banco de dados, com servidores em São Paulo.
        </li>
        <li>
          <strong>Vercel</strong>: hospedagem do site, com processamento em São Paulo.
        </li>
      </L>
      <p>
        Quando você cria um <strong>link de compartilhamento</strong> de uma licitação, quem tiver o link vê a licitação, a análise e o nome da sua empresa. Você pode revogar o
        link a qualquer momento. As consultas às fontes públicas (PNCP, Querido Diário, Compras.gov.br, BLL e BNC) não levam dados seus.
      </p>

      <H>5. Transferência internacional</H>
      <p>
        Alguns fornecedores (Google, Vercel, Anthropic) são empresas estrangeiras e podem tratar dados fora do Brasil. Nesses casos a transferência segue o art. 33 da LGPD, com as
        garantias contratuais oferecidas por esses fornecedores.
      </p>

      <H>6. Cookies</H>
      <L>
        <li>
          <code>radar_sessao</code>: mantém você conectado por até 30 dias. Essencial.
        </li>
        <li>
          <code>radar_oauth</code>: protege o login com Google contra fraude. Dura 10 minutos. Essencial.
        </li>
        <li>
          Cookies do Google AdSense, quando os anúncios estiverem ativos: medem e, com o seu consentimento, personalizam os anúncios. Veja{" "}
          <a href="https://policies.google.com/technologies/ads?hl=pt-BR" target="_blank" rel="noopener noreferrer" className="text-marca-700 underline">
            como o Google usa cookies em publicidade
          </a>{" "}
          e gerencie em{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="text-marca-700 underline">
            Configurações de anúncios
          </a>
          .
        </li>
      </L>

      <H>7. Por quanto tempo guardamos</H>
      <p>
        Os dados ficam guardados enquanto a sua conta existir. Ao excluir a conta (em <strong>Empresa → Excluir minha conta</strong>), apagamos na hora os seus dados, documentos,
        análises, perfis e o CRM. Cópias de segurança e registros técnicos dos fornecedores podem durar um período limitado antes de serem descartados. Podemos manter o que a lei
        obrigar.
      </p>

      <H>8. Seus direitos</H>
      <p>
        Você pode pedir confirmação do tratamento, acesso, correção, anonimização, portabilidade e eliminação dos dados, informações sobre compartilhamento e revogação do
        consentimento (art. 18 da LGPD). A maior parte você mesmo faz no site: editar a empresa, apagar documentos e perfis ou excluir a conta. Para o resto, escreva para{" "}
        <Contato />. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
      </p>

      <H>9. Segurança</H>
      <p>
        Usamos conexão criptografada (HTTPS), guardamos apenas o resumo criptográfico (hash) do token de sessão, separamos os dados de cada conta e limitamos o acesso ao banco.
        Nenhum sistema é totalmente imune a falhas. Em caso de incidente relevante, avisaremos os afetados e a ANPD, como manda a lei.
      </p>

      <H>10. Menores de idade</H>
      <p>O serviço é destinado a empresas e profissionais e não é dirigido a menores de 18 anos.</p>

      <H>11. Mudanças nesta política</H>
      <p>
        Podemos atualizar esta política. A data no topo mostra a versão em vigor. Mudanças relevantes serão avisadas no site. Veja também os{" "}
        <Link href="/termos" className="text-marca-700 underline">
          Termos de uso
        </Link>
        .
      </p>
    </PaginaTexto>
  );
}
