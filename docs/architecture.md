# Architecture

papit is a set of small packages in one repository. Each is published on its own, and they build, serve, test and present themselves with each other.

## Why no dependencies

Every installed package is someone else's code in your project. So what ends up in a page is written here: the component engine, router, translations, game engine and math.

| Allowed from outside | Where | Why |
| --- | --- | --- |
| `typescript`, `esbuild` | build tools | Compiling and bundling |
| `chokidar` | `server` | Watching files |
| `ws` | `signal-server` | WebSockets in Node |
| `playwright` | tests | Real browsers |
| `react` | optional peer dependency | Only for the React wrappers |

None of them is part of what a browser package ships. A new one needs a strong reason.

The other half of the rule is to use web standards before inventing something: custom elements, `ElementInternals`, the Popover API, `light-dark()`, and the [WAI-ARIA patterns](https://www.w3.org/WAI/ARIA/apg/patterns/) for behaviour.

## The repository

```
packages/
  algorithms/    pure logic and math: vectors, intersections, graphs, random
  game/          engine, meshes, physics, audio, touch controls
  network/       WebRTC, its signal server, multiplayer for games
  runtime/       the command line tools, lexer and HTML parser
  web/
    engines/         web-component, the base of every element
    themes/          design tokens
    design-system/   the elements
    tools/           signals, translator, router, pixels
asset/           logo and the texts of the site
bin/             scripts behind the root's npm commands
docs/            these guides
```

[CATALOG](../.claude/CATALOG.md) has every package in one line. Look there before building something, it may exist.

## Layers

The design system started from [atomic design](https://atomicdesign.bradfrost.com/table-of-contents/), but a layer here is about dependencies, not size:

```
foundations → atoms → molecules → pages
```

| Layer | Holds | Example |
| --- | --- | --- |
| `1-foundations` | What the others are built from | `button`, `field`, `popover` |
| `atoms` | One control | `input`, `tabs`, `dialog` |
| `molecules` | Several working together | `sidebar`, `codeblock` |
| `pages` | A whole page | `showcase` |

A package depends on its own layer or the ones before it, never on a later one. That keeps the graph free of circles, which is what lets the build find an order.

## How the tools fit together

Everything starts from [information](../packages/runtime/cli/information/README.md). It reads each `package.json` and knows which package depends on which.

| Step | Tool | Uses the graph for |
| --- | --- | --- |
| Create | [create](../packages/runtime/cli/create/README.md) | Finding the workspace, avoiding a name that's taken |
| Build | [build](../packages/runtime/cli/build/README.md), with [bundle-js](../packages/runtime/cli/bundle-js/README.md) and [bundle-ts](../packages/runtime/cli/bundle-ts/README.md) | Build order |
| Develop | [server](../packages/runtime/cli/server/README.md) | The import map, and what to reload after a change |
| Describe | [analyse](../packages/runtime/cli/analyse/README.md), [react](../packages/runtime/cli/react/README.md) | Following a component's parents into other packages |
| Version | [version](../packages/runtime/cli/version/README.md) | Bumping everything that depends on a change |
| Publish a site | [static](../packages/runtime/cli/static/README.md) | Collecting the files each page needs |

So there is no central list of packages. A folder with a `package.json` in the workspace is enough to be built, served, tested and shown.

## One source for everything

Code, demos, tests, translations and documentation of a package live in its folder. The site is generated from those files, and so are the API tables, playgrounds and React wrappers. There is no second place to update.
