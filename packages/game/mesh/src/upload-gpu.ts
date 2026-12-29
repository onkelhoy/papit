/// <reference types="@webgpu/types" preserve="true" />

import type { Mesh } from "./types";
import { ATTRIBUTES } from "./upload";

/** Vertex buffers of every uploaded mesh, for `buffers` in a pipeline. The locations are `ATTRIBUTES`. */
export const MESH_LAYOUT: GPUVertexBufferLayout[] = [
    vertexBuffer(ATTRIBUTES.position, "float32x3", 12),
    vertexBuffer(ATTRIBUTES.normal, "float32x3", 12),
    vertexBuffer(ATTRIBUTES.color, "float32x4", 16),
    vertexBuffer(ATTRIBUTES.uv, "float32x2", 8),
];

/** `MESH_LAYOUT` plus joints and weights, for meshes with a skin. */
export const SKINNED_MESH_LAYOUT: GPUVertexBufferLayout[] = [
    ...MESH_LAYOUT,
    vertexBuffer(ATTRIBUTES.joints, "uint16x4", 8),
    vertexBuffer(ATTRIBUTES.weights, "float32x4", 16),
];

export type MeshBuffers = {
    /** In the order of `MESH_LAYOUT` or `SKINNED_MESH_LAYOUT`. Shaders can read them as storage too. */
    vertices: GPUBuffer[];
    indices: GPUBuffer | null;
    indexFormat: GPUIndexFormat;
    /** vertices, or indices when indexed */
    count: number;
    /** bind and draw as triangles */
    draw(pass: GPURenderPassEncoder, instances?: number, firstInstance?: number): void;
    /** bind and draw with arguments a compute shader wrote, start from `indirectArguments` */
    drawIndirect(pass: GPURenderPassEncoder, buffer: GPUBuffer, offset?: number): void;
    /** `createIndirect` values that draw this mesh, the instance count is the second one */
    indirectArguments(instances?: number): number[];
    /** free the buffers */
    destroy(): void;
};

/**
 * Upload a mesh to WebGPU. Missing colours become white and missing uvs 0,
 * so one pipeline fits every mesh.
 */
export function uploadGPU(device: GPUDevice, mesh: Mesh): MeshBuffers {
    const size = mesh.positions.length / 3;
    const usage = GPUBufferUsage.VERTEX | GPUBufferUsage.STORAGE;
    const vertex = (data: Float32Array | Uint16Array, label: string) => createBuffer(device, data, usage, label);

    const vertices = [
        vertex(mesh.positions, "positions"),
        vertex(mesh.normals, "normals"),
        vertex(mesh.colors ?? new Float32Array(size * 4).fill(1), "colors"),
        vertex(mesh.uvs ?? new Float32Array(size * 2), "uvs"),
    ];
    if (mesh.joints && mesh.weights) vertices.push(vertex(mesh.joints, "joints"), vertex(mesh.weights, "weights"));

    const indices = mesh.indices ? createBuffer(device, mesh.indices, GPUBufferUsage.INDEX | GPUBufferUsage.STORAGE, "indices") : null;
    const indexFormat: GPUIndexFormat = mesh.indices instanceof Uint32Array ? "uint32" : "uint16";
    const count = mesh.indices ? mesh.indices.length : size;

    const bind = (pass: GPURenderPassEncoder) => {
        for (let i = 0; i < vertices.length; i++) pass.setVertexBuffer(i, vertices[i]);
        if (indices) pass.setIndexBuffer(indices, indexFormat);
    };

    return {
        vertices, indices, indexFormat, count,
        draw(pass, instances = 1, firstInstance = 0) {
            bind(pass);
            if (indices) pass.drawIndexed(count, instances, 0, 0, firstInstance);
            else pass.draw(count, instances, 0, firstInstance);
        },
        drawIndirect(pass, buffer, offset = 0) {
            bind(pass);
            if (indices) pass.drawIndexedIndirect(buffer, offset);
            else pass.drawIndirect(buffer, offset);
        },
        indirectArguments(instances = 1) {
            return indices ? [count, instances, 0, 0, 0] : [count, instances, 0, 0];
        },
        destroy() {
            for (const buffer of vertices) buffer.destroy();
            indices?.destroy();
        },
    };
}

function createBuffer(device: GPUDevice, data: Float32Array | Uint16Array | Uint32Array, usage: GPUBufferUsageFlags, label: string): GPUBuffer {
    const size = Math.max(Math.ceil(data.byteLength / 4) * 4, 4); // a mapped buffer is a multiple of 4 bytes
    const buffer = device.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST, mappedAtCreation: true });
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    buffer.unmap();
    return buffer;
}

function vertexBuffer(shaderLocation: number, format: GPUVertexFormat, arrayStride: number): GPUVertexBufferLayout {
    return { arrayStride, attributes: [{ shaderLocation, format, offset: 0 }] };
}
