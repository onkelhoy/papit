/** Threads per axis, a missing axis is 1. */
export type Workgroups = [x: number, y?: number, z?: number];

/**
 * Records one compute pass: `groups` are bound in order, then `workgroups` run.
 * Pass a buffer instead of numbers to let an earlier compute pass decide how much runs.
 */
export function dispatch(encoder: GPUCommandEncoder, pipeline: GPUComputePipeline, groups: GPUBindGroup[], workgroups: Workgroups | GPUBuffer) {
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    for (let i = 0; i < groups.length; i++) pass.setBindGroup(i, groups[i]);

    if (Array.isArray(workgroups)) pass.dispatchWorkgroups(...workgroups);
    else pass.dispatchWorkgroupsIndirect(workgroups, 0);
    pass.end();
}

/** Runs one compute pass right away. */
export function compute(device: GPUDevice, pipeline: GPUComputePipeline, groups: GPUBindGroup[], workgroups: Workgroups | GPUBuffer) {
    const encoder = device.createCommandEncoder();
    dispatch(encoder, pipeline, groups, workgroups);
    device.queue.submit([encoder.finish()]);
}

/**
 * The arguments of an indirect draw, which a compute shader fills in (as `array<u32>` or atomics).
 * Indexed: index count, instance count, first index, base vertex, first instance.
 * Not indexed: vertex count, instance count, first vertex, first instance.
 */
export function createIndirect(device: GPUDevice, values: number[] | Uint32Array): GPUBuffer {
    const data = values instanceof Uint32Array ? values : new Uint32Array(values);
    const buffer = device.createBuffer({
        label: "indirect draw",
        size: data.byteLength,
        usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
        mappedAtCreation: true,
    });
    new Uint32Array(buffer.getMappedRange()).set(data);
    buffer.unmap();
    return buffer;
}
