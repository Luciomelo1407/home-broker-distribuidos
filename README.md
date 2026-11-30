# Simulador de Bolsa de Valores Multiplayer

Projeto de Sistemas Distribuídos — UFS. O Motor Rust é o escritor único das operações
financeiras; o Gateway NestJS expõe REST/WebSocket; o Home Broker Next.js é exportado
estaticamente e servido por Nginx. Postgres preserva o estado; Redis transporta comandos,
resultados, presença e revogação de sessões.

## Executar no Linux e acessar no iPad

Pré-requisitos: Docker com Compose v2 e Node.js 24.9 ou superior. Na raiz:

```bash
node scripts/iniciar-demo.mjs
```

O script cria `.env` se necessário, configura 16 agentes conservadores e 16 agressivos,
preserva as demais configurações e sobe o Compose. Aguarda até 120 segundos pela API e
pelo primeiro negócio nos oito ativos. Em caso de falha, informa quais ativos não negociaram.
Não apaga volumes. Em uma base já utilizada, mantenha as senhas existentes.

Abra `http://localhost:3000` no Linux ou `http://IP_DO_LINUX:3000` no Safari do iPad,
na mesma rede. Se `WEB_PORT` for diferente, use essa porta. O iPad funciona como cliente;
o Linux continua executando os serviços. A porta web precisa estar acessível na rede local.

O acesso da interface à API e ao WebSocket passa por `/api` no mesmo endereço.
Isso também funciona por NodePort/Ingress sem reconstruir a imagem com um IP específico.

Alternativa manual:

```bash
# Somente se ainda não houver .env:
cp -n .env.example .env
docker compose up -d --build
docker compose logs -f agents
```

O cadastro inclui acesso, perfil e confirmação do caráter simulado. Contas anteriores continuam
aceitas. Não há conta bancária, dinheiro real, CPF, integração Open Finance ou recuperação de
senha por e-mail. Preferências não alteram saldo ou permissões.

## Mercado e gráficos

São oito ativos: ABC3, ABEV3, DEF4, GHI3, ITUB4, PETR4, VALE3 e WEGE3.
Os cinco códigos novos remetem a empresas/setores conhecidos, mas todos os preços são simulados.
Há quatro agentes designados por ativo no perfil padrão: dois de cada estratégia. A designação
é estável pela ordem alfabética do catálogo, independente do movimento dos preços.

O gráfico mostra fechamento e volume dos negócios persistidos em 5 minutos, 30 minutos ou todo
o histórico. Recarrega a cada 2 segundos, sem requisições sobrepostas e sem inventar preços quando
não há negociações. O servidor agrupa em até 301 pontos e compartilha consultas concorrentes em
um cache de 1,5 segundo por ativo/período/réplica. Não é um feed de cotações da bolsa real.

Mercado, livro, gráfico e formulário compartilham a seleção de ativo. Uma ordem de resultado
incerto conserva sua intenção original até ser resolvida. O histórico tem filtros, páginas visuais
de 10 linhas e carregamento de lotes anteriores por cursores de ID.

## Atualização de uma base existente

O Motor aplica a nova migração `0005_catalogo_e_perfis.sql` antes de reconstruir o estado.
As migrações 0001 a 0004 foram preservadas. A migração acrescenta ativos, posições e uma tabela
de perfis com permissões próprias. Não redefine dinheiro, posições antigas ou ordens.

A dotação dos cinco ativos novos para usuários existentes é inferida do total conservado de ABC3
dividido pelo número de investidores. Por exemplo, uma base com dotação uniforme de 500 ações
recebe 500 de cada ativo novo, com preço médio inicial. Totais não divisíveis interrompem a
migração para revisão; não há arredondamento silencioso. A emissão nova aumenta o patrimônio
inicial em ações, sem gerar lucro não realizado. Bases com dotações históricas diferentes exigem
revisão dessa política antes de atualizar. Não troque `ACOES_INICIAIS` entre rodadas de teste.

O Redis do Compose passou a usar AOF e volume persistente. O primeiro uso desse volume não
importa o conteúdo de um Redis antigo sem persistência; faça a atualização com operações pausadas.
O Postgres continua sendo a fonte de recuperação das operações financeiras.

## Testes de carga e auditoria

Em ambiente de teste com a aplicação já pronta:

```bash
node load-tests/matriz.mjs
```

Executa 5, 20 e 50 investidores simulados, além dos NPCs, durante 60 segundos por cenário.
Cada investidor envia ordens, mantém WebSocket e consulta gráfico/carteira. Salva relatórios JSON,
CPU/memória por contêiner e auditoria de dinheiro, ações e reservas em `resultados/`.
O processo termina com erro quando os critérios falham. Os testes criam investidores e operações;
use uma base de teste separada da apresentação. Não apagam dados.

Opções e interpretação estão em [load-tests/README.md](load-tests/README.md).
A explicação técnica para a apresentação está em [docs/desempenho.md](docs/desempenho.md).
O registro do que foi validado está em [docs/fechamento-dev4.md](docs/fechamento-dev4.md).

## Verificações de desenvolvimento

Para editar/testar TypeScript, use pnpm 10, conforme `packageManager`:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm -r typecheck
pnpm lint
pnpm format:check
pnpm -r test
pnpm test:carga
pnpm --filter @bolsa/web build
pnpm --filter @bolsa/gateway build
```

O teste do medidor usa serviços controlados: verifica a medição e a detecção de erros,
não demonstra desempenho real. O CI também executa Rust e integração com serviços reais.

Para integração completa, Postgres/Redis/Motor precisam estar prontos:

```bash
pnpm --filter @bolsa/gateway test:e2e
```

O Motor exige Rust 1.94 ou superior fora do Docker. Não execute os testes de persistência Rust
com o Motor/agents atuando como escritores concorrentes na mesma base:

```bash
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test
# Em uma base de testes, com engine e agents parados:
TEST_DATABASE_URL=postgres://engine_app:engine_dev@localhost:5432/bolsa cargo test -p engine --test processor
```

No `next dev` sem Nginx, configure `NEXT_PUBLIC_GATEWAY_URL` com a URL direta do Gateway.
No build Docker, o padrão `/api` dispensa essa variável.

## Cluster e documentação

[k8s/README.md](k8s/README.md) descreve o cluster. As imagens precisam ser reconstruídas após
as alterações; o ConfigMap agora usa os mesmos 32 agentes do Compose. O Motor permanece com
uma réplica. Para testar balanceamento entre Gateways use NodePort/Ingress: um `port-forward`
para um Service termina em um único Pod e não comprova distribuição de carga.

- [Requisitos](docs/requirements.md)
- [Arquitetura](docs/system_design.md)
- [Divisão de responsabilidades](docs/plano-de-implementacao.md)
- [Falha e recuperação](docs/demo-falha.md)
- [Autenticação e cadastro](docs/autenticacao-e-cadastro.md)

Senhas são protegidas com Argon2id; a identidade vem do JWT, não de IDs fornecidos pelo cliente.
O Gateway não possui permissão de alterar dinheiro. As credenciais de `.env.example` são para
desenvolvimento. As decisões e limites de segurança estão documentados no guia de autenticação.
