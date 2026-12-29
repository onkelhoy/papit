import { DEPTH_FORMAT } from "./pipeline";
import { DrawUniforms } from "./uniforms";

export type SurfaceOptions = {
    /** Color the canvas starts each frame with, transparent by default. */
    clear?: GPUColor;
    /** `"premultiplied"` (default) lets the page show through. */
    alpha?: GPUCanvasAlphaMode;
    /** Samples per pixel: 1 (default) or 4 for smooth edges. Pipelines need the same number. */
    samples?: 1 | 4;
};

/**
 * A canvas to draw on, with its depth texture. A frame starts at the first use of `pass` or
 * `encoder` and ends with `submit`.
 */
export class Surface {
    readonly device: GPUDevice;
    readonly canvas: HTMLCanvasElement | OffscreenCanvas;
    readonly context: GPUCanvasContext;
    readonly format: GPUTextureFormat;
    readonly samples: 1 | 4;
    clear: GPUColor;

    private readonly uniforms: DrawUniforms[] = [];
    private before: GPUCommandEncoder | null = null;
    private commands: GPUCommandEncoder | null = null;
    private currentPass: GPURenderPassEncoder | null = null;
    private depth: GPUTexture | null = null;
    private color: GPUTexture | null = null;

    constructor(device: GPUDevice, canvas: HTMLCanvasElement | OffscreenCanvas, options: SurfaceOptions = {}) {
        const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
        if (!context) throw new Error("[error webgpu] the canvas already has another kind of context");

        this.device = device;
        this.canvas = canvas;
        this.context = context;
        this.format = navigator.gpu.getPreferredCanvasFormat();
        this.clear = options.clear ?? [0, 0, 0, 0];
        this.samples = options.samples ?? 1;
        context.configure({ device, format: this.format, alphaMode: options.alpha ?? "premultiplied" });
    }

    /** Whether something was recorded since the last `submit`. */
    get recording() {
        return this.currentPass !== null || this.before !== null;
    }

    /** For compute this frame. It runs before `pass`, also when recorded after drawing began. */
    get encoder(): GPUCommandEncoder {
        return this.before ??= this.device.createCommandEncoder({ label: "before drawing" });
    }

    /** Draws onto the canvas. The first use in a frame clears it. */
    get pass(): GPURenderPassEncoder {
        return this.currentPass ??= this.begin();
    }

    /** Uniforms that change per draw, sent along with each `submit`. */
    createUniforms(length: number, perPage?: number): DrawUniforms {
        const uniforms = new DrawUniforms(this.device, length, perPage);
        this.uniforms.push(uniforms);
        return uniforms;
    }

    /** Ends the frame and sends it to the GPU. Without anything recorded, the canvas stays as it is. */
    submit() {
        if (!this.recording) return;

        this.currentPass?.end();
        for (const uniforms of this.uniforms) uniforms.flush();

        const buffers: GPUCommandBuffer[] = [];
        if (this.before) buffers.push(this.before.finish());
        if (this.commands) buffers.push(this.commands.finish());
        this.device.queue.submit(buffers);

        this.before = null;
        this.commands = null;
        this.currentPass = null;
    }

    /** Frees the textures and uniforms. The device is shared, so it stays. */
    destroy() {
        this.depth?.destroy();
        this.color?.destroy();
        for (const uniforms of this.uniforms) uniforms.destroy();
        this.context.unconfigure();
    }

    private begin() {
        const target = this.context.getCurrentTexture();
        this.resize(target.width, target.height);

        this.commands = this.device.createCommandEncoder({ label: "draw" });
        const view = target.createView();
        return this.commands.beginRenderPass({
            colorAttachments: [{
                view: this.color?.createView() ?? view,
                resolveTarget: this.color ? view : undefined,
                clearValue: this.clear,
                loadOp: "clear",
                storeOp: this.color ? "discard" : "store",
            }],
            depthStencilAttachment: {
                view: this.depth!.createView(),
                depthClearValue: 1,
                depthLoadOp: "clear",
                depthStoreOp: "discard",
            },
        });
    }

    private resize(width: number, height: number) {
        if (this.depth?.width === width && this.depth.height === height) return;

        this.depth?.destroy();
        this.color?.destroy();

        const size = [width, height];
        const usage = GPUTextureUsage.RENDER_ATTACHMENT;
        this.depth = this.device.createTexture({ label: "depth", size, usage, format: DEPTH_FORMAT, sampleCount: this.samples });
        if (this.samples > 1)
        {
            this.color = this.device.createTexture({ label: "samples", size, usage, format: this.format, sampleCount: this.samples });
        }
    }
}
