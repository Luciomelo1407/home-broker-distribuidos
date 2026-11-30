# Desempenho e explicação para a apresentação

O projeto adota mecanismos que reduzem trabalho repetido e preservam consistência. Isso é uma
justificativa técnica de implementação; a aprovação de desempenho depende dos relatórios da
máquina utilizada. As medições de outubro documentadas anteriormente não certificam esta versão.

## Mecanismos e seus limites

| Mecanismo | Trabalho evitado | Limite/trade-off |
|---|---|---|
| Web estática em Nginx | Não executa renderização React/Next no servidor a cada visita | O navegador ainda processa eventos e desenha o gráfico |
| Snapshot de mercado em memória no Gateway | `GET /mercado` não consulta o banco a cada cliente | Projeções precisam ser recuperadas após falhas |
| Atualizações WebSocket | Clientes não fazem polling constante de cotação/livro | Cada negociação é difundida; custo cresce com clientes × eventos |
| Recarga de carteira/histórico em janelas de 500 ms | Uma rajada vira no máximo duas recargas por segundo de cada recurso por cliente | Introduz atraso e ainda pode gerar 100 consultas/s de carteira com 50 clientes |
| Livro agregado em janela de 50 ms | Agrupa releituras causadas por várias ordens do mesmo ativo | A vista do livro é eventual |
| Cache de gráfico por ativo/período com promessa compartilhada | Clientes simultâneos reutilizam a mesma consulta em cada réplica | Validade de 1,5 s; caches não são compartilhados entre réplicas |
| Gráfico agrupado em até 301 intervalos | Evita enviar/desenhar todos os negócios brutos no navegador | A linha representa fechamentos dos intervalos, não cada negócio |
| Polling do gráfico a cada 2 s sem sobreposição | Limita consultas e não acumula requisições lentas | Não é atualização tick a tick |
| Histórico por cursores e tabela com 10 linhas | Não retorna/renderiza todo o histórico de uma vez | Busca anterior é explícita; páginas permanecem na sessão até sair |
| Valores financeiros em NUMERIC/centavos inteiros | Evita erros de arredondamento binário no saldo e na estimativa | Conversão para número no gráfico é apenas apresentação |
| Índice `negocios(ativo_id, executado_em)` | Permite localizar os negócios de um ativo/período | “Todo o histórico” ainda agrega o histórico completo desse ativo |
| Pool de conexões | Reutiliza conexões ao Postgres | Mais réplicas multiplicam pools e carga no banco |
| Motor único sequencial + transações | Evita corridas entre múltiplos escritores de saldo/livro | É um limite de throughput; não escalar Motor sem coordenação |
| Agentes designados por ativo | Evita concentrar toda a liquidez no ativo que mais se moveu | Mais NPCs também consomem API/banco; entram na carga total |

Um teste automatizado confirma que 50 chamadas simultâneas do mesmo gráfico disparam uma consulta
no Gateway e que o cache expira. Isso não implica 50× mais desempenho do sistema inteiro.

## Medir antes de concluir

A matriz padrão gera 5, 20 e 50 investidores, além dos 32 NPCs: 37, 52 e 82 identidades em operação.
O gerador não é um navegador: testa os fluxos HTTP/WebSocket e as consultas que a tela faz,
mas não mede FPS, renderização React ou desempenho do Safari. Registre também uma conferência
visual no Linux e no iPad.

O gerador faz uma ordem a cada aproximadamente 300 ms por usuário, consulta gráfico a cada
2 segundos e carteira a cada 500 ms. A resposta HTTP da ordem mede o caminho até aceite/rejeição,
não necessariamente até execução completa de uma ordem limitada que fica aberta no livro.
Negociações concluídas são observadas no WebSocket.

Critérios padrão: confirmação de ordem p95 ≤ 500 ms, gráfico p95 ≤ 500 ms (meta de experiência
adicionada nesta revisão), entrega de negócio p95 ≤ 1 s, menos de 1% de falhas HTTP, todos os
snapshots recebidos e nenhuma conexão fechada durante o cenário. Rejeições financeiras com
resposta válida são contadas separadamente. CPU e memória não têm um limite arbitrário de
aprovação: analise crescimento, saturação e estabilidade na máquina real.

Os relógios do Motor/banco e do gerador precisam estar sincronizados para interpretar a latência
WebSocket. Amostras com horário inválido/negativo são registradas e reprovam esse critério.
O “tempo real” medido não inclui o desenho do gráfico, que usa polling próprio.

A auditoria usa um snapshot repetível e exige: dinheiro total conservado, emissão de ações por
ativo compatível com a dotação, reservas de compra e venda iguais às ordens abertas e nenhum
saldo/estoque negativo. Falhas geram erro de processo, não apenas um `false` esquecido na tabela.

## Fala curta

“O servidor evita trabalho repetido: mantém o mercado em memória, publica mudanças pelo WebSocket
e agrupa recargas de carteira e livro. Para os gráficos, clientes simultâneos compartilham consultas
e recebem no máximo 301 pontos. As tabelas usam paginação. A consistência financeira fica no Motor
único e em transações no Postgres. Para verificar o resultado, rodamos 5, 20 e 50 clientes, além dos
agentes, medindo latência, erros, CPU e memória e conferindo a conservação do dinheiro e das ações.”

Só use “rodamos” após executar a matriz. Até lá, diga “preparamos os testes para verificar”.
Na apresentação, mostre o relatório real e explique eventuais limites em vez de afirmar apenas
que “está otimizado”.
