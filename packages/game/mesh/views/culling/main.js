import { Camera, GameEngine, GameObject, fps } from '@papit/game-engine';
import { MESH_LAYOUT, MeshBuilder, uploadGPU } from '@papit/game-mesh';
import { createBindGroup, createBuffer, createCompute, createIndirect, createPipeline, createStorage, dispatch, readBuffer, supported } from '@papit/webgpu';

// 100 000 spheres in one draw. A compute shader picks the visible ones, click to fly with WASD
const COUNT = 100_000;
const SIZE = 200;

const form = document.querySelector("form");
const output = document.querySelector("output");
const gpu = {};

class Field extends GameObject {
    // camera matrix, then the culling flag as u32, padded to 16 bytes
    uniform = new Float32Array(20);
    flag = new Uint32Array(this.uniform.buffer, 64, 1);

    render({ pass, encoder, camera, device }) {
        camera.projectionMatrix.multiply(camera.viewMatrix).toFloat32(this.uniform);
        this.flag[0] = form.culling.checked ? 1 : 0;
        device.queue.writeBuffer(gpu.camera, 0, this.uniform);
        device.queue.writeBuffer(gpu.indirect, 0, gpu.arguments); // back to no instances

        dispatch(encoder, gpu.cull, [gpu.cullGroup], [Math.ceil(COUNT / 64)]);

        pass.setPipeline(gpu.pipeline);
        pass.setBindGroup(0, gpu.drawGroup);
        gpu.mesh.drawIndirect(pass, gpu.indirect);
    }
}

if (await supported()) start();
else document.body.textContent = "This browser does not support WebGPU";

function start() {
    const instances = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++)
    {
        const place = () => (Math.random() - .5) * SIZE;
        instances.set([place(), place(), place(), .3 + Math.random() * .5], i * 4);
    }
    const sphere = new MeshBuilder().sphere().build();

    const engine = new GameEngine({ name: "main", query: "canvas", type: "webgpu" });
    const layer = engine.layers.main;

    layer.setup(async ({ device }) => {
        gpu.mesh = uploadGPU(device, sphere);
        gpu.arguments = new Uint32Array(gpu.mesh.indirectArguments(0));
        gpu.indirect = createIndirect(device, gpu.arguments);
        gpu.camera = createBuffer(device, 80, GPUBufferUsage.UNIFORM);
        const positions = createStorage(device, instances);
        const visible = createStorage(device, COUNT * 4);

        [gpu.cull, gpu.pipeline] = await Promise.all([
            createCompute(device, { label: "cull", shader: { url: "public/cull.wgsl" }, constants: { radius: sphere.bounds.radius } }),
            createPipeline(device, { label: "draw", shader: { url: "public/draw.wgsl" }, buffers: MESH_LAYOUT }),
        ]);
        gpu.cullGroup = createBindGroup(device, gpu.cull.getBindGroupLayout(0), [gpu.camera, positions, visible, gpu.indirect]);
        gpu.drawGroup = createBindGroup(device, gpu.pipeline.getBindGroupLayout(0), [gpu.camera, positions, visible]);
    });

    engine.add(new Field());
    layer.camera = new Camera({ far: 400, controllers: [fps({ speed: 30 })] });
    engine.start();

    let frame = 0;
    setInterval(async () => {
        const frames = engine.frame - frame;
        frame = engine.frame;
        if (!layer.drawable) return;

        const [, visible] = new Uint32Array(await readBuffer(layer.device, gpu.indirect));
        const triangles = (visible * gpu.mesh.count / 3 / 1e6).toFixed(1);
        output.textContent = `${frames} fps, ${visible.toLocaleString("en")} of ${COUNT.toLocaleString("en")} drawn, ${triangles}M triangles`;
    }, 1000);
}
