// Verifica o medidor contra um serviço controlado. Não mede o Motor nem prova desempenho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(new URL('../apps/gateway/package.json', import.meta.url));
const { WebSocketServer } = require('ws');
for (const falhar of [false, true])
  test(`medidor detecta cenário ${falhar ? 'com falhas' : 'saudável'} controlado`, async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'broker-carga-'));
    const servidor = createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      let d = {};
      if (req.url === '/mercado') d = { ativos: [{ codigo: 'ABC3', precoAtual: '25.00' }] };
      else if (req.url === '/auth/login') d = { token: 'fixture-local' };
      else if (req.url === '/auth/cadastro') res.statusCode = 201;
      else if (req.url === '/ordens') {
        res.statusCode = falhar ? 503 : 201;
        d = { status: 'ABERTA' };
      }
      res.end(JSON.stringify(d));
    });
    const ws = new WebSocketServer({ server: servidor });
    let id = 0;
    ws.on('connection', (s) => {
      s.send(JSON.stringify({ tipo: 'SNAPSHOT', dados: { mercado: [] } }));
      const t = globalThis.setInterval(
        () =>
          s.send(
            JSON.stringify({
              tipo: 'NEGOCIO',
              dados: { id: ++id, ativo: 'ABC3', momento: new Date().toISOString() },
            }),
          ),
        100,
      );
      s.on('close', () => globalThis.clearInterval(t));
    });
    await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
    try {
      const arquivo = join(pasta, 'relatorio.json');
      const codigo = await new Promise((resolve, reject) => {
        const p = spawn(process.execPath, ['load-tests/carga-completa.mjs'], {
          env: {
            ...process.env,
            GATEWAY: `http://127.0.0.1:${servidor.address().port}`,
            VUS: '2',
            SEGUNDOS: '5',
            SAIDA: arquivo,
          },
          stdio: ['ignore', 'ignore', 'pipe'],
        });
        let erro = '';
        p.stderr.on('data', (d) => (erro += d));
        p.on('error', reject);
        p.on('close', (c) => {
          if (c === null) reject(Error(erro));
          else resolve(c);
        });
      });
      const relatorio = JSON.parse(await readFile(arquivo, 'utf8'));
      assert.equal(codigo, falhar ? 1 : 0);
      assert.equal(relatorio.aprovacao.ordens, !falhar);
      assert.equal(relatorio.snapshots, 2);
      assert(relatorio.metricas.grafico.n > 0);
      assert(relatorio.metricas.carteira.n > 0);
      assert(relatorio.negociosUnicos > 0);
    } finally {
      for (const s of ws.clients) s.terminate();
      await new Promise((resolve) => ws.close(resolve));
      await new Promise((resolve) => servidor.close(resolve));
      await rm(pasta, { recursive: true, force: true });
    }
  });
