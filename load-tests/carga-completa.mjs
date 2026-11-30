// Node >=24: carga HTTP + WebSocket + gráficos. Não usa banco diretamente.
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
const base = (process.env.GATEWAY || 'http://localhost:3001').replace(/\/$/, '');
const vus = Number(process.env.VUS || 5),
  duracao = Number(process.env.SEGUNDOS || 60);
if (!Number.isInteger(vus) || vus < 1 || vus > 500 || !Number.isInteger(duracao) || duracao < 5)
  throw Error('Use VUS entre 1 e 500 e SEGUNDOS >=5.');
const pausas = (ms) => new Promise((r) => setTimeout(r, ms));
const rotas = {};
const latencias = [];
const vistos = new Set();
const ativosNegociados = {};
let medindo = false,
  mensagens = 0,
  relogioInvalido = 0,
  rejeitadas = 0,
  reconexoes = 0,
  comandos = 0;
const falhasPreparacao = [];
async function chamar(rota, caminho, token, corpo) {
  const inicio = performance.now();
  let ok = false,
    status = 0,
    dados;
  try {
    const res = await fetch(base + caminho, {
      method: corpo ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: globalThis.AbortSignal.timeout(10000),
    });
    status = res.status;
    dados = await res.json();
    ok = res.ok;
  } catch {
    /* Tempo limite e erros de rede contam como falhas. */
  }
  if (medindo) {
    const m = (rotas[rota] ??= { amostras: [], erros: 0, status: {} });
    m.amostras.push(performance.now() - inicio);
    m.erros += Number(!ok);
    m.status[status] = (m.status[status] || 0) + 1;
  }
  return { ok, status, dados };
}
const mercado = await chamar('mercado', '/mercado');
if (!mercado.ok || !Array.isArray(mercado.dados.ativos) || mercado.dados.ativos.length === 0)
  throw Error('Mercado não está pronto. Suba o sistema e aguarde os agentes.');
const precos = Object.fromEntries(mercado.dados.ativos.map((a) => [a.codigo, a.precoAtual]));
const codigos = Object.keys(precos),
  clientes = [],
  sockets = [];
const rodada = Date.now().toString(36);
// Preparação sequencial para não medir Argon2 como latência do matching. Faz parte do relatório.
const inicioPreparo = Date.now();
for (let i = 0; i < vus; i++) {
  const cred = { nomeUsuario: `carga-${rodada}-${i}`, senha: `Teste-${randomUUID()}` };
  const cadastro = await chamar('cadastro', '/auth/cadastro', undefined, cred);
  const login = cadastro.ok ? await chamar('login', '/auth/login', undefined, cred) : undefined;
  if (!login?.ok || !login.dados?.token) {
    falhasPreparacao.push({ usuario: i, cadastro: cadastro.status, login: login?.status });
    continue;
  }
  const token = login.dados.token;
  const cliente = { token, pronto: false, executada: 0 };
  clientes.push(cliente);
  const socket = new globalThis.WebSocket(
    `${base.replace(/^http/, 'ws')}/ws?token=${encodeURIComponent(token)}`,
  );
  sockets.push(socket);
  socket.addEventListener('message', (msg) => {
    try {
      const e = JSON.parse(String(msg.data));
      if (e.tipo === 'SNAPSHOT') {
        cliente.pronto = true;
        for (const a of e.dados.mercado) precos[a.ativo] = a.precoAtual;
      }
      if (e.tipo === 'PRECO') precos[e.dados.ativo] = e.dados.precoAtual;
      if (e.tipo === 'NEGOCIO' && medindo) {
        mensagens++;
        const delta = Date.now() - Date.parse(e.dados.momento);
        if (Number.isFinite(delta) && delta >= 0) latencias.push(delta);
        else relogioInvalido++;
        if (!vistos.has(e.dados.id)) {
          vistos.add(e.dados.id);
          ativosNegociados[e.dados.ativo] = (ativosNegociados[e.dados.ativo] || 0) + 1;
        }
      }
    } catch {
      /* Contabilizado pela ausência de snapshots/eventos. */
    }
  });
  socket.addEventListener('close', () => {
    if (medindo) reconexoes++;
    cliente.pronto = false;
  });
}
const preparoMs = Date.now() - inicioPreparo;
const limiteSnapshot = Date.now() + 10000;
while (clientes.some((c) => !c.pronto) && Date.now() < limiteSnapshot) await pausas(50);
const snapshots = clientes.filter((c) => c.pronto).length;
const inicio = Date.now(),
  fim = inicio + duracao * 1000;
