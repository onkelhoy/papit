export type DeviceOptions = {
    /** Default `"high-performance"`. */
    powerPreference?: GPUPowerPreference;
    /** Features the game can't run without, requesting the device throws when one is missing. */
    features?: GPUFeatureName[];
};

/** Switched on when the adapter has them, check `device.features` before use. */
const OPTIONAL_FEATURES = ["indirect-first-instance", "timestamp-query", "shader-f16", "subgroups", "float32-filterable"] as GPUFeatureName[];

/** Raised to what the adapter allows, the defaults are too low for large scenes in storage buffers. */
const RAISED_LIMITS = [
    "maxBufferSize",
    "maxStorageBufferBindingSize",
    "maxStorageBuffersPerShaderStage",
    "maxComputeWorkgroupStorageSize",
    "maxComputeInvocationsPerWorkgroup",
    "maxComputeWorkgroupSizeX",
    "maxComputeWorkgroupSizeY",
] as const;

let shared: Promise<GPUDevice> | null = null;

/** Whether this browser and machine can run WebGPU. */
export async function supported(): Promise<boolean> {
    if (!globalThis.navigator?.gpu) return false;
    return await navigator.gpu.requestAdapter().catch(() => null) !== null;
}

/**
 * The device of the page. Every call gives the same one, so buffers and pipelines can be shared
 * between canvases. Options only count on the first call. After a loss the next call makes a new device.
 * @throws when WebGPU or a required feature is missing
 */
export function requestDevice(options: DeviceOptions = {}): Promise<GPUDevice> {
    if (shared) return shared;

    const request = createDevice(options);
    shared = request;

    const forget = () => {
        if (shared === request) shared = null;
    };
    request.then(device => device.lost.then(forget), forget);
    return request;
}

async function createDevice({ powerPreference = "high-performance", features = [] }: DeviceOptions) {
    if (!globalThis.navigator?.gpu) throw new Error("[error webgpu] this browser does not support WebGPU, or the page is not served over https");

    const adapter = await navigator.gpu.requestAdapter({ powerPreference });
    if (!adapter) throw new Error("[error webgpu] no GPU adapter available");

    const missing = features.filter(feature => !adapter.features.has(feature));
    if (missing.length > 0) throw new Error(`[error webgpu] the GPU does not support: ${missing.join(", ")}`);

    const requiredLimits: Record<string, number> = {};
    for (const limit of RAISED_LIMITS) requiredLimits[limit] = adapter.limits[limit];

    const device = await adapter.requestDevice({
        requiredFeatures: [...new Set([...features, ...OPTIONAL_FEATURES.filter(feature => adapter.features.has(feature))])],
        requiredLimits,
    });

    device.addEventListener("uncapturederror", event => {
        console.error("[error webgpu]", (event as GPUUncapturedErrorEvent).error.message);
    });
    return device;
}
