import { describe, it } from "node:test";
import assert from "node:assert";
import { AABBTree, SpatialGrid } from "@papit/spatial";

// seeded, so a failure can be repeated
function generator(seed) {
    return (min, max) => {
        seed = (seed * 16807) % 2147483647;
        return min + (seed / 2147483647) * (max - min);
    };
}

function box(x, y, z, w = 1, h = w, d = w) {
    return { min: { x, y, z }, max: { x: x + w, y: y + h, z: z + d } };
}

function flat(x, y, w = 1, h = w) {
    return { min: { x, y }, max: { x: x + w, y: y + h } };
}

const AXES = ["x", "y", "z"];

function overlap(a, b) {
    return AXES.every(k => (a.min[k] ?? 0) <= (b.max[k] ?? 0) && (b.min[k] ?? 0) <= (a.max[k] ?? 0));
}

function distance(point, b) {
    return Math.hypot(...AXES.map(k => Math.max((b.min[k] ?? 0) - (point[k] ?? 0), 0, (point[k] ?? 0) - (b.max[k] ?? 0))));
}

function rayEntry(origin, direction, b) {
    let near = 0, far = Infinity;
    for (const k of AXES)
    {
        const t1 = (b.min[k] - origin[k]) / direction[k], t2 = (b.max[k] - origin[k]) / direction[k];
        near = Math.max(near, Math.min(t1, t2));
        far = Math.min(far, Math.max(t1, t2));
    }
    return near <= far ? near : Infinity;
}

const sorted = items => [...items].sort((a, b) => a - b);
const matching = (world, test) => sorted([...world].filter(([, b]) => test(b)).map(([id]) => id));

const kinds = {
    SpatialGrid: () => new SpatialGrid({ cellSize: 4 }),
    AABBTree: () => new AABBTree({ margin: 0.5 }),
};

