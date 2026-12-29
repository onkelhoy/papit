/// <reference types="@webgpu/types" preserve="true" />

/** WGSL code, or where to fetch it. */
export type ShaderSource = string | { url: string };

/** Numbers as the GPU takes them. A `Matrix4` is float64, so use its `toFloat32` first. */
export type GPUData = Float32Array | Uint32Array | Int32Array | Uint16Array | Uint8Array;
