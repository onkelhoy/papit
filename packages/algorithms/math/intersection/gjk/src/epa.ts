import { Vector2, Vector3 } from "@papit/vector";
import type { Convex, Shape } from "./types";
import { simplex, solve, supportPair, W } from "./core";
import { pieces } from "./util";

export type Penetration = {
    /** unit direction to push `b` out of `a` (from a towards b) */
    normal: Vector2 | Vector3;
    /** how far `b` must move along `normal` to only touch `a`, 0 when touching */
    depth: number;
};

const MAX_EXPANSIONS = 256;
/** stop when a new support point improves the depth by less than this */
const TOLERANCE = 1e-12;
/** squared length below which a blow-up point adds nothing */
const FLAT = 1e-18;

// result of the last single-pair query
let depth = 0;
let nx = 0, ny = 0, nz = 0;

/**
 * Penetration depth and contact normal (EPA on the final GJK simplex), or `false` when the
 * shapes do not overlap. Arrays: the deepest overlapping pair of pieces.
 * Curved shapes (spheres, capsules, margins) converge to about 1e-6 of their size.
 */
export function penetration(a: Shape, b: Shape): Penetration | false {
    let best = -1;
    let bx = 0, by = 0, bz = 0, is3D = false;

    for (const pa of pieces(a))
    {
        for (const pb of pieces(b))
        {
            if (!single(pa, pb)) continue;
            if (depth <= best) continue;
            best = depth;
            bx = nx; by = ny; bz = nz;
            is3D = simplex.dimensions === 3;
        }
    }

    if (best < 0) return false;
    return is3D
        ? { normal: new Vector3(bx, by, bz), depth: best }
        : { normal: new Vector2(bx, by), depth: best };
}

function single(a: Convex, b: Convex): boolean {
    if (solve(a, b, false) > 0) return false;

    nx = 1; ny = 0; nz = 0; depth = 0;
    if (simplex.dimensions === 2)
    {
        if (blowUp2D(a, b)) polygon(a, b);
    }
    else if (blowUp3D(a, b))
    {
        polytope(a, b);
    }
    return true;
}

// blow-up: grow a touching / degenerate GJK simplex to a full one around the origin

function distance2(slot: number, other: number) {
    const i = slot * 3, j = other * 3;
    const x = W[i] - W[j], y = W[i + 1] - W[j + 1], z = W[i + 2] - W[j + 2];
    return x * x + y * y + z * z;
}

/** Tries ±(x, y, z); keeps the new vertex when `accept` says it adds a dimension. */
function tryDirection(a: Convex, b: Convex, x: number, y: number, z: number, accept: () => boolean) {
    const slot = simplex.count;
    for (let sign = 1; sign >= -1; sign -= 2)
    {
        supportPair(a, b, x * sign, y * sign, z * sign, slot);
        if (accept())
        {
            simplex.count = slot + 1;
            return true;
        }
    }
    return false;
}

const notVertex = () => distance2(1, 0) > FLAT;

function blowUp2D(a: Convex, b: Convex): boolean {
    if (simplex.count === 1 && !tryDirection(a, b, 1, 0, 0, notVertex) && !tryDirection(a, b, 0, 1, 0, notVertex)) return false;
    if (simplex.count === 2)
    {
        const ex = W[3] - W[0], ey = W[4] - W[1];
        const offLine = () => Math.abs(ex * (W[7] - W[1]) - ey * (W[6] - W[0])) > Math.sqrt(FLAT);
        if (!tryDirection(a, b, -ey, ex, 0, offLine))
        {
            nx = -ey; ny = ex; normalise();
            return false;
        }
    }
    return true;
}

function blowUp3D(a: Convex, b: Convex): boolean {
    if (simplex.count === 1
        && !tryDirection(a, b, 1, 0, 0, notVertex)
        && !tryDirection(a, b, 0, 1, 0, notVertex)
        && !tryDirection(a, b, 0, 0, 1, notVertex)) return false;

    if (simplex.count === 2)
    {
        const ex = W[3] - W[0], ey = W[4] - W[1], ez = W[5] - W[2];
        const offLine = () => {
            const px = W[6] - W[0], py = W[7] - W[1], pz = W[8] - W[2];
            const cx = ey * pz - ez * py, cy = ez * px - ex * pz, cz = ex * py - ey * px;
            return cx * cx + cy * cy + cz * cz > FLAT;
        };
        // two directions perpendicular to the edge
        const ax = Math.abs(ex) <= Math.abs(ey) && Math.abs(ex) <= Math.abs(ez) ? 1 : 0;
        const ay = ax === 0 && Math.abs(ey) <= Math.abs(ez) ? 1 : 0;
        const az = ax === 0 && ay === 0 ? 1 : 0;
        const p1x = ey * az - ez * ay, p1y = ez * ax - ex * az, p1z = ex * ay - ey * ax;
        const p2x = ey * p1z - ez * p1y, p2y = ez * p1x - ex * p1z, p2z = ex * p1y - ey * p1x;
        if (!tryDirection(a, b, p1x, p1y, p1z, offLine) && !tryDirection(a, b, p2x, p2y, p2z, offLine)) return false;
    }

    if (simplex.count === 3)
    {
        const abx = W[3] - W[0], aby = W[4] - W[1], abz = W[5] - W[2];
        const acx = W[6] - W[0], acy = W[7] - W[1], acz = W[8] - W[2];
        const fx = aby * acz - abz * acy, fy = abz * acx - abx * acz, fz = abx * acy - aby * acx;
        const length = Math.sqrt(fx * fx + fy * fy + fz * fz);
        const offPlane = () => Math.abs((W[9] - W[0]) * fx + (W[10] - W[1]) * fy + (W[11] - W[2]) * fz) > Math.sqrt(FLAT) * length;
        if (!tryDirection(a, b, fx, fy, fz, offPlane))
        {
            // A - B is flat here: no depth out of the plane
            nx = fx; ny = fy; nz = fz; normalise();
            return false;
        }
    }
    return true;
}

