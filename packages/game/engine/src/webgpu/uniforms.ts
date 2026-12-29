import { align } from "./buffer";

type Page = { buffer: GPUBuffer; group: GPUBindGroup };

/**
 * Uniforms that change per draw, like the matrix of each object. One large buffer holds the values
 * of every draw in the frame and is written once by `flush`, so drawing allocates nothing.
 * Give `layout` to the pipeline, a layout read from the shader can't do this.
 */
export class DrawUniforms {
    readonly layout: GPUBindGroupLayout;
    /** Float32 values per draw. */
    readonly length: number;

    private readonly device: GPUDevice;
    private readonly stride: number;
    private readonly perPage: number;
    private readonly pages: Page[] = [];
    private readonly offset = new Uint32Array(1);
    private data: Float32Array<ArrayBuffer>;
    private count = 0;

    /**
     * @param length float32 values per draw, a mat4x4f is 16
     * @param perPage draws per buffer, more buffers are added when a frame needs them
     */
    constructor(device: GPUDevice, length: number, perPage = 1024) {
        this.device = device;
        this.length = length;
        this.perPage = perPage;
        this.stride = align(length * 4, device.limits.minUniformBufferOffsetAlignment);
        this.data = new Float32Array(this.stride / 4 * perPage);
        this.layout = device.createBindGroupLayout({
            label: "draw uniforms",
            entries: [{
                binding: 0,
                visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
                buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: align(length * 4, 16) },
            }],
        });
    }

    /** Draws so far this frame. */
    get size() {
        return this.count;
    }

    /** Stores the values of the next draw and binds them as `@group(index) @binding(0)`. */
    bind(pass: GPURenderPassEncoder, index: number, values: ArrayLike<number>) {
        const draw = this.count++;
        const start = draw * this.stride / 4;
        if (start >= this.data.length) this.grow();
        this.data.set(values, start);

        const page = Math.floor(draw / this.perPage);
        this.offset[0] = (draw % this.perPage) * this.stride;
        pass.setBindGroup(index, this.page(page).group, this.offset, 0, 1);
    }

    /** Sends the values of this frame to the GPU, before the draws are submitted. A `Surface` does this for you. */
    flush() {
        const pageLength = this.perPage * this.stride / 4;
        const used = this.count * this.stride / 4;
        for (let start = 0, i = 0; start < used; start += pageLength, i++)
        {
            this.device.queue.writeBuffer(this.pages[i].buffer, 0, this.data, start, Math.min(pageLength, used - start));
        }
        this.count = 0;
    }

    destroy() {
        for (const { buffer } of this.pages) buffer.destroy();
        this.pages.length = 0;
    }

    private grow() {
        const data = new Float32Array(this.data.length * 2);
        data.set(this.data);
        this.data = data;
    }

    private page(index: number) {
        return this.pages[index] ??= this.createPage();
    }

    private createPage(): Page {
        const buffer = this.device.createBuffer({
            label: "draw uniforms",
            size: this.perPage * this.stride,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        const group = this.device.createBindGroup({
            layout: this.layout,
            entries: [{ binding: 0, resource: { buffer, size: align(this.length * 4, 16) } }],
        });
        return { buffer, group };
    }
}
