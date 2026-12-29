import { DrawUniforms, requestDevice, Surface } from "@papit/webgpu";

import { Layer } from "./layer";
import type { WebGPUSetting } from "../types";

type Setup = (layer: LayerGPU) => void | Promise<void>;

/**
 * One WebGPU canvas. The browser hands out a GPU device asynchronously, so create pipelines and
 * buffers in `setup`. Nothing draws on the layer until that is done, the rest of the game runs on.
 */
export class LayerGPU extends Layer<GPUCanvasContext> {
    /** Resolves once the layer has its device, rejects when there is none to get. */
    readonly ready: Promise<this>;

    private connection: Promise<void>;
    private current: Surface | null = null;
    private readonly setups: Setup[] = [];
    private pending = 0;

    constructor(setting: WebGPUSetting, name: string) {
        super(setting, name);
        this.connection = this.connect();
        this.ready = this.connection.then(() => this);
    }

    override get drawable() {
        return this.current !== null && this.pending === 0 && this.width > 0 && this.height > 0;
    }

    /** The canvas on the GPU. Throws before `ready`. */
    get surface(): Surface {
        if (!this.current) throw new Error("[error engine] the WebGPU layer has no device yet, use setup() or await ready");
        return this.current;
    }
    get device(): GPUDevice {
        return this.surface.device;
    }
    /** The render pass of this frame, sent after the loop callback. */
    get pass(): GPURenderPassEncoder {
        return this.surface.pass;
    }
    /** For compute this frame, it runs before everything drawn in `pass`. */
    get encoder(): GPUCommandEncoder {
        return this.surface.encoder;
    }

    /**
     * Runs `create` once the device is there, and again with a new device when the GPU was lost
     * (driver crash, sleeping laptop). Make everything that lives on the GPU in here.
     */
    async setup(create: Setup): Promise<void> {
        this.pending++; // counts from the start, so nothing draws in between
        try
        {
            let surface: Surface | null;
            do
            {
                await this.connection;
                surface = this.current;
                await create(this);
            } while (surface !== this.current); // lost halfway, so it was made on the old device
            this.setups.push(create);
        }
        finally
        {
            this.pending--;
        }
    }

    /** Uniforms that change per draw, `length` float32 values each. */
    createUniforms(length: number, perPage?: number): DrawUniforms {
        return this.surface.createUniforms(length, perPage);
    }

    override submit() {
        this.current?.submit();
    }

    // the pass clears on its first use
    protected prepare() { }

    private async connect() {
        const device = await requestDevice();
        this.current = new Surface(device, this.element, (this.setting as WebGPUSetting).contextSetting);
        device.lost.then(this.handlelost);
    }

    private handlelost = async (info: GPUDeviceLostInfo) => {
        console.warn(`[warn engine] the GPU of layer "${this.name}" was lost, setting it up again. ${info.message}`);
        this.current = null;
        this.pending++;
        try
        {
            this.connection = this.connect();
            await this.connection;
            for (const create of this.setups) await create(this);
        }
        catch (error)
        {
            console.error(`[error engine] could not restore layer "${this.name}"`, error);
        }
        finally
        {
            this.pending--;
        }
    }
}
