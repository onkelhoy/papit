import type { ShaderSource } from "../types";

/**
 * Compiles WGSL.
 * @throws with line and message when it doesn't compile
 */
export async function createShader(device: GPUDevice, source: ShaderSource, label = "shader"): Promise<GPUShaderModule> {
    const code = typeof source === "string" ? source : await load(source.url);

    // the scope keeps the browser from reporting the same error a second time
    device.pushErrorScope("validation");
    const shader = device.createShaderModule({ label, code });
    const scope = device.popErrorScope();

    const { messages } = await shader.getCompilationInfo();
    const scopeError = await scope;

    const errors = messages.filter(message => message.type === "error");
    if (errors.length > 0)
    {
        const lines = errors.map(({ lineNum, linePos, message }) => `${label}:${lineNum}:${linePos} ${message}`);
        throw new Error(`[error webgpu] could not compile\n${lines.join("\n")}`);
    }
    if (scopeError) throw new Error(`[error webgpu] could not compile ${label}: ${scopeError.message}`);

    return shader;
}

async function load(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`[error webgpu] could not load shader ${url}: ${response.status}`);
    return response.text();
}
