// Tests every instance against the view and writes the visible ones to a list,
// together with the arguments of the draw that shows them. The CPU never sees either.
struct Camera { viewProjection: mat4x4f, culling: u32 }

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> instances: array<vec4f>; // position and size
@group(0) @binding(2) var<storage, read_write> visible: array<u32>;
@group(0) @binding(3) var<storage, read_write> draw: array<atomic<u32>>; // indirect arguments, 1 is the instance count

override radius: f32; // of the mesh at size 1

fn in_view(center: vec3f, reach: f32) -> bool {
    // the planes of the view are sums of the rows of the matrix
    let rows = transpose(camera.viewProjection);
    let planes = array(rows[3] + rows[0], rows[3] - rows[0], rows[3] + rows[1], rows[3] - rows[1], rows[2], rows[3] - rows[2]);
    for (var i = 0; i < 6; i++) {
        let plane = planes[i];
        if (dot(plane.xyz, center) + plane.w < -reach * length(plane.xyz)) { return false; }
    }
    return true;
}

@compute @workgroup_size(64) fn cull(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&instances)) { return; }

    let instance = instances[id.x];
    if (camera.culling == 0 || in_view(instance.xyz, instance.w * radius)) {
        visible[atomicAdd(&draw[1], 1)] = id.x;
    }
}
