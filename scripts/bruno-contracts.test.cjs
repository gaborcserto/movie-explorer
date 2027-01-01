const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { tmpdir } = require('node:os');
const path = require('node:path');

const {
  checkCollection,
  normalizeOperation,
} = require('./bruno-contracts.cjs');

function makeCollection(requests, environments = ['baseUrl', 'movieId']) {
  const directory = mkdtempSync(path.join(tmpdir(), 'movie-bruno-contract-'));
  const environmentsDirectory = path.join(directory, 'environments');
  mkdirSync(environmentsDirectory);
  writeFileSync(
    path.join(environmentsDirectory, 'Local.yml'),
    `name: Local\nvariables:\n${environments.map((name) => `  - name: ${name}\n    value: test`).join('\n')}\n`,
  );

  for (const [filename, source] of Object.entries(requests)) {
    const requestPath = path.join(directory, filename);
    mkdirSync(path.dirname(requestPath), { recursive: true });
    writeFileSync(requestPath, source);
  }

  return directory;
}

function request(name, method, url) {
  return `info:\n  name: ${name}\n  description: Test request\n  type: http\nsettings:\n  timeout: 30000\nhttp:\n  method: ${method}\n  url: "${url}"\n`;
}

test('normalizes path variables and intentional operation families', () => {
  assert.equal(
    normalizeOperation('get', '{{baseUrl}}/api/v1/movies/{{movieId}}'),
    'GET /api/v1/movies/{id}',
  );
  assert.equal(
    normalizeOperation(
      'get',
      '{{baseUrl}}/api/v1/discover/popular-movies?page=1',
    ),
    'GET /api/v1/discover/{section}',
  );
  assert.equal(
    normalizeOperation(
      'get',
      '{{baseUrl}}/api/v1/recommendations/popular-movies',
    ),
    'GET /api/v1/recommendations/{category}',
  );
  assert.equal(
    normalizeOperation(
      'get',
      '{{baseUrl}}/api/v1/ratings/movie/{{movieId}}/imdb',
    ),
    'GET /api/v1/ratings/{mediaType}/{id}/imdb',
  );
});

test('accepts multiple requests for one operation with different query values', () => {
  const directory = makeCollection({
    'Movies/first.yml': request(
      'First',
      'GET',
      '{{baseUrl}}/api/v1/movies/{{movieId}}?language=en-US',
    ),
    'Movies/second.yml': request(
      'Second',
      'GET',
      '{{baseUrl}}/api/v1/movies/{{movieId}}?language=hu-HU',
    ),
  });

  try {
    assert.equal(
      checkCollection(directory, new Set(['GET /api/v1/movies/{id}'])),
      1,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('reports missing operations and method or path drift', () => {
  const directory = makeCollection({
    'Movies/details.yml': request(
      'Movie details',
      'POST',
      '{{baseUrl}}/api/v1/movies/{{movieId}}/obsolete',
    ),
  });

  try {
    assert.throws(
      () => checkCollection(directory, new Set(['GET /api/v1/movies/{id}'])),
      /Missing Bruno operations: GET \/api\/v1\/movies\/\{id\}[\s\S]*Undocumented Bruno operations: POST \/api\/v1\/movies\/\{id\}\/obsolete/u,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rejects unresolved and unmapped path variables', () => {
  const directory = makeCollection({
    'Movies/details.yml': request(
      'Movie details',
      'GET',
      '{{baseUrl}}/api/v1/movies/{{unknownId}}',
    ),
  });

  try {
    assert.throws(
      () => checkCollection(directory, new Set(['GET /api/v1/movies/{id}'])),
      /request variables missing from environments: unknownId \(Local\)[\s\S]*unmapped path variables: unknownId/u,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rejects malformed YAML and incomplete request metadata', () => {
  const directory = makeCollection({
    'Movies/broken.yml': 'info: [broken\n',
    'Movies/incomplete.yml': 'info:\n  name: Missing URL\n',
  });

  try {
    assert.throws(
      () => checkCollection(directory, new Set()),
      /malformed YAML[\s\S]*missing request metadata/u,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rejects requests without a positive timeout', () => {
  const directory = makeCollection({
    'Movies/details.yml': request(
      'Movie details',
      'GET',
      '{{baseUrl}}/api/v1/movies/{{movieId}}',
    ).replace('  timeout: 30000\n', ''),
  });

  try {
    assert.throws(
      () => checkCollection(directory, new Set(['GET /api/v1/movies/{id}'])),
      /must set a positive request timeout/u,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('exits non-zero for a malformed collection request', () => {
  const directory = makeCollection({ 'Movies/broken.yml': 'info: [broken\n' });

  try {
    const result = spawnSync(
      process.execPath,
      [
        path.resolve(__dirname, 'bruno-contracts.cjs'),
        '--collection',
        directory,
      ],
      { encoding: 'utf8' },
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /malformed YAML/u);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
