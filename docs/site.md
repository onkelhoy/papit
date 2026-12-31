# The site

Every papit project can publish itself on GitHub Pages: plain files, built from what's already in the packages.

| Project | `/` | `/showcase/` |
| --- | --- | --- |
| papit, standard project | The showcase | |
| Game project | The game | The showcase |

## Build it

```bash
npm run showcase                      # into ./showcase
npm run showcase -- --no-analyse      # faster, keeps the existing analyse.json files
cd showcase && python3 -m http.server 8000
```

Two tools do the work. [create](../packages/runtime/cli/create/README.md#showcase) collects the packages into one folder, and [static](../packages/runtime/cli/static/README.md) turns it into files any host can serve.

In a game project `npm run site` builds the game and the showcase together, into `packages/app/dist`.

## What each package gets

| Tab | Comes from |
| --- | --- |
| Showcase | `views/showcase.md` and the options in `analyse.json` |
| Docs | `README.md` |
| Interactive | `analyse.json`, with the class's `@example` as the sample |
| Assets | `asset/` |
| Translations | `asset/translations/` |
| Experiment | `views/experiment/` |

A tab without content isn't shown. The files in `docs/` become the guides in the sidebar.

## Make it yours

Name, colour, logo, introduction, sidebar folders and urls are set under `papit.showcase` in the root `package.json`:

```json
"papit": {
    "showcase": {
        "title": "My things",
        "color": "#efa527",
        "logo": "asset/logo.svg",
        "introduction": "asset/introduction.md"
    }
}
```

Every option is in [@papit/showcase](../packages/web/design-system/pages/showcase/README.md#sidebar-and-brand).

## Put it online

1. In the GitHub repository, set Settings → Pages → Source to "GitHub Actions".
2. Push to `main`. The `pages` workflow builds and deploys it, and works out the base path itself.

A package that fails to build doesn't stop the deploy.

In the papit repository, check the result first. This opens every page the way GitHub serves it and fails on empty pages and errors:

```bash
npm run showcase:check
```
