// What `npm run bench` measures. Each case gets its imports from the built `lib/` and returns
// `run(n)`: n operations, with a number back so nothing is optimised away.
// `plain` is the same work written by hand, the floor papit is compared with.

const COUNT = 1024;
const MASK = COUNT - 1;

// fixed seed, so every run measures the same numbers
let seed = 1;
function random() {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
}

const list = make => Array.from({ length: COUNT }, make);
const values = length => Array.from({ length }, random);

/** Runs `operation(a, b)` over pairs of a list. */
function pairs(items, operation) {
    return n => {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += operation(items[i & MASK], items[(i * 7 + 1) & MASK]);
        return sum;
    };
}

const vector = (make, operation) => async () => {
    const { Vector3 } = await import("@papit/vector");
    return pairs(list(() => make(Vector3)), operation(Vector3));
};
const papit = operation => vector(V => new V(values(3)), operation);
const plain = operation => vector(() => new Float64Array(values(3)), operation);

const matrix = (operation, raw = false) => async () => {
    const { Matrix4, Matrix3 } = await import("@papit/matrix");
    const items = list(() => {
        const m = new Matrix4().rotateX(random() * 3).rotateY(random() * 3).translate(random(), random(), random());
        return raw ? new Float64Array(m) : m;
    });
    return pairs(items, operation({ Matrix3, Matrix4 }));
};

function multiply4(out, a, b) {
    const b00 = b[0], b10 = b[1], b20 = b[2], b30 = b[3];
    const b01 = b[4], b11 = b[5], b21 = b[6], b31 = b[7];
    const b02 = b[8], b12 = b[9], b22 = b[10], b32 = b[11];
    const b03 = b[12], b13 = b[13], b23 = b[14], b33 = b[15];
    for (let row = 0; row < 4; row++)
    {
        const x = a[row], y = a[row + 4], z = a[row + 8], w = a[row + 12];
        out[row] = x * b00 + y * b10 + z * b20 + w * b30;
        out[row + 4] = x * b01 + y * b11 + z * b21 + w * b31;
        out[row + 8] = x * b02 + y * b12 + z * b22 + w * b32;
        out[row + 12] = x * b03 + y * b13 + z * b23 + w * b33;
    }
    return out;
}

const capsules = async () => {
    const { capsuleSupport, penetration } = await import("@papit/gjk");
    const items = list(() => {
        const [x, y, z] = values(3).map(v => v * 0.2), [ax, ay, az] = values(3).map(v => v * 0.5);
        return capsuleSupport({ a: [x - ax, y - ay, z - az], b: [x + ax, y + ay, z + az], r: 0.3 });
    });
    return pairs(items, (a, b) => penetration(a, b) ? 1 : 0);
};

/** A settled pile, one operation is one step. */
const pile = (count, shape) => async () => {
    const physics = await import("@papit/rigidbody");
    const world = new physics.World({ allowSleep: false });
    world.add(new physics.RigidBody({ shape: new physics.Plane() }));
    const side = Math.ceil(Math.cbrt(count));
    for (let i = 0; i < count; i++)
    {
        const layer = Math.floor(i / side) % side;
        const position = { x: (i % side) * 1.02 + layer * 0.03, y: 0.9 + layer * 1.65, z: Math.floor(i / side / side) * 1.02 };
        world.add(new physics.RigidBody({ shape: shape(physics), mass: 1, position }));
    }
    for (let i = 0; i < 240; i++) world.step();
    return n => {
        for (let i = 0; i < n; i++) world.step();
        return world.contacts.length;
    };
};

/** 10 000 boxes in a world where a query finds a handful. `brute` goes through all of them. */
const spatial = (make, operation) => async () => {
    const spatial = await import("@papit/spatial");
    const items = Array.from({ length: 10_000 }, () => {
        const [x, y, z] = values(3).map(v => v * 100);
        return { min: { x, y, z }, max: { x: x + 1, y: y + 1, z: z + 1 } };
    });
    const index = make(spatial);
    for (const item of items) index?.insert(item, item);
    const run = operation(index, items);
    return n => {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += run(items[(i * 7) % items.length]);
        return sum;
    };
};
const tree = operation => spatial(({ AABBTree }) => new AABBTree(), operation);
const grid = operation => spatial(({ SpatialGrid }) => new SpatialGrid({ cellSize: 10 }), operation);
const brute = operation => spatial(() => null, operation);

const around = ({ min }) => ({ min: { x: min.x - 5, y: min.y - 5, z: min.z - 5 }, max: { x: min.x + 5, y: min.y + 5, z: min.z + 5 } });
const overlap = (a, b) => a.min.x <= b.max.x && b.min.x <= a.max.x
    && a.min.y <= b.max.y && b.min.y <= a.max.y
    && a.min.z <= b.max.z && b.min.z <= a.max.z;
