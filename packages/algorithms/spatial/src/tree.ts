import { Region, STRIDE, enter, overlaps, store, validate } from "./bounds";
import type { Bounds, Point, SpatialHit, SpatialIndex } from "./types";

const NONE = -1;

export type AABBTreeOptions = {
    /**
     * Room around each box, in world units. An item moving within it costs next to nothing,
     * too much makes queries slower. About how far an item gets in a few updates.
     * @default 0.1
     */
    margin?: number;
};

/**
 * Dynamic AABB tree: a balanced hierarchy of boxes that follows moving items of any size.
 * Results are exact, the margin only decides how often the tree changes.
 */
export class AABBTree<T> implements SpatialIndex<T> {
    readonly margin: number;

    private readonly leaves = new Map<T, number>();
    private root = NONE;

    // one entry per node, a leaf has no children and height 0
    private readonly items: (T | undefined)[] = [];
    private readonly parent: number[] = [];
    private readonly left: number[] = [];
    private readonly right: number[] = [];
    private readonly height: number[] = [];
    /** boxes of the tree: around both children, or an item with its margin */
    private readonly boxes: number[] = [];
    /** the items' own bounds, leaves only */
    private readonly exact: number[] = [];
    private readonly free: number[] = [];

    private readonly region = new Region();
    private readonly stack: number[] = [];

    constructor({ margin = 0.1 }: AABBTreeOptions = {}) {
        if (!(margin >= 0 && margin < Infinity)) throw new RangeError("margin must be 0 or more");
        this.margin = margin;
    }

    get size() { return this.leaves.size; }

    has(item: T) { return this.leaves.has(item); }

    insert(item: T, bounds: Bounds) {
        if (this.move(item, bounds)) return;

        validate(bounds); // before a node is taken
        const leaf = this.allocate();
        store(bounds, this.exact, leaf * STRIDE);
        this.items[leaf] = item;
        this.leaves.set(item, leaf);
        this.fatten(leaf, bounds.min.z !== undefined);
        this.attach(leaf);
    }

    move(item: T, bounds: Bounds): boolean {
        const leaf = this.leaves.get(item);
        if (leaf === undefined) return false;

        store(bounds, this.exact, leaf * STRIDE);
        if (this.fits(leaf)) return true;

        this.detach(leaf);
        this.fatten(leaf, bounds.min.z !== undefined);
        this.attach(leaf);
        return true;
    }

    remove(item: T): boolean {
        const leaf = this.leaves.get(item);
        if (leaf === undefined) return false;

        this.detach(leaf);
        this.leaves.delete(item);
        this.release(leaf);
        return true;
    }

    clear() {
        this.leaves.clear();
        this.root = NONE;
        this.items.length = this.parent.length = this.left.length = this.right.length = this.height.length = 0;
        this.boxes.length = this.exact.length = this.free.length = 0;
    }

    query(bounds: Bounds, out: T[] = []): T[] {
        this.region.setBox(bounds);
        return this.collect(out);
    }

    queryRadius(center: Point, radius: number, out: T[] = []): T[] {
        this.region.setSphere(center, radius);
        return this.collect(out);
    }

    /**
     * Closest item the ray hits up to `max`, or null. A ray that starts inside a box hits it at 0.
     *
     * @param max in units of `direction`'s length, like `t`
     * @param hit tests the item itself once the ray is in its box: its own `t`, or false to look past it
     * @example
     * tree.raycast(eye, forward, 100, ball => ball === player ? false : raySphere(eye, forward, ball));
     */
    raycast(origin: Point, direction: Point, max = Infinity, hit?: (item: T, t: number) => number | false): SpatialHit<T> | null {
        const { boxes, left, right } = this;
        const ray = [origin.x, origin.y, origin.z ?? 0, direction.x, direction.y, direction.z ?? 0];
        // its own stack, as `hit` may query this tree. Holds node, t, node, t, ...
        const stack: number[] = [];
        let best: SpatialHit<T> | null = null;

        const reaches = (t: number) => t >= 0 && (best ? t < best.t : t <= max);

        if (this.root !== NONE) stack.push(this.root, enter(ray, boxes, this.root * STRIDE));
        while (stack.length > 0)
        {
            const entry = stack.pop() as number;
            const node = stack.pop() as number;
            if (!reaches(entry)) continue;

            if (left[node] === NONE)
            {
                const item = this.items[node] as T;
                let t: number | false = enter(ray, this.exact, node * STRIDE);
                if (!reaches(t)) continue;
                if (hit) t = hit(item, t);
                if (t !== false && reaches(t)) best = { item, t };
                continue;
            }

            // the nearer child goes last, so it's next and can rule out the other
            const a = left[node], b = right[node];
            const tA = enter(ray, boxes, a * STRIDE), tB = enter(ray, boxes, b * STRIDE);
            if (tA < tB) stack.push(b, tB, a, tA);
            else stack.push(a, tA, b, tB);
        }
        return best;
    }

