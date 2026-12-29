import { Surface, createPipeline, requestDevice, supported } from '@papit/game-engine';

if (await supported()) draw();
else document.querySelector("p").hidden = false;

async function draw() {
    const canvas = document.querySelector("canvas");
    canvas.width = canvas.height = canvas.clientWidth * devicePixelRatio;

    const device = await requestDevice();
    const surface = new Surface(device, canvas, { samples: 4 });
    const pipeline = await createPipeline(device, { label: "triangle", shader: { url: "public/triangle.wgsl" }, samples: 4 });

    surface.pass.setPipeline(pipeline);
    surface.pass.draw(3);
    surface.submit();
}
