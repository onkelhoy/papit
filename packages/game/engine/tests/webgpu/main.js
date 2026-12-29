import * as gpu from '@papit/game-engine';

/** The color in the middle of a canvas, right after its frame was submitted. */
function pixel(canvas) {
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d");
    copy.drawImage(canvas, 0, 0);
    return [...copy.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data];
}

/** WGSL that covers the canvas with one color, a triangle larger than the view. */
const COVER = `
struct Draw { color: vec4f, depth: vec4f }
@group(0) @binding(0) var<uniform> draw: Draw;
@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let corners = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
    return vec4f(corners[index], draw.depth.x, 1);
}
@fragment fn fragment() -> @location(0) vec4f { return draw.color; }`;

window.test = { gpu, pixel, COVER, supported: await gpu.supported() };