    /** Calls `visit` once for every two items whose bounds overlap. Don't change the tree in it. */
    pairs(visit: (a: T, b: T) => void) {
        if (this.root !== NONE) this.pairsIn(this.root, visit);
    }

    // queries

    private collect(out: T[]): T[] {
        out.length = 0;
        const { region, stack, left } = this;
        if (this.root !== NONE) stack.push(this.root);
        while (stack.length > 0)
        {
            const node = stack.pop() as number;
            if (!region.hits(this.boxes, node * STRIDE)) continue;

            if (left[node] !== NONE) stack.push(left[node], this.right[node]);
            else if (region.hits(this.exact, node * STRIDE)) out.push(this.items[node] as T);
        }
        return out;
    }

    private pairsIn(node: number, visit: (a: T, b: T) => void) {
        if (this.left[node] === NONE) return;
        this.pairsIn(this.left[node], visit);
        this.pairsIn(this.right[node], visit);
        this.pairsBetween(this.left[node], this.right[node], visit);
    }

    private pairsBetween(a: number, b: number, visit: (a: T, b: T) => void) {
        if (!overlaps(this.boxes, a * STRIDE, this.boxes, b * STRIDE)) return;

        if (this.height[a] === 0 && this.height[b] === 0)
        {
            if (overlaps(this.exact, a * STRIDE, this.exact, b * STRIDE)) visit(this.items[a] as T, this.items[b] as T);
        }
        else if (this.height[a] >= this.height[b])
        {
            this.pairsBetween(this.left[a], b, visit);
            this.pairsBetween(this.right[a], b, visit);
        }
        else
        {
            this.pairsBetween(a, this.left[b], visit);
            this.pairsBetween(a, this.right[b], visit);
        }
    }

    // nodes

    private allocate() {
        const node = this.free.pop() ?? this.parent.length;
        this.items[node] = undefined;
        this.parent[node] = this.left[node] = this.right[node] = NONE;
        this.height[node] = 0;
        // both are filled in order, so the arrays never get holes
        if (node * STRIDE === this.boxes.length)
        {
            this.boxes.push(0, 0, 0, 0, 0, 0);
            this.exact.push(0, 0, 0, 0, 0, 0);
        }
        return node;
    }

    private release(node: number) {
        this.items[node] = undefined;
        this.free.push(node);
    }

    /** Gives a leaf its margin. A 2D item stays flat. */
    private fatten(leaf: number, is3D: boolean) {
        const { boxes, exact, margin } = this;
        const offset = leaf * STRIDE;
        for (let axis = 0; axis < 3; axis++)
        {
            const room = axis < 2 || is3D ? margin : 0;
            boxes[offset + axis] = exact[offset + axis] - room;
            boxes[offset + axis + 3] = exact[offset + axis + 3] + room;
        }
    }

    /** Whether an item is still inside its leaf, and didn't shrink so much that the leaf is far too big. */
    private fits(leaf: number) {
        const { boxes, exact } = this;
        const loose = 4 * this.margin;
        const offset = leaf * STRIDE;
        for (let i = offset; i < offset + 3; i++)
        {
            const below = exact[i] - boxes[i], above = boxes[i + 3] - exact[i + 3];
            if (below < 0 || above < 0 || below > loose || above > loose) return false;
        }
        return true;
    }

