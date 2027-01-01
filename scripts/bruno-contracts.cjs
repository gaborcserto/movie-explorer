const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const root = path.resolve(__dirname, '..');
const collection = path.join(root, 'bruno');
const expected = new Set([
  'GET /health',
  'GET /api/health',
  'GET /api/v1/movies',
  'GET /api/v1/movies/suggestions',
  'GET /api/v1/movies/{id}',
  ...[
    'watch-providers',
    'collection',
    'similar',
    'recommendations',
    'ratings',
    'credits',
    'videos',
    'photos',
    'posters',
  ].map((part) => `GET /api/v1/movies/{id}/${part}`),
  'GET /api/v1/series',
  'GET /api/v1/series/{id}',
  ...[
    'credits',
    'images',
    'videos',
    'watch-providers',
    'ratings',
    'similar',
    'recommendations',
  ].map((part) => `GET /api/v1/series/{id}/${part}`),
  'GET /api/v1/series/{id}/seasons/{seasonNumber}',
  'GET /api/v1/series/{id}/seasons/{seasonNumber}/episodes/{episodeNumber}',
  'GET /api/v1/series/{id}/seasons/{seasonNumber}/episodes/{episodeNumber}/credits',
  'GET /api/v1/persons',
  'GET /api/v1/persons/{id}',
  'GET /api/v1/persons/{id}/filmography',
  'GET /api/v1/persons/{id}/combined-filmography',
  'GET /api/v1/search',
  'GET /api/v1/search/suggestions',
  'GET /api/v1/discover/{section}',
  'GET /api/v1/discover/providers',
  'GET /api/v1/discover/streaming/{providerId}',
  'GET /api/v1/recommendations/{category}',
  'POST /api/v1/recommendations/personalized',
  'GET /api/v1/ratings/{mediaType}/{id}/imdb',
  'GET /api/v1/news',
]);
const pathVariables = new Map([
  ['movieId', 'id'],
  ['tvId', 'id'],
  ['personId', 'id'],
  ['seasonNumber', 'seasonNumber'],
  ['episodeNumber', 'episodeNumber'],
  ['providerId', 'providerId'],
  ['mediaType', 'mediaType'],
  ['category', 'category'],
  ['section', 'section'],
]);
const discoverSections = new Set([
  'trending',
  'new-movies',
  'new-series',
  'popular-movies',
  'popular-series',
  'cinema',
  'coming-soon',
  'streaming-movies',
  'streaming-series',
]);
const recommendationCategories = new Set([
  'popular-movies',
  'top-rated-movies',
  'popular-series',
  'top-rated-series',
]);

function requestFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return entry.name === 'environments' ? [] : requestFiles(filename);
    }

    return entry.name.endsWith('.yml') &&
      !['folder.yml', 'opencollection.yml'].includes(entry.name)
      ? [filename]
      : [];
  });
}

function normalizeOperation(method, url) {
  let pathname = url.replace(/^\{\{baseUrl\}\}/u, '').split('?')[0];

  for (const [variable, parameter] of pathVariables) {
    pathname = pathname.replaceAll(`{{${variable}}}`, `{${parameter}}`);
  }
  pathname = pathname.replace(
    /\/discover\/(?:trending|new-movies|new-series|popular-movies|popular-series|cinema|coming-soon|streaming-movies|streaming-series)$/u,
    (match) =>
      `/discover/${discoverSections.has(match.split('/').at(-1)) ? '{section}' : match.split('/').at(-1)}`,
  );
  pathname = pathname.replace(
    /\/recommendations\/[^/]+$/u,
    (match) =>
      `/recommendations/${recommendationCategories.has(match.split('/').at(-1)) ? '{category}' : match.split('/').at(-1)}`,
  );
  pathname = pathname.replace('/ratings/movie/', '/ratings/{mediaType}/');
  pathname = pathname.replace(
    /\/api\/v1\/movies\/-\d+$/u,
    '/api/v1/movies/{id}',
  );

  return `${method.toUpperCase()} ${pathname}`;
}

