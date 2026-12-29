# @papit/webgpu

WebGPU without the boilerplate: a shared device, WGSL pipelines, buffers, compute and indirect draws. Reach for it when you want to render or compute on the GPU, with or without the game engine.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-game-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/webgpu.svg?logo=npm)](https://www.npmjs.com/package/@papit/webgpu)

---

## Installation

```bash
npm install @papit/webgpu
```

With TypeScript, add `@webgpu/types` as a dev dependency.

## Usage

Draw a triangle on a canvas:

```typescript
import { Surface, createPipeline, requestDevice, supported } from "@papit/webgpu";

if (!await supported()) throw new Error("no WebGPU here");

const device = await requestDevice();
const surface = new Surface(device, document.querySelector("canvas")!);
const pipeline = await createPipeline(device, { shader: { url: "triangle.wgsl" } });

surface.pass.setPipeline(pipeline);
surface.pass.draw(3);
surface.submit();
```

Compute, and read the result back:

```typescript
import { compute, createBindGroup, createCompute, createStorage, readBuffer, requestDevice } from "@papit/webgpu";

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

In a game, use `type: "webgpu"` on a layer of [`@papit/game-engine`](https://www.npmjs.com/package/@papit/game-engine), it owns the device and the surface.

## API

Everything takes and returns the browser's own WebGPU objects, so you can mix in plain WebGPU anywhere.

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

## Design notes

- **Depth goes from 0 to 1**, not -1 to 1 like WebGL. With `@papit/matrix`, pass `"webgpu"` as the last argument of a projection.
- **No WebGL fallback.** WGSL and GLSL are different shaders, so check `supported()` and pick a layer.
- **Drawing allocates nothing per draw.** The uniforms of a frame are written to the GPU in one go.

## License

Licensed under the @Papit License 1.0 - Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points:**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.

## Related

- [`@papit/game-engine`](https://www.npmjs.com/package/@papit/game-engine): layers, loop and cameras on top of this
- [`@papit/game-mesh`](https://www.npmjs.com/package/@papit/game-mesh): meshes and glTF models, with `uploadGPU`
- [`@papit/matrix`](https://www.npmjs.com/package/@papit/matrix): matrices for the uniforms