    /** Puts a leaf beside the node where it makes the tree's boxes grow the least. */
    private attach(leaf: number) {
        if (this.root === NONE)
        {
            this.root = leaf;
            this.parent[leaf] = NONE;
            return;
        }

        let sibling = this.root;
        while (this.left[sibling] !== NONE)
        {
            const merged = this.mergedCost(sibling, leaf);
            // what every node further down adds to this one
            const inherited = 2 * (merged - this.cost(sibling));
            const a = this.left[sibling], b = this.right[sibling];
            const costA = this.growth(a, leaf) + inherited;
            const costB = this.growth(b, leaf) + inherited;
            if (2 * merged < costA && 2 * merged < costB) break;
            sibling = costA < costB ? a : b;
        }

        const branch = this.allocate();
        this.replace(this.parent[sibling], sibling, branch);
        this.adopt(branch, sibling, leaf);
        this.refit(branch);
    }

    private detach(leaf: number) {
        const branch = this.parent[leaf];
        if (branch === NONE)
        {
            this.root = NONE;
            return;
        }

        const sibling = this.left[branch] === leaf ? this.right[branch] : this.left[branch];
        const above = this.parent[branch];
        this.replace(above, branch, sibling);
        this.release(branch);
        this.refit(above);
    }

    /** Puts `next` where `node` was under `parent`, NONE being above the root. */
    private replace(parent: number, node: number, next: number) {
        this.parent[next] = parent;
        if (parent === NONE) this.root = next;
        else if (this.left[parent] === node) this.left[parent] = next;
        else this.right[parent] = next;
    }

    private adopt(node: number, a: number, b: number) {
        this.left[node] = a;
        this.right[node] = b;
        this.parent[a] = this.parent[b] = node;
        this.update(node);
    }

    /** Height and box of a node from its children. */
    private update(node: number) {
        const { boxes, height } = this;
        const a = this.left[node], b = this.right[node];
        height[node] = 1 + Math.max(height[a], height[b]);
        const to = node * STRIDE, i = a * STRIDE, j = b * STRIDE;
        for (let axis = 0; axis < 3; axis++)
        {
            boxes[to + axis] = Math.min(boxes[i + axis], boxes[j + axis]);
            boxes[to + axis + 3] = Math.max(boxes[i + axis + 3], boxes[j + axis + 3]);
        }
    }

    /** Updates and balances from `node` up to the root. */
    private refit(node: number) {
        while (node !== NONE)
        {
            this.update(node);
            node = this.parent[this.balance(node)];
        }
    }

    /** Lifts the taller child when it's 2 or more above the other. @returns the node now on top */
    private balance(node: number) {
        const { left, right, height } = this;
        const a = left[node], b = right[node];
        if (Math.abs(height[a] - height[b]) < 2) return node;

        const tall = height[a] > height[b] ? a : b;
        const short = tall === a ? b : a;
        const c = left[tall], d = right[tall];
        // the taller grandchild goes up with its parent, the other one changes sides
        const up = height[c] > height[d] ? c : d;
        const over = up === c ? d : c;

        this.replace(this.parent[node], node, tall);
        this.adopt(node, short, over);
        this.adopt(tall, node, up);
        return tall;
    }

    // cost, how likely something is to touch a box: its surface, or the outline of a flat one

    private cost(node: number) { return this.mergedCost(node, node); }

    private mergedCost(a: number, b: number) {
        const { boxes } = this;
        const i = a * STRIDE, j = b * STRIDE;
        const w = Math.max(boxes[i + 3], boxes[j + 3]) - Math.min(boxes[i], boxes[j]);
        const h = Math.max(boxes[i + 4], boxes[j + 4]) - Math.min(boxes[i + 1], boxes[j + 1]);
        const d = Math.max(boxes[i + 5], boxes[j + 5]) - Math.min(boxes[i + 2], boxes[j + 2]);
        return d === 0 ? w + h : w * h + h * d + d * w;
    }

    /** What it costs to put `leaf` somewhere under `node`. */
    private growth(node: number, leaf: number) {
        const merged = this.mergedCost(node, leaf);
        return this.left[node] === NONE ? merged : merged - this.cost(node);
    }
}
