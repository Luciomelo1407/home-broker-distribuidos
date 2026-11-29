// Executa 5/20/50 usuários, coleta docker stats e exige auditoria financeira.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cpus, totalmem, platform, arch } from 'node:os';
try {
  process.loadEnvFile('.env');
} catch {
  /* Variáveis também podem vir do ambiente. */
}
const diretorio =
  process.env.RESULTADOS || `resultados/${new Date().toISOString().replace(/[:.]/g, '-')}`;
await mkdir(diretorio, { recursive: true });
function executar(cmd, args, env = process.env, timeout = 15000) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      signal: globalThis.AbortSignal.timeout(timeout),
    });
    let texto = '',
      erro = '';
    p.stdout.on('data', (d) => (texto += d));
    p.stderr.on('data', (d) => (erro += d));
    p.on('error', (e) => resolve({ codigo: 127, texto, erro: e.message }));
    p.on('close', (codigo) => resolve({ codigo, texto, erro }));
  });
}
const versoes = await executar('docker', ['compose', 'version']);
if (versoes.codigo !== 0)
  throw Error(
    'Docker Compose precisa estar disponível para registrar CPU/memória e executar a auditoria.',
  );
await writeFile(
  `${diretorio}/ambiente.json`,
  JSON.stringify(
    {
      data: new Date().toISOString(),
      sistema: platform(),
      arquitetura: arch(),
      cpu: cpus()[0]?.model,
      threads: cpus().length,
      ramBytes: totalmem(),
      node: process.version,
      agentesConservadores: process.env.AGENTES_CONSERVADORES ?? 16,
      agentesAgressivos: process.env.AGENTES_AGRESSIVOS ?? 16,
      segundosPorCenario: process.env.SEGUNDOS || 60,
      compose: versoes.texto,
    },
    null,
    2,
  ),
);
const ids = await executar('docker', ['compose', 'ps', '-q']);
const containers = ids.texto.trim().split(/\s+/).filter(Boolean);
if (ids.codigo !== 0 || !containers.length)
  throw Error('Suba o ambiente de teste com docker compose antes de executar a matriz.');
process.env.GATEWAY ??= `http://localhost:${process.env.GATEWAY_PORT || 3001}`;
const estatisticas = [],
  resultados = [];
let parar = false;
const coletor = (async () => {
  while (!parar) {
    const r = await executar('docker', [
      'stats',
      '--no-stream',
      '--format',
      '{{json .}}',
      ...containers,
    ]);
    estatisticas.push({ momento: new Date().toISOString(), ...r });
    await new Promise((r) => setTimeout(r, 2000));
  }
})();
for (const vus of (process.env.CENARIOS || '5,20,50').split(',').map(Number)) {
  console.log(`Iniciando cenário com ${vus} humanos simulados + NPCs configurados.`);
  const r = await executar(
    process.execPath,
    ['load-tests/carga-completa.mjs'],
    {
      ...process.env,
      VUS: String(vus),
      SAIDA: `${diretorio}/carga-${vus}.json`,
    },
    (Number(process.env.SEGUNDOS || 60) + vus * 2 + 45) * 1000,
  );
  resultados.push({ usuarios: vus, codigo: r.codigo });
  await writeFile(`${diretorio}/console-${vus}.txt`, r.texto + r.erro);
  console.log(r.texto);
}
parar = true;
await coletor;
await writeFile(`${diretorio}/docker-stats.json`, JSON.stringify(estatisticas, null, 2));
// -v ON_ERROR_STOP faz uma violação de conservação resultar em falha do processo.
const sql = await import('node:fs/promises').then((fs) =>
  fs.readFile('load-tests/auditoria.sql', 'utf8'),
);
const auditoria = await new Promise((resolve) => {
  const p = spawn(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'postgres',
      '-d',
      process.env.POSTGRES_DB || 'bolsa',
      '-v',
      'ON_ERROR_STOP=1',
      '-v',
      `saldo_inicial=${process.env.SALDO_INICIAL || '100000.00'}`,
      '-v',
      `acoes_iniciais=${process.env.ACOES_INICIAIS || '1000'}`,
    ],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  );
  let texto = '';
  p.stdout.on('data', (d) => (texto += d));
  p.stderr.on('data', (d) => (texto += d));
  p.on('error', (e) => resolve({ codigo: 127, texto: e.message }));
  p.on('close', (codigo) => resolve({ codigo, texto }));
  p.stdin.end(sql);
});
await writeFile(`${diretorio}/auditoria.txt`, auditoria.texto);
const porServico = {};
const bytes = (texto) => {
  const m = texto.trim().match(/^([0-9.]+)\s*(B|KiB|MiB|GiB|kB|MB|GB)$/);
  return m
    ? Number(m[1]) *
        { B: 1, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, kB: 1000, MB: 1000 ** 2, GB: 1000 ** 3 }[
          m[2]
        ]
    : null;
};
for (const amostra of estatisticas)
  for (const linha of amostra.texto.trim().split('\n')) {
    try {
      const d = JSON.parse(linha);
      const nome = d.Name || d.Container;
      const cpu = Number(String(d.CPUPerc).replace('%', ''));
      const memoria = bytes(String(d.MemUsage).split('/')[0]);
      if (!nome || !Number.isFinite(cpu) || memoria === null) continue;
      const v = (porServico[nome] ??= { cpu: [], memoria: [] });
      v.cpu.push(cpu);
      v.memoria.push(memoria);
    } catch {
      /* Amostras inválidas ficam preservadas no arquivo bruto. */
    }
  }
const agregado = (a) => ({
  amostras: a.length,
  media: a.reduce((s, n) => s + n, 0) / a.length,
  max: Math.max(...a),
});
await writeFile(
  `${diretorio}/recursos-resumo.json`,
  JSON.stringify(
    Object.fromEntries(
      Object.entries(porServico).map(([nome, m]) => [
        nome,
        { cpuPercentual: agregado(m.cpu), memoriaBytes: agregado(m.memoria) },
      ]),
    ),
    null,
    2,
  ),
);
for (const c of resultados) {
  try {
    const d = JSON.parse(await readFile(`${diretorio}/carga-${c.usuarios}.json`, 'utf8'));
    c.ordensP95 = d.metricas.ordens?.p95;
    c.graficoP95 = d.metricas.grafico?.p95;
    c.eventosP95 = d.latenciaEventoMs.p95;
    c.ordensPorSegundo = d.ordensPorSegundo;
    c.aprovacao = d.aprovacao;
  } catch {
    c.relatorioAusente = true;
  }
}
const recursosValidos =
  Object.keys(porServico).length > 0 && estatisticas.every((s) => s.codigo === 0);
await writeFile(
  `${diretorio}/resumo.json`,
  JSON.stringify(
    {
      cenarios: resultados,
      auditoria: auditoria.codigo,
      amostrasRecursos: estatisticas.length,
      coletaRecursosValida: recursosValidos,
    },
    null,
    2,
  ),
);
console.log(`Resultados salvos em ${diretorio}.`);
if (resultados.some((r) => r.codigo !== 0) || auditoria.codigo !== 0 || !recursosValidos)
  process.exitCode = 1;
