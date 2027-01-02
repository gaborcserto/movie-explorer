const { spawn } = require('node:child_process');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const rootDirectory = path.resolve(__dirname, '..');
const apiDirectory = path.join(rootDirectory, 'apps', 'api');
const defaultPort = 5174;
const defaultReadinessTimeoutMs = 60_000;
const readinessPollIntervalMs = 250;

async function readPortFromEnvFiles() {
  let contents;

  try {
    contents = await readFile(path.join(apiDirectory, '.env'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return undefined;
    }

    throw error;
  }

  const portLine = contents
    .split(/\r?\n/u)
    .filter((line) => /^\s*PORT\s*=/u.test(line))
    .at(-1);

  return portLine
    ?.replace(/^\s*PORT\s*=\s*/u, '')
    .trim()
    .replace(/^['"]|['"]$/gu, '');
}

async function getDevelopmentConfig(environment = process.env) {
  const filePort = await readPortFromEnvFiles();
  const rawPort = environment.PORT ?? filePort ?? String(defaultPort);
  const port = Number(rawPort);
  const rawTimeout =
    environment.API_READY_TIMEOUT_MS ?? String(defaultReadinessTimeoutMs);
  const timeoutMs = Number(rawTimeout);

  if (
    !/^\d+$/u.test(rawPort) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }

  if (
    !/^\d+$/u.test(rawTimeout) ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1
  ) {
    throw new Error('API_READY_TIMEOUT_MS must be a positive integer');
  }

  return { port, timeoutMs };
}

async function waitForApi({
  url,
  timeoutMs,
  fetchImpl = fetch,
  delay = (duration) => new Promise((resolve) => setTimeout(resolve, duration)),
  now = Date.now,
}) {
  const deadline = now() + timeoutMs;
  let lastError;

  while (now() < deadline) {
    try {
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(1000),
      });
      const body = await response.json();

      if (response.ok && body.status === 'ok') {
        return;
      }

      lastError = `health endpoint returned HTTP ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }

    await delay(
      Math.min(readinessPollIntervalMs, Math.max(0, deadline - now())),
    );
  }

  throw new Error(
    `API did not become ready within ${timeoutMs} ms at ${url}. Last check: ${lastError ?? 'no response'}`,
  );
}

async function assertPortAvailable(port, fetchImpl = fetch) {
  try {
    await fetchImpl(`http://localhost:${port}/health`, {
      signal: AbortSignal.timeout(1000),
    });
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') {
      return;
    }

    throw new Error(`Could not check API port ${port}: ${error.message}`);
  }

  throw new Error(
    `API port ${port} is already in use. Stop its process or set PORT to an available port.`,
  );
}

function spawnWorkspaceScript(script, workspace, environment = process.env) {
  const isWindows = process.platform === 'win32';
  const command = `npm run ${script} --workspace ${workspace}`;
  const child = spawn(
    isWindows ? (process.env.ComSpec ?? 'cmd.exe') : 'npm',
    isWindows
      ? ['/d', '/s', '/c', command]
      : ['run', script, '--workspace', workspace],
    {
      cwd: rootDirectory,
      env: environment,
      stdio: 'inherit',
      detached: !isWindows,
      windowsHide: true,
    },
  );
  const exited = new Promise((resolve) => {
    child.once('error', (error) => resolve(`spawn error: ${error.message}`));
    child.once('exit', (code, signal) =>
      resolve(`code ${code ?? 'null'}, signal ${signal ?? 'none'}`),
    );
  });

  return { child, exited };
}

function raceWithProcessExit(ready, processExited, serviceName) {
  return Promise.race([
    ready,
    processExited.then((exit) => {
      throw new Error(
        `${serviceName} process exited before readiness (${exit})`,
      );
    }),
  ]);
}

async function stopChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  if (process.platform === 'win32') {
    await new Promise((resolve) => {
      const killer = spawn(
        'taskkill',
        ['/pid', String(child.pid), '/T', '/F'],
        {
          stdio: 'ignore',
          windowsHide: true,
        },
      );
      killer.once('error', resolve);
      killer.once('exit', resolve);
    });

    return;
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch (error) {
    if (error.code !== 'ESRCH') {
      throw error;
    }
  }
}

async function stopChildren(children, stop = stopChild) {
  await Promise.all(children.filter(Boolean).map(stop));
}

async function runDevelopment() {
  const { port, timeoutMs } = await getDevelopmentConfig();
  await assertPortAvailable(port);
  const apiUrl = `http://localhost:${port}/health`;
  const api = spawnWorkspaceScript('dev', '@movie-explorer/api');
  let web;
  let stopping = false;

  const stop = async (exitCode = 0) => {
    if (stopping) {
      return;
    }

    stopping = true;
    await stopChildren([api.child, web?.child]);
    process.exitCode = exitCode;
  };

  process.once('SIGINT', () => void stop(0));
  process.once('SIGTERM', () => void stop(0));

  console.log(
    `[dev] Starting API; waiting for ${apiUrl} (timeout ${timeoutMs} ms).`,
  );

  try {
    await raceWithProcessExit(
      waitForApi({ url: apiUrl, timeoutMs }),
      api.exited,
      'API',
    );
    console.log('[dev] API health check passed; starting Vite.');
    web = spawnWorkspaceScript('dev', '@movie-explorer/web', {
      ...process.env,
      PORT: String(port),
    });

    const result = await Promise.race([
      api.exited.then((exit) => ({ service: 'API', exit })),
      web.exited.then((exit) => ({ service: 'Vite', exit })),
    ]);

    if (!stopping) {
      console.error(
        `[dev] ${result.service} stopped (${result.exit}); stopping the other development process.`,
      );
      await stop(1);
    }
  } catch (error) {
    if (!stopping) {
      console.error(`[dev] Startup failed: ${error.message}`);
    }
    await stop(1);
  }
}

if (require.main === module) {
  void runDevelopment().catch((error) => {
    console.error(`[dev] Startup failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  getDevelopmentConfig,
  assertPortAvailable,
  raceWithProcessExit,
  runDevelopment,
  stopChildren,
  waitForApi,
};