const queryIndex = index => { const out = []; return item => index.query(around(item), out).length; };
/** back and forth, so the world stays as it was */
const moveIndex = index => {
    let side = 0.5;
    return item => {
        side = -side;
        for (const point of [item.min, item.max]) point.x += side;
        return index.move(item, item) ? 1 : 0;
    };
};

export const cases = {
    "vector dot": papit(() => (a, b) => a.dot(b)),
    "vector dot, array": papit(() => a => a.dot([1, 2, 3])),
    "vector dot, plain": plain(() => (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]),
    "vector add": papit(() => (a, b) => a.add(b)[0]),
    "vector add, 3 numbers": papit(() => a => a.add(1, 2, 3)[0]),
    "vector add, plain": plain(() => (a, b) => { a[0] += b[0]; a[1] += b[1]; a[2] += b[2]; return a[0]; }),
    "vector multiply, number": papit(() => a => a.multiply(-1)[0]),
    "vector lerp": papit(() => (a, b) => a.lerp(b, 0.5)[0]),
    "vector cross": papit(() => (a, b) => a.cross(b).normalize()[0]),
    "vector magnitude": papit(() => a => a.magnitude),
    "vector new, 3 numbers": papit(V => (a, b) => new V(a[0], b[1], 1)[0]),
    "vector new, array": papit(V => (a, b) => new V([a[0], b[1], 1])[0]),
    "vector new, plain": plain(() => (a, b) => { const v = new Float64Array(3); v[0] = a[0]; v[1] = b[1]; v[2] = 1; return v[0]; }),
    "vector clone": papit(() => a => a.clone[0]),
    "vector static subtract": papit(V => (a, b) => V.subtract(a, b)[0]),
    "vector static dot": papit(V => (a, b) => V.dot(a, b)),
    "vector static distance": papit(V => (a, b) => V.distance(a, b)),

    "matrix multiply 4x4": matrix(({ Matrix4 }) => { const out = new Matrix4(); return (_, b) => out.multiply(b)[0]; }),
    "matrix multiply 4x4, plain": matrix(() => { const out = new Float64Array(16); out[0] = out[5] = out[10] = out[15] = 1; return (_, b) => multiply4(out, out, b)[0]; }, true),
    "matrix multiply 3x3": matrix(({ Matrix3 }) => {
        const out = new Matrix3(), turn = new Matrix3().rotate(0.1);
        return () => out.multiply(turn)[0];
    }),
    "matrix translate 3x3": matrix(({ Matrix3 }) => { const out = new Matrix3(); return a => out.translate(a[0], a[1])[6]; }),
    "matrix rotate 3x3": matrix(({ Matrix3 }) => { const out = new Matrix3(); return a => out.rotate(a[0])[0]; }),
    "matrix toFloat32, into": matrix(() => { const out = new Float32Array(16); return a => a.toFloat32(out)[0]; }),
    "matrix new 4x4": matrix(({ Matrix4 }) => () => new Matrix4()[0]),
    "matrix clone 4x4": matrix(() => a => a.clone[0]),
    "matrix static multiply": matrix(({ Matrix4 }) => (a, b) => Matrix4.multiply(a, b)[0]),
    "matrix inverse 4x4": matrix(() => a => a.inverse()[0]),
    "matrix transpose 4x4": matrix(() => a => a.transpose()[0]),
    "matrix lookAt": matrix(() => a => a.lookAt([1, 2, 3], [0, 0, 0], [0, 1, 0])[0]),

    "gjk depth of 2 capsules": capsules,
    "rigidbody 500 boxes": pile(500, ({ Box }) => new Box(1, 1, 1)),
    "rigidbody 100 capsules": pile(100, ({ Capsule }) => new Capsule(0.3, 1)),

    "spatial query, tree": tree(queryIndex),
    "spatial query, grid": grid(queryIndex),
    "spatial query, brute force": brute((_, items) => item => {
        const box = around(item);
        let found = 0;
        for (const other of items) if (overlap(box, other)) found++;
        return found;
    }),
    "spatial move, tree": tree(moveIndex),
    "spatial move, grid": grid(moveIndex),
    "spatial raycast, tree": tree(index => item => index.raycast(item.min, { x: item.min.y, y: item.min.z, z: item.min.x })?.t ?? 0),
    "spatial pairs, tree": tree(index => () => { let found = 0; index.pairs(() => found++); return found; }),
    "spatial pairs, brute force": brute((_, items) => () => {
        let found = 0;
        for (let i = 0; i < items.length; i++)
        {
            for (let k = i + 1; k < items.length; k++) if (overlap(items[i], items[k])) found++;
        }
        return found;
    }),
};