for (const [name, create] of Object.entries(kinds))
{
    describe(name, () => {
        it("inserts, moves and removes", () => {
            const index = create();
            index.insert("a", flat(0, 0));
            index.insert("b", flat(20, 0));
            assert.strictEqual(index.size, 2);
            assert.deepStrictEqual(index.query(flat(-1, -1, 3)), ["a"]);

            assert.strictEqual(index.move("a", flat(40, 0)), true);
            assert.deepStrictEqual(index.query(flat(-1, -1, 3)), []);
            assert.deepStrictEqual(index.query(flat(39, -1, 3)), ["a"]);

            assert.strictEqual(index.remove("a"), true);
            assert.strictEqual(index.has("a"), false);
            assert.deepStrictEqual(index.query(flat(39, -1, 3)), []);
            assert.strictEqual(index.remove("a"), false);
            assert.strictEqual(index.move("a", flat(0, 0)), false);
            assert.strictEqual(index.size, 1);
        });

        it("moves an item that's inserted again", () => {
            const index = create();
            index.insert("a", flat(0, 0));
            index.insert("a", flat(20, 0));
            assert.strictEqual(index.size, 1);
            assert.deepStrictEqual(index.query(flat(0, 0)), []);
            assert.deepStrictEqual(index.query(flat(20, 0)), ["a"]);
        });

        it("counts touching as overlapping", () => {
            const index = create();
            index.insert("a", flat(0, 0));
            assert.deepStrictEqual(index.query(flat(1, 1)), ["a"]);
            assert.deepStrictEqual(index.query(flat(1.01, 1)), []);
            assert.deepStrictEqual(index.queryRadius({ x: 3, y: 1 }, 2), ["a"]);
            assert.deepStrictEqual(index.queryRadius({ x: 3, y: 1 }, 1.99), []);
        });

        it("empties and fills the array it's given", () => {
            const index = create();
            index.insert("a", flat(0, 0));
            const out = ["old", "older"];
            assert.strictEqual(index.query(flat(0, 0), out), out);
            assert.deepStrictEqual(out, ["a"]);
            index.queryRadius({ x: 50, y: 50 }, 1, out);
            assert.deepStrictEqual(out, []);
        });

        it("is empty at first and after clear", () => {
            const index = create();
            assert.deepStrictEqual(index.query(flat(0, 0)), []);
            for (let i = 0; i < 20; i++) index.insert(i, flat(i, 0));
            index.clear();
            assert.strictEqual(index.size, 0);
            assert.deepStrictEqual(index.query(flat(0, 0, 50)), []);
            index.insert(1, flat(0, 0));
            assert.deepStrictEqual(index.query(flat(0, 0)), [1]);
        });

        it("refuses bounds it can't store and stays as it was", () => {
            const index = create();
            index.insert("a", flat(0, 0));
            for (const bad of [flat(NaN, 0), flat(0, 0, -1), flat(0, 0, Infinity), box(0, 0, NaN)])
            {
                assert.throws(() => index.insert("b", bad), RangeError);
                assert.throws(() => index.move("a", bad), RangeError);
            }
            index.insert("c", flat(0, 0));
            assert.strictEqual(index.size, 2);
            assert.deepStrictEqual(index.query(flat(0, 0)).sort(), ["a", "c"]);
        });

        it("answers odd queries", () => {
            const index = create();
            for (let i = 0; i < 10; i++) index.insert(i, flat(i * 10, 0));
            index.insert("far", flat(1e200, 0, 0));
            const everywhere = { min: { x: -Infinity, y: -Infinity }, max: { x: Infinity, y: Infinity } };
            assert.strictEqual(index.query(everywhere).length, 11);
            assert.deepStrictEqual(index.query(flat(1e200, 0, 0)), ["far"]);
            assert.strictEqual(index.queryRadius({ x: 0, y: 0 }, Infinity).length, 11);
            assert.deepStrictEqual(index.queryRadius({ x: 0, y: 0 }, -1), []);
            assert.deepStrictEqual(index.queryRadius({ x: 0, y: 0 }, NaN), []);
            assert.deepStrictEqual(index.query(flat(NaN, 0)), []);
            assert.deepStrictEqual(index.query(flat(0.8, 0.8, -0.6)), []);
        });

        for (const dimensions of [2, 3])
        {
            it(`finds what brute force finds while everything changes, ${dimensions}D`, () => {
                const random = generator(192 + dimensions);
                const index = create();
                const world = new Map();
                const make = (x, y, z, size) => dimensions === 3 ? box(x, y, z, size) : flat(x, y, size);
                const place = () => make(random(-50, 50), random(-50, 50), random(-50, 50), random(0, 1) < 0.05 ? 60 : random(0, 4));

                for (let step = 0; step < 3000; step++)
                {
                    const id = Math.floor(random(0, 300));
                    const action = random(0, 1);
                    const current = world.get(id);
                    if (!current || action < 0.1)
                    {
                        const bounds = place();
                        index.insert(id, bounds);
                        world.set(id, bounds);
                    }
                    else if (action < 0.3)
                    {
                        index.remove(id);
                        world.delete(id);
                    }
                    else
                    {
                        // small steps, most stay within a margin or a cell
                        const { min, max } = current;
                        const bounds = make(min.x + random(-0.4, 0.4), min.y + random(-0.4, 0.4), (min.z ?? 0) + random(-0.4, 0.4), max.x - min.x);
                        index.move(id, bounds);
                        world.set(id, bounds);
                    }

                    if (step % 10 !== 0) continue;
                    assert.strictEqual(index.size, world.size);
                    const area = place();
                    assert.deepStrictEqual(sorted(index.query(area)), matching(world, b => overlap(area, b)));
                    const radius = random(0, 30);
                    assert.deepStrictEqual(sorted(index.queryRadius(area.min, radius)), matching(world, b => distance(area.min, b) <= radius));
                }
            });
        }
    });
}

describe("SpatialGrid cells", () => {
    it("refuses a cell size that isn't a positive number", () => {
        for (const cellSize of [0, -1, NaN, Infinity]) assert.throws(() => new SpatialGrid({ cellSize }), RangeError);
    });
});

