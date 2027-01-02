# @papit/showcase

Site that shows a whole papit workspace: every package with its demos, docs, a live playground, assets and translations, generated from one manifest.json.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-pages-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/showcase.svg?logo=npm)](https://www.npmjs.com/package/@papit/showcase)

---

# Installation

```bash
npm install @papit/showcase
```

---

# Usage

From the workspace root:

```bash
npm run showcase                  # generate + publish → ./showcase
npm run showcase -- --no-analyse  # faster, reuses existing analyse.json files
cd showcase && python3 -m http.server 8000
```

Generate flags (`--type`, `--include`, `--docs`, …) go to `@papit/create`, `--base` goes to `@papit/static`. `.github/workflows/pages.yml` deploys it to GitHub Pages on every push to `main`, once Settings → Pages → Source is "GitHub Actions". In the papit repo `npm run showcase:check` then opens every page like Pages serves it and fails on errors.

The generated `index.html` is all it takes:

```html
<script type="module">
    import { translator } from "@papit/translator";
    import "@papit/showcase";

    translator.add({ id: "en", url: "/en.json" });
    translator.change("en");
</script>

<pap-showcase manifest="manifest.json"></pap-showcase>
```

Filters and the manifest format are documented in [@papit/create](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/create#showcase).

## Tabs

A pill below the banner shows `<tab> | <theme> <language>` and sticks to the top when you scroll past it; hovering, focusing or tapping the tab unfolds the others.

A new page slides in a little from where it lies: tabs from the side, packages from above or below. Between packages the banner stays, only what's in it changes. Not under `prefers-reduced-motion`.

| Tab | Content | Shown when |
| --- | --- | --- |
| `showcase` | a banner with a live sample, the texts of `views/showcase.md`, every option from `analyse.json`, how to use it and related packages. A `views/showcase` folder replaces the options; without elements the first view is shown. Links the other views as demos | it has views, elements or a story |
| `docs` | the README | always |
| `interactive` | a live playground with a control per property, and API tables | `analyse.json` has elements |
| `assets` | icons, images, audio, video and files, plus links to the packages it's built on | it ships any |
| `translations` | its texts in every language, editable, see [Translations](#translations) | it ships any |
| `experiment` | `views/experiment` | it has that view, and the showcase tab isn't showing it already |

A package changes this in its `package.json`:

```json
"papit": {
    "showcase": {
        "tabs": ["showcase", "docs", "gallery"],
        "frame": true,
        "variations": false
    }
}
```

| Option | Default | Description |
| --- | --- | --- |
| `tabs` | the ones above | Tabs in order. Any other name is a `views/` folder |
| `frame` | `true` for game packages and packages using one | Show views in an iframe instead of through the router: `true` or a list of view names. For pages that need a `document` of their own |
| `variations` | `true` | What's generated from `analyse.json`: a sample per option, only the `"example"` (for overlays), or `false` for the first view |

The playground's sample markup is the component's `@example`, or the bare tag.

## Story

Generated options show what a component can do, not why you'd want it. Write that in `views/showcase.md`: a tagline and a sample for the banner, then a section per `##`. Every html block is rendered live, and can use any package of the workspace.

````md
One loud button, the rest quiet.

```html
<pap-button>Get started</pap-button>
```

## Color that means something
Pair it with a clear label.
```html
<pap-button color="error">Delete</pap-button>
```
````

Text can have `[links](#/ui/button)`. Ids in the samples have to be unique on the page.

## Sidebar and brand

Set in the root `package.json`:

```json
"papit": {
    "showcase": {
        "groups": { "web/design-system/atoms": "ui/atoms" },
        "featured": ["ui"],
        "color": "#efa527",
        "logo": "asset/logo.svg",
        "title": "papIT",
        "slogan": "When you can't fix it, then pap it",
        "introduction": "asset/introduction.md",
        "about": "asset/about.md"
    }
}
```

| Option | Description |
| --- | --- |
| `groups` | Path prefix → sidebar folder, in the order they're listed. Urls stay the same |
| `featured` | Top folders that come first, each as a section of its own. The others are listed under "Packages" |
| `color` | Background of the banners and the active row, `--primary` without it. Text on it is dark or light by its lightness |
| `logo` | Image next to the name in the sidebar |
| `title` | Name of the site, the root package's without it |
| `description` | What search engines show, the root `package.json` description without one |
| `slogan` | Line below the name on the overview |
| `introduction` | Markdown file for the home page, the overview becomes its second tab |
| `about` | Markdown file for a page about who's behind it, linked in the sidebar and footer |

Both files are written like a [story](#story), starting with a `# title`. `{packages}` and `{components}` in them become how many there are.

## Routes

Routing is hash based, so any static host works.

| Hash | Page |
| --- | --- |
| `#/` | the introduction, or the overview without one |
| `#/overview` | overview of every package |
| `#/about` | the page set in `papit.showcase` |
| `#/docs` | the root README |
| `#/translations` | every package's translations in one table |
| `#/docs/<path>` | a markdown file from the docs folder, listed in its own sidebar section |
| `#/<group>` | overview of a group, e.g. `#/ui` |
| `#/<package>` | the package's first tab, e.g. `#/ui/switch` |
| `#/<package>/<tab or view>` | a tab, or one of its `views/` folders |

Package urls are their path below `packages/`, shortened by a prefix map in the root `package.json`. `*` is one folder, the longest prefix wins, and two packages on one url stop the build:

```json
"papit": { "showcase": { "urls": { "web/design-system/*": "ui", "algorithms/math/intersection": "math/collision" } } }
```

## Translations

`#/translations` has every package, a package's translations tab only its own. The table lists every key with a column per language. To add a language: export the CSV, add a column named after it (`sv-SE`), import it again, check the marked cells and download the JSON. The zip holds `<package>/translations/<language>.json`, ready for each `asset/translations/`. Nothing is uploaded.

---

# API

## pap-showcase

| Attribute | Property | Type | Default | Description |
| --- | --- | --- | --- | --- |
| `manifest` | `manifest` | `string` | `"manifest.json"` | URL of the manifest; package files resolve against its folder |
| — | `data` | `ShowcaseManifest` | — | the loaded manifest, can be set directly |
| — | `route` | `ShowcaseRoute` | `{}` | what the hash resolves to (read-only in practice) |

| Event | Description |
| --- | --- |
| `load` | the manifest has loaded |
| `route` | the hash resolved to a new route; `detail` is the route |

| Slot | Description |
| --- | --- |
| `theme` | replaces the theme picker in the pill |
| `language` | replaces the language picker in the pill |
| `footer` | replaces the default footer (version, repository, licence) |

## Pages

`pap-showcase-overview`, `pap-showcase-landing`, `pap-showcase-interactive`, `pap-showcase-assets` and `pap-showcase-translations` render the generated pages, `pap-showcase-story` the introduction and about page from their `src`. Each takes the package `entry`, the site `base` and, where it links to others, `packages`.

## Helpers

```ts
resolveRoute(hash: string, manifest?: ShowcaseManifest): ShowcaseRoute
href(url: string, page?: string): string         // "#/<url>/<page>"
flatten(json): Record<string, string>            // nested translations → dot keys, without meta
unflatten(values, shape?): Json                  // and back, nested like `shape`
toCSV(rows: string[][]): string                  // RFC 4180
parseCSV(text: string): string[][]               // also `;` and tab separated
zip(files: Record<string, string>): Blob         // uncompressed zip of text files
```

---

# License

Licensed under the **@Papit License 1.0**
Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.

---

# Related

- [@papit/create](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/create): generates the site folder and manifest
- [@papit/static](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/static): publishes it
- [@papit/router](https://github.com/onkelhoy/papit/tree/main/packages/web/tools/router): loads the package views
- [@papit/sidebar](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/sidebar), [@papit/treeview](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/treeview), [@papit/markdown](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/markdown), [@papit/theme-picker](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/theme-picker), [@papit/language-picker](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/language-picker)
