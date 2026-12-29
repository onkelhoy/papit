import { Camera, GameEngine, GameObject, orbit } from '@papit/game-engine';
import { createPipeline, supported } from '@papit/webgpu';

const shader = /* wgsl */ `
struct Draw { viewProjection: mat4x4f, model: mat4x4f }
@group(0) @binding(0) var<uniform> draw: Draw;

struct Vertex { @builtin(position) position: vec4f, @location(0) color: vec3f }

// a cube without vertex buffers: 6 faces of 2 triangles, all from the vertex index
@vertex fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
    let corners = array(vec2f(-.5, -.5), vec2f(.5, -.5), vec2f(.5, .5), vec2f(.5, .5), vec2f(-.5, .5), vec2f(-.5, -.5));
    let face = index / 6;
    let axis = face / 2;
    let side = f32(face % 2) * 2 - 1;
    var corner = corners[index % 6];
    corner.x *= side; // the other way around on the far side, so it still faces outwards

    var position: vec3f;
    position[axis] = side * .5;
    position[(axis + 1) % 3] = corner.x;
    position[(axis + 2) % 3] = corner.y;

    var normal = vec3f(0);
    normal[axis] = side;
    let light = max(dot(normalize((draw.model * vec4f(normal, 0)).xyz), normalize(vec3f(.4, .8, .6))), 0) * .7 + .3;

    return Vertex(draw.viewProjection * draw.model * vec4f(position, 1), (normal * .4 + .6) * light);
}

@fragment fn fragment(in: Vertex) -> @location(0) vec4f {
    return vec4f(in.color, 1);
}`;

/** both matrices of one draw, as float32 */
const values = new Float32Array(32);
/** made in setup, and made again when the GPU is lost */
const gpu = {};

class Cube extends GameObject {
    speed = 0;

    update(dt) {
        this.rotation.y += this.speed * dt;
    }

    render({ pass, camera }) {
        camera.projectionMatrix.multiply(camera.viewMatrix).toFloat32(values);
        this.worldMatrix.toFloat32(values, 16);

        pass.setPipeline(gpu.pipeline);
        gpu.uniforms.bind(pass, 0, values);
        pass.draw(36);
    }
}

if (await supported()) start();
else document.body.textContent = "This browser does not support WebGPU";

function start() {
    const engine = new GameEngine({ name: "main", query: "canvas", type: "webgpu", contextSetting: { samples: 4 } });
    const layer = engine.layers.main;

    layer.setup(async ({ device }) => {
        gpu.uniforms = layer.createUniforms(32);
        gpu.pipeline = await createPipeline(device, { label: "cube", shader, layout: [gpu.uniforms.layout], samples: 4 });
    });

    const center = engine.add(new Cube());
    center.speed = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : .5;
    for (let i = 0; i < 6; i++)
    {
        const moon = center.add(new Cube());
        const angle = i * Math.PI / 3;
        moon.position.set([Math.cos(angle) * 2, 0, Math.sin(angle) * 2]);
        moon.scale.set([.4, .4, .4]);
    }

    layer.camera = new Camera({ controllers: [orbit({ distance: 6, yaw: .6, pitch: .4 })] });
    engine.start();
}