describe("AABBTree pairs", () => {
    it("visits every overlapping pair once", () => {
        const random = generator(7);
        const tree = new AABBTree();
        const world = Array.from({ length: 300 }, () => box(random(0, 30), random(0, 30), random(0, 30), random(0.5, 4)));
        world.forEach((bounds, id) => tree.insert(id, bounds));

        const key = (a, b) => Math.min(a, b) * 1000 + Math.max(a, b);
        const expected = [];
        for (let a = 0; a < world.length; a++)
        {
            for (let b = a + 1; b < world.length; b++) if (overlap(world[a], world[b])) expected.push(key(a, b));
        }

        const found = [];
        tree.pairs((a, b) => found.push(key(a, b)));
        assert.ok(expected.length > 50);
        assert.deepStrictEqual(sorted(found), sorted(expected));
    });

    it("visits nothing with fewer than two items", () => {
        const tree = new AABBTree();
        tree.pairs(() => assert.fail());
        tree.insert("a", flat(0, 0));
        tree.pairs(() => assert.fail());
    });
});

describe("AABBTree raycast", () => {
    it("finds the closest box, as brute force does", () => {
        const random = generator(11);
        const tree = new AABBTree();
        const world = Array.from({ length: 300 }, () => box(random(-50, 50), random(-50, 50), random(-50, 50), random(2, 16)));
        world.forEach((bounds, id) => tree.insert(id, bounds));

        let hits = 0;
        for (let i = 0; i < 300; i++)
        {
            const origin = { x: random(-60, 60), y: random(-60, 60), z: random(-60, 60) };
            const direction = { x: random(-1, 1), y: random(-1, 1), z: random(-1, 1) };
            const expected = Math.min(...world.map(b => rayEntry(origin, direction, b)));
            const hit = tree.raycast(origin, direction);
            assert.ok(Math.abs((hit?.t ?? Infinity) - expected) < 1e-9 || (hit === null && expected === Infinity));
            if (hit) hits++;
        }
        assert.ok(hits > 50);
    });

    it("stops at max, starts inside and handles axis-aligned and zero directions", () => {
        const tree = new AABBTree();
        assert.strictEqual(tree.raycast({ x: 0, y: 0 }, { x: 1, y: 0 }), null);
        tree.insert("a", flat(10, 0));
        assert.deepStrictEqual(tree.raycast({ x: 0, y: 0.5 }, { x: 2, y: 0 }), { item: "a", t: 5 });
        assert.deepStrictEqual(tree.raycast({ x: 0, y: 0.5 }, { x: 2, y: 0 }, 5), { item: "a", t: 5 });
        assert.strictEqual(tree.raycast({ x: 0, y: 0.5 }, { x: 2, y: 0 }, 4.9), null);
        assert.strictEqual(tree.raycast({ x: 0, y: 0.5 }, { x: -1, y: 0 }), null);
        assert.strictEqual(tree.raycast({ x: 0, y: 1.05 }, { x: 1, y: 0 }), null, "in the margin only");
        assert.deepStrictEqual(tree.raycast({ x: 10.5, y: 0.5 }, { x: 1, y: 0 }), { item: "a", t: 0 });
        assert.deepStrictEqual(tree.raycast({ x: 10.5, y: 0.5 }, { x: 0, y: 0 }), { item: "a", t: 0 });
        assert.strictEqual(tree.raycast({ x: 0, y: 0.5 }, { x: 0, y: 0 }), null);
    });

    it("lets the item itself decide, and may query meanwhile", () => {
        const tree = new AABBTree();
        for (let i = 1; i <= 5; i++) tree.insert(i, flat(i * 10, 0));
        const origin = { x: 0, y: 0.5 }, direction = { x: 1, y: 0 };
        const beyond = (item, t) => {
            assert.strictEqual(tree.query(flat(0, 0, 100)).length, 5);
            return item < 3 ? false : t + 0.25;
        };
        assert.deepStrictEqual(tree.raycast(origin, direction, Infinity, beyond), { item: 3, t: 30.25 });
        assert.strictEqual(tree.raycast(origin, direction, Infinity, () => false), null);
    });
});

describe("AABBTree shape", () => {
    it("refuses a margin that isn't 0 or more", () => {
        for (const margin of [-1, NaN, Infinity]) assert.throws(() => new AABBTree({ margin }), RangeError);
    });

    it("stays balanced when items arrive in order", () => {
        const tree = new AABBTree();
        for (let i = 0; i < 4096; i++) tree.insert(i, flat(i * 2, 0));
        const height = tree.height[tree.root];
        assert.ok(height <= 20, `height ${height}`);
    });
});
