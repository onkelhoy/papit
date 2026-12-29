import { test, expect } from '@playwright/test';

declare global {
    interface Window {
        test: any;
    }
}

test.beforeEach(async ({ page }) => {
    await page.goto('tests/webgpu/');
    await page.waitForFunction(() => window.test);
    test.skip(!await page.evaluate(() => window.test.supported), "no WebGPU adapter in this browser");
});

test.describe("@papit/game-engine WebGPU device", () => {
    test('every call gives the same device', async ({ page }) => {
        const same = await page.evaluate(async () => {
            const { requestDevice } = window.test.gpu;
            const [a, b] = await Promise.all([requestDevice(), requestDevice()]);
            return a === b;
        });
        expect(same).toBe(true);
    });

    test('a lost device is replaced', async ({ page }) => {
        const replaced = await page.evaluate(async () => {
            const { requestDevice } = window.test.gpu;
            const device = await requestDevice();
            device.destroy();
            await device.lost;
            return await requestDevice() !== device;
        });
        expect(replaced).toBe(true);
    });

    test('a missing feature is named, and the next request can succeed', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const { requestDevice } = window.test.gpu;
            const message = await requestDevice({ features: ["teleport"] }).catch((error: Error) => error.message);
            return [message, (await requestDevice()).label !== undefined];
        });
        expect(result[0]).toContain("teleport");
        expect(result[1]).toBe(true);
    });
});

test.describe("@papit/game-engine WebGPU shaders", () => {
    test('an error has its line', async ({ page }) => {
        const message = await page.evaluate(async () => {
            const { requestDevice, createShader } = window.test.gpu;
            return createShader(await requestDevice(), "\n\nfn broken() -> f32 { return nothing; }", "mine").catch((error: Error) => error.message);
        });
        expect(message).toContain("mine:3:");
        expect(message).toContain("nothing");
    });

    test('a url that does not exist throws', async ({ page }) => {
        const message = await page.evaluate(async () => {
            const { requestDevice, createShader } = window.test.gpu;
            return createShader(await requestDevice(), { url: "missing.wgsl" }).catch((error: Error) => error.message);
        });
        expect(message).toContain("missing.wgsl");
    });
});

test.describe("@papit/game-engine WebGPU buffers and compute", () => {
    test('a buffer of any byte length keeps its content', async ({ page }) => {
        const bytes = await page.evaluate(async () => {
            const { requestDevice, createStorage, readBuffer } = window.test.gpu;
            const device = await requestDevice();
            const part = new Uint8Array([9, 1, 2, 3, 4, 5, 9]).subarray(1, 6);
            return [...new Uint8Array(await readBuffer(device, createStorage(device, part)))];
        });
        expect(bytes).toEqual([1, 2, 3, 4, 5, 0, 0, 0]);
    });

    test('compute gives the same result as JS', async ({ page }) => {
        const [result, expected] = await page.evaluate(async () => {
            const { requestDevice, createStorage, createCompute, createBindGroup, compute, readBuffer } = window.test.gpu;
            const device = await requestDevice();
            const values = Float32Array.from({ length: 1000 }, (_, i) => i / 8);
            const buffer = createStorage(device, values);
            const pipeline = await createCompute(device, {
                shader: `
                    override factor: f32;
                    @group(0) @binding(0) var<storage, read_write> values: array<f32>;
                    @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
                        if (id.x < arrayLength(&values)) { values[id.x] = values[id.x] * factor + 1; }
                    }`,
                constants: { factor: 2 },
            });
            compute(device, pipeline, [createBindGroup(device, pipeline.getBindGroupLayout(0), [buffer])], [Math.ceil(values.length / 64)]);
            return [[...new Float32Array(await readBuffer(device, buffer))], [...values.map(v => v * 2 + 1)]];
        });
        expect(result).toEqual(expected);
    });
});

