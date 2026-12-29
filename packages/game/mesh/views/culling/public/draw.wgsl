struct Camera { viewProjection: mat4x4f, culling: u32 }

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> instances: array<vec4f>;
@group(0) @binding(2) var<storage, read> visible: array<u32>;

struct Vertex { @builtin(position) position: vec4f, @location(0) normal: vec3f, @location(1) color: vec3f }

@vertex fn vertex(@builtin(instance_index) index: u32, @location(0) position: vec3f, @location(1) normal: vec3f) -> Vertex {
    let id = visible[index];
    let instance = instances[id];
    let color = .55 + .4 * cos(vec3f(0, 2, 4) + f32(id % 97) * .3);
    return Vertex(camera.viewProjection * vec4f(position * instance.w + instance.xyz, 1), normal, color);
}

@fragment fn fragment(in: Vertex) -> @location(0) vec4f {
    let light = max(dot(normalize(in.normal), normalize(vec3f(.4, .8, .6))), 0) * .7 + .3;
    return vec4f(in.color * light, 1);
}
