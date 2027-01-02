# Papit catalog

Every package, in one line, so nothing gets rebuilt by accident. Names are `@papit/<name>`, web tags are `pap-<name>`. Details live in each package README.

## The aim

Papit runs itself: its own build, server, CLI, parser and UI. The goal is full independence from outside dependencies. UI priorities are WCAG, then simple, elegant, minimal design. The theme is black and white (`--primary` is black in light mode), and everything stays easy to tweak.

## Reuse rule

Before building, look here. If a part looks or behaves like an existing one, compose it.

- Something button-like uses `pap-button`. A plain native button is fine only when it shares no style or behaviour with it.
- A choice from a list uses `pap-select`, actions use `pap-menu`.
- Icons use `pap-icon`, user-facing text uses `translator`, colours and spacing use `theme` tokens, shared state uses `signals`, keyboard focus groups use `group`.
- Layers are by dependency: foundations → atoms → molecules → pages. A package only depends on layers below or beside it.

## web

**Engine:** `web-component`, base classes, decorators and an `html` template. Reactivity uses a part system. Everything in the design system extends it.

**Tools**

- `theme`: CSS tokens (colours, spacing, radii) for light and dark
- `pixels`: reads images and canvases pixel by pixel
- `signals`: signals and effects
- `translator`: language store, lazy loading (uses signals)
- `router`: client-side router element. Barely tested in real use and had problems, expect updates

**1-foundations** (used by the layers above)

- `button`: form-associated button
- `field`: base class for form fields, validation and messages
- `group`: non-visual roving tabindex container
- `icon`: inline SVG from URL, spritesheet or registry, plus flags
- `placement`: positions content beside an anchor, optional arrow
- `popover`: overlay on the native Popover API and CSS anchoring
- `treeview`: WAI-ARIA tree

**atoms**

- `accordion`: button, group, icon
- `carousel`: button, group, icon, translator
- `checkbox`: form-associated, indeterminate state
- `dialog`: native dialog wrapper, icon
- `drag-list`: list reordered by dragging, keyboard or clicks, item styled like a `<li>`, cancelable `reorder` event; icon, translator
- `file-input`: drag and drop, progress; button, icon, translator
- `input`: text input, masking, password toggle, clear; field, icon
- `menu`: dropdowns, submenus, menubars; button, group, placement, popover
- `radio`: radio group pattern
- `select`: single or multiple with checkboxes, names or a count as text, `pap-option` with slots; field
- `splitter`: resizable panes
- `switch`: on/off toggle, form-associated
- `table-of-content`: heading tree; treeview
- `tabs`: button, group
- `textarea`: multi-line text, grows with its text, user resizing; field
- `tooltip`: hover and focus hint; popover

**molecules**

- `chat-input`: where a chat message is written: `text-editor` with send, attachments, `:smi` suggestions, and its own `pap-emoji-picker` and `pap-gif-picker` (GIPHY or your own); `actions=""` is only text, for games
- `codeblock`: highlight and live preview; lexer, splitter, button, tooltip and more
- `drawer`: edge panel; dialog
- `markdown`: renders markdown; lexer
- `sidebar`: collapsible nav; drawer, treeview, button, tooltip
- `text-editor`: rich text with markdown in and out, commands (`run("bold")`), toolbar element, `/core` entry without it (games); button, group, icon, input, lexer, popover, textarea, translator
- `theme-picker`: toggles light and dark, starts at system; button, tooltip, translator
- `language-picker`: translator language menu with round flags; button, icon, menu, translator

**pages**

- `showcase`: the GitHub Pages site of the whole workspace (`npm run showcase`): tabs per package, generated variations and playground, assets, translations with CSV import; configured under `papit.showcase`. Uses router, sidebar, codeblock, markdown and both pickers

## runtime

