# TypeScript, JavaScript and React

Examples for the rules in [code-readability](../SKILL.md). They illustrate
choices, not mandatory abstractions or universal blank-line insertion.

## Logical grouping

### Declarations, control flow and returns

Separate a function-valued declaration from preceding setup, and keep related
non-function declarations together:

```ts
const firstName = 'John';
const lastName = 'Doe';
const fullName = `${firstName} ${lastName}`;

const calculate = () => fullName.length;
```

Separate independent validations or operations; keep a cohesive
initialization group together:

```ts
const identityMatches = validateIdentity(value);

const validSnapshot = validateSnapshot(value);

return identityMatches && validSnapshot;
```

Leave one blank line between a completed declaration group and the control flow
that starts the next operation, and before a return that follows separate work.
ESLint's `padding-line-between-statements` requires at least one line for these
selectors; formatting and review keep it to exactly one and judge coupling.

```ts
let imdb: RatingResult;

if (!this.omdb.enabled) {
  imdb = { status: 'unavailable', reason: 'not-configured' };
}

return { tmdb, imdb };
```

Within longer functions, separate a guard from the successful path, setup from
an error-handled request, and the final result. Keep `catch`/`finally` attached:

```ts
async function loadMovie(id: number) {
  if (!id) {
    return undefined;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    const response = await fetch(movieUrl(id), { signal: controller.signal });

    if (!response.ok) {
      throw new Error('Request failed');
    }

    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
```

Keep a state mutation with the branch that requires it, and group calculations
before the decision that uses them:

```ts
if (!points.current.has(event.pointerId)) {
  return;
}

points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

const [first, second] = [...points.current.values()];
const dx = first.x - current.x;
const dy = first.y - current.y;

if (Math.hypot(dx, dy) > threshold) {
  current.moved = true;
}
```

Separate reading/normalizing from persistence when they are distinct phases:

```ts
const filters = readFilters(params);
const normalized = normalizeFilters(filters);

saveFilters(normalized);

return normalized;
```

### Hooks, callbacks and effects

`useCallback` and function-producing `useMemo` count as function-valued
declarations. Keep ordinary value-producing `useMemo`, related `useState` and
`useRef` grouped. Unknown factory return types need review; do not guess from
names.

```tsx
function useExample(enabled: boolean) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    // Effect logic.
  }, [enabled]);

  const retry = useCallback(() => {
    // Retry logic.
  }, []);

  return { data, error, retry };
}
```

Inside an effect, separate the guard, the handler declaration, registration
and cleanup:

```tsx
useEffect(() => {
  if (!open) {
    return undefined;
  }

  const handlePointerDown = (event: PointerEvent) => {
    if (isOutside(event)) {
      closePanel();
    }
  };

  document.addEventListener('pointerdown', handlePointerDown);

  return () => document.removeEventListener('pointerdown', handlePointerDown);
}, [open, closePanel]);
```

### Component structure

A useful default for new code is router/context hooks, local state and refs,
derived values, existing memoized calculations, handlers, effects, early
returns, then JSX. Dependencies may justify another order; in existing
components add boundaries without reordering hooks or statements.

```tsx
const location = useLocation();
const [params, setParams] = useSearchParams();

const [open, setOpen] = useState(false);
const panelRef = useRef<HTMLDivElement>(null);

const filters = readFilters(params);
const normalized = normalizeFilters(filters);
```

Use semantic JSX blocks as landmarks. Preserve sibling order, fragments, prop
spread order, keys, whitespace-sensitive text and accessibility attributes. Do
not insert spacer nodes. Large JSX that still reads poorly is a candidate for a
separately justified component extraction, not a formatting change.

### Named event handlers

Move multi-statement handler logic into a named `handle` function; pass the
event when the handler needs it. Preserve propagation, `preventDefault()`,
callback order and keyboard/pointer behavior when extracting.

```tsx
const handleToggle = (
  event: MouseEvent<HTMLButtonElement>,
  collection: LibraryCollection,
) => {
  event.stopPropagation();
  toggle(media, collection);
};

return (
  <button onClick={(event) => handleToggle(event, collection)}>Toggle</button>
);
```

Avoid multi-step behavior directly in JSX:

```tsx
<button
  onClick={(event) => {
    event.stopPropagation();
    toggle(media, collection);
  }}
>
  Toggle
</button>
```

### Braced control flow

Add braces without changing the condition, body, `else` association or scope:

```ts
if (
  status !== 'loaded' ||
  (event.pointerType === 'mouse' && event.button !== 0)
) {
  return;
}
```

