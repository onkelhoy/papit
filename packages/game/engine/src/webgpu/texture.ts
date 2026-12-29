export type TextureOptions = {
    label?: string;
    /** Smaller copies for when it's far away. Default true. */
    mipmaps?: boolean;
    /** Colors by default. Use `"rgba8unorm"` for data, like normal maps. */
    format?: "rgba8unorm" | "rgba8unorm-srgb";
};

/** Fetches an image into a texture. */
export async function loadTexture(device: GPUDevice, url: string, options: TextureOptions = {}): Promise<GPUTexture> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`[error webgpu] could not load texture ${url}: ${response.status}`);

    const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" });
    const texture = createTexture(device, image, { label: url, ...options });
    image.close();
    return texture;
}

/** A texture from an image, bitmap or canvas. */
export function createTexture(device: GPUDevice, image: ImageBitmap | HTMLCanvasElement | OffscreenCanvas, options: TextureOptions = {}): GPUTexture {
    const { width, height } = image;
    const levels = options.mipmaps === false ? 1 : 1 + Math.floor(Math.log2(Math.max(width, height)));

    const texture = device.createTexture({
        label: options.label,
        size: [width, height],
        format: options.format ?? "rgba8unorm-srgb",
        mipLevelCount: levels,
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture({ source: image }, { texture }, [width, height]);

    if (levels > 1) generateMipmaps(device, texture);
    return texture;
}

/** Smooth between pixels and mipmaps, repeating past the edges. */
export function createSampler(device: GPUDevice, options: GPUSamplerDescriptor = {}): GPUSampler {
    return device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
        addressModeU: "repeat",
        addressModeV: "repeat",
        ...options,
    });
}

const MIPMAP_SHADER = /* wgsl */ `
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var smooth_sampler: sampler;

struct Corner { @builtin(position) position: vec4f, @location(0) uv: vec2f }

@vertex fn corner(@builtin(vertex_index) index: u32) -> Corner {
    let uv = vec2f(f32((index << 1) & 2), f32(index & 2));
    return Corner(vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1), uv);
}

@fragment fn shrink(in: Corner) -> @location(0) vec4f {
    return textureSample(source, smooth_sampler, in.uv);
}`;

const mipmapPipelines = new WeakMap<GPUDevice, Map<GPUTextureFormat, GPURenderPipeline>>();

/** Fills every smaller level from the one above it. The texture needs `RENDER_ATTACHMENT`. */
export function generateMipmaps(device: GPUDevice, texture: GPUTexture) {
    const pipeline = mipmapPipeline(device, texture.format);
    const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
    const encoder = device.createCommandEncoder({ label: "mipmaps" });

    for (let level = 1; level < texture.mipLevelCount; level++)
    {
        const pass = encoder.beginRenderPass({
            colorAttachments: [{
                view: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }),
                loadOp: "clear",
                storeOp: "store",
            }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 }) },
                { binding: 1, resource: sampler },
            ],
        }));
        pass.draw(3);
        pass.end();
    }
    device.queue.submit([encoder.finish()]);
}

function mipmapPipeline(device: GPUDevice, format: GPUTextureFormat) {
    let formats = mipmapPipelines.get(device);
    if (!formats) mipmapPipelines.set(device, formats = new Map());

    let pipeline = formats.get(format);
    if (!pipeline)
    {
        const module = device.createShaderModule({ label: "mipmaps", code: MIPMAP_SHADER });
        pipeline = device.createRenderPipeline({
            label: "mipmaps",
            layout: "auto",
            vertex: { module },
            fragment: { module, targets: [{ format }] },
        });
        formats.set(format, pipeline);
    }
    return pipeline;
}
