# @papit/spatial

Spatial index for boxes and points in 2D and 3D. Reach for it to find what is near, inside or hit by a ray without scanning every object.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-algorithms-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/spatial.svg?logo=npm)](https://www.npmjs.com/package/@papit/spatial)

---

# Installation

```bash
npm install @papit/spatial
```

# Usage

```ts
import { AABBTree } from "@papit/spatial";

const tree = new AABBTree<string>({ margin: 0.5 });
tree.insert("player", { min: { x: 0, y: 0 }, max: { x: 1, y: 2 } });
tree.insert("crate", { min: { x: 5, y: 0 }, max: { x: 6, y: 1 } });

tree.query({ min: { x: -1, y: -1 }, max: { x: 2, y: 2 } });  // ["player"]
tree.queryRadius({ x: 4, y: 0 }, 2);                         // ["crate"]
tree.raycast({ x: 2, y: 0.5 }, { x: 1, y: 0 });              // { item: "crate", t: 3 }

tree.move("player", { min: { x: 5, y: 0 }, max: { x: 6, y: 2 } });
tree.pairs((a, b) => console.log(a, b));                     // the two, once
```

Many items of about the same size fit a grid, which has the same methods except `raycast` and `pairs`:

```ts
import { SpatialGrid } from "@papit/spatial";

const grid = new SpatialGrid<number>({ cellSize: 2 });
grid.insert(1, { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } });

// every frame: hand in the same array, so nothing is allocated
const near: number[] = [];
grid.queryRadius({ x: 0, y: 3, z: 0 }, 2, near);  // [1]
```

# Which one

| | `AABBTree` | `SpatialGrid` |
| --- | --- | --- |
| Sizes | any mix | about the same |
| Setup | works as is | needs a fitting `cellSize` |
| Raycast, pairs | yes | no |
| Moving and small queries | fast | fastest |

# API

Items are anything a `Map` takes as a key: objects, ids, strings. Results are exact, with touching counted as overlapping, and come in no particular order.

## SpatialIndex

What both classes have. `n` is the number of items, `k` the number found.

| Member | Returns | Description | Tree | Grid |
| --- | --- | --- | --- | --- |
| `size` | `number` | How many items it holds | O(1) | O(1) |
| `has(item)` | `boolean` | Whether `item` is in | O(1) | O(1) |
| `insert(item, bounds)` | `void` | Adds `item`, or moves it when it's already in | O(log n) | O(1) |
| `move(item, bounds)` | `boolean` | New bounds, false when `item` isn't in | O(1) within the margin, else O(log n) | O(1) |
| `remove(item)` | `boolean` | False when `item` wasn't in | O(log n) | O(1) |
| `clear()` | `void` | Removes everything | O(n) | O(n) |
| `query(bounds, out?)` | `T[]` | Items overlapping a box | O(log n + k) | O(cells + k) |
| `queryRadius(center, radius, out?)` | `T[]` | Items within `radius` of a point | O(log n + k) | O(cells + k) |

These are typical costs. When everything overlaps everything, or all of it is in one cell, a query is O(n) as without an index. `insert`, `move` and `remove` in a grid also depend on the cells an item covers and how crowded they are.

`out` is emptied, filled and returned. Without it you get a new array.

## AABBTree

```ts
new AABBTree<T>(options?: { margin?: number })
```

| Option | Default | Description |
| --- | --- | --- |
| `margin` | `0.1` | Room around each box in world units. Moving within it is nearly free, too much makes queries slower. About how far an item gets in a few updates |

### raycast

```ts
raycast(origin: Point, direction: Point, max?: number, hit?: (item: T, t: number) => number | false): { item: T, t: number } | null
```

Closest item the ray hits, typically O(log n). `t` and `max` are in units of `direction`'s length: `point = origin + t * direction`. Starting inside a box hits it at 0.

`hit` tests the real shape once the ray is in its box. Return its own `t`, or `false` to look past it:

```ts
tree.raycast(eye, forward, 100, item => item === player ? false : rayAgainstShape(eye, forward, item));
```

### pairs

```ts
pairs(visit: (a: T, b: T) => void): void
```

Every two items whose bounds overlap, once, typically O(n log n + k). Don't change the tree in `visit`.

## SpatialGrid

```ts
new SpatialGrid<T>(options: { cellSize: number })
```

| Option | Description |
| --- | --- |
| `cellSize` | Side of a cell in world units. About the size of a typical item or query |

## Types

```ts
type Point = { x: number; y: number; z?: number }  // Vector2 / Vector3 fit
type Bounds = { min: Point; max: Point }
```

Without `z` a box lies flat at 0, so use either 2D or 3D in one index. `insert` and `move` throw a `RangeError` when bounds aren't finite or `min` is above `max`. A query may be infinite, and one that makes no sense finds nothing.

# Design notes

- The tree puts an item where the boxes grow the least and rebalances on the way up, so its height stays around log n whatever order items arrive in.
- The grid is a hash map of cells, so the world has no edges. An item covering more than 64 cells is kept apart and tested by every query: a few are fine, for many use the tree.
- Bounds are copied. Changing yours does nothing until `move`.

10 000 boxes in 3D on an Apple laptop, from `npm run bench -- spatial`:

| | Tree | Grid | Brute force |
| --- | --- | --- | --- |
| Query | 1.9 µs | 0.7 µs | 44 µs |
| Move | 1.2 µs | 0.08 µs | |
| Raycast | 1.6 µs | | |
| All pairs | 2.7 ms | | 222 ms |

# License

Licensed under the @Papit License 1.0 - Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points:**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.

---

# Related

- [`@papit/box-intersection`](https://www.npmjs.com/package/@papit/box-intersection): two boxes, or a ray and a box
- [`@papit/gjk`](https://www.npmjs.com/package/@papit/gjk): the exact test after `pairs`, for any convex shape