Do not add a lint rule or automated rewrite for this preference.

## Imports and modules

- Keep external and workspace-package imports in one block, including
  type-only ones, then relative imports after one blank line.
- Consolidate duplicate imports from one module when safe, keeping each name's
  type-only or runtime form:

  ```ts
  import { Inject, Injectable } from '@nestjs/common';
  import type {
    MovieDetails,
    MovieListResponse,
    MovieQueryParams,
  } from '@movie-explorer/contracts';

  import { MOVIE_PROVIDER, MovieProvider } from './movie-provider';
  ```

- Keep side-effect imports, stylesheets and setup in their execution order. Do
  not sort specifiers or add a sorting dependency.
- Separate top-level types, constants, helpers and exports by purpose. A useful
  default order is imports, types, constants, supporting functions, then the
  primary implementation; dependencies or framework rules may justify another.
  Keep small related constants or interface properties together, and preserve
  default/barrel export forms and object or array member order.
- Comments explain constraints or reasons. Keep lint directives and comments
  attached to their target.

## Choosing clearer constructs

Choose a construct when it makes the operation clearer. The array examples
assume dense arrays and side-effect-free callbacks; verify sparse-array,
early-exit and ordering behavior before converting existing loops.

Use `switch` for one value against fixed alternatives; keep `if` for ranges and
compound predicates:

```ts
switch (status) {
  case 404:
    return 'not-found';
  case 429:
    return 'rate-limited';
  default:
    return 'http';
}
```

Use the array method that answers the actual question:

```ts
const titles = movies.map((movie) => movie.title);
const adults = people.filter((person) => person.age >= 18);
const match = movies.find((movie) => movie.id === id);
const hasUnavailable = sections.some(
  (section) => section.status === 'unavailable',
);
const allReady = tasks.every((task) => task.ready);
const tags = groups.flatMap((group) => group.tags);
const uniqueIds = [...new Set(ids)];
```

Do not use `filter()[0]` where `find` expresses the intent, `reduce` for
filtering or multi-branch mutation, or chained passes solely to avoid a clear
loop.

Use `?.` and `??` for nullish values, after checking falsy semantics: `0`,
`false` and `''` trigger `||` but not `??`.

```ts
const title = movie?.title;
const page = query.page ?? 1;
```

Prefer explicit branches when choices nest or have different concerns:

```ts
if (!isMovie) {
  return personName;
}

return hasTitle ? title : 'Untitled';
```

## Simplification

Return directly when the intermediate adds nothing; local values are inferred:

```ts
// Before: const result: Movie = mapMovie(response); return result;
return mapMovie(response);
```

Reuse an existing contract instead of duplicating it, and do not wrap one call
in a helper that only renames it:

```ts
// Before: duplicates the cache lookup the provider already owns.
const cached = cache.get(id);
const movie = cached ?? (await provider.findOne(id));

// After: call the owner of that behavior.
const movie = await moviesService.findOne(id);
```

Split mixed responsibilities when validation detail obscures orchestration, not
because a function is long:

```ts
function parseLabel(raw: string): Label {
  const value: unknown = JSON.parse(raw);

  if (
    value === null ||
    typeof value !== 'object' ||
    !('title' in value) ||
    typeof value.title !== 'string'
  ) {
    throw new Error('Invalid label');
  }

  return { title: value.title };
}

async function importLabel(raw: string, save: (label: Label) => Promise<void>) {
  const label = parseLabel(raw);

  await save(label);

  return label;
}
```

## Type and async boundaries

`JSON.parse(raw) as Result` only asserts a shape. Narrow `unknown` and model
states with a discriminated union:

```ts
type Result = { status: 'ready'; title: string } | { status: 'empty' };

function titleOf(result: Result): string | null {
  return result.status === 'ready' ? result.title : null;
}
```

Return an existing promise instead of wrapping it, and keep `return await` where
cleanup must run after completion:

```ts
function load(get: () => Promise<string>) {
  // Unnecessary: return new Promise((resolve, reject) => get().then(resolve, reject));
  return get();
}

async function withResource<T>(acquire: () => Promise<Resource>, work: () => Promise<T>) {
  const resource = await acquire();

  try {
    return await work();
  } finally {
    await resource.release();
  }
}
```

Start independent requests together and keep dependent ones sequential:

```ts
const [movie, recommendations] = await Promise.all([
  getMovie(movieId),
  getRecommendations(movieId),
]);
```

## Node.js tooling

Root `scripts/*.cjs` are CommonJS run by Node and tested with `node:test`.
Preserve module format, side effects and startup order; do not convert module
systems to standardize appearance.