function normalise() {
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (length === 0) { nx = 1; ny = 0; nz = 0; return; }
    nx /= length; ny /= length; nz /= length;
}

// 2D: expand a polygon around the origin, edge by edge

function polygon(a: Convex, b: Convex) {
    const xs = [W[0], W[3], W[6]];
    const ys = [W[1], W[4], W[7]];
    // counter-clockwise, so (ey, -ex) points outwards
    if ((xs[1] - xs[0]) * (ys[2] - ys[0]) - (ys[1] - ys[0]) * (xs[2] - xs[0]) < 0)
    {
        xs.reverse();
        ys.reverse();
    }

    for (let iteration = 0; iteration < MAX_EXPANSIONS; iteration++)
    {
        let closest = -1;
        let best = Infinity, bx = 0, by = 0;
        for (let i = 0; i < xs.length; i++)
        {
            const j = (i + 1) % xs.length;
            const ex = xs[j] - xs[i], ey = ys[j] - ys[i];
            const length = Math.sqrt(ex * ex + ey * ey);
            if (length === 0) continue;
            const ux = ey / length, uy = -ex / length;
            const d = ux * xs[i] + uy * ys[i];
            if (d < best) { best = d; closest = i; bx = ux; by = uy; }
        }
        if (closest === -1) return;

        nx = bx; ny = by; nz = 0;
        depth = Math.max(0, best);

        supportPair(a, b, bx, by, 0, 0);
        if (bx * W[0] + by * W[1] - best <= TOLERANCE) return;

        xs.splice(closest + 1, 0, W[0]);
        ys.splice(closest + 1, 0, W[1]);
    }
}

// 3D: expand a polytope around the origin, face by face

/** a closed triangle mesh with n vertices has 2n - 4 faces */
const MAX_VERTICES = MAX_EXPANSIONS + 4;
const MAX_FACES = MAX_VERTICES * 2;

/** polytope vertices, x y z each */
const V = new Float64Array(MAX_VERTICES * 3);
/** the 3 vertices of a face, counter-clockwise seen from outside. Edge `e` runs from corner `e` to `e + 1` */
const CORNERS = new Int32Array(MAX_FACES * 3);
/** what lies across each edge, as `face * 3 + edge` */
const ACROSS = new Int32Array(MAX_FACES * 3);
/** outward unit normal, x y z each */
const NORMALS = new Float64Array(MAX_FACES * 3);
/** distance from the origin to the plane of the face, `Infinity` for a face without area */
const DISTANCES = new Float64Array(MAX_FACES);
const REMOVED = new Uint8Array(MAX_FACES);
/** removed faces, their slots are used again */
const FREE = new Int32Array(MAX_FACES);
/** edges around the removed faces, as `face * 3 + edge` of the faces that stay */
const HORIZON = new Int32Array(MAX_FACES * 3);

let faceCount = 0;
let freeCount = 0;
let horizonCount = 0;

/** the first tetrahedron: corners, and what lies across each edge */
const TETRAHEDRON = [0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2];
const TETRAHEDRON_ACROSS = [5, 11, 6, 8, 9, 0, 2, 10, 3, 4, 7, 1];

function addFace(i: number, j: number, k: number): number {
    const face = freeCount > 0 ? FREE[--freeCount] : faceCount++;
    const f = face * 3, a = i * 3, b = j * 3, c = k * 3;
    CORNERS[f] = i; CORNERS[f + 1] = j; CORNERS[f + 2] = k;
    REMOVED[face] = 0;

    const abx = V[b] - V[a], aby = V[b + 1] - V[a + 1], abz = V[b + 2] - V[a + 2];
    const acx = V[c] - V[a], acy = V[c + 1] - V[a + 1], acz = V[c + 2] - V[a + 2];
    const x = aby * acz - abz * acy, y = abz * acx - abx * acz, z = abx * acy - aby * acx;
    const length = Math.sqrt(x * x + y * y + z * z);
    if (length === 0)
    {
        DISTANCES[face] = Infinity;
        return face;
    }
    NORMALS[f] = x / length; NORMALS[f + 1] = y / length; NORMALS[f + 2] = z / length;
    DISTANCES[face] = (x * V[a] + y * V[a + 1] + z * V[a + 2]) / length;
    return face;
}

