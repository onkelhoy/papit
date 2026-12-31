# Getting started

Three ways in: use a package, start a project, or work on papit itself.

## Use a package

Every package is on npm on its own. A component and the theme are enough for a page:

```bash
npm install @papit/button @papit/theme
```

```css
@import "@papit/theme";
```

```html
<script type="module">
    import "@papit/button";
</script>

<pap-button>Save</pap-button>
```

Importing a component registers its tag. In React, use the wrapper that comes with it:

```tsx
import { Button } from "@papit/button/react";

export const Save = () => <Button>Save</Button>;
```

Browsers can't resolve `@papit/button` by themselves. A bundler does it, and so does [@papit/server](../packages/runtime/cli/server/README.md) with an import map.

## Start a project

You need Node 22 or later.

```bash
npm create @papit -- --project
```

It asks for a type (`standard` or `game`), a name, a description and a folder. The result is a monorepo with npm workspaces, the papit tools, GitHub workflows and a showcase. Flags for running it without questions are in [@papit/create](../packages/runtime/cli/create/README.md).

| From the root | Does |
| --- | --- |
| `npm run create` | Adds a package: pick a folder and a template, then name and describe it |
| `npm run build` | Builds every package in dependency order, skips the unchanged ones |
| `npm start` | A server with a file explorer. In a game project it runs the game |
| `npm test` | Tests every package |
| `npm run showcase` | Builds a site of every package, see [the site](./site.md) |
| `npm run clean` | Removes build output and installs again |

## Work on a package

```bash
cd packages/<path to the package>
npm start
```

This opens a server on the first free port from 3000. Open `views/experiment` and edit: a change in `src/` rebuilds the package and reloads the page.

Tests run against the built `lib/`, so build first:

```bash
npm run build
npm run test:chrome   # web packages, one browser
npm test              # every browser, or node:test in a node package
```

Playwright needs its browsers once: `npx playwright install`.

What the files are for is in [Anatomy of a package](./package.md). Getting a version out is in [Releasing](./releasing.md).

## Work on papit itself

```bash
git clone https://github.com/onkelhoy/papit.git
cd papit
npm install
npm run build
```

papit builds itself with its own published tools. If they aren't installed, the build makes them from source first.

Branches, commits and pull requests follow [CONTRIBUTING](../CONTRIBUTING.md).
