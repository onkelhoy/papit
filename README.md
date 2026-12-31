# @papit

Everything needed to build for the web, written from scratch and kept in one place: web components, a game engine, multiplayer, math, and the tools that build, serve and test them.

![papIT Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
![GitHub contributors](https://img.shields.io/github/contributors/onkelhoy/papit)
![GitHub Release Date](https://img.shields.io/github/release-date/onkelhoy/papit)
![GitHub code size in bytes](https://img.shields.io/github/languages/code-size/onkelhoy/papit)
![GitHub Repo stars](https://img.shields.io/github/stars/onkelhoy/papit)

**[See every package live](https://onkelhoy.github.io/papit/)** · [Figma](https://www.figma.com/design/axw69RwkUPkh5uW0kUvQu8/papit---WebComponents?node-id=1-3&t=9HXN5GBVYtbvCmi6-1)

## Why

- **No dependencies in your page.** Every installed package is a stranger's code. The few outside tools, like TypeScript and esbuild, stay in development.
- **Web standards first.** Custom elements that work in any framework, built on the WAI-ARIA patterns with WCAG as the goal.
- **Small packages.** Each is published on its own, so you take one button or the whole toolchain.

## Start

Use a component:

```bash
npm install @papit/button @papit/theme
```

```html
<script type="module">
    import "@papit/button";
</script>

<pap-button>Save</pap-button>
```

Or start a project with the whole setup:

```bash
npm create @papit -- --project
```

## What's inside

| Folder | Holds |
| --- | --- |
| [web](./packages/web) | [The component engine](./packages/web/engines/web-component/README.md), [the elements](./packages/web/design-system), [the theme](./packages/web/themes/theme/README.md), signals, translations and routing |
| [game](./packages/game) | [2D and 3D engine](./packages/game/engine/README.md), meshes, physics, audio, touch controls |
| [network](./packages/network) | [WebRTC](./packages/network/webrtc/README.md), its signal server, [multiplayer for games](./packages/network/game-network/README.md) |
| [algorithms](./packages/algorithms) | Vectors and matrices, intersections, graphs, random, procedural generation |
| [runtime](./packages/runtime) | [Create](./packages/runtime/cli/create/README.md), [build](./packages/runtime/cli/build/README.md), [serve](./packages/runtime/cli/server/README.md), [version](./packages/runtime/cli/version/README.md), and a lexer and HTML parser |

## Guides

1. [Getting started](./docs/getting-started.md): use a package, start a project, or work on papit
2. [Architecture](./docs/architecture.md): why no dependencies, the layers, how the tools fit together
3. [Anatomy of a package](./docs/package.md): files, types, scripts
4. [The site](./docs/site.md): the showcase and GitHub Pages
5. [Releasing](./docs/releasing.md): versions and publishing

## Contributing

Bug reports, suggestions and code are welcome, see [CONTRIBUTING](./CONTRIBUTING.md).

## License

@Papit License 1.0, by Henry Pap ([onkelhoy](https://github.com/onkelhoy)). Free to use, also in commercial projects, and free to modify with attribution under the same license. The software itself can't be sold. See [LICENSE](./LICENSE).
