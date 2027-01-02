const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');

const {
  getDevelopmentConfig,
  assertPortAvailable,
  raceWithProcessExit,
  stopChildren,
  waitForApi,
} = require('./dev.cjs');

function healthyResponse() {
  return { ok: true, status: 200, json: async () => ({ status: 'ok' }) };
}

test('accepts an API that is ready on the first health check', async () => {
  let calls = 0;

  await waitForApi({
    url: 'http://localhost:5174/health',
    timeoutMs: 1000,
    fetchImpl: async () => {
      calls += 1;

      return healthyResponse();
    },
  });

  assert.equal(calls, 1);
});

test('waits for the health endpoint to become ready', async () => {
  let calls = 0;
  let elapsed = 0;

  await waitForApi({
    url: 'http://localhost:8080/health',
    timeoutMs: 1000,
    fetchImpl: async () => {
      calls += 1;

      return calls === 3
        ? healthyResponse()
        : {
            ok: false,
            status: 503,
            json: async () => ({ status: 'starting' }),
          };
    },
    delay: async (duration) => {
      elapsed += duration;
    },
    now: () => elapsed,
  });

  assert.equal(calls, 3);
  assert.equal(elapsed, 500);
});

test('times out when the API cannot be reached', async () => {
  let elapsed = 0;

  await assert.rejects(
    waitForApi({
      url: 'http://localhost:5174/health',
      timeoutMs: 500,
      fetchImpl: async () => {
        throw new Error('connection refused');
      },
      delay: async (duration) => {
        elapsed += duration;
      },
      now: () => elapsed,
    }),
    /did not become ready within 500 ms.*connection refused/u,
  );
});

test('times out when the health endpoint returns an unsuccessful response', async () => {
  let elapsed = 0;

  await assert.rejects(
    waitForApi({
      url: 'http://localhost:5174/health',
      timeoutMs: 250,
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        json: async () => ({ status: 'unavailable' }),
      }),
      delay: async (duration) => {
        elapsed += duration;
      },
      now: () => elapsed,
    }),
    /health endpoint returned HTTP 503/u,
  );
});

test('uses a configured API port and rejects invalid settings', async () => {
  assert.deepEqual(await getDevelopmentConfig({ PORT: '8081' }), {
    port: 8081,
    timeoutMs: 60_000,
  });
  assert.deepEqual(
    await getDevelopmentConfig({ PORT: '5174', API_READY_TIMEOUT_MS: '2000' }),
    {
      port: 5174,
      timeoutMs: 2000,
    },
  );
  await assert.rejects(getDevelopmentConfig({ PORT: '70000' }), /PORT/u);
  await assert.rejects(
    getDevelopmentConfig({ PORT: '5174', API_READY_TIMEOUT_MS: '0' }),
    /API_READY_TIMEOUT_MS/u,
  );
});

test('reports API process failure before readiness', async () => {
  await assert.rejects(
    raceWithProcessExit(
      new Promise(() => {}),
      Promise.resolve('code 1'),
      'API',
    ),
    /API process exited before readiness/u,
  );
});

test('reports an occupied API port with an actionable message', async () => {
  const server = createServer();
  server.on('request', (_request, response) => response.end());
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    await assert.rejects(assertPortAvailable(port), /already in use.*PORT/u);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('stops every owned child during shutdown', async () => {
  const stopped = [];

  await stopChildren(['api', undefined, 'web'], async (child) => {
    stopped.push(child);
  });

  assert.deepEqual(stopped, ['api', 'web']);
});
