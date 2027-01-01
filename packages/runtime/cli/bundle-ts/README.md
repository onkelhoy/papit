# @papit/bundle-ts

Rolls a package's TypeScript declarations up into one .d.ts file per entry point, and skips the work when no source file has changed since the last run.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-cli-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/bundle-ts.svg?logo=npm)](https://www.npmjs.com/package/@papit/bundle-ts)

---

# Installation

```bash
npm install @papit/bundle-ts typescript
```

`typescript` is a peer dependency. Most packages never call this directly: `npx @papit/build` runs it for every package whose tsconfig has `declaration: true`.

# Usage

Roll up the declarations of the package in the current folder:

```js
import { tsBundle } from "@papit/bundle-ts";

const result = await tsBundle(new Set(), process.cwd());

if (result === "skipped") console.log("nothing changed");
else if (result) result.forEach(e => console.error(e.input, e.logs));
```

With package.json `"types": "./lib/bundle.d.ts"` and `src/index.ts` exporting `hello`, `lib/bundle.d.ts` ends up as:

```ts
export declare const hello: (n: string) => string;

export { }
```

Build explicit entries instead of the ones in package.json:

```js
await tsBundle(new Set(["force"]), process.cwd(), {
    entryPointsArray: [{ input: "/abs/pkg/src/index.ts", output: "/abs/pkg/lib/bundle.d.ts" }],
});
```

# API

### `tsBundle`

```ts
function tsBundle(
    args: { has(key: string): boolean },
    location: string,
    options?: Partial<{
        tsconfig: ts.ParsedCommandLine,
        entryPoints: ReturnType<typeof getEntryPoints>,
        entryPointsArray: { input: string, output: string, name?: string }[],
        packageJSON: PackageJson,
    }>,
): Promise<"skipped" | Array<{ input: string, logs: string[] }> | undefined>
```

Emits declarations for every file under `src/` into `.temp/ts-bundle`, then rolls each `types` entry up into its output file. A `.ts` or `.tsx` source maps to its emitted `.d.ts`. Resolves `"skipped"` when nothing changed and every output exists, the entries that failed, or `undefined` on success. On a TypeScript emit error (with `noEmitOnError`, any type error) it prints the diagnostics and resolves every entry with them as `logs`.

Entry points come from package.json through `getEntryPoints` in `@papit/bundle-js`, the same way the JavaScript bundle finds them. `options` lets a caller skip reading them again.

Every entry except the main one (`bundle`) also keeps the package's own name external, so an extra entry like `./react` that imports `@papit/x` gets `import { X } from "@papit/x"` instead of a copy of the class, which wouldn't be assignable to the real one.

The entry file's own top-level `declare module "x" { ... }` and `declare global { ... }` blocks are kept. That's how a React wrapper's `JSX.IntrinsicElements` reach consumers. Those in other files are left out.

# More than one entry

What two or more entries share is declared once, in a `common.d.ts` beside the first entry's output, and the entries import it. So a class exported from both is the same type in both.

```
lib/bundle.d.ts   import { Box } from './common.js'; export { Box }
lib/extra.d.ts    import { Box } from './common.js'; export { Box }
lib/common.d.ts   export declare class Box { ... }
```

- There is no common file with a single entry, or when nothing is shared.
- It can hold names the package doesn't expose. The entries don't export those, and package.json `exports` keeps the file itself out of reach.
- It becomes `common_2.d.ts` when an entry already has the name.
- `@papit/bundle-js` does the same for the JavaScript, for entries on the same platform.

# What ends up in the file

- Only what the exports need, directly or through another type. Packages stay imports.
- Two things with the same name become `Options` and `Options_2`. The same happens when a name would shadow a global the file uses, or a type parameter. The exported name never changes.
- `export type { X }` of a class stays type-only.
- `export * as ring from "./ring"` becomes `declare namespace ring { export { ... } }`.
- `export =` and `import x = ...` are not supported, and fail the entry with a message.

# Flags

The `args` passed in are checked for these keys:

| Flag | Effect |
| --- | --- |
| `force`, `f` | build even when nothing changed |
| `dev` | also emit declaration maps |
| `prod` | use tsconfig.prod.json when it exists |

# Design notes

- The roll-up needs nothing but `typescript`. It follows names with the type checker and copies the emitted text, so declarations and their comments look the way TypeScript wrote them.
- Names are picked per file, and matched between files by where a declaration sits in the source, never by what it's called.
- Change detection shares `hasChanged` with `@papit/bundle-js`, stored as `.temp/mstime.papit-bundle-ts.json`.

# License

Licensed under the **@Papit License 1.0**
Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.

# Related

- [@papit/build](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/build) - runs this and `@papit/bundle-js` for every package
- [@papit/bundle-js](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/bundle-js) - the matching JavaScript bundler, and where entry points are resolved
