# Radar de Licitações

Sistema para encontrar licitações públicas e transformá-las em clientes: busca em fontes oficiais, perfis de monitoramento, pesquisa de preços praticados, análise de edital com IA, qualificação da empresa, CRM, links compartilháveis e propostas/cotações em PDF.

Next.js publicado na **Vercel**, com o banco **Postgres no Supabase** (projeto “Radar de Licitações”, região São Paulo). O mesmo código roda no seu computador (`npm run dev`) gravando no mesmo banco; basta o `DATABASE_URL` no `.env.local` (veja `.env.example`).

## Instalação

Requisitos: Node.js 22.13 ou mais novo.

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

Para usar no dia a dia (mais rápido que o modo de desenvolvimento):

```bash
npm run build
npm start
```

## Ativar a IA (análise de editais e qualificação)

O sistema funciona com duas IAs: **Gemini** (Google) e **Claude** (Anthropic). A escolha fica no arquivo `.env.local`, na linha `IA_PROVEDOR=gemini` ou `IA_PROVEDOR=claude`. Depois de mudar, reinicie o servidor.

**Gemini** (modelo padrão `gemini-4-hydrogen`):

1. Crie uma chave no [Google AI Studio](https://aistudio.google.com/apikey).
2. Em `.env.local`, preencha `GEMINI_API_KEY=`.
3. Quando o modelo principal está sobrecarregado ou sem cota, o sistema usa sozinho o modelo reserva `gemini-3.8-flash` e avisa na análise.
4. No plano gratuito do Gemini não há cobrança, mas o Google pode usar o conteúdo enviado para melhorar os produtos dele. No plano pago, não.

**Claude** (modelo padrão `claude-opus-5-5`):

1. **Login pelo navegador (recomendado):** no terminal, rode `ant auth login` e entre com uma conta do Claude Console. Não precisa criar chave.
2. **Chave de API:** em `.env.local`, preencha `ANTHROPIC_API_KEY=`.

A tela **Empresa** mostra qual IA e qual modelo estão ativos e se a credencial foi encontrada. Sem credencial, todo o resto funciona. Só a análise por IA fica desligada, e a qualificação continua possível “por categoria”.

Fora do plano gratuito, cada análise consome tokens da sua conta. Editais grandes, com centenas de páginas, custam mais. Escolha os arquivos principais: edital e termo de referência.

## Telas

| Tela | O que faz |
|---|---|
| **Painel** | Novas oportunidades dos perfis, prazos próximos do CRM e situação dos documentos. |
| **Buscar** | Busca nas fontes oficiais com filtros: palavras-chave e exclusões, número/controle PNCP, estado e município, modalidade, situação (abertas, futuras, encerradas), portal de disputa, faixa de valor e ocultar registro de preços. Qualquer busca pode ser salva como perfil. |
| **Perfis** | Buscas salvas e monitoradas. Já vêm 5 perfis prontos: Obras de reforma (RJ), CFTV e monitoramento (RJ), Instalações elétricas e hidráulicas (RJ), Manutenção predial (RJ) e Projetos (Brasil, todas as disciplinas). “Atualizar agora” roda todos e marca o que é novo. |
| **Pesquisa de preços** | Quanto o governo pagou por cada material ou serviço, no Compras.gov.br e nas plataformas **BLL** e **BNC**: mediana, média, menor e maior preço, com fornecedor, órgão, cidade e data de cada compra (e a marca, no Compras.gov.br). No BLL e na BNC traz também **quem perdeu**: o último lance de cada participante (2º, 3º lugar…) e as propostas **desclassificadas** e **inabilitadas**, lidos das atas de sessão; o filtro “Quem ofertou” escolhe o que entra no cálculo (eliminados ficam fora por padrão). Liga/desliga cada fonte, filtra por UF, período e texto, refina por item do catálogo, tira os preços fora da curva do cálculo e exporta CSV. Cada preço abre a compra no PNCP, e os de participantes abrem também a ata (PDF). |
| **Licitação** | Dados completos, itens e arquivos do PNCP (cada item tem o link “preços praticados”), **análise do edital com IA** (até 3 arquivos: resumo executivo, complexidade, recomendação, especificações técnicas, regras de julgamento, checklist de documentos, prazos e riscos), **qualificação** (documentos exigidos × documentos da empresa: ok, vencido, pendente), histórico e comentários. |
| **CRM** | Quadro (kanban) por etapa: triagem, análise, cotação, proposta, ganha, perdida, descartada. Arraste os cartões. |
| **Cotação e proposta** | Monte os itens (importe do PNCP ou da análise), busque o **preço de referência** de cada item (abre a pesquisa de preços e preenche o custo com o valor escolhido), gere o PDF de **solicitação de cotação** para fornecedores ou a **proposta de preços** para o órgão, com BDI, valor por extenso e assinatura. |
| **Documentos** | Certidões, atestados e registros com validade; alerta de vencimento e checklist de habilitação. |
| **Empresa** | Dados que vão nos PDFs e no perfil usado pela IA. |

## Fontes oficiais consultadas

- **PNCP — Portal Nacional de Contratações Públicas** (`pncp.gov.br`): fonte principal. Pela Lei 14.133/2021, toda licitação de União, estados e municípios tem de ser publicada no PNCP, inclusive as disputadas no Compras.gov.br, BLL, BNC, Licitanet, Portal de Compras Públicas, Licitações-e e outros. O filtro “Portais” usa essa informação. Também vêm do PNCP os itens, os arquivos do edital e os detalhes.
- **Diários oficiais municipais** via **Querido Diário** (Open Knowledge Brasil): avisos de licitação publicados nos diários das prefeituras cobertas. Pega o que às vezes não chega ao PNCP ou chega depois. Os resultados aparecem na aba “Diários” da busca.
- **Compras.gov.br (antigo Comprasnet) — API de Dados Abertos** (`dadosabertos.compras.gov.br`): preços homologados nas compras feitas pelo Compras.gov.br (governo federal e os estados e municípios que usam o sistema), usados na **Pesquisa de preços**. São os mesmos dados do Painel de Preços do governo e a base pública de ferramentas pagas como Banco de Preços e Fonte de Preços. As licitações do Compras.gov.br em si já chegam pelo PNCP (portal “Compras.gov.br” no filtro de portais). O catálogo de materiais e serviços (CATMAT/CATSER) é copiado para o banco local na primeira pesquisa e atualizado a cada 30 dias, porque a API não busca por trecho do nome.
- **BLL Compras e BNC (Bolsa Nacional de Compras) — via PNCP**: as duas plataformas, muito usadas por prefeituras, não têm API pública; o que elas publicam no PNCP é a fonte oficial. A API de consulta do PNCP filtra por plataforma, mas não busca por texto e aceita só ~15 pedidos por minuto, então o sistema mantém um **índice local** das compras dos últimos 12 meses (pregão, dispensa e concorrência) e dos seus itens, por UF. O índice começa pela UF da empresa; outras UFs são incluídas pela própria tela de preços. A primeira montagem leva alguns minutos e depois é atualizada sozinha (pelo agendador na nuvem e ao abrir a pesquisa). Na pesquisa, o termo é procurado na descrição dos itens, e o preço homologado de cada item é lido do PNCP e guardado.
- **Atas de sessão do BLL e da BNC — participantes não vencedores**: o PNCP só recebe o vencedor. Os demais lances ficam na ata de sessão que a própria plataforma publica, em PDF, na aba “Relatórios” do processo (página pública, sem login nem captcha; o link vem do PNCP). É o mesmo caminho das ferramentas pagas: o Banco de Preços diz que capta “todos os preços ofertados e aceitos em licitações”, não só o vencedor, lendo as atas e propostas dos portais. O sistema baixa a **ata de sessão** (classificação com o lance inicial e o último lance de cada empresa, desclassificados e inabilitados com o motivo) e, quando o lote tem vários itens, o **relatório de propostas** (valor de cada item na proposta inicial). A leitura roda em segundo plano, devagar (1 pedido por segundo em cada plataforma, cerca de 2 s por compra): começa sozinha depois de montar o índice, dá prioridade às compras do termo pesquisado e continua pelo agendador na nuvem, a cada 10 minutos. Compras com menos de 7 dias esperam a sessão terminar; as que ainda estavam em disputa são lidas de novo depois.

Limitações:
- O PNCP às vezes fica lento ou derruba conexões. O sistema tenta de novo sozinho, e o que falhar aparece como aviso na busca.
- Nem todo município está no Querido Diário.
- O Diário Oficial da União e o TCE-RJ não oferecem API pública utilizável e não foram integrados. As licitações federais já chegam pelo PNCP.
- Banco de Preços (Negócios Públicos) e Fonte de Preços são serviços pagos, sem API pública, e não foram integrados. Os preços que eles reúnem vêm das compras públicas (atas e propostas dos portais); a Pesquisa de preços cobre o que é público e sem captcha: os vencedores do Compras.gov.br e, no BLL e na BNC, também os demais participantes.
- Participantes não vencedores só existem para BLL e BNC. No Compras.gov.br eles ficam atrás de um captcha (hCaptcha) na consulta pública de cada compra, e as APIs abertas (Dados Abertos, OCDS) só trazem o vencedor; o sistema não tenta burlar captcha.
- Quando o lote tem vários itens, a ata só mostra o total do lote de cada participante; o preço por item vem da proposta inicial. Propostas que só repetem o valor estimado pelo órgão (sem lance) são descartadas, porque não são preço de mercado.
- A pesquisa de preços cobre o Compras.gov.br, o BLL e a BNC. Compras de outras plataformas (Licitanet, Portal de Compras Públicas, sistemas próprios) não aparecem nela.
- BLL e BNC não usam o código do catálogo (CATMAT/CATSER): o termo é procurado na descrição dos itens, então confira se cada linha é o mesmo item (e a mesma unidade) antes de usar o valor. Elas não informam a marca, e a pesquisa vai até 12 meses e só nas UFs do índice.
- Em serviços (reforma, manutenção, instalação), o preço costuma ser o valor do contrato inteiro, então compare o objeto de cada compra antes de usar como referência.

## Monitoramento automático (na nuvem)

Na Vercel cada chamada do site dura no máximo 5 minutos, então o trabalho de fundo é feito “em vezes”, pela rota `/api/tarefas` (protegida por `CRON_SECRET`):

- o **Supabase** (pg_cron + pg_net) chama a rota **a cada 10 minutos**; a **Vercel** chama uma vez por dia (06h de Brasília), como reserva;
- cada chamada trabalha até ~4,5 min no que estiver pendente e grava o progresso no banco (tabela `tarefas`); a próxima continua de onde parou;
- os **perfis** rodam uma vez por dia (a partir das 6h, os que estão há mais de 20 h sem rodar); o **índice do BLL/BNC** e as **atas de sessão** andam a cada chamada até ficarem em dia.

Os botões “Atualizar agora” (perfis) e as pesquisas de preço começam o trabalho na hora, do mesmo jeito.

`npm run monitor` faz tudo de uma vez pelo seu computador, sem o limite de 5 min (útil se a nuvem ficar para trás). Ele grava no mesmo banco do site.

As novidades aparecem no Painel e nos Perfis com o selo “Nova”.

## Links compartilháveis

Na página da licitação, “Gerar link compartilhável” cria uma página somente leitura (dados + análise) para enviar a um cliente ou parceiro. Na Vercel o sistema já está na internet:

- `PUBLIC_BASE_URL` (variável da Vercel) é o endereço usado nos links;
- os links compartilhados abrem sem login e mostram o nome da empresa de quem compartilhou; o resto do site exige login com Google.

Um link pode ser desativado a qualquer momento na mesma página.

## Publicação (Vercel + Supabase)

- **Endereço**: https://radar-licitacoes-steel-ten.vercel.app (projeto `radar-licitacoes` na Vercel, região São Paulo/gru1).
- **Banco**: `supabase/schema.sql` cria tudo no esquema `radar` (fora da API REST do Supabase). O site entra com o usuário `radar_app` pelo pooler em modo transação (porta 6543). Os arquivos dos documentos da empresa ficam no próprio banco (tabela `documento_arquivos`), até 4 MB cada.
- **Agendador**: tarefa `radar-tarefas` no pg_cron do Supabase (a cada 10 min), com o segredo no Vault (`radar_cron_secret`, igual ao `CRON_SECRET`). Para trocar o endereço do site: `select cron.alter_job(...)` ou recrie a tarefa no SQL Editor do Supabase.
- **Variáveis na Vercel**: `DATABASE_URL`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_BASE_URL`, `IA_PROVEDOR` e a chave da IA (`GEMINI_API_KEY`). Opcionais: limites (`IA_LIMITE_MENSAL`…), anúncios (`NEXT_PUBLIC_ADSENSE_*`) e `NEXT_PUBLIC_CONTATO_EMAIL`. As `NEXT_PUBLIC_*` entram no código na hora do build: depois de mudar, publique de novo.
- **Publicar de novo** depois de mudar o código: `npx vercel deploy --prod` nesta pasta (o `.vercelignore` impede o envio de `data/` e do `.env.local`).
- **Limites do plano grátis**: a Vercel Hobby é para uso não comercial; o envio de arquivos pelo navegador vai até 4,5 MB por vez (os editais baixados do PNCP não têm esse limite); o Supabase grátis pausa projetos parados por 7 dias (o site acessa o banco a cada 10 min pelo agendador, o que deve mantê-lo ativo; se pausar, é só reativar no painel).
- **Migração do banco antigo**: `node scripts/migrar-sqlite.mjs` copia `data/licitacoes.db` (SQLite) para o Supabase. Já foi feita; o arquivo local ficou como cópia.

## Contas, limites e anúncios

- **Login com Google** (OpenID Connect com PKCE, feito no próprio site, sem biblioteca). Só a página inicial, `/privacidade`, `/termos` e os links `/compartilhar/…` são abertos; o resto exige login. O cookie `radar_sessao` guarda um token aleatório; o banco guarda só o hash (tabela `sessoes`, 30 dias).
- **Configurar o Google**: Google Cloud → *Google Auth Platform* → *Clientes* → *Aplicativo da Web*. Em “URIs de redirecionamento autorizados” coloque `<endereço>/api/auth/google/callback` para cada endereço usado (localhost:3000, o `.vercel.app` e o domínio próprio). Copie o ID e a chave secreta para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Para o público em geral, o app precisa estar “Em produção” (*Público-alvo* → *Publicar app*); com os escopos `openid email profile` não há verificação do Google.
- **Dados por usuário**: perfis, CRM, análises, qualificações, documentos, cotações, links, empresa e resultados do monitor (coluna `usuario_id`). Licitações, catálogo, índice de preços e cache são compartilhados. Excluir a conta (tela Empresa) apaga tudo em cascata.
- **Administrador**: `usuarios.admin = true` (marcado direto no banco). Não tem limites, vê o provedor de IA na tela Empresa e é o único que inclui UFs no índice do BLL/BNC (cada UF ocupa ~100 MB do banco).
- **Plano grátis**: 5 usos de IA por mês (análise de edital + qualificação com IA; o mês segue o horário de Brasília), 5 perfis ativos, 40 documentos / 25 MB. Mude com `IA_LIMITE_MENSAL`, `PERFIS_LIMITE_ATIVOS`, `DOCUMENTOS_LIMITE` e `DOCUMENTOS_LIMITE_MB`.
- **Anúncios (Google AdSense)**: desligados enquanto `NEXT_PUBLIC_ADSENSE_CLIENT` estiver vazio. Com ele, o site carrega o script do AdSense, publica o `/ads.txt` e a meta tag de verificação. Há um bloco fixo de 200×200 no espaço vazio do menu lateral (`NEXT_PUBLIC_ADSENSE_SLOT_MENU`; só aparece em telas com 780 px de altura ou mais). Os anúncios “de canto” e “pop-up rápido” são os **anúncios automáticos** do AdSense: ligue só os formatos de sobreposição (barras laterais, âncora e vinheta) e desligue os anúncios no meio da página. O AdSense exige domínio próprio, aprovação do site e, para o Brasil e a Europa, uma mensagem de consentimento (AdSense → *Privacidade e mensagens*). `NEXT_PUBLIC_ANUNCIOS_DEMO=1` mostra molduras no lugar, para ver o layout.
- **Uso comercial**: com anúncios o site passa a ser comercial; a Vercel Hobby não permite, é preciso o plano Pro.

## Backup

O Supabase guarda cópias diárias do banco (plano grátis: últimos 7 dias, restauradas pelo suporte). Para ter a sua: no painel do Supabase, *Database → Backups*, ou `pg_dump` com a `DATABASE_URL`.
