import type { GPUData } from "./types";

/**
 * A GPU buffer filled with `data`, or empty with a size in bytes. It can always be written to.
 * @param usage `GPUBufferUsage` flags, like `GPUBufferUsage.VERTEX`
 */
export function createBuffer(device: GPUDevice, data: GPUData | number, usage: GPUBufferUsageFlags, label?: string): GPUBuffer {
    const bytes = typeof data === "number" ? data : data.byteLength;
    const buffer = device.createBuffer({
        label,
        size: Math.max(align(bytes, 4), 4), // copies work in steps of 4 bytes
        usage: usage | GPUBufferUsage.COPY_DST,
        mappedAtCreation: typeof data !== "number",
    });

    if (typeof data !== "number")
    {
        const target = new Uint8Array(buffer.getMappedRange());
        target.set(new Uint8Array(data.buffer, data.byteOffset, bytes));
        buffer.unmap();
    }
    return buffer;
}

/** A storage buffer, readable by shaders of every kind and by `readBuffer`. */
export function createStorage(device: GPUDevice, data: GPUData | number, usage: GPUBufferUsageFlags = 0, label?: string): GPUBuffer {
    return createBuffer(device, data, usage | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, label);
}

/** A bind group with the buffers, textures and samplers in binding order, from 0. */
export function createBindGroup(device: GPUDevice, layout: GPUBindGroupLayout, resources: Array<GPUBuffer | GPUBindingResource>, label?: string): GPUBindGroup {
    return device.createBindGroup({
        label,
        layout,
        entries: resources.map((resource, binding) => ({
            binding,
            resource: resource instanceof GPUBuffer ? { buffer: resource } : resource,
        })),
    });
}

/**
 * Copies a buffer back from the GPU. Waits for work already submitted, so it's for results and
 * debugging, not for every frame. The buffer needs `COPY_SRC`, a `createStorage` buffer has it.
 */
export async function readBuffer(device: GPUDevice, buffer: GPUBuffer): Promise<ArrayBuffer> {
    const staging = device.createBuffer({ size: buffer.size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, staging, 0, buffer.size);
    device.queue.submit([encoder.finish()]);

    await staging.mapAsync(GPUMapMode.READ);
    const copy = staging.getMappedRange().slice(0);
    staging.destroy();
    return copy;
}

/** `value` rounded up to a multiple of `step`. */
export function align(value: number, step: number) {
    return Math.ceil(value / step) * step;
}
