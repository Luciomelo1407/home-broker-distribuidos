# Testes de carga, recursos e consistência

## Matriz principal no Linux

Pré-requisitos: Node 24.9+, Docker Compose e o projeto completo executando. Use uma base de
teste separada da demonstração: a carga cria investidores e operações, sem apagar dados.
Não mude a dotação inicial entre rodadas. Na raiz:

```bash
node scripts/iniciar-demo.mjs
node load-tests/matriz.mjs
```

A primeira etapa sobe o sistema, configura 32 NPCs e aguarda negócios nos oito ativos.
A segunda executa cenários de 5, 20 e 50 clientes, durante 60 segundos cada, coleta CPU/memória
dos contêineres do projeto e executa a auditoria financeira. Os NPCs são adicionais aos clientes.

```bash
# Mais duração por cenário:
SEGUNDOS=120 node load-tests/matriz.mjs
# Um cenário por vez:
CENARIOS=50 SEGUNDOS=60 node load-tests/matriz.mjs
# Somente o gerador, inclusive contra cluster/serviço em outra máquina:
GATEWAY=http://localhost:3000/api VUS=20 SEGUNDOS=60 node load-tests/carga-completa.mjs
```

A matriz usa `.env` para porta e dotações; variáveis já exportadas têm precedência.
O gerador isolado usa `GATEWAY`, ou `http://localhost:3001` por padrão. Parâmetros inválidos
são recusados. A preparação das contas é medida separadamente e não entra no p95 das ordens.
Não execute várias matrizes ao mesmo tempo contra a mesma base.

O teste isolado cria uma conexão WebSocket por cliente, envia ordens com UUIDs exclusivos,
consulta carteiras e gráficos, observa snapshots e negociações e registra recusas financeiras
separadamente de erros HTTP/rede. O catálogo/preços são descobertos na API: não há três códigos
fixos no gerador. As credenciais de teste não são escritas nos relatórios.

## Resultados produzidos

| Arquivo                                          | Conteúdo                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| `ambiente.json`                                  | CPU, RAM, sistema, Node, Compose, duração e NPCs configurados             |
| `carga-5.json`, `carga-20.json`, `carga-50.json` | Latências, erros, throughput, snapshots, eventos e atividade por ativo    |
| `console-N.txt`                                  | Saída do cenário, inclusive falhas de preparação                          |
| `docker-stats.json`                              | Amostras brutas de recursos apenas dos contêineres do projeto             |
| `recursos-resumo.json`                           | Média e máximo de CPU e memória por contêiner                             |
| `auditoria.txt`                                  | Dinheiro, ações, reservas de compra/venda e ausência de valores negativos |
| `resumo.json`                                    | Consolidação dos cenários, auditoria e validade da coleta de recursos     |

O diretório é `resultados/DATA-DA-RODADA/`. Preserve-o junto ao relatório final. Não há resultados
reais desta nova matriz pré-preenchidos no repositório.

CPU do Docker é relativa a núcleos: 100% corresponde aproximadamente a um núcleo; mais de 100%
é possível. O uso de memória do gerador Node não entra no `docker stats`. Se gerador e sistema
estiverem na mesma máquina, registre isso porque ambos disputam recursos.

Um cenário termina com erro se falha preparação, snapshot, confirmação p95 de ordem, consulta
p95 do gráfico, entrega p95 dos eventos, taxa de erros ou estabilidade das conexões. A matriz
propaga falhas dos cenários, da coleta e da auditoria. Os limiares e limites de interpretação
estão em [docs/desempenho.md](../docs/desempenho.md).

## Cluster

Use Ingress/NodePort para distribuir requisições entre Gateways. Um `kubectl port-forward svc/...`
termina em um Pod; não mede balanceamento de todas as réplicas. Exemplo com o frontend exposto:

```bash
GATEWAY=http://IP_DO_NODE:30000/api VUS=50 SEGUNDOS=60 node load-tests/carga-completa.mjs
```

A matriz de coleta automática é para Compose. No cluster, registre `kubectl top pods -n
simulador-bolsa` (com metrics-server) e métricas Prometheus, e execute `auditoria.sql` no Postgres,
passando `saldo_inicial` e `acoes_iniciais`. Não atribua ao cluster o consumo do Compose.

## k6 e roteiros anteriores

O k6 original continua disponível e agora descobre o catálogo na API:

```bash
docker run --rm --network host -v "$PWD/load-tests:/scripts" grafana/k6 \
  run -e VUS=50 -e DURACAO=1m /scripts/ordens.js
```

No Mac, use `-e GATEWAY=http://host.docker.internal:3001` em vez de `--network host`.
`tempo-real.mjs`, `cenario-multiplayer.mjs` e `rastro-multiplayer.mjs` continuam úteis para
medição específica e rastreio. `conferencia.sql` é a consulta anterior; `auditoria.sql` acrescenta
reservas de ações e interrupção automática em caso de inconsistência.

As medições de 21/10 foram feitas em outra revisão/ambiente: 5/20/50 usuários, confirmações p95
14/14/18 ms e eventos p95 12 ms com 50 observadores. Esses números são registros históricos;
não substituem uma nova medição com oito ativos, 32 NPCs e gráficos. O registro anterior do
cluster em `k8s/README.md` também antecede estas alterações.

## Testar o próprio medidor

```bash
pnpm test:carga
```

Dois cenários controlados verificam que um serviço saudável passa e que erros HTTP reprovam a
medição. Não são uma simulação do matching nem evidência de capacidade do sistema real.
