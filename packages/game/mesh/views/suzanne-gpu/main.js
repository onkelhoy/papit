import { Camera, GameEngine, GameObject, orbit } from '@papit/game-engine';
import { MESH_LAYOUT, loadGLTF, uploadGPU } from '@papit/game-mesh';
import { createPipeline, supported } from '@papit/webgpu';

// The same model as the suzanne demo on a WebGPU layer, drag to orbit, wheel to zoom
const shader = /* wgsl */ `
struct Draw { viewProjection: mat4x4f, model: mat4x4f }
@group(0) @binding(0) var<uniform> draw: Draw;

struct Vertex {
    @builtin(position) position: vec4f,
    @location(0) normal: vec3f,
    @location(1) color: vec4f,
}

@vertex fn vertex(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) color: vec4f) -> Vertex {
    return Vertex(draw.viewProjection * draw.model * vec4f(position, 1), (draw.model * vec4f(normal, 0)).xyz, color);
}

@fragment fn fragment(in: Vertex) -> @location(0) vec4f {
    let light = max(dot(normalize(in.normal), normalize(vec3f(.4, .8, .6))), 0) * .7 + .3;
    return vec4f(in.color.rgb * light, 1);
}`;

const values = new Float32Array(32);
const gpu = {};

class Model extends GameObject {
    speed = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : .3;

    update(dt) {
        this.rotation.y += this.speed * dt;
    }

    render({ pass, camera }) {
        camera.projectionMatrix.multiply(camera.viewMatrix).toFloat32(values);
        this.worldMatrix.toFloat32(values, 16);

        pass.setPipeline(gpu.pipeline);
        gpu.uniforms.bind(pass, 0, values);
        for (const mesh of gpu.meshes) mesh.draw(pass);
    }
}

if (await supported()) start();
else document.body.textContent = "This browser does not support WebGPU";

async function start() {
    const gltf = await loadGLTF("../suzanne/public/models/suzanne.glb");
    const engine = new GameEngine({ name: "main", query: "canvas", type: "webgpu", contextSetting: { samples: 4 } });
    const layer = engine.layers.main;

    layer.setup(async ({ device }) => {
        gpu.uniforms = layer.createUniforms(32);
        gpu.meshes = gltf.meshes.flatMap(mesh => mesh.primitives.map(primitive => uploadGPU(device, primitive)));
        gpu.pipeline = await createPipeline(device, {
            label: "mesh",
            shader,
            buffers: MESH_LAYOUT,
            layout: [gpu.uniforms.layout],
            samples: 4,
        });
    });

    engine.add(new Model());
    layer.camera = new Camera({ controllers: [orbit({ distance: 6, yaw: .5, pitch: .3 })] });
    engine.start();
}
