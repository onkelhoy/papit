# Anatomy of a package

A package is self-contained: its code, demos, tests, translations and documentation are in one folder, and it's published on its own. `npm run create` makes the structure.

```
switch/
  src/
    index.ts           what the package exports, registers the element
    component.ts       the class
    types.ts           public types
    style.css          imported as a stylesheet by the component
    components/<name>/ further components of the same package
    react-wrapper.tsx  generated
  asset/               what the package ships: translations, icons, images
  views/
    experiment/        a demo page: index.html, main.js, style.css, public/
    showcase.md        its texts on the site
  tests/
    playwright.config.ts
    switch/            index.html, main.js, unit.test.ts
  README.md
  package.json
  tsconfig.json
```

Generated and not in git: `lib/` (the build), `.temp/` (its cache) and `analyse.json`.

## Types

`papit.type` in the `package.json` tells the tools what they're dealing with.

| Type | For | Tests | Demo pages |
| --- | --- | --- | --- |
| `web-component` | Custom elements | Playwright | yes |
| `browser` | Code that needs a browser, without elements | Playwright | when seeing it helps |
| `game` | Things drawn on a canvas | Playwright | yes, in an iframe on the site |
| `theme` | CSS only | Playwright | yes |
| `node` | Tools, and pure logic that runs anywhere | `node:test` | when seeing it helps |

## package.json

The `papit` field holds the settings:

| Field | Description |
| --- | --- |
| `type` | One of the types above, or a record of entry name to platform |
| `main` | The name of the main component |
| `components` | Registered components, kept up to date by `create` |
| `htmlprefix` | Tag prefix, `pap` gives `pap-switch` |
| `priority` | Builds before everything else, in this order |
| `skip` | Leaves the package out of everything: build, tests, version bumps and the site |
| `showcase` | Tabs and iframes on the site, see [@papit/showcase](../packages/web/design-system/pages/showcase/README.md#tabs) |

`exports` decides what gets built. Each path in `lib/` maps to the same path in `src/`, and `"."` maps to `src/index.ts`.

Dependencies inside papit use exact versions, which [version](./releasing.md) keeps in sync. A new project uses `*`.

## Scripts

| Script | Does | In |
| --- | --- | --- |
| `build` | Bundles `src/` and its types into `lib/` | all but `theme` |
| `start` | Serves the package, rebuilds and reloads on change. A `node` package builds and runs instead | all |
| `test`, `test:chrome` | Every browser, or only Chromium. A node package only has `test` | all |
| `component` | Adds a component to the package | all |
| `analyse` | Writes `analyse.json`, the API behind the site's tables and playground | `web-component` |
| `generate:react` | Writes `src/react-wrapper.tsx` | `web-component` |
| `preversion`, `postversion` | Run by `npm version`, see [Releasing](./releasing.md) | all |

## A component

A class that extends `CustomElement`, with a template and a stylesheet:

```ts
import { CustomElement, html, property } from "@papit/web-component";
import sheet from "./style.css" with { type: "css" };

export class Greeting extends CustomElement {
    static sheet = sheet;

    @property({ rerender: true }) name = "you";

    render() {
        return html`<p>Hello ${this.name}</p>`;
    }
}
```

`src/index.ts` exports the class and registers the tag, so importing the package is all a page has to do. Decorators, templates and lifecycle are in [@papit/web-component](../packages/web/engines/web-component/README.md).

## React

`npm run generate:react` turns each element into a typed React component. Add the export once, by hand:

```json
"./react": {
    "import": "./lib/react-wrapper.js",
    "types": "./lib/react-wrapper.d.ts"
}
```

The file is generated again on every run. Remove its marker line to take it over, then it's left alone.

## Demos and tests

A folder in `views/` is a plain page with an `index.html`. Files only that demo needs go in its `public/`. What the package ships goes in `asset/`.

Tests say what the package promises: roles, keys, form values, results. For pure logic they come first. They import the package by name, so they test the built `lib/`.
