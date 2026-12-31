# @papit/build

Bundles a papit package with esbuild and rolls up its type declarations. Reads the entry points from package.json, so most packages need no configuration.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-cli-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/build.svg?logo=npm)](https://www.npmjs.com/package/@papit/build)

---

# Installation

```bash
npm install @papit/build
```

Or use it directly without installing:

```bash
npx @papit/build
```

This is the **recommended usage**.

---

# Usage

Inside any package that follows the Papit conventions, simply run:

```bash
npx @papit/build
```

The build tool will:

1. Detect entry points automatically
2. Bundle JavaScript using **esbuild**
3. Generate and roll up TypeScript declarations using **TypeScript** and [@papit/bundle-ts](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/bundle-ts)
4. Respect `package.json` `exports`, `bin`, and custom entry definitions
5. Output files into `lib/`
6. Automatically handle CLI binaries (shebang + permissions)

---

# What gets built?

## JavaScript

- Bundled via **esbuild**
- Minified
- Output format is determined by:

  - `package.json → type` (`esm` or `cjs`)
  - `package.json → papit.type` (`node` or `browser`)

- External dependencies are automatically inferred from:

  - `dependencies`
  - `peerDependencies`

## TypeScript declarations

- Generated with `tsc --emitDeclarationOnly`
- Rolled up into a single `.d.ts` file per entry
- Powered by **@papit/bundle-ts**

---

# Entry points resolution

Every `main`, `types`, `entryPoints`, `bin` and `exports` path in the `package.json` is built. A path in `lib/` maps to the same path in `src/`, as `.ts`, else `.tsx`, else `src/index.ts`.

## Examples

### Using `exports`

```json
{
  "exports": {
    ".": {
      "import": "./lib/bundle.js",
      "types": "./lib/bundle.d.ts"
    }
  }
}
```

This will map to:

```
src/index.ts → lib/bundle.js
```

### CLI binaries

```json
{
  "bin": {
    "@papit/build": "./lib/bundle.js"
  }
}
```

The build tool will:

- Add the Node shebang automatically
- Ensure executable permissions
- Reinstall the bin when needed (non-CI only)

---

# CLI Flags

| Flag | Description |
| --- | --- |
| `--dev` | Development build: not minified, with source maps |
| `--prod` | Use `tsconfig.prod.json` |
| `--error` | Print why a package failed, and exit 1 if any package failed (including TypeScript errors) |
| `--info`, `--verbose` | More output |
| `--force`, `-f` | Build even when nothing changed |
| `--ci` | Don't relink changed bins, no `npm install` |
| `--no-install` | No `npm install` after a bin changed |

Which packages it builds follows the [flags of @papit/information](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/information#cli-flags): only the current one, or every package from the root. `--ancestors` adds what the package needs.

---

# Caching

A package is skipped when none of its source files changed since the last build. The times are kept in its `.temp/` folder. `--force` builds anyway.

---

# Requirements

- Node.js **>= 18**
- TypeScript project

---

# License

Licensed under the **@Papit License 1.0**
Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points:**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.
