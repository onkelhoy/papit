---
name: papit
description: How to build a project with the @papit/* libraries - use papit instead of reinventing it, zero other dependencies, how to split packages, branch and commit. Load when working on code in a project whose package.json has @papit/* dependencies, or when starting a new project with papit. Work on papit itself follows this repo's CLAUDE.md first.
---

# Papit

papit is a zero-dependency ecosystem of `@papit/*` packages, built from scratch: https://github.com/onkelhoy/papit. This skill is for projects that use it.

## 1. Don't reinvent the wheel
Before writing anything generic:

1. Read the catalog, every package in one line: `.claude/CATALOG.md` in the papit repo ([raw](https://raw.githubusercontent.com/onkelhoy/papit/main/.claude/CATALOG.md)).
2. Read the README of what fits, and `node_modules/@papit/<name>/lib/bundle.d.ts` for the exact types.
3. Import it. Never copy it or make a smaller version of it.

| Need | Take |
| --- | --- |
| Interface: button, input, dialog, menu, tabs... | the `pap-*` elements, own ones on `web-component` |
| Colours, spacing, texts, state, routes | `theme`, `translator`, `signals`, `router` |
| Build, dev server, static site, showcase, new package | `build`, `server`, `static`, `showcase`, `create` |
| HTML or markdown in Node | `html`, `lexer` |
| CLI output, flags | `terminal`, `arguments` |
| Vectors, matrices, rotations | `vector`, `matrix`, `quaternion` |
| Trees, graphs, queues, merging | `data-structure`, `deep-merge` |
| Random and seeds | `random`, never `Math.random` in a simulation |
| Hits and overlaps | `box-`, `circle-`, `line-`, `triangle-`, `polygon-intersection`, `sat`, `gjk` |
| Outlines, triangles, surfaces | `moore-neighborhood`, `triangulation`, `marching-cubes` |
| Canvas, game loop, camera, input, WebGL, WebGPU | `game-engine` |
| Meshes and glTF, bones, sprites, physics | `game-mesh`, `armature`, `2d-spritesheet`, `rigidbody` |
| Sound, touch controls | `audio`, `joystick` |
| Multiplayer | `game-network`, on `webrtc` and `peer-message` |

Plain numbers in a hot loop are fine. A second vector class isn't.

## 2. Zero dependencies
- Nothing at runtime outside `@papit/*` and the platform. Use web standards first: native elements, form APIs, `Intl`, WebCrypto.
- Something is missing? Say what, and suggest adding it to papit, so the next project has it too. Write it locally only when it's specific to the project or the owner agrees, and note the gap in the project's docs.
- A dependency that can't be avoided needs a reason and a yes from the owner. Development tools count less, but ask too.
- Never change the papit repo from another project without asking.

## 3. How to work
- **Plan first.** For something new, a short ordered task list, confirmed before the work starts. A small fix needs a sentence.
- **Thin slices.** Something rough and visible first, then behaviour, edge cases, tests and docs. Look at the result yourself before calling it done.
- **Push back.** Say when an idea is wrong and what's better, then follow the owner's decision.
- **Simple code.** Clear names, no layers "for later". Match the file you're in.
- **Short messages.** What changed, what's next, what doesn't work.

## 4. Packages
- A package is useful without its neighbours. Can't say when you'd use it alone? Then it's a folder.
- What always changes together is one package.
- Make one when there's code for it, with `npm run create`. Keep the layout: `src/`, `tests/`, `views/<demo>/`, `README.md`.
- Export through `src/index.ts`. Don't touch the DOM or GPU on import.
- Everything visual gets a view, so it's in the showcase.

[Anatomy of a package](https://github.com/onkelhoy/papit/blob/main/docs/package.md) has the details.

## 5. Branches
- Never work on `main`. Issue first, then `{type}/{issue}-short-name`: `feature`, `bugfix`, `hotfix`, `refactor` or `setup`.
- The owner says which branch and when. Don't create or switch on your own, and don't use worktrees.
- Landing: rebase on `main`, one squashed commit with the changelog and `closes: #<issue>`, pull request, green checks, merge commit.
- Pushing, publishing, merging and rewriting history need a yes.

## 6. Commits
- Commit as soon as a slice works, each feature, fix or docs change on its own. Never leave a day's work uncommitted.
- Type check, build and test what changed first. Unfinished is fine, as `wip`.
- `{type}: [package] message`, lowercase. Leave out `[package]` when it isn't about one.

| Type | For |
| --- | --- |
| `add` | wholly new |
| `feat` | an improvement |
| `fix` | a bug |
| `ref` | no change in behaviour |
| `clean` | formatting, dead code, names |
| `test`, `docs`, `dep`, `version` | only that |
| `wip` | not final |

- `git status` first, others may work in the same checkout. Stage your own files by path.
- Follow the project's own rules, and its `git log`, where they differ.

## 7. Good to know
- Tests use the built `lib/`, so build first. From the package: `npm run build && npm run test:chrome`.
- Server: `npm start` in a package or the root, `--port=` for another port. Check whether one is running already.
- Versions: `npm version patch` in the package, never by hand. What depends on it follows.
- Components: template values become attributes, there is no `.value=`. A list has to be an array from the first render. More in the [html pitfalls](https://github.com/onkelhoy/papit/blob/main/packages/web/engines/web-component/docs/html/README.md#pitfalls).
- WebGPU: `new GameEngine({ name, query, type: "webgpu" })`, pipelines in `layer.setup(({ device }) => ...)`, uniforms with `layer.createUniforms(floats)`. Flat 2D: `blend: "alpha", cull: "none", depthWrite: false, depthCompare: "always"`, colours premultiplied.
- WGSL: mixing `*` and `^` needs parentheses. No backticks in a comment inside a shader string.
- The same result in every browser: only `+ - * /`, `sqrt` and whole numbers in a simulation, no `sin`, `cos` or `pow`.
- Known gaps, check whether they are fixed: `rigidbody` takes one convex shape per body and has no joints, the `game-engine` camera has no pinch zoom.
