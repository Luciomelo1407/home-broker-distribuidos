# Fechamento da implementação do Dev 4 — 30/11/2026

Base: `main` em `fb187cb30871d93bec825898e4cea0623cd7ddba`. Alterações preparadas em
`feat/dev4-fechamento`. O Motor financeiro não foi reescrito.

## O que mudou

- Gráfico de fechamento/volume com histórico persistido, períodos e navegação por toque/teclado.
- Consulta SQL agregada e cache por ativo/período que compartilha requisições concorrentes.
- Oito ativos e 32 agentes, designados uniformemente por ativo em dois perfis.
- Migração nova que preserva posições anteriores e emite posições dos cinco ativos novos.
- Seleção integrada entre mercado, gráfico, livro e formulário; estimativa exata da ordem.
- Histórico por cursores, filtros e páginas de 10 linhas; P/L identificado como não realizado.
- API da interface no mesmo endereço via `/api`, incluindo WebSocket, Compose e Kubernetes.
- Cadastro em três etapas, perfil persistido e reconhecimento do caráter simulado.
- Limite de tentativas compartilhado, logout revogável e expiração/revogação em WebSocket aberto.
- Redação do JWT nos logs da API e do proxy; AOF/volume para o Redis no Compose.
- Matriz de carga com recursos, relatórios e auditoria financeira; teste do próprio medidor no CI.

As mudanças compartilhadas são contratos REST, migração, Compose/Kubernetes, agentes, documentação
e roteiros de carga. O contrato de comandos/resultados TS/Rust permaneceu igual. O grupo deve
revisar essas interfaces ao integrar a contribuição do Dev 4.

## Verificações desta revisão

| Verificação | Evidência |
|---|---|
| Testes TypeScript | 332 passaram: contratos 59, agentes 34, interface 106, Gateway 133 |
| Teste do medidor de carga | 2 cenários controlados passaram; aprovação/recusa detectadas corretamente |
| SQL dos gráficos | 4.000 negócios em PostgreSQL via PGlite; períodos 5m/30m/tudo, limite de pontos e volume total |
| Migração de base existente | Base com duas contas e dotação inicial de 500; novos ativos receberam 500 por conta, posições antigas preservadas |
| Histórico SQL | Lotes de 100 + 100 negócios, sem repetição |
| Permissões SQL | Inserção do perfil autorizada, alteração de saldo pelo Gateway recusada |
| Auditoria SQL | Base íntegra aprovada; perda proposital de dinheiro detectada e reprovada |
| Tipos, lint e formatação | Passaram |
| Builds web e Gateway | Passaram |
| Cache | Teste de 50 consultas simultâneas comprova uma consulta e expiração posterior |

PGlite executa PostgreSQL em WebAssembly. Essa verificação confere SQL e permissões, mas não
reproduz o Postgres 16 do Compose, concorrência entre processos ou o Motor Rust. Os dados dos
4.000 negócios são fixtures de teste e não foram adicionados ao produto.

## Validação necessária no ambiente de apresentação

Não houve Docker/Rust disponíveis no ambiente desta revisão. A matriz real com CPU/memória,
os e2e com os serviços completos, a execução do Motor e a conferência visual no Linux/iPad
continuam pendentes. O navegador de prévia não conseguiu alcançar o servidor local; não há
certificação visual nem benchmark completo desta versão.

1. Subir uma base de teste com `node scripts/iniciar-demo.mjs`; verificar os oito ativos ativos.
2. Conferir cadastro, login, perfil, logout e duas contas distintas em navegadores independentes.
3. Comprar/vender entre contas, incluindo execução parcial, cancelamento e rejeição financeira.
4. Conferir saldo, reservas, posições, P/L, negócios e gráfico após F5 e reconexão.
5. Derrubar/reiniciar o Motor conforme `docs/demo-falha.md`; verificar recuperação e aviso na tela.
6. Executar `node load-tests/matriz.mjs` e preservar todos os relatórios.
7. Repetir a conferência no navegador do iPad acessando o Linux pela rede local.
8. Consolidar os números reais no relatório e atualizar esta seção com os resultados observados.

## Roteiro de demonstração do Dev 4

- Fazer cadastro em etapas e explicar a separação entre perfil e permissões financeiras.
- Selecionar ativo e mostrar mercado, gráfico, livro e ordem acompanhando a seleção.
- Executar uma negociação entre dois investidores e conferir reserva, execução e atualização.
- Cancelar o restante de uma ordem e mostrar a devolução da reserva.
- Recarregar: histórico e gráfico vêm do servidor, sem perder as negociações já gravadas.
- Demonstrar a falha combinada com o grupo e a recuperação por snapshot.
- Abrir os relatórios reais de carga e explicar as otimizações e os limites do Motor único.

A entrega acadêmica ainda requer o link na tarefa e acesso do professor ao repositório.
Nenhum push, PR, mensagem ou envio ao professor foi realizado por esta revisão.
