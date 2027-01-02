import type { Bounds, Point } from "./types";

// Boxes are stored flat, 6 numbers each: min x, y, z, max x, y, z
export const STRIDE = 6;

/** Throws when `bounds` can't be stored. */
export function validate({ min, max }: Bounds) {
    const minZ = min.z ?? 0, maxZ = max.z ?? 0;
    // NaN fails every comparison, so it ends up here too
    const valid = min.x <= max.x && min.y <= max.y && minZ <= maxZ
        && min.x > -Infinity && min.y > -Infinity && minZ > -Infinity
        && max.x < Infinity && max.y < Infinity && maxZ < Infinity;
    if (!valid) throw new RangeError("bounds must be finite, with min <= max");
}

/** Validates `bounds`, then writes them into `target`. */
export function store(bounds: Bounds, target: number[], offset: number) {
    validate(bounds);
    const { min, max } = bounds;
    target[offset] = min.x;
    target[offset + 1] = min.y;
    target[offset + 2] = min.z ?? 0;
    target[offset + 3] = max.x;
    target[offset + 4] = max.y;
    target[offset + 5] = max.z ?? 0;
}

/** Whether box `i` of `a` and box `j` of `b` overlap, touching included. */
export function overlaps(a: number[], i: number, b: number[], j: number) {
    return a[i] <= b[j + 3] && b[j] <= a[i + 3]
        && a[i + 1] <= b[j + 4] && b[j + 1] <= a[i + 4]
        && a[i + 2] <= b[j + 5] && b[j + 2] <= a[i + 5];
}

/** What a query looks for, a box or a sphere. Reused between queries so they don't allocate. */
export class Region {
    /** the box, or the one around the sphere */
    readonly box: number[] = [0, 0, 0, 0, 0, 0];
    private sphere = false;
    private x = 0;
    private y = 0;
    private z = 0;
    private radius2 = 0;

    setBox({ min, max }: Bounds) {
        this.sphere = false;
        this.set(min.x, min.y, min.z ?? 0, max.x, max.y, max.z ?? 0);
    }

    setSphere({ x, y, z = 0 }: Point, radius: number) {
        this.sphere = true;
        this.x = x;
        this.y = y;
        this.z = z;
        // a negative radius finds nothing, as NaN does
        this.radius2 = radius >= 0 ? radius * radius : NaN;
        this.set(x - radius, y - radius, z - radius, x + radius, y + radius, z + radius);
    }

    private set(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number) {
        const { box } = this;
        // inside out or NaN: a box that overlaps nothing
        const valid = minX <= maxX && minY <= maxY && minZ <= maxZ;
        box[0] = valid ? minX : Infinity;
        box[1] = valid ? minY : Infinity;
        box[2] = valid ? minZ : Infinity;
        box[3] = valid ? maxX : -Infinity;
        box[4] = valid ? maxY : -Infinity;
        box[5] = valid ? maxZ : -Infinity;
    }

    /** Whether the box at `offset` is in reach. */
    hits(boxes: number[], offset: number) {
        if (!this.sphere) return overlaps(this.box, 0, boxes, offset);

        const dx = Math.max(boxes[offset] - this.x, 0, this.x - boxes[offset + 3]);
        const dy = Math.max(boxes[offset + 1] - this.y, 0, this.y - boxes[offset + 4]);
        const dz = Math.max(boxes[offset + 2] - this.z, 0, this.z - boxes[offset + 5]);
        return dx * dx + dy * dy + dz * dz <= this.radius2;
    }
}

/**
 * Where a ray (origin x, y, z, direction x, y, z) enters a box, 0 when it starts inside, -1 on a miss.
 * The slab test of `@papit/box-intersection`, on flat numbers and without the allocations.
 */
export function enter(ray: number[], boxes: number[], offset: number): number {
    let near = 0;
    let far = Infinity;
    for (let axis = 0; axis < 3; axis++)
    {
        const origin = ray[axis], direction = ray[axis + 3];
        const min = boxes[offset + axis], max = boxes[offset + axis + 3];
        if (direction === 0)
        {
            // parallel to this slab: must already be between its faces
            if (!(origin >= min && origin <= max)) return -1;
            continue;
        }

        const a = (min - origin) / direction;
        const b = (max - origin) / direction;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
        if (!(near <= far)) return -1;
    }
    return near;
}
