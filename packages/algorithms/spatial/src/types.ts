/** A point or vector, e.g. a `Vector2` / `Vector3` or a plain `{ x, y, z? }`. */
export type Point = { x: number; y: number; z?: number };

/** An axis-aligned box from its lowest to its highest corner. Without `z` it lies flat at 0. */
export type Bounds = { min: Point; max: Point };

/** What `SpatialGrid` and `AABBTree` share, so one can be swapped for the other. */
export interface SpatialIndex<T> {
    /** How many items it holds. */
    readonly size: number;
    has(item: T): boolean;
    /** Adds `item`, or moves it when it's already in. */
    insert(item: T, bounds: Bounds): void;
    /** @returns false when `item` isn't in */
    move(item: T, bounds: Bounds): boolean;
    /** @returns false when `item` wasn't in */
    remove(item: T): boolean;
    clear(): void;
    /** Items whose bounds overlap `bounds`, touching included. Empties and fills `out`, in no particular order. */
    query(bounds: Bounds, out?: T[]): T[];
    /** Items whose bounds are within `radius` of `center`. Empties and fills `out`, in no particular order. */
    queryRadius(center: Point, radius: number, out?: T[]): T[];
}

export type SpatialHit<T> = {
    item: T;
    /** in units of `direction`'s length: `point = origin + t * direction` */
    t: number;
};