test.describe("@papit/game-engine WebGPU surface", () => {
    test('draws, and the nearest one wins', async ({ page }) => {
        const color = await page.evaluate(async () => {
            const { gpu, COVER, pixel } = window.test;
            const device = await gpu.requestDevice();
            const canvas = document.querySelector("canvas")!;
            const surface = new gpu.Surface(device, canvas);
            const uniforms = surface.createUniforms(8);
            const pipeline = await gpu.createPipeline(device, { shader: COVER, layout: [uniforms.layout] });

            surface.pass.setPipeline(pipeline);
            uniforms.bind(surface.pass, 0, [0, 1, 0, 1, .2, 0, 0, 0]);
            surface.pass.draw(3);
            uniforms.bind(surface.pass, 0, [1, 0, 0, 1, .8, 0, 0, 0]); // behind the first
            surface.pass.draw(3);
            surface.submit();
            return pixel(canvas);
        });
        expect(color).toEqual([0, 255, 0, 255]);
    });

    test('uniforms spill into more buffers and keep their values', async ({ page }) => {
        const color = await page.evaluate(async () => {
            const { gpu, COVER, pixel } = window.test;
            const device = await gpu.requestDevice();
            const canvas = document.querySelector("canvas")!;
            const surface = new gpu.Surface(device, canvas, { samples: 4 });
            const uniforms = surface.createUniforms(8, 4); // 4 draws per buffer
            const pipeline = await gpu.createPipeline(device, { shader: COVER, layout: [uniforms.layout], samples: 4, blend: "add", depth: "depth24plus", depthCompare: "always" });

            for (let frame = 0; frame < 2; frame++)
            {
                surface.pass.setPipeline(pipeline);
                for (let i = 0; i < 10; i++)
                {
                    uniforms.bind(surface.pass, 0, [i % 2 ? .1 : 0, i === 9 ? 1 : 0, 0, .1, 0, 0, 0, 0]);
                    surface.pass.draw(3);
                }
                surface.submit();
            }
            return pixel(canvas);
        });
        expect(Math.abs(color[0] - 128)).toBeLessThan(6); // 5 times .1
        expect(color[1]).toBe(255);
        expect(color[3]).toBeGreaterThan(250);
    });

    test('compute recorded after drawing began still runs first and feeds an indirect draw', async ({ page }) => {
        const color = await page.evaluate(async () => {
            const { gpu, COVER, pixel } = window.test;
            const device = await gpu.requestDevice();
            const canvas = document.querySelector("canvas")!;
            const surface = new gpu.Surface(device, canvas);
            const uniforms = surface.createUniforms(8);
            const pipeline = await gpu.createPipeline(device, { shader: COVER, layout: [uniforms.layout] });

            const indirect = gpu.createIndirect(device, [3, 0, 0, 0]); // no instances until compute says so
            const fill = await gpu.createCompute(device, {
                shader: `
                    @group(0) @binding(0) var<storage, read_write> draw: array<u32>;
                    @compute @workgroup_size(1) fn main() { draw[1] = 1; }`,
            });

            surface.pass.setPipeline(pipeline);
            uniforms.bind(surface.pass, 0, [0, 0, 1, 1, 0, 0, 0, 0]);
            surface.pass.drawIndirect(indirect, 0);
            gpu.dispatch(surface.encoder, fill, [gpu.createBindGroup(device, fill.getBindGroupLayout(0), [indirect])], [1]);
            surface.submit();
            return pixel(canvas);
        });
        expect(color).toEqual([0, 0, 255, 255]);
    });

    test('a resized canvas gets a new depth texture', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const { gpu, COVER, pixel } = window.test;
            const device = await gpu.requestDevice();
            const errors: string[] = [];
            device.addEventListener("uncapturederror", (event: any) => errors.push(event.error.message));
            const canvas = document.querySelector("canvas")!;
            const surface = new gpu.Surface(device, canvas);
            const uniforms = surface.createUniforms(8);
            const pipeline = await gpu.createPipeline(device, { shader: COVER, layout: [uniforms.layout] });
            let color;
            for (const size of [16, 40, 8])
            {
                canvas.width = canvas.height = size;
                surface.pass.setPipeline(pipeline);
                uniforms.bind(surface.pass, 0, [1, 1, 0, 1, 0, 0, 0, 0]);
                surface.pass.draw(3);
                surface.submit();
                color = pixel(canvas);
            }
            await device.queue.onSubmittedWorkDone();
            return { color, errors };
        });
        expect(result).toEqual({ color: [255, 255, 0, 255], errors: [] });
    });
});

test('@papit/game-engine WebGPU mipmaps average the level above', async ({ page }) => {
    const color = await page.evaluate(async () => {
        const { requestDevice, createTexture, readBuffer } = window.test.gpu;
        const device = await requestDevice();
        const image = new OffscreenCanvas(4, 4);
        const ctx = image.getContext("2d", { willReadFrequently: true })!; // software Chromium can't copy an accelerated one
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, 4, 4);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 2, 4); // half white, half black
        const texture = createTexture(device, image, { format: "rgba8unorm" });

        const buffer = device.createBuffer({ size: 256, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
        const encoder = device.createCommandEncoder();
        encoder.copyTextureToBuffer({ texture, mipLevel: 2 }, { buffer, bytesPerRow: 256 }, [1, 1]);
        device.queue.submit([encoder.finish()]);
        return { levels: texture.mipLevelCount, pixel: [...new Uint8Array(await readBuffer(device, buffer)).slice(0, 4)] };
    });
    expect(color.levels).toBe(3);
    expect(Math.abs(color.pixel[0] - 128)).toBeLessThan(3);
    expect(color.pixel[3]).toBe(255);
});

test('@papit/game-engine WebGPU loadTexture has the size of the image, and names a missing one', async ({ page }) => {
    const result = await page.evaluate(async () => {
        const { requestDevice, loadTexture } = window.test.gpu;
        const device = await requestDevice();
        const url = Object.assign(document.createElement("canvas"), { width: 6, height: 3 }).toDataURL();
        const { width, height, mipLevelCount } = await loadTexture(device, url);
        return [width, height, mipLevelCount, await loadTexture(device, "missing.png").catch((error: Error) => error.message)];
    });
    expect(result.slice(0, 3)).toEqual([6, 3, 3]);
    expect(result[3]).toContain("missing.png");
});