- `information`: workspace packages, dependency graph, build order. The other CLI tools build on it
- `build`: builds a package or its ancestors, using information, bundle-js and bundle-ts
- `bundle-js`: esbuild entry points, skips unchanged, shared code in `common-<hash>.js`
- `bundle-ts`: own `.d.ts` roll-up (no api-extractor), one file per entry and a `common.d.ts` for what they share
- `create`: scaffolds packages, components, projects and showcases; templates in `asset/` define the repo standard
- `server`: dev server, finds assets and translations across packages, live rebuild
- `static`: static site output for GitHub Pages. Reuses server code heavily (could be flipped one day, fine for now)
- `version`: version flood, patches every dependent using information
- `terminal`: CLI output, colours, spinners, prompts, menu pickers, shell commands
- `arguments`: maps CLI flags and values, log level
- `analyse`: writes `analyse.json` describing a component's API; `@example` becomes its playground sample
- `react`: generates React wrappers from analyse
- `html`: HTML parser with a DOM-like tree (uses lexer)
- `lexer`: state machine lexer with HTML, markdown and other languages
- `svg-spritesheet`: merges SVGs into one spritesheet

## algorithms

- `data-structure`: classic structures (graph, priority queue and more)
- `deep-merge`: recursive object merge
- `random`: seeded PRNG (sfc32), forked streams per chunk, weighted pick, shuffle, savable state
- `irregular-grid`: seeded organic all-quad grid (hex, merge, subdivide, relax), full adjacency, tileable chunks
- `corner-lookup`: generated marching squares/cubes case table, canonical case + rotation/mirror per pattern
- `wave-function-collapse`: seeded wave function collapse over any graph (callbacks), region re-solve, conflict fallback
- `marching-cubes`: scalar field to surface, marching squares (2D lines) and cubes (3D triangles), generated table, ambiguity modes, warp transform
- `polygon`, `rectangle` (`math/geometry`): 2D shapes with bounds and center, a polygon triangulates itself
- `spatial`: what is near, inside or hit by a ray without scanning everything, 2D and 3D: `AABBTree` (any sizes, moving, raycast, pairs) and `SpatialGrid` (similar sizes)
- `triangulation`: ear clipping, and merging into convex pieces
- `moore-neighborhood`: traces the filled pixels of an image into polygons
- `vector`, `matrix`: fast math for games and graphics
- `quaternion`: 3D rotations that compose and blend without gimbal lock
- intersection (`math/intersection`), cheapest first:
  - `box-intersection`: AABB overlap, point-in-box, ray vs box, 2D and 3D
  - `circle-intersection`: circle crossing, circle/sphere overlap, ray vs sphere
  - `line-intersection`: 2D line/segment crossing, closest points on segments, ray vs plane
  - `triangle-intersection`: point-in-triangle 2D, closest point and ray vs triangle 3D
  - `polygon-intersection`: point in polygon, 2D only
  - `sat`: polygon collision with normal and overlap, 2D only
  - `gjk`: any convex shape (`{ support }`), overlap, distance and EPA depth, 2D and 3D, compounds as arrays

## network

- `game-network`: multiplayer for browser games: lobby, games joined by code, resume after reload
- `meta-json`: binary container of JSON metadata plus payload
- `peer-message`: the only home of message shapes and the protocol
- `signal-server`: WebSocket signalling for webrtc, stateless web push
- `webrtc`: browser peer-to-peer with pluggable topology

## game

- `game-engine` (`packages/game/engine`): 2D and 3D game engine, layers on canvas 2D, WebGL or WebGPU. Its WebGPU part (device, WGSL pipelines, buffers, compute, indirect draws, textures, canvas surface) works without a `GameEngine`
- `game-shape`: circle, rectangle, line, polygon with draw and `support` (fits `@papit/gjk`)
- `2d-spritesheet`: draws frames of a spritesheet and plays frame animations
- `confetti`: confetti web component
- `joystick`: touch joystick + buttons web component, fixed/floating, player-editable layout, values read per frame
- `audio`: Web Audio mixer: buses, layered music, biome crossfades, 3D sound, iOS unlock
- `armature`: bone rigs with forward and inverse kinematics, 3D and 2D
- `rigidbody`: deterministic 2D/3D physics world: bodies, shapes, contacts, impulse solver, sleeping, raycast/overlap
- `game-mesh`: typed-array `Mesh`, `MeshBuilder` primitives (flat/smooth), WebGL2 `upload` and WebGPU `uploadGPU`, glTF 2.0 loader, skins to an `armature` rig, animation sampling
- `structure`: Townscaper-style modular worlds on an irregular grid: vertex occupancy, module library (blocks, marching cubes surface), wave-function-collapse sockets, per-chunk meshes, walkable/collision/tag data, `StructureObject` renderer

## Tests

Tests exist to catch breakage in dependents when a shared package changes, so anything others depend on needs real coverage.
