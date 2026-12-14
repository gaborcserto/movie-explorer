# Backend readability

Use with [code-readability](../SKILL.md) for NestJS and Node.js code. General
grouping rules and examples are in [TypeScript and React](typescript-react.md);
NestJS design belongs to [nestjs-development](../../nestjs-development/SKILL.md).

- Keep class fields, constructor injection and methods visually distinct. Use
  one blank line between methods, with decorators and explanatory comments
  attached to the member they describe. Do not reorder members, change
  visibility or convert constructor parameter properties as formatting.
- Keep thin controllers and service delegation compact. Separate validation,
  integration requests, mapping and responses inside larger methods when they
  are distinct phases. Do not create helper methods just to shorten a block.
- Keep each DTO property's validation, transformation and Swagger decorators
  together and separate property groups with one blank line. Preserve decorator
  order, initializers, defaults and emitted runtime metadata.
- Public methods often precede private helpers in new code; preserve existing
  member order during formatting. Do not normalize return annotations or async
  signatures as a visual change.
- In provider code, keep request inputs together and separate them from
  response mapping and errors. Retain exception types, sensitive-data
  boundaries, timeouts, retry behavior, caching and logging.
- A provider or mapper that grows past the module review signal usually mixes
  request construction, response validation, mapping and error translation.
  Review those responsibilities before adding more; split along an existing
  mapper/provider seam rather than inventing a new layer.
- Group fixture fields by meaning only where member order is safe; otherwise
  keep the existing order. Do not move test setup into production code.

Before:

```ts
public findOne(id: number) {
  return this.provider.findOne(id);
}
public findRelated(id: number) {
  return this.provider.findRelated(id);
}
```

After:

```ts
public findOne(id: number) {
  return this.provider.findOne(id);
}

public findRelated(id: number) {
  return this.provider.findRelated(id);
}
```

Within a method, a guard, request setup, external operation and final return
can be separated without changing their order:

```ts
async findMovie(id: number) {
  if (!id) {
    return undefined;
  }

  const options = this.createOptions();

  return this.provider.findOne(id, options);
}
```