function link(edge: number, other: number) {
    ACROSS[edge] = other;
    ACROSS[other] = edge;
}

/** Whether the point is in front of the face. A face without area always goes. */
function sees(face: number, x: number, y: number, z: number): boolean {
    const f = face * 3, a = CORNERS[f] * 3;
    return DISTANCES[face] === Infinity
        || NORMALS[f] * (x - V[a]) + NORMALS[f + 1] * (y - V[a + 1]) + NORMALS[f + 2] * (z - V[a + 2]) > 0;
}

function removeFace(face: number) {
    REMOVED[face] = 1;
    DISTANCES[face] = Infinity;
    FREE[freeCount++] = face;
}

/**
 * Crosses into the face at `edge` and removes it when the point sees it, and so on from there.
 * Walking from neighbour to neighbour keeps the hole in one piece and lists its border in order.
 */
function removeSeen(edge: number, x: number, y: number, z: number) {
    const face = Math.floor(edge / 3);
    if (REMOVED[face]) return;
    if (!sees(face, x, y, z))
    {
        HORIZON[horizonCount++] = edge;
        return;
    }
    removeFace(face);
    const f = face * 3, e = edge - f;
    removeSeen(ACROSS[f + (e + 1) % 3], x, y, z);
    removeSeen(ACROSS[f + (e + 2) % 3], x, y, z);
}

/** Closes the hole with faces to vertex `index`. False when its border is not one loop. */
function closeHole(index: number): boolean {
    for (let h = 0; h < horizonCount; h++)
    {
        const end = CORNERS[HORIZON[h]];
        if (end !== CORNERS[nextCorner(HORIZON[(h + 1) % horizonCount])]) return false;
    }

    let first = -1, previous = -1;
    for (let h = 0; h < horizonCount; h++)
    {
        const edge = HORIZON[h];
        // the edge belongs to the face that stays, so the new face runs along it the other way
        const face = addFace(CORNERS[nextCorner(edge)], CORNERS[edge], index) * 3;
        link(face, edge);
        if (previous < 0) first = face;
        else link(previous + 1, face + 2);
        previous = face;
    }
    link(previous + 1, first + 2);
    return true;
}

function nextCorner(edge: number): number {
    return edge % 3 === 2 ? edge - 2 : edge + 1;
}

function polytope(a: Convex, b: Convex) {
    for (let i = 0; i < 12; i++) V[i] = W[i];
    // vertex 3 has to lie behind face 0-1-2, so that every face winds outwards
    const abx = V[3] - V[0], aby = V[4] - V[1], abz = V[5] - V[2];
    const acx = V[6] - V[0], acy = V[7] - V[1], acz = V[8] - V[2];
    const side = (aby * acz - abz * acy) * (V[9] - V[0]) + (abz * acx - abx * acz) * (V[10] - V[1]) + (abx * acy - aby * acx) * (V[11] - V[2]);
    if (side > 0)
    {
        for (let i = 3; i < 6; i++)
        {
            V[i] = W[i + 3];
            V[i + 3] = W[i];
        }
    }

    faceCount = 0;
    freeCount = 0;
    for (let f = 0; f < 12; f += 3) addFace(TETRAHEDRON[f], TETRAHEDRON[f + 1], TETRAHEDRON[f + 2]);
    for (let e = 0; e < 12; e++) ACROSS[e] = TETRAHEDRON_ACROSS[e];

    // the closest face is a lower bound for the depth, and the support along any normal an upper bound.
    // Keeping the best upper bound means the answer separates the shapes, also when rounding stops us early
    depth = Infinity;
    for (let index = 4; index < MAX_VERTICES; index++)
    {
        let closest = -1;
        let distance = Infinity;
        for (let face = 0; face < faceCount; face++)
        {
            if (DISTANCES[face] < distance) { distance = DISTANCES[face]; closest = face; }
        }
        if (closest === -1) break;

        const f = closest * 3;
        const x = NORMALS[f], y = NORMALS[f + 1], z = NORMALS[f + 2];
        supportPair(a, b, x, y, z, 0);
        const wx = W[0], wy = W[1], wz = W[2];
        const reach = x * wx + y * wy + z * wz;
        if (reach < depth) { depth = reach; nx = x; ny = y; nz = z; }
        if (depth - distance <= TOLERANCE || reach - distance <= TOLERANCE) break;

        const v = index * 3;
        V[v] = wx; V[v + 1] = wy; V[v + 2] = wz;

        horizonCount = 0;
        removeFace(closest);
        for (let e = 0; e < 3; e++) removeSeen(ACROSS[f + e], wx, wy, wz);
        if (horizonCount < 3 || !closeHole(index)) break;
    }
    depth = depth === Infinity ? 0 : Math.max(0, depth);
}
