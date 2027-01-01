const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const collection = path.join(root, 'bruno');
const cli = path.join(
  root,
  'node_modules',
  '@usebruno',
  'cli',
  'bin',
  'bru.js',
);
const mode = process.argv[2];

async function main() {
  if (mode === 'regression') {
    await runRegression();

    return;
  }

  ensureLocalTarget();

  const args = ['run', '-r', '--env', 'Local', '--bail'];

  if (mode === 'smoke') {
    args.push('--tags', 'smoke');
  } else if (mode === 'live') {
    args.push('--tags', 'live');
  } else if (mode === 'live:full') {
    args.push('--exclude-tags', 'fixture-only,unsafe-live', '--delay', '150');
  } else {
    throw new Error('Expected mode: smoke, regression, live, or live:full');
  }

  if (process.env.BRUNO_BASE_URL) {
    args.push(
      '--env-var',
      `baseUrl=${new URL(process.env.BRUNO_BASE_URL).origin}`,
    );
  }

  process.exitCode = await runCli(args);
}

async function runRegression() {
  process.env.TS_NODE_PROJECT = path.join(root, 'apps', 'api', 'tsconfig.json');
  process.env.TS_NODE_TRANSPILE_ONLY = 'true';
  process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({
    rootDir: path.join(root, 'apps', 'api'),
  });
  require('ts-node/register');
  const { startBrunoTestServer } = require('../apps/api/test/bruno-server.ts');

  console.log('Starting isolated Bruno API fixture server.');
  const app = await startBrunoTestServer();

  try {
    const address = new URL(await app.getUrl());
    console.log(
      `Isolated Bruno API fixture server is ready at ${address.origin}.`,
    );
    process.exitCode = await runCli([
      'run',
      '-r',
      '--tags',
      'regression',
      '--env',
      'Test',
      '--env-var',
      `baseUrl=${address.origin}`,
      '--bail',
    ]);
  } finally {
    await app.close();
  }
}

function ensureLocalTarget() {
  const configuredUrl = process.env.BRUNO_BASE_URL ?? 'http://localhost:5174';
  const target = new URL(configuredUrl);

  if (
    !['localhost', '127.0.0.1', '[::1]', '::1'].includes(target.hostname) ||
    !['http:', 'https:'].includes(target.protocol)
  ) {
    throw new Error(
      'Live Bruno commands only target loopback hosts; set BRUNO_BASE_URL to a local API URL.',
    );
  }
}

function runCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: collection,
      stdio: 'inherit',
      windowsHide: true,
    });
    const timeout = setTimeout(() => child.kill(), 180_000);

    const stopChild = () => child.kill();
    process.once('SIGINT', stopChild);
    process.once('SIGTERM', stopChild);

    child.once('error', (error) => {
      clearTimeout(timeout);
      process.removeListener('SIGINT', stopChild);
      process.removeListener('SIGTERM', stopChild);
      console.error(`Bruno ${mode} run failed: ${error.message}`);
      resolve(1);
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      process.removeListener('SIGINT', stopChild);
      process.removeListener('SIGTERM', stopChild);

      if (signal) {
        console.error(`Bruno ${mode} run stopped after ${signal}.`);
      }
      resolve(code ?? 1);
    });
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
