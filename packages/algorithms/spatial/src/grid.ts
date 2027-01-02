import { Region, STRIDE, store, validate } from "./bounds";
import type { Bounds, Point, SpatialIndex } from "./types";

/** An item covering more cells than this is kept in a list of its own, checked by every query. */
const MAX_CELLS = 64;

export type SpatialGridOptions = {
    /** Side of a cell, in world units. About the size of a typical item or query. */
    cellSize: number;
};

/**
 * Uniform grid in a hash map, so the world has no edges. The simple choice for many
 * items of about the same size. Use `AABBTree` when sizes differ a lot or rays are needed.
 */
export class SpatialGrid<T> implements SpatialIndex<T> {
    readonly cellSize: number;

    private readonly ids = new Map<T, number>();
    private readonly items: (T | undefined)[] = [];
    private readonly free: number[] = [];
    private readonly boxes: number[] = [];
    /** first and last cell per item, laid out like a box */
    private readonly cells: number[] = [];
    /** hashed cell to ids. Two cells may share a list, every candidate is tested anyway */
    private readonly buckets = new Map<number, number[]>();
    private readonly oversized = new Set<number>();

    /** the query that last saw an item, so one in several cells is found once */
    private readonly seen: number[] = [];
    private queries = 0;
    private readonly region = new Region();
    private readonly range: number[] = [0, 0, 0, 0, 0, 0];

    constructor({ cellSize }: SpatialGridOptions) {
        if (!(cellSize > 0 && cellSize < Infinity)) throw new RangeError("cellSize must be a positive number");
        this.cellSize = cellSize;
    }

    get size() { return this.ids.size; }

    has(item: T) { return this.ids.has(item); }

    insert(item: T, bounds: Bounds) {
        if (this.move(item, bounds)) return;

        validate(bounds); // before an id is taken
        const id = this.free.pop() ?? this.items.length;
        store(bounds, this.boxes, id * STRIDE);
        this.items[id] = item;
        this.seen[id] = 0;
        this.ids.set(item, id);
        this.cover(this.boxes, id * STRIDE, this.cells, id * STRIDE);
        this.link(id);
    }

    move(item: T, bounds: Bounds): boolean {
        const id = this.ids.get(item);
        if (id === undefined) return false;

        const { cells, range } = this;
        const offset = id * STRIDE;
        store(bounds, this.boxes, offset);
        this.cover(this.boxes, offset, range, 0);

        let same = true;
        for (let i = 0; i < STRIDE; i++) same &&= range[i] === cells[offset + i];
        if (same) return true;

        this.unlink(id);
        for (let i = 0; i < STRIDE; i++) cells[offset + i] = range[i];
        this.link(id);
        return true;
    }

    remove(item: T): boolean {
        const id = this.ids.get(item);
        if (id === undefined) return false;

        this.unlink(id);
        this.ids.delete(item);
        this.items[id] = undefined;
        this.free.push(id);
        return true;
    }

    clear() {
        this.ids.clear();
        this.buckets.clear();
        this.oversized.clear();
        this.items.length = this.free.length = this.boxes.length = this.cells.length = this.seen.length = 0;
    }

    query(bounds: Bounds, out: T[] = []): T[] {
        this.region.setBox(bounds);
        return this.collect(out);
    }

    queryRadius(center: Point, radius: number, out: T[] = []): T[] {
        this.region.setSphere(center, radius);
        return this.collect(out);
    }

    private collect(out: T[]): T[] {
        out.length = 0;
        const { range } = this;
        this.queries++;
        this.cover(this.region.box, 0, range, 0);

        // more cells than items: going through the items is less work, and always ends
        if (count(range, 0) > this.ids.size)
        {
            for (const id of this.ids.values()) this.test(id, out);
            return out;
        }

        for (const id of this.oversized) this.test(id, out);
        for (let x = range[0]; x <= range[3]; x++)
        {
            for (let y = range[1]; y <= range[4]; y++)
            {
                for (let z = range[2]; z <= range[5]; z++)
                {
                    const bucket = this.buckets.get(hash(x, y, z));
                    if (!bucket) continue;
                    for (let i = 0; i < bucket.length; i++) this.test(bucket[i], out);
                }
            }
        }
        return out;
    }

    private test(id: number, out: T[]) {
        if (this.seen[id] === this.queries) return;
        this.seen[id] = this.queries;
        if (this.region.hits(this.boxes, id * STRIDE)) out.push(this.items[id] as T);
    }

    /** Writes the cells a box covers. */
    private cover(boxes: number[], from: number, cells: number[], to: number) {
        for (let i = 0; i < STRIDE; i++) cells[to + i] = Math.floor(boxes[from + i] / this.cellSize);
    }

    private link(id: number) {
        const { cells, buckets } = this;
        const offset = id * STRIDE;
        if (count(cells, offset) > MAX_CELLS)
        {
            this.oversized.add(id);
            return;
        }

        for (let x = cells[offset]; x <= cells[offset + 3]; x++)
        {
            for (let y = cells[offset + 1]; y <= cells[offset + 4]; y++)
            {
                for (let z = cells[offset + 2]; z <= cells[offset + 5]; z++)
                {
                    const key = hash(x, y, z);
                    const bucket = buckets.get(key);
                    if (bucket) bucket.push(id);
                    else buckets.set(key, [id]);
                }
            }
        }
    }

    private unlink(id: number) {
        if (this.oversized.delete(id)) return;

        const { cells, buckets } = this;
        const offset = id * STRIDE;
        for (let x = cells[offset]; x <= cells[offset + 3]; x++)
        {
            for (let y = cells[offset + 1]; y <= cells[offset + 4]; y++)
            {
                for (let z = cells[offset + 2]; z <= cells[offset + 5]; z++)
                {
                    const key = hash(x, y, z);
                    const bucket = buckets.get(key) as number[];
                    // the order in a cell means nothing, so the last one fills the gap
                    const last = bucket.pop() as number;
                    if (last !== id) bucket[bucket.indexOf(id)] = last;
                    if (bucket.length === 0) buckets.delete(key);
                }
            }
        }
    }
}

/** How many cells a range covers, Infinity when it's too far out to step through one by one. */
function count(cells: number[], offset: number) {
    let total = 1;
    for (let axis = 0; axis < 3; axis++)
    {
        const first = cells[offset + axis], last = cells[offset + axis + 3];
        if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return Infinity;
        total *= last - first + 1;
    }
    return total;
}

function hash(x: number, y: number, z: number) {
    return Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
}
