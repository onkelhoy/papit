struct Corner {
    @builtin(position) position: vec4f,
    @location(0) color: vec3f,
}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> Corner {
    let corners = array(vec2f(0, .8), vec2f(-.8, -.7), vec2f(.8, -.7));
    let colors = array(vec3f(1, .2, .3), vec3f(.2, .9, .4), vec3f(.2, .4, 1));
    return Corner(vec4f(corners[index], 0, 1), colors[index]);
}

@fragment fn fragment(in: Corner) -> @location(0) vec4f {
    return vec4f(in.color, 1);
}
