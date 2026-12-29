import { Camera, GameEngine, GameObject } from '@papit/game-engine';
import { createPipeline, supported } from '@papit/webgpu';

const SHADER = `
struct Draw { matrix: mat4x4f, color: vec4f }
@group(0) @binding(0) var<uniform> draw: Draw;
@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let corners = array(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1));
    return draw.matrix * vec4f(corners[index], 0, 1);
}
@fragment fn fragment() -> @location(0) vec4f { return draw.color; }`;

/** A square of 2 by 2 units, facing +z. */
class Square extends GameObject {
    values = new Float32Array(20);
    draws = 0;

    constructor(assets, color) {
        super();
        this.assets = assets;
        this.values.set(color, 16);
    }

    render({ pass, camera }) {
        const { pipeline, uniforms } = this.assets;
        camera.projectionMatrix.clone.multiply(camera.viewMatrix).multiply(this.worldMatrix).toFloat32(this.values);
        pass.setPipeline(pipeline);
        uniforms.bind(pass, 0, this.values);
        pass.draw(6);
        this.draws++;
    }
}

/** An engine with a camera at z = 5, `assets.setups` counts how often the GPU side was made. */
function create(...others) {
    const engine = new GameEngine({ name: "main", query: "#gpu", type: "webgpu" }, ...others);
    const layer = engine.layers.main;
    const assets = { setups: 0 };
    const setup = layer.setup(async ({ device }) => {
        assets.uniforms = layer.createUniforms(20);
        assets.pipeline = await createPipeline(device, { shader: SHADER, layout: [assets.uniforms.layout] });
        assets.setups++;
    });
    layer.camera = new Camera();
    layer.camera.position.z = 5;
    return { engine, layer, assets, setup };
}

/** The next frame, with the color in the middle of the canvas while it is still readable. */
function frame(engine, canvas = engine.canvas) {
    return new Promise(resolve => engine.loop(() => {
        engine.loop(() => { });
        queueMicrotask(() => {
            const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d");
            copy.drawImage(canvas, 0, 0);
            resolve([...copy.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data]);
        });
    }));
}

window.test = { Camera, GameEngine, GameObject, Square, create, frame, supported: await supported() };
