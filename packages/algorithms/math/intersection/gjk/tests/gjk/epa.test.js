import { describe, it } from "node:test";
import assert from "node:assert";
import { boxSupport, capsuleSupport, hullSupport, penetration, sphereSupport } from "@papit/gjk";

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const nearVec = (v, expected, eps) => expected.every((e, i) => near(v[i], e, eps));
const sphere = (x, y, z, r) => sphereSupport({ x, y, z, r });
const cube = (x, y, z, size) => boxSupport({ x, y, z, w: size, h: size, d: size });

describe("penetration 3D", () => {
    it("sphere vs sphere: depth and normal from a to b", () => {
        const result = penetration(sphere(0, 0, 0, 1), sphere(1.5, 0.3, 0.2, 1));
        assert.ok(result);
        const length = Math.hypot(1.5, 0.3, 0.2);
        assert.ok(near(result.depth, 2 - length));
        assert.ok(nearVec(result.normal, [1.5 / length, 0.3 / length, 0.2 / length]));
    });

    it("normal flips when the shapes swap", () => {
        const result = penetration(sphere(1.5, 0, 0, 1), sphere(0, 0, 0, 1));
        assert.ok(result);
        assert.ok(nearVec(result.normal, [-1, 0, 0]));
    });

    it("box vs box: the shallowest axis", () => {
        const result = penetration(cube(0, 0, 0, 2), cube(0.2, 0.3, 1.9, 2));
        assert.ok(result);
        assert.ok(near(result.depth, 0.1));
        assert.ok(nearVec(result.normal, [0, 0, 1]));
    });

    it("sphere vs box", () => {
        const result = penetration(cube(0, 0, 0, 2), sphere(1, 2.5, 1, 1));
        assert.ok(result);
        assert.ok(near(result.depth, 0.5));
        assert.ok(nearVec(result.normal, [0, 1, 0]));
    });

    it("near-touching boxes", () => {
        const result = penetration(cube(0, 0, 0, 1), cube(1 - 1e-6, 0.5, 0.5, 1));
        assert.ok(result);
        assert.ok(near(result.depth, 1e-6, 1e-9));
        assert.ok(nearVec(result.normal, [1, 0, 0]));
    });

    it("touching faces: depth 0", () => {
        const result = penetration(cube(0, 0, 0, 1), cube(1, 0, 0, 1));
        assert.ok(result);
        assert.ok(near(result.depth, 0));
    });

    it("flat shapes in 3D: no depth out of their plane", () => {
        const a = hullSupport([{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 2, y: 2, z: 0 }, { x: 0, y: 2, z: 0 }]);
        const b = hullSupport([{ x: 1, y: 1, z: 0 }, { x: 3, y: 1, z: 0 }, { x: 3, y: 3, z: 0 }, { x: 1, y: 3, z: 0 }]);
        const result = penetration(a, b);
        assert.ok(result);
        assert.ok(near(result.depth, 0));
        assert.ok(near(Math.abs(result.normal[2]), 1));
    });

    it("false when separated", () => {
        assert.strictEqual(penetration(sphere(0, 0, 0, 1), sphere(3, 0, 0, 1)), false);
    });
});

describe("penetration 2D", () => {
    it("circle vs circle", () => {
        const result = penetration(sphereSupport({ x: 0, y: 0, r: 1 }), sphereSupport({ x: 0.3, y: 1.2, r: 1 }));
        assert.ok(result);
        const length = Math.hypot(0.3, 1.2);
        assert.strictEqual(result.normal.length, 2);
        assert.ok(near(result.depth, 2 - length));
        assert.ok(nearVec(result.normal, [0.3 / length, 1.2 / length]));
    });

    it("square vs square", () => {
        const result = penetration(boxSupport({ x: 0, y: 0, w: 2, h: 2 }), boxSupport({ x: 1.5, y: 0.5, w: 2, h: 2 }));
        assert.ok(result);
        assert.ok(near(result.depth, 0.5));
        assert.ok(nearVec(result.normal, [1, 0]));
    });
});

describe("penetration of curved shapes", () => {
    // rounding used to tear the mesh on these pairs, and it then grew without end
    const frozen = [
        [{ a: [2.486640822926368, 1.2343879401827942, 1.9757359437571804], b: [3.359432776021643, 1.7154692067599226, 2.058167864520199], r: 0.3 }, { a: [2.8169562117577014, 2.0955183993511977, 2.050038887048471], b: [1.9869086424761164, 2.6529534093199523, 2.033090660271988], r: 0.3 }, 0.0050833236867841025],
        [{ a: [-0.3644723329996249, 0.2974818221028118, 3.033893112698228], b: [-1.2861293627181123, 0.6853122250963876, 3.0222355793254994], r: 0.3 }, { a: [0.5805181791329925, 0.3017196974735497, 3.040840918579362], b: [-0.19779990422095503, 0.9275325694616299, 2.9900549916087096], r: 0.3 }, 0.0037741326291179655],
        [{ a: [-0.9140073515562754, 1.1878352597627952, 2.9953317199911718], b: [-0.06288798366859633, 1.705654827024545, 3.0816955860888156], r: 0.3 }, { a: [0.5805181791329925, 0.3017196974735497, 3.040840918579362], b: [-0.19779990422095503, 0.9275325694616299, 2.9900549916087096], r: 0.3 }, 0.003554582565009512],
    ];

    it("finishes on capsules that used to freeze", () => {
        for (const [a, b, depth] of frozen)
        {
            const result = penetration(capsuleSupport(a), capsuleSupport(b));
            assert.ok(result);
            assert.ok(near(result.depth, depth), `${result.depth} and ${depth}`);
            assert.ok(near(Math.hypot(...result.normal), 1));
        }
    });

    it("parallel capsules at any angle: radii minus the distance between them", () => {
        for (let i = 1; i < 500; i++)
        {
            const axis = [Math.sin(i), Math.cos(i), 0], tilt = Math.sin(i * 3);
            const side = [Math.cos(i) * Math.cos(tilt), -Math.sin(i) * Math.cos(tilt), Math.sin(tilt)];
            const gap = 0.1 + 0.49 * Math.abs(Math.sin(i * 7));
            const a = capsuleSupport({ a: axis.map(v => -v), b: axis, r: 0.3 });
            const b = capsuleSupport({ a: axis.map((v, k) => side[k] * gap - v), b: axis.map((v, k) => side[k] * gap + v), r: 0.3 });
            const result = penetration(a, b);
            assert.ok(result);
            assert.ok(near(result.depth, 0.6 - gap), `${i}: ${result.depth} and ${0.6 - gap}`);
        }
    });
});
