import { createShader } from "./shader";
import type { ShaderSource } from "../types";

/** The depth format of a `Surface`, and what a pipeline expects by default. */
export const DEPTH_FORMAT: GPUTextureFormat = "depth24plus";

export type Blend = "none" | "alpha" | "add";

export type PipelineOptions = {
    label?: string;
    /** WGSL with one `@vertex` and one `@fragment` function. */
    shader: ShaderSource;
    /** Layout of the vertex buffers, empty when the shader reads storage buffers instead. */
    buffers?: GPUVertexBufferLayout[];
    /** Bind group layouts in order. Left out, they are read from the shader. */
    layout?: GPUBindGroupLayout[];
    /** Values for `override` constants in the shader. */
    constants?: Record<string, number>;
    /** Color format, the preferred canvas format by default. */
    format?: GPUTextureFormat;
    /** `false` for a pass without a depth texture. Default `DEPTH_FORMAT`. */
    depth?: GPUTextureFormat | false;
    /** Default true, turn it off for transparent things. */
    depthWrite?: boolean;
    depthCompare?: GPUCompareFunction;
    /** `"alpha"` takes premultiplied colors, like the canvas. Default `"none"`. */
    blend?: Blend;
    /** Default `"back"`. */
    cull?: GPUCullMode;
    topology?: GPUPrimitiveTopology;
    /** Samples per pixel, the same as the surface. Default 1. */
    samples?: number;
};

export type ComputeOptions = {
    label?: string;
    /** WGSL with one `@compute` function, or name the one to use in `entry`. */
    shader: ShaderSource;
    entry?: string;
    /** Bind group layouts in order. Left out, they are read from the shader. */
    layout?: GPUBindGroupLayout[];
    /** Values for `override` constants in the shader. */
    constants?: Record<string, number>;
};

const BLENDS: Record<Blend, GPUBlendState | undefined> = {
    none: undefined,
    alpha: {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
    },
    add: {
        color: { srcFactor: "one", dstFactor: "one" },
        alpha: { srcFactor: "one", dstFactor: "one" },
    },
};

/**
 * A render pipeline from one WGSL source.
 * @throws when the shader or the options don't fit together
 */
export async function createPipeline(device: GPUDevice, options: PipelineOptions): Promise<GPURenderPipeline> {
    const { label = "pipeline", depth = DEPTH_FORMAT, constants } = options;
    const module = await createShader(device, options.shader, label);

    return device.createRenderPipelineAsync({
        label,
        layout: pipelineLayout(device, options.layout),
        vertex: { module, buffers: options.buffers, constants },
        fragment: {
            module,
            constants,
            targets: [{
                format: options.format ?? navigator.gpu.getPreferredCanvasFormat(),
                blend: BLENDS[options.blend ?? "none"],
            }],
        },
        primitive: { topology: options.topology ?? "triangle-list", cullMode: options.cull ?? "back" },
        depthStencil: depth === false ? undefined : {
            format: depth,
            depthWriteEnabled: options.depthWrite ?? true,
            depthCompare: options.depthCompare ?? "less",
        },
        multisample: { count: options.samples ?? 1 },
    });
}

/**
 * A compute pipeline from one WGSL source.
 * @throws when the shader or the options don't fit together
 */
export async function createCompute(device: GPUDevice, options: ComputeOptions): Promise<GPUComputePipeline> {
    const { label = "compute" } = options;
    const module = await createShader(device, options.shader, label);

    return device.createComputePipelineAsync({
        label,
        layout: pipelineLayout(device, options.layout),
        compute: { module, entryPoint: options.entry, constants: options.constants },
    });
}

function pipelineLayout(device: GPUDevice, layout?: GPUBindGroupLayout[]) {
    return layout ? device.createPipelineLayout({ bindGroupLayouts: layout }) : "auto";
}
