# @papit/create

Scaffolds papit packages, components and monorepo projects from templates, interactively or through flags. Run it inside a papit workspace to add a package or component, or outside one to start a new project.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-cli-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/create.svg?logo=npm)](https://www.npmjs.com/package/@papit/create)

---

# Installation

No install needed:

```bash
npm create @papit
```

It also installs as a dev dependency with the `papit-create` bin:

```bash
npm install -D @papit/create
```

# Usage

Pick a runner from a menu:

```bash
npm create @papit
```

Go straight to a runner (npm needs the `--` to pass the flags on):

```bash
npm create @papit -- --package
npm create @papit -- --component
npm create @papit -- --project
```

The papit repo root wires it up as `npm run create`:

```json
{
  "scripts": {
    "create": "npm create @papit -- --package --html-prefix=pap"
  }
}
```

Fully non-interactive, from inside a workspace:

```bash
npm create @papit -- --package=node --name=my-tool --description="Does a thing." --agree
```

Add `--destination=<folder>` to skip the folder menu too.

A new project without a single prompt (`--destination` must be empty or missing; it is never removed):

```bash
npm create @papit -- --project --name=my-project --description="My things." --destination=./my-project --repository=https://github.com/me/my-project
```

Outside a papit workspace, it always runs the project runner.

A project is `standard` or a `game`. A menu asks which, unless a flag says it:

```bash
npm create @papit -- --game
npm create @papit -- --standard
```

# CLI flags

| Flag | Runner | Description |
| --- | --- | --- |
| `--package[=<template>]` | all | Run the package runner. With a value, it's the template too (`browser`, `game`, `node`, `theme`, `web-component` or a custom one). |
| `--component` | all | Run the component runner. |
| `--project` | all | Run the project runner. |
| `--standard`, `--game` | all | Run the project runner with that template. Without one a menu asks, or it's `standard` when `--destination` is given. |
| `--showcase` | all | Run the showcase runner: writes the showcase site folder (see below). |
| `--<custom>` | all | Run a custom runner from `bin/runners/<custom>/`. |
| `--type=<template>` | package, component | Template to use, when `--package` has no value. |
| `--name=<name>` | package, component, project | Name. Spaces and `-` separate words: `my button` becomes `my-button` / `MyButton`. |
| `--description=<text>` | package, project | Description for `package.json` and the README. |
| `--html-prefix=<prefix>` | package, component | Tag prefix for web components (`pap` gives `pap-<name>`). Falls back to the package's then the root's `papit.htmlprefix`, otherwise prompts. |
| `--agree` | package, component | Yes to everything: folder creation, git commit and `npm install`. |
| `--commit` | package, component | Commit the result without asking. |
| `--install` | package | Run `npm install` without asking. |
| `--yes` / `--no` | package | Answer the commit and install questions. |
| `--destination=<path>` | package, project | Package: folder the package goes in (`<path>/<name>`), created if missing, no menu. Project: the project folder itself; no confirms, and it fails if the folder isn't empty. Relative to the current directory. |
| `--output=<path>` | showcase | Site folder, emptied first. Default `showcase` at the workspace root. |
| `--type=<types>` | showcase | Only packages of these `papit.type`s, comma separated (`--type=web-component,theme`). |
| `--views-only` | showcase | Skip packages without a `views/` folder. |
| `--include=<globs>` / `--exclude=<globs>` | showcase | Path globs relative to `packages/`, comma separated or repeated. `*` stays in one folder, `**` spans folders, a plain folder keeps everything in it. |
| `--view-filter=<views>` | showcase | Only these views, in this order. Default: every view, `showcase` first. |
| `--no-analyse` | showcase | Don't run each package's `analyse` script first. |
| `--docs=<folder>` / `--no-docs` | showcase | Markdown documentation shown in its own sidebar section. Default `docs` at the workspace root, when it exists. |
| `--location=<path>` | project | Where to create the project. Default: prompted, then `<path>/<name>`. |
| `--repository=<url>` | project | Repository for the root `package.json` and the README logo. Default `https://github.com/$USER/<name>`. |
| `--license=<id>` | project | License for the generated `package.json`s. Default `MIT`. |
| `--skip-git` | project | Don't `git init` and commit. |
| `--verbose`, `--debug` | all | Log levels, see [@papit/arguments](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/arguments). |

# Runners

## package

1. Pick or create a folder under `packages/` (`--agree` skips the creation confirm), unless `--destination` names it.
2. Pick a template, unless `--package=<template>` or `--type` names one.
3. For a web component, settle the html prefix. When the root has none, it offers to save yours as the root's `papit.htmlprefix`.
4. Ask for name and description. The name must not already exist in the workspace (`<scope>/<name>`).
5. Copy the template into `<folder>/<name>` and replace the [template variables](#template-variables). `.gitkeep` files are dropped.
6. Run the component runner for a first component with the package's own name, using the component template of the same type.
7. Install and commit (`add: <scope>/<name> package`), when agreed.

## component

Adds a component to the package you're in. The template is the package's `papit.type`, then `--package` / `--type`, otherwise prompted. It registers the component under `papit.components` in the package's `package.json`, then copies each top-level template folder:

| Template folder | Goes to |
| --- | --- |
| `src` | `src/` when it's empty, otherwise `src/components/<name>/` |
| `tests`, `views`, others | `<folder>/<name>/` |

The first component of a new package lands directly in `src/` and in `views/experiment/`. Commits as `add: <name> component` when agreed.

## project

Creates a new papit monorepo from the [project template](#project-template), with the [game template](#game-project-template) over it when that's picked: prompts for name, description and location, asks before replacing an existing folder (with `--destination`: no prompts, and a non-empty folder is an error), copies the template, renames its `gitignore` to `.gitignore`, then `git init`, commits (`init: <name> initialized`) and runs `npm install`. The root package is named `@<name>/root`, with `repository.url` set from `--repository`.

## showcase

Writes a static site that browses the workspace, rendered by [`<pap-showcase>`](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/pages/showcase):

1. Select packages in the `@<scope>` (filters above; `papit.skip` packages are left out).
2. Run `npm run analyse` in each package that has the script, a few at a time (a failure is a warning), unless `--no-analyse`.
3. Empty `--output`, copy `asset/showcase-templates/global` into it and the root README.
4. Per package, copy `views/` → `packages/<path>/view/`, media, fonts and translations from `asset/` → `packages/<path>/files/`, `README.md` and `analyse.json`. `views` and `asset` are renamed because `@papit/static` skips folders with those names.
5. Copy the docs folder to `docs/`.
6. Write `manifest.json`: name, description, version, repository, licence, languages, the docs tree, the package tree and one entry per package (url, tabs, views, assets, translations, workspace dependencies).

Urls, tabs and iframes are set under `papit.showcase` in the root and package `package.json`, see [@papit/showcase](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/pages/showcase#tabs).

```bash
npm create @papit -- --showcase --type=web-component        # only UI components
npx @papit/static --target=showcase --output=dist --skip-errors   # add --base=/<repo>/ for a GitHub project page
```

In the papit repo and in projects made with `--project`, `npm run showcase` runs both steps (`bin/showcase.mjs`) and writes the site to `./showcase`.

## Custom runners

Any folder in `<workspace-root>/bin/runners/` with a `runner.js` becomes a runner, listed in the menu and selectable as `--<folder>`. The names `package`, `component`, `project` and `showcase` are taken.

```js
// bin/runners/release-notes/runner.js
import { Arguments } from "@papit/arguments";
import { Information } from "@papit/information";

export default async function () {
    console.log(Information.root.location, Arguments.string("since"));
}
```

The default export is called with no arguments. Read flags and the workspace through [@papit/arguments](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/arguments) and [@papit/information](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/information).

## Custom templates

| Location | Requirement |
| --- | --- |
| `bin/runners/package/<template>/` | Must contain a `package.json`. |
| `bin/runners/component/<template>/` | Top-level folders are copied as in the [component runner](#component). |

They're listed next to the built-in ones and selected by name. The project runner has no custom templates.

## Template variables

Replaced in every file that's copied, in your own templates too.

| Variable | Value | Runners |
| --- | --- | --- |
| `VARIABLE_NAME` | Name without scope, in a project `@<name>/root` | all |
| `VARIABLE_FULL_NAME` | Name with scope | package, component |
| `VARIABLE_CLASS_NAME` | Class name | package, component |
| `VARIABLE_HTML_NAME` | Tag name, prefix included | package, component |
| `VARIABLE_HTML_PREFIX` | The prefix alone | package |
| `VARIABLE_DESCRIPTION` | Description | package, project |
| `VARIABLE_LAYER_FOLDER` | Name of the layer's folder | package |
| `VARIABLE_LOCAL_DESTINATION` | Path of the package in the repo | package |
| `VARIABLE_LOGO` | URL of the logo | package, project |
| `VARIABLE_PROJECTLICENSE` | License, `MIT` by default | package, project |
| `VARIABLE_GITHUB_REPO` | Repository URL | package, project |
| `VARIABLE_USER` | Your user name | package, project |
| `VARIABLE_SCOPE`, `VARIABLE_TITLE` | `@<name>`, and the project's name | project |

# Package templates

Every package template has `package.json`, `README.md`, `tsconfig.json`, `tsconfig.prod.json`, `.gitignore` and `asset/translations/en.json`. Scripts include `build` (`npx @papit/build`), `test`, `start` and `component`.

| Template | `papit.type` | Gets |
| --- | --- | --- |
| `browser` | `browser` | Playwright tests, `asset/icons`, `asset/images`. |
| `game` | `game` | Playwright tests, `views/`, `asset/models`, `asset/textures`. |
| `node` | `node` | `node:test` tests (`npm test`, `npm run test:only`), `npm start` builds and runs `lib/bundle.js`. |
| `theme` | `theme` | Ships `lib/theme.css` as the package export. Playwright tests. No build script. |
| `web-component` | `web-component` | Playwright tests, `views/`, `@papit/web-component` as a dependency, `papit.htmlprefix`. |

## web-component

On top of the above, a web component package gets:

- `"analyse": "npx @papit/analyse"`, which writes `analyse.json` (see [@papit/analyse](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/analyse))
- `"generate:react": "npx @papit/react"`, which writes `src/react-wrapper.tsx` (see [@papit/react](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/react))
- `react` `^19` as an optional peerDependency, tsconfig `"jsx": "react-jsx"` and `paths` mapping the package's own name to `./index`

The `./react` export isn't in the template. Add it by hand once `src/react-wrapper.tsx` has been generated, so the import path is `@papit/<name>/react`:

```json
"./react": { "import": "./lib/react-wrapper.js", "types": "./lib/react-wrapper.d.ts" }
```

Without the file, `@papit/bundle-js` would build that entry from `src/index.ts` instead.

# Component templates

One per package type, each filled in with the component's name:

| Template | `src` | `tests` | `views` |
| --- | --- | --- | --- |
| `browser` | `component.ts`, `index.ts`, `types.ts` | Playwright `unit.test.ts`, `snapshot.test.ts`, test page | demo page |
| `game` | `component.ts`, `index.ts`, `types.ts` | Playwright `unit.test.ts`, `snapshot.test.ts`, test page | demo page |
| `node` | `component.ts`, `index.ts`, `types.ts` | `unit.test.js` | none |
| `theme` | `theme.css` | Playwright `unit.test.ts`, `snapshot.test.ts`, test page | demo page |
| `web-component` | a `CustomElement` class, `style.css`, `types.ts`, `index.ts` that defines `<prefix>-<name>` | Playwright `unit.test.ts`, `snapshot.test.ts`, test page | demo page |

# Project template

A root `package.json` with npm workspaces (`packages/**/*`, excluding `asset/` and `dist/` folders) and these scripts:

| Script | Runs |
| --- | --- |
| `analyse` | Every workspace's `analyse` script (`npm run analyse --workspaces --if-present`). |
| `build` | `npx @papit/build` |
| `test` | `node bin/test.mjs`, every package's `npm test`. With `--ci`, only the new packages. |
| `publish` | `node bin/publish.mjs`, every version npm doesn't have yet. |
| `start` | `npx @papit/server --serve --info` |
| `create` | `npm create @papit -- --package` |
| `clean` | `node bin/clean.mjs` |
| `version:reset`, `version:sync` | `npx @papit/version --reset` / `--sync` |

devDependencies: `@papit/build`, `@papit/bundle-js`, `@papit/bundle-ts`, `@papit/server`, `@papit/create`, `@papit/version`, `@papit/arguments`, `@papit/terminal`, `@papit/information`, `@papit/analyse`, `@papit/react`, `esbuild` and `typescript`. A project that uses `generate:react` adds `react` and `@types/react` as root devDependencies itself.

Also included: `.gitignore` (ignores `packages/**/lib/`, `packages/**/dist/` and the generated `packages/**/analyse.json`; shipped as `gitignore` because npm never publishes `.gitignore` files), GitHub workflows for pull requests, publishing and a shared Playwright cache, `.vscode` settings, `.nvmrc`, `bin/` helpers and an example custom runner in `bin/runners/example-runner/`.

`.claude/skills/papit/SKILL.md` points Claude Code at the [papit skill](https://github.com/onkelhoy/papit/blob/main/.claude/skills/papit/SKILL.md): reuse papit, no other dependencies, how to branch and commit.

# Game project template

`--game` gives the structure of a game project. Every package is an empty stub, only `app` opens a canvas with [@papit/game-engine](https://github.com/onkelhoy/papit/tree/main/packages/game/engine). The packages are private, so they aren't published to npm.

```
packages/
  app/                  the game itself, puts the rest together
  media/                shared images, models and textures
  audio/
    sound/
  game/
    terrain/
    props/
    effects/
    character/
      rig/
      character/
      player/
  network/
    session/            only for what @papit/game-network doesn't do
  ui/
    atoms/              menu-button
    molecules/          menu-panel
    menus/              main-menu, pause-menu, settings-menu
```

It adds and changes these scripts:

| Script | Runs |
| --- | --- |
| `start` | The game, with live reload |
| `site` | `node bin/site.mjs`, the game on `/` and every package on `/showcase/`, into `packages/app/dist` with [@papit/static](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/static). The `pages` workflow deploys it to GitHub Pages. |

The files are in `asset/game-project-template/`, copied over the [project template](#project-template). They also know `VARIABLE_SCOPE` (`@<name>`) and `VARIABLE_TITLE` (the project's name).

# API

The CLI is the main surface. One helper is exported:

## getLogoURL

```ts
getLogoURL(repository: string): string
```

Logo URL for a repository URL. GitHub (`git+https://github.com/acc/repo.git`, `https://github.com/acc/repo`, `git@github.com:acc/repo.git`) gives `https://raw.githubusercontent.com/acc/repo/refs/heads/main/asset/logo.svg`; other hosts give `<repo>/blob/main/asset/logo.svg`.

```js
import { getLogoURL } from "@papit/create";
```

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

- [@papit/information](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/information)
  Finds the workspace root, its scope and existing packages.
- [@papit/arguments](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/arguments)
  Parses the flags.
- [@papit/build](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/build)
  Builds the packages it creates.
- [@papit/analyse](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/analyse)
  Behind the web component template's `analyse` script.
- [@papit/react](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/react)
  Behind the web component template's `generate:react` script.