medindo = true;
console.log(
  `Carga: ${vus} usuários solicitados, ${snapshots} snapshots, ${codigos.length} ativos, ${duracao}s. NPCs são adicionais.`,
);
await Promise.all(
  clientes.flatMap((c, i) => [
    (async () => {
      while (Date.now() < fim) {
        const ativo = codigos[Math.floor(Math.random() * codigos.length)];
        const res = await chamar('ordens', '/ordens', c.token, {
          clientOrderId: randomUUID(),
          ativo,
          lado: Math.random() < 0.5 ? 'COMPRA' : 'VENDA',
          quantidade: 1 + Math.floor(Math.random() * 10),
          preco: (Number(precos[ativo]) * (0.99 + Math.random() * 0.02)).toFixed(2),
        });
        comandos++;
        if (res.dados?.status === 'REJEITADA') rejeitadas++;
        await pausas(250 + Math.random() * 100);
      }
    })(),
    (async () => {
      await pausas((i * 53) % 1000);
      while (Date.now() < fim) {
        await chamar('grafico', `/mercado/historico/${codigos[i % codigos.length]}?periodo=5m`);
        await pausas(2000);
      }
    })(),
    (async () => {
      await pausas((i * 31) % 500);
      while (Date.now() < fim) {
        await chamar('carteira', '/carteira', c.token);
        await pausas(500);
      }
    })(),
  ]),
);
medindo = false;
for (const s of sockets) s.close();
function resumo(a) {
  const s = [...a].sort((x, y) => x - y);
  const p = (q) => (s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : null);
  return { n: s.length, p50: p(0.5), p95: p(0.95), max: s.at(-1) ?? null };
}
const metricas = Object.fromEntries(
  Object.entries(rotas).map(([r, m]) => [
    r,
    {
      ...resumo(m.amostras),
      erros: m.erros,
      taxaErro: m.erros / m.amostras.length,
      status: m.status,
    },
  ]),
);
const aprovacao = {
  preparacao: falhasPreparacao.length === 0 && clientes.length === vus,
  snapshots: snapshots === vus,
  ordens:
    metricas.ordens?.p95 != null && metricas.ordens.p95 <= 500 && metricas.ordens.taxaErro < 0.01,
  grafico:
    metricas.grafico?.p95 != null &&
    metricas.grafico.p95 <= 500 &&
    metricas.grafico.taxaErro < 0.01,
  tempoReal: latencias.length > 0 && resumo(latencias).p95 <= 1000 && relogioInvalido === 0,
  carteira: metricas.carteira?.taxaErro < 0.01,
  conexoes: reconexoes === 0,
};
const relatorio = {
  geradoEm: new Date().toISOString(),
  gateway: base,
  usuariosSolicitados: vus,
  usuariosPreparados: clientes.length,
  snapshots,
  segundos: duracao,
  preparoMs,
  falhasPreparacao,
  metricas,
  ordensPorSegundo: comandos / ((Date.now() - inicio) / 1000),
  rejeicoesDeNegocio: rejeitadas,
  negociosUnicos: vistos.size,
  eventosRecebidos: mensagens,
  latenciaEventoMs: resumo(latencias),
  relogioInvalido,
  conexoesFechadas: reconexoes,
  negociosPorAtivo: ativosNegociados,
  ativosSemNegocio: codigos.filter((a) => !ativosNegociados[a]),
  aprovacao,
};
const saida = process.env.SAIDA || `resultados/carga-${vus}-${rodada}.json`;
await mkdir(dirname(saida), { recursive: true });
await writeFile(saida, JSON.stringify(relatorio, null, 2) + '\n');
console.log(
  JSON.stringify(
    {
      arquivo: saida,
      aprovacao,
      ordens: metricas.ordens,
      graficos: metricas.grafico,
      eventos: relatorio.latenciaEventoMs,
    },
    null,
    2,
  ),
);
if (!Object.values(aprovacao).every(Boolean)) process.exitCode = 1;
