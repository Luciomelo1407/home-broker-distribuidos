# Autenticação, sessão e cadastro

## Fluxo implementado

1. Acesso: usuário, senha nova com pelo menos 8 caracteres e confirmação local.
2. Perfil: nome de exibição, experiência e objetivo no simulador.
3. Revisão: confirmação explícita de que dinheiro/ativos/cotações são simulados.

A API continua aceitando o cadastro simples de clientes existentes, inclusive agentes de teste.
Quando há perfil, sua validação é estrita e o reconhecimento da simulação precisa ser `true`.
O aceite desse reconhecimento é registrado com o horário do servidor, na mesma transação da
criação da conta e das posições. Perfil inválido não cria conta parcial. Dados financeiros,
tipo de investidor e campos extras não são aceitos do cliente. O prefixo `agente-` é reservado.
O seed verifica que nomes já existentes de agentes têm o tipo e o perfil esperados.

A senha mínima do login permanece em 6 para contas anteriores. Novas contas exigem 8 a 100
caracteres, além do hash Argon2id e de um limite de tentativas. O formulário não altera a senha
nem oferece uma recuperação fictícia por e-mail. O perfil é descritivo, sem recomendação financeira.

## Sessões

REST usa `Authorization: Bearer`; o WebSocket recebe JWT na abertura. Algoritmo aceito: HS256.
A assinatura, validade e identidade inteira positiva são verificadas no servidor. Senhas inválidas
e usuários inexistentes recebem a mesma mensagem. O hash falso evita um caminho obviamente
mais curto para usuários que não existem.

`POST /auth/logout` revoga o token até sua expiração no Redis. A chave contém SHA-256 do token,
sem guardá-lo em texto. Todas as réplicas consultam a mesma revogação. O WebSocket confere a
sessão a cada ciclo de ping (5 segundos), inclusive expiração e revogação; sessões recusadas são
fechadas com 4401. O navegador também programa a saída pela expiração declarada no token;
a verificação da assinatura continua sendo responsabilidade do servidor.

Quando o Redis falha, uma sessão não é aceita silenciosamente. Se o logout não consegue ser
confirmado, a interface oferece tentar novamente ou limpar somente a sessão local, sem afirmar
que revogou o token no servidor. A persistência AOF do Redis reduz a perda de revogações em
reinícios, mas `appendfsync everysec` admite a perda do último segundo num crash abrupto.
Excluir o volume Redis também apaga revogações; JWTs ainda válidos poderiam ser reutilizados.
Essa solução é para o simulador, não uma garantia de segurança bancária.

O token fica no localStorage para restaurar sessão após F5 e sincronizar a saída entre abas.
Isso exige impedir XSS e não equivale a um desenho de produção com cookies HttpOnly, gestão
completa de dispositivos, MFA e recuperação verificada. O transporte deve usar HTTPS quando
houver exposição além da rede de demonstração. Não use credenciais de outros serviços.

## Proteção de tentativas e logs

Contadores Redis atômicos têm TTL de 60 segundos e funcionam entre réplicas:

- Login: 10 tentativas por par IP/usuário e 300 por IP no minuto.
- Cadastro: 120 tentativas por IP no minuto.
- Excesso: HTTP 429. Redis indisponível: HTTP 503.

O IP vem do socket; `X-Forwarded-For` não é confiado. Atrás de Nginx/Ingress vários clientes
podem compartilhar o mesmo limite global de origem. Não se trata de uma defesa contra um ataque
distribuído. A matriz padrão de 5/20/50 usuários cabe nesses limites; para cargas maiores, planeje
a preparação e o intervalo entre cadastros sem desligar a proteção.

O Gateway oculta senhas, Authorization e query `token`. O Nginx registra `$uri`, sem query string.
O Ingress deixa os logs de acesso desativados para não registrar o JWT do WebSocket; os logs
estruturados da API e as métricas continuam no Gateway. Relatórios de carga não incluem tokens
ou senhas dos investidores gerados.

## Relação com Open Finance

O cadastro inspira-se em uma jornada guiada de acesso, perfil e revisão. Não há conexão ou
importação bancária. Open Finance real envolve autorização para um propósito e prazo definidos,
autenticação e confirmação na instituição transmissora, compartilhamento entre instituições e
possibilidade de revogação. Criar um formulário com CPF não implementa esse processo.

Não se solicita CPF, conta bancária, renda ou senha de banco. A confirmação da simulação não é
apresentada como consentimento Open Finance. Uma futura integração precisaria ser um projeto
separado, com APIs e instituições participantes, escopos, credenciais, redirecionamentos e gestão
de consentimentos próprios.

Referência oficial: Banco Central, [FAQ Open Finance](https://www.bcb.gov.br/meubc/faqs/s/open-finance).
