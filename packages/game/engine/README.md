# @papit/game-engine

A canvas game engine for 2D and 3D, with stacked layers, one game loop, game objects and cameras. Reach for it when you build a game or simulation on canvas, WebGL or WebGPU without a framework.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-game-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/game-engine.svg?logo=npm)](https://www.npmjs.com/package/@papit/game-engine)

---

# Installation

```bash
npm install @papit/game-engine
```

# Usage

A game is a tree of objects drawn onto layers. Extend `GameObject`, add it to the engine and start.

```typescript
import { GameEngine, GameObject, type Layer2D } from "@papit/game-engine";

class Ball extends GameObject {
  update(dt: number) {
    this.position.x += 100 * dt; // pixels per second
  }

  render({ ctx }: Layer2D) {
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2); // 0, 0 is this object
    ctx.fill();
  }
}

const engine = new GameEngine("canvas");
engine.add(new Ball());
engine.start();
```

Children move with their parent, and a camera follows what you tell it to:

```typescript
import { Camera, follow, zoom } from "@papit/game-engine";

const player = engine.add(new Ball());
player.add(new Ball()).position.y = 60;

engine.defaultLayer.camera = new Camera({
  bounds: { x: 0, y: 0, width: 3000, height: 2000 },
  controllers: [follow(player, { ease: 0.08 }), zoom()],
});
```

Stack a 2D map and a WebGL scene, each on its own canvas:

```typescript
const engine = new GameEngine(
  { name: "map", query: "#map" },
  { name: "models", query: "#models", type: "webgl2" },
);

engine.layers.map.ctx.fillRect(0, 0, 10, 10);

const icon = engine.add(new Ball());
icon.layer = "models";
```

A WebGPU layer gets its device asynchronously, so make pipelines and buffers in `setup`. It draws once that is done:

```typescript
import { GameEngine, GameObject, createPipeline, type LayerGPU } from "@papit/game-engine";

const engine = new GameEngine({ name: "main", query: "canvas", type: "webgpu" });
const layer = engine.layers.main;
let pipeline: GPURenderPipeline;

layer.setup(async ({ device }) => {
  pipeline = await createPipeline(device, { shader: { url: "triangle.wgsl" } });
});

class Triangle extends GameObject {
  render({ pass }: LayerGPU) {
    pass.setPipeline(pipeline);
    pass.draw(3);
  }
}
```

A loop without objects works too:

```typescript
engine.loop((milliseconds, seconds) => {
  engine.ctx.clearRect(0, 0, engine.width, engine.height);
});
```

The `views/` folder has a demo for each part: `layers`, `objects`, `camera`, `camera-3d`, `webgpu` and `input`.

# API

## GameEngine

```typescript
new GameEngine(...selectors: (string | Partial<Setting>)[])
```

Owns the layers, the world and the only loop. With no arguments it uses the selector `"canvas"` with a 2D context. It throws if an element or its context can't be found.

| Setting           | Type                                  | Default    | Description                                                      |
| ----------------- | ------------------------------------- | ---------- | ---------------------------------------------------------------- |
| `query`           | `string`                              |            | CSS selector of the canvas                                       |
| `name`            | `string`                              | `layer<n>` | Case-insensitive. `main` or `default` makes it the default layer |
| `type`            | `"2d" \| "webgl" \| "webgl2" \| "webgpu"` | `"2d"` | Picks `Layer2D`, `Layer3D` or `LayerGPU`                         |
| `width`, `height` | `number`                              |            | Fixed size, the canvas then ignores its element                  |
| `global`          | `boolean`                             | `false`    | Sets `GameEngine.instance`                                       |
| `documentElement` | `Document \| HTMLElement \| ShadowRoot` | `document` | Where `query` looks                                              |
| `contextSetting`  | context attributes                    |            | Passed to `getContext`, on WebGPU `{ clear, alpha, samples }`    |
| `callbacks`       | `SettingCallback[]`                   | `[]`       | Run every frame                                                  |
| `theme`           | `boolean`                             | `false`    | Follow the light or dark theme of the page                       |

| Member                                    | Description                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `layers`                                  | Layers by lowercase name, unnamed ones are `layer0`, `layer1`, …         |
| `defaultLayer`                            | The first layer named `main` or `default`, otherwise the first layer     |
| `layer(name?)`                            | A layer by a name only known at runtime, in any case                     |
| `world`                                   | The root `GameObject`                                                    |
| `add(object)`, `remove(object)`           | Shortcuts to `world`                                                     |
| `start()`, `stop()`, `state`              | Runs or pauses the loop, the first frame runs right away                 |
| `loop(callback)`                          | Sets a callback that runs after drawing, and starts                      |
| `time`, `deltaTime`, `frame`              | Seconds played, seconds since the last frame and frames drawn            |
| `fixedDeltaTime`                          | Seconds per fixed step, 1/60                                             |
| `timeScale`                               | 0.5 is slow motion, 0 freezes the game                                   |
| `input`                                   | `InputEvents` on the default layer, created on first use                 |
| `theme`, `foreground`                     | `"light"` or `"dark"`, and the matching `"black"` or `"white"`           |
| `on("theme", listener)`                   | Runs when the theme switches, with the new theme                         |
| `canvas`, `ctx`, `gl`, `width`, `height`  | Shortcuts to the default layer                                           |
| `GameEngine.instance`, `GameEngine.ctx`   | The engine created with `global: true`                                   |

A frame runs: resize, `fixedUpdate` steps, `update`, `lateUpdate`, cameras, `render`, the loop callback, and WebGPU layers send their frame.

With `theme: true` the engine reads the theme on creation and follows both the system setting and `data-theme` on `<html>`. A switch emits `theme`, and a stopped game draws one frame so the new colours show. Without it `theme` stays `"light"`.

## Layers

One canvas each. A name you pass is typed, so `engine.layers.map` autocompletes. A layer resizes itself to its element, in device pixels, right from creation and then before each frame.

| Member                     | Description                                                    |
| -------------------------- | -------------------------------------------------------------- |
| `camera`                   | What the layer is seen through. Without one, units are pixels  |
| `element`, `width`, `height` | The canvas and its size in device pixels                     |
| `resize()`                 | Applies a pending size now, rarely needed                      |
| `ctx`                      | `Layer2D`: the 2D context                                      |
| `gl`, `gl1`                | `Layer3D`: the WebGL context                                   |
| `createProgram(name, vertex, fragment)` | `Layer3D`: compiles from a string or `{ url }`    |
| `useProgram(name)`, `deleteProgram(name)` | `Layer3D`: by name                              |
| `setup(create)`            | `LayerGPU`: runs when the device is there, and again after the GPU was lost |
| `ready`, `drawable`        | `LayerGPU`: a promise for the device, and whether it draws now |
| `device`, `pass`, `surface` | `LayerGPU`: the device, the render pass of this frame and the [`Surface`](#surface) |
| `encoder`                  | `LayerGPU`: for compute this frame, runs before `pass`         |
| `createUniforms(length)`   | `LayerGPU`: uniforms that change per draw                      |

The first object drawing on a layer in a frame clears it. A layer no object draws on keeps what you painted. The `Layer3D` methods throw on failure, and `createProgramSafe`, `createShaderSafe`, `useProgramSafe` and `deleteProgramSafe` log instead.

## GameObject

```typescript
class Player extends GameObject { }
```

Override what you need:

| Lifecycle         | Runs                                                       |
| ----------------- | ---------------------------------------------------------- |
| `start()`         | Once, before its first update                              |
| `fixedUpdate(dt)` | At a fixed rate, for physics                               |
| `update(dt)`      | Every frame                                                |
| `lateUpdate(dt)`  | Every frame after every `update`                           |
| `render(layer)`   | Every frame. A 2D context is already placed at the object  |
| `destroy()`       | When it leaves the world                                   |

| Member                                 | Description                                                          |
| -------------------------------------- | -------------------------------------------------------------------- |
| `transform`                            | Its `Transform`                                                      |
| `position`, `rotation`, `scale`        | `Vector3`s from the transform                                        |
| `worldPosition`, `worldMatrix`         | After its parents. `worldPosition` is the same object on every read  |
| `name`, `layer`                        | `layer` picks a layer by name and children inherit it                |
| `engine`, `parent`, `children`         | Where it is in the tree                                              |
| `add(child)`, `remove(child)`          | `add` moves it from another parent, `remove` runs `destroy` down the tree |
| `find(nameOrCheck)`                    | The first match under this object                                    |
| `on`, `off`, `emit`                    | Events, it emits `start` and `destroy` itself                        |

## Transform

Position, rotation and scale are the source of truth, and `localMatrix` and `worldMatrix` are derived on read. Change the vectors in place. Rotation is Euler angles in radians, applied Z, then X, then Y. Parent through `object.add`, or `transform.parent` when using one on its own.

## Camera

```typescript
new Camera(setting?: CameraSetting)
```

Its position is the point at the center of the view. Set it with `layer.camera`. On a layer without one, 0, 0 is the top left corner.

| Setting       | Type                              | Default                         | Description                                          |
| ------------- | --------------------------------- | ------------------------------- | ---------------------------------------------------- |
| `controllers` | `CameraController[]`              | `[]`                            | Run in order, after everything has moved             |
| `projection`  | `"orthographic" \| "perspective"` | by layer type                   | Orthographic on 2D, perspective on 3D                |
| `zoom`        | `number`                          | `1`                             |                                                      |
| `bounds`      | `{ x, y, width, height }`         |                                 | Keeps the view inside, orthographic only             |
| `ease`        | `Easing`                          | `1`                             | For controllers without their own, 1 is no easing    |
| `fov`         | `number`                          | `Math.PI / 3`                   | Vertical, in radians                                 |
| `near`, `far` | `number`                          | `0.1`, `1000`                   |                                                      |

| Member                         | Description                                                    |
| ------------------------------ | -------------------------------------------------------------- |
| `viewMatrix`, `projectionMatrix` | For your shader uniforms on a 3D or WebGPU layer, with the depth range it needs |
| `shake(duration?, magnitude?)` | Skipped when the user prefers reduced motion                   |
| `clamp()`                      | Pulls the view back inside `bounds`                            |
| `offset`                       | How far `pan` is from what `follow` aims at, set it to 0 to go back |

`Easing` is a fraction per 60 Hz frame, which moves the same at any frame rate, or a function from `dt` to the fraction for this frame.

| Controller               | Options                                  | Does                                                     |
| ------------------------ | ---------------------------------------- | -------------------------------------------------------- |
| `follow(target, options)` | `ease`, `deadzone`, `offset`            | Keeps a target centered, landing on it on the first frame |
| `zoom(options)`          | `min`, `max`, `speed`, `ease`            | Wheel zoom                                               |
| `pan(options)`           | `button`                                 | Drags the view                                           |
| `orbit(options)`         | `target`, `distance`, `min`, `max`, `yaw`, `pitch`, `sensitivity`, `speed` | Drag to circle, wheel for distance |
| `fps(options)`           | `speed`, `sensitivity`                   | Click to lock the mouse, then look and walk with WASD or arrows |

A `follow` target is a `GameObject` or anything with a `position`. A controller is `{ start?, update(camera, dt), destroy? }`, so writing your own is short.

## Input

`engine.input` gives you the `InputEvents` of the default layer, without pointer lock. Create your own for other settings. A plain `new InputEvents(canvas)` requests pointer lock on click, so pass `{ mouse: { pointerlock: undefined } }` to avoid that.

```typescript
const { input } = engine;

input.position; // Vector2, last pointer position
input.pressing; // a mouse button or touch is down
input.keyboard.key("w")?.pressed;

input.on("mouse-down", () => console.log("pressed at", input.position));
```

| Class         | Description                                                                        |
| ------------- | ---------------------------------------------------------------------------------- |
| `InputEvents` | One pointer from mouse and touch: `mouse-down`, `mouse-up`, `mouse-move`           |
| `Mouse`       | `position`, `movement`, `clicked`, and the events `move`, `down`, `up`             |
| `Touches`     | Every active touch in `touches`, and `last-down`, `last-up`, `last-move` for the primary one |
| `Keyboard`    | `key(name)` with lowercase names, and the events `<key>`, `<key>-down`, `<key>-up` |

## WebGPU

These work without a `GameEngine` too. Everything takes and returns the browser's own WebGPU objects, so you can mix in plain WebGPU anywhere. With TypeScript, add `@webgpu/types` as a dev dependency.

Compute, and read the result back:

```typescript
import { compute, createBindGroup, createCompute, createStorage, readBuffer, requestDevice } from "@papit/game-engine";

const device = await requestDevice();
const values = createStorage(device, new Float32Array([1, 2, 3, 4]));
const double = await createCompute(device, {
  shader: `
    @group(0) @binding(0) var<storage, read_write> values: array<f32>;
    @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
      if (id.x < arrayLength(&values)) { values[id.x] *= 2; }
    }`,
});

compute(device, double, [createBindGroup(device, double.getBindGroupLayout(0), [values])], [1]);
new Float32Array(await readBuffer(device, values)); // 2, 4, 6, 8
```

A value that changes per draw, like the matrix of each object:

```typescript
const uniforms = surface.createUniforms(16); // a mat4x4f
const pipeline = await createPipeline(device, { shader, layout: [uniforms.layout] });

uniforms.bind(surface.pass, 0, matrix.toFloat32()); // @group(0) @binding(0)
surface.pass.draw(36);
```

### Device

| Function                  | Description                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `supported()`             | Whether this browser and machine can run WebGPU                                                |
| `requestDevice(options?)` | The device of the page, the same one every time. After a loss the next call makes a new one     |

Options are `powerPreference` and `features`, the ones you can't do without. Timestamps, `shader-f16`, subgroups, `indirect-first-instance` and filterable float textures are switched on when the GPU has them, check `device.features`. Buffer and compute limits are raised to what the GPU allows.

### Pipelines

| Function                                | Description                                                        |
| --------------------------------------- | ------------------------------------------------------------------ |
| `createPipeline(device, options)`       | A render pipeline from one WGSL source, a string or `{ url }`      |
| `createCompute(device, options)`        | A compute pipeline                                                 |
| `createShader(device, source, label?)`  | Only the shader. Throws with line and message if it doesn't compile |

| Render option  | Default                 | Description                                                                  |
| -------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `buffers`      | `[]`                    | Vertex buffer layouts                                                        |
| `layout`       | read from the shader    | Bind group layouts in order. Needed for `DrawUniforms`                       |
| `constants`    |                         | Values for `override` in the shader                                          |
| `blend`        | `"none"`                | `"alpha"` (premultiplied) or `"add"`                                         |
| `cull`         | `"back"`                |                                                                              |
| `depth`        | `"depth24plus"`         | `false` for a pass without depth                                             |
| `depthWrite`, `depthCompare` | `true`, `"less"` |                                                                       |
| `samples`      | `1`                     | The same as the surface                                                      |
| `topology`, `format`, `label` |          | As in WebGPU                                                                 |

Compute options are `shader`, `entry`, `layout`, `constants` and `label`.

### Buffers

| Function                                          | Description                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| `createBuffer(device, data, usage, label?)`       | From a typed array, or empty with a size in bytes                 |
| `createStorage(device, data, usage?, label?)`     | A storage buffer that can be read back                            |
| `createIndirect(device, values)`                  | Arguments of an indirect draw, for a compute shader to fill in    |
| `createBindGroup(device, layout, resources)`      | Buffers, textures and samplers in binding order                   |
| `readBuffer(device, buffer)`                      | A copy on the CPU. Waits for the GPU, so not for every frame      |
| `align(value, step)`                              | Rounded up to a multiple of `step`, for buffer offsets            |

### Compute

| Function                                               | Description                                             |
| ------------------------------------------------------ | ------------------------------------------------------- |
| `dispatch(encoder, pipeline, groups, workgroups)`      | Records a compute pass, like on `surface.encoder`       |
| `compute(device, pipeline, groups, workgroups)`        | Runs one right away                                     |

`workgroups` is `[x, y?, z?]`, or a buffer another compute pass wrote.

### Textures

| Function                                 | Description                                                 |
| ---------------------------------------- | ----------------------------------------------------------- |
| `loadTexture(device, url, options?)`     | An image file with mipmaps                                  |
| `createTexture(device, image, options?)` | From a bitmap or canvas                                     |
| `createSampler(device, options?)`        | Linear and repeating                                        |
| `generateMipmaps(device, texture)`       | Again, after the first level changed                        |

Options are `mipmaps` (`true`), `format` (`"rgba8unorm-srgb"`, use `"rgba8unorm"` for data like normal maps) and `label`.

### Surface

```typescript
new Surface(device, canvas, { clear?, alpha?, samples? })
```

| Member                              | Description                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `pass`                              | The render pass of this frame. The first use clears the canvas              |
| `encoder`                           | For compute this frame, always run before `pass`                            |
| `createUniforms(length, perPage?)`  | `DrawUniforms` that are sent along with `submit`                            |
| `submit()`                          | Ends the frame                                                              |
| `destroy()`                         | Frees its textures and uniforms                                             |

`DrawUniforms` has `layout` for the pipeline and `bind(pass, group, values)` per draw.

# Design notes

- **One engine, split by canvas.** A layer is 2D, WebGL or WebGPU, so one scene can mix them.
- **No fallback from WebGPU to WebGL.** The shaders differ. Check `supported()` and pick the layer type. A camera belongs to one of them, since their depth ranges differ: 0 to 1 on WebGPU, -1 to 1 on WebGL.
- **One loop.** Layers can't drift. `dt` is capped at 0.1 s, so a backgrounded tab can't jump the game, and the fixed step catches up at most 5 steps per frame.
- **Matrices are derived.** Moving an object allocates nothing. A `Vector3` can't report a change, so a read compares 9 numbers against the last ones used.
- **Input in controllers is native.** Pan, zoom, orbit and fps use pointer, wheel and pointer lock events, on the parent of the canvas so they still work under a stacked layer.

# License

Licensed under the @Papit License 1.0 - Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points:**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.

# Related

- [`@papit/vector`](https://www.npmjs.com/package/@papit/vector): the vectors in a transform
- [`@papit/matrix`](https://www.npmjs.com/package/@papit/matrix): the matrices behind it
- [`@papit/pixels`](https://www.npmjs.com/package/@papit/pixels): reads images and canvases pixel by pixel
- [`@papit/confetti`](https://www.npmjs.com/package/@papit/confetti): built on this engine
