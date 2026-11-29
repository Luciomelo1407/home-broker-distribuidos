// Linux: prepara somente o número de agentes; preserva credenciais e dados existentes.
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
let env;
try {
  env = await readFile('.env', 'utf8');
} catch {
  env = await readFile('.env.example', 'utf8');
}
for (const nome of ['AGENTES_CONSERVADORES', 'AGENTES_AGRESSIVOS']) {
  const linha = `${nome}=16`;
  env = new RegExp(`^${nome}=.*$`, 'm').test(env)
    ? env.replace(new RegExp(`^${nome}=.*$`, 'm'), linha)
    : `${env}\n${linha}\n`;
}
await writeFile('.env', env, { mode: 0o600 });
process.loadEnvFile('.env');
const codigo = await new Promise((resolve, reject) => {
  const p = spawn('docker', ['compose', 'up', '-d', '--build'], { stdio: 'inherit' });
  p.on('error', reject);
  p.on('close', resolve);
});
if (codigo !== 0) throw Error('Falha ao subir o Compose; examine os logs acima.');
const url = `http://localhost:${process.env.WEB_PORT || 3000}`;
const limite = Date.now() + 120000;
let semNegocios = [];
while (Date.now() < limite) {
  try {
    const r = await fetch(`${url}/api/mercado`, { signal: AbortSignal.timeout(5000) });
    const d = await r.json();
    if (r.ok && d.ativos?.length === 8) {
      semNegocios = d.ativos.filter((a) => a.volume === 0).map((a) => a.codigo);
      if (!semNegocios.length) {
        console.log(
          `Mercado pronto nos oito ativos. Abra ${url} ou http://IP_DO_LINUX:${process.env.WEB_PORT || 3000} no iPad.`,
        );
        process.exit(0);
      }
    }
  } catch {
    /* Aguarda migrações, seed e primeiras negociações. */
  }
  await new Promise((r) => setTimeout(r, 2000));
}
console.error(
  `O mercado ainda não negociou em todos os ativos. Sem negócios: ${semNegocios.join(', ') || 'API indisponível'}. Confira docker compose logs agents gateway engine.`,
);
process.exitCode = 1;