function checkCollection(
  collectionPath = collection,
  expectedOperations = expected,
) {
  const environmentsPath = path.join(collectionPath, 'environments');
  const environments = new Map();

  for (const filename of readdirSync(environmentsPath).filter((entry) =>
    entry.endsWith('.yml'),
  )) {
    let environment;

    try {
      environment = YAML.parse(
        readFileSync(path.join(environmentsPath, filename), 'utf8'),
      );
    } catch (error) {
      throw new Error(
        `${filename} has malformed environment YAML: ${error.message}`,
      );
    }

    environments.set(
      path.basename(filename, '.yml'),
      new Set((environment?.variables ?? []).map(({ name }) => name)),
    );
  }

  const actual = new Set();
  const diagnostics = [];

  for (const filename of requestFiles(collectionPath)) {
    const relative = path.relative(collectionPath, filename);
    let request;

    try {
      request = YAML.parse(readFileSync(filename, 'utf8'));
    } catch (error) {
      diagnostics.push(`${relative} has malformed YAML: ${error.message}`);
      continue;
    }

    const method = request?.http?.method;
    const url = request?.http?.url;

    if (
      typeof request?.info?.name !== 'string' ||
      !request.info.name.trim() ||
      typeof request.info.description !== 'string' ||
      !request.info.description.trim() ||
      typeof method !== 'string' ||
      !method.trim() ||
      typeof url !== 'string' ||
      !url.trim()
    ) {
      diagnostics.push(`${relative} is missing request metadata`);
      continue;
    }

    if (
      !Number.isInteger(request.settings?.timeout) ||
      request.settings.timeout < 1
    ) {
      diagnostics.push(`${relative} must set a positive request timeout`);
    }

    const variables = [
      ...JSON.stringify(request).matchAll(/\{\{([^{}]+)\}\}/gu),
    ].map(([, variable]) => variable);
    const unresolved = [...new Set(variables)].flatMap((variable) =>
      [...environments]
        .filter(([, names]) => !names.has(variable))
        .map(([name]) => `${variable} (${name})`),
    );

    if (unresolved.length) {
      diagnostics.push(
        `${relative} uses request variables missing from environments: ${unresolved.join(', ')}`,
      );
    }

    const pathname = url.replace(/^\{\{baseUrl\}\}/u, '').split('?')[0];
    const missingPathVariables = [...pathname.matchAll(/\{\{([^{}]+)\}\}/gu)]
      .map(([, variable]) => variable)
      .filter((variable) => !pathVariables.has(variable));

    if (missingPathVariables.length) {
      diagnostics.push(
        `${relative} has unmapped path variables: ${missingPathVariables.join(', ')}`,
      );
    }

    actual.add(normalizeOperation(method, url));
  }

  const missing = [...expectedOperations].filter(
    (operation) => !actual.has(operation),
  );
  const removed = [...actual].filter(
    (operation) => !expectedOperations.has(operation),
  );

  if (missing.length)
    diagnostics.push(`Missing Bruno operations: ${missing.join(', ')}`);
  if (removed.length)
    diagnostics.push(`Undocumented Bruno operations: ${removed.join(', ')}`);

  if (diagnostics.length) {
    throw new Error(diagnostics.join('\n'));
  }

  return actual.size;
}

function main() {
  const args = process.argv.slice(2);

  if (
    args.length > 0 &&
    (args.length !== 2 || args[0] !== '--collection' || !args[1])
  ) {
    throw new Error('Usage: bruno-contracts.cjs [--collection <directory>]');
  }

  const count = checkCollection(args[1] ? path.resolve(args[1]) : collection);
  console.log(
    `Bruno contract inventory: ${count}/${expected.size} operations covered.`,
  );
  console.log(
    'Inventory coverage checks route methods and paths; it does not validate request or response schemas.',
  );
  console.log(
    'Intentional OpenAPI exclusion: GET /api/health is a deployment alias; it is covered by Bruno separately.',
  );
}

module.exports = { checkCollection, normalizeOperation };

if (require.main === module) main();
