import { toArray } from "./helper";
import type { Value, VectorObject } from "./types";

/** A vector of float64 numbers. Use `toFloat32` where WebGL needs float32. */
export class Vector extends Float64Array {
    constructor(dimension: number);
    constructor(record: VectorObject);
    constructor(values: number[] | Float32Array | Float64Array);
    constructor(...rest: number[]);
    constructor(value: Value);
    constructor(a: Value, ...rest: number[]) {
        if (typeof a !== "number")
        {
            const values = toArray(a);
            // the engine copies typed arrays fast, but is slow at reading a plain array
            if (!Array.isArray(values)) super(values);
            else
            {
                super(values.length);
                for (let i = 0; i < values.length; i++) this[i] = values[i];
            }
        }
        else if (rest.length === 0)
        {
            if (a >>> 0 !== a) throw new RangeError("vector dimension must be a whole number");
            super(a);
        }
        else
        {
            super(rest.length + 1);
            this[0] = a;
            for (let i = 0; i < rest.length; i++) this[i + 1] = rest[i];
        }
    }

    public get magnitude() {
        let sum = 0;
        for (let i = 0; i < this.length; i++)
        {
            sum += this[i] * this[i];
        }
        return Math.sqrt(sum);
    }
    public set magnitude(value: number) {
        const mag = this.magnitude;
        if (mag === 0) return;

        this.multiply(value / mag);
    }

    // getters
    get x() { return this[0] }
    get y() { return this[1] }
    get z() { return this[2] }
    get w() { return this[3] }
    // colors 
    get r() { return this[0] }
    get g() { return this[1] }
    get b() { return this[2] }
    get a() { return this[3] }

    // setters
    set x(value: number) { this[0] = value }
    set y(value: number) { this[1] = value }
    set z(value: number) { this[2] = value }
    set w(value: number) { this[3] = value }
    // colors
    set r(value: number) { this[0] = value }
    set g(value: number) { this[1] = value }
    set b(value: number) { this[2] = value }
    set a(value: number) { this[3] = value }

    public dot(value: Value) {
        const other = toArray(value);
        const { length } = this;

        let sum = 0;
        if (other.length >= length)
        {
            for (let i = 0; i < length; i++) sum += this[i] * other[i];
            return sum;
        }
        for (let i = 0; i < length; i++) sum += this[i] * other[i % other.length];
        return sum;
    }
    add(...values: number[]): this;
    add(value: Value): this;
    public add(value: Value, ...rest: number[]): this {
        const { length } = this;
        if (typeof value === "number" && rest.length === 0)
        {
            for (let i = 0; i < length; i++) this[i] += value;
            return this;
        }
        const other = rest.length === 0 ? toArray(value) : toArray(value, ...rest);
        if (other.length >= length)
        {
            for (let i = 0; i < length; i++) this[i] += other[i];
            return this;
        }
        for (let i = 0; i < length; i++) this[i] += other[i % other.length];
        return this;
    }
    subtract(...values: number[]): this;
    subtract(value: Value): this;
    public subtract(value: Value, ...rest: number[]): this {
        const { length } = this;
        if (typeof value === "number" && rest.length === 0)
        {
            for (let i = 0; i < length; i++) this[i] -= value;
            return this;
        }
        const other = rest.length === 0 ? toArray(value) : toArray(value, ...rest);
        if (other.length >= length)
        {
            for (let i = 0; i < length; i++) this[i] -= other[i];
            return this;
        }
        for (let i = 0; i < length; i++) this[i] -= other[i % other.length];
        return this;
    }
    multiply(...values: number[]): this;
    multiply(value: Value): this;
    public multiply(value: Value, ...rest: number[]): this {
        const { length } = this;
        if (typeof value === "number" && rest.length === 0)
        {
            for (let i = 0; i < length; i++) this[i] *= value;
            return this;
        }
        const other = rest.length === 0 ? toArray(value) : toArray(value, ...rest);
        if (other.length >= length)
        {
            for (let i = 0; i < length; i++) this[i] *= other[i];
            return this;
        }
        for (let i = 0; i < length; i++) this[i] *= other[i % other.length];
        return this;
    }
    divide(...values: number[]): this;
    divide(value: Value): this;
    public divide(value: Value, ...rest: number[]): this {
        const { length } = this;
        if (typeof value === "number" && rest.length === 0)
        {
            for (let i = 0; i < length; i++) this[i] /= value;
            return this;
        }
        const other = rest.length === 0 ? toArray(value) : toArray(value, ...rest);
        if (other.length >= length)
        {
            for (let i = 0; i < length; i++) this[i] /= other[i];
            return this;
        }
        for (let i = 0; i < length; i++) this[i] /= other[i % other.length];
        return this;
    }
    /** Moves this vector towards `value`: 0 stays, 1 lands on it. */
    public lerp(value: Value, t: number): this {
        const other = toArray(value);
        const { length } = this;
        if (other.length >= length)
        {
            for (let i = 0; i < length; i++) this[i] += (other[i] - this[i]) * t;
            return this;
        }
        for (let i = 0; i < length; i++) this[i] += (other[i % other.length] - this[i]) * t;
        return this;
    }
    public normalize(): this {
        const mag = this.magnitude;
        if (mag === 0) return this;

        for (let i = 0; i < this.length; i++) this[i] /= mag;
        return this;
    }
    public get clone(): this {
        // @ts-expect-error TS does not fully understand this dynamic constructor
        return new (this.constructor as { new(values: Value): this })(this);
    }

    slice(): Float64Array<ArrayBuffer>;
    slice(start: number, end: number): Float64Array<ArrayBuffer>;
    public slice(start?: number, end?: number): Float64Array<ArrayBuffer> {
        const s = start || 0;
        const e = end || this.length;
        const diff = e - s;

        const data = new Float64Array(diff);
        for (let i = 0; i < diff; i++)
        {
            data[i] = this[i + s];
        }

        return data;
    }

    /**
     * Copies into a float32 array for WebGL, into `out` at `offset` when given (no allocation).
     * Throws when `out` is too short.
     */
    public toFloat32(out?: Float32Array, offset = 0): Float32Array {
        const target = out ?? new Float32Array(this.length);
        if (target.length < offset + this.length) throw new RangeError("toFloat32: out is too short");
        for (let i = 0; i < this.length; i++) target[offset + i] = this[i];
        return target;
    }

    // public assign(vector: Value): void;
    // public assign(...values: number[]): void;
    // public assign(vector: Value, ...rest: number[]) {
    //     if (typeof vector === "number")
    //     {

    //     }
    // }

    public override map(callbackfn: (value: number, index: number, array: this) => number): this {
        return this.clone.mapThis((v, i, a) => callbackfn(v, i, a as this));
    }
    public mapThis(callbackfn: (value: number, index: number, array: this) => number): this {
        for (let i = 0; i < this.length; i++)
        {
            this[i] = callbackfn(this[i], i, this);
        }

        return this;
    }

    static distance(a: Value, b: Value) {
        // a number counts for every axis
        if (typeof b === "number") return this.subtract(a, b).magnitude;

        const from = toArray(a), to = toArray(b);
        let sum = 0;
        for (let i = 0; i < from.length; i++)
        {
            const delta = from[i] - to[to.length >= from.length ? i : i % to.length];
            sum += delta * delta;
        }
        return Math.sqrt(sum);
    }
    // static coerce(value: Value, ...rest: number[]) {
    //     return toArray(value, ...(typeof value === "number" ? [value] : rest))
    // }
    static coerce(value: Value, ...rest: number[]) {
        return toArray(value, ...rest)
    }
    static dot(a: Value, b: Value) {
        const from = toArray(a), to = toArray(b);
        let sum = 0;
        for (let i = 0; i < from.length; i++) sum += from[i] * to[to.length >= from.length ? i : i % to.length];
        return sum;
    }

    // vector returns 
    static lerp<T extends typeof Vector>(this: T, a: Value, b: Value, t: number): InstanceType<T> {
        return new this(a).lerp(b, t) as InstanceType<T>;
    }
    static create<T extends typeof Vector>(this: T, value: Value): InstanceType<T> {
        return new this(value) as InstanceType<T>;
    }
    static add<T extends typeof Vector>(this: T, a: Value, b: Value): InstanceType<T> {
        return new this(a).add(b) as InstanceType<T>;
    }
    static subtract<T extends typeof Vector>(this: T, a: Value, b: Value): InstanceType<T> {
        return new this(a).subtract(b) as InstanceType<T>;
    }
    static multiply<T extends typeof Vector>(this: T, a: Value, b: Value): InstanceType<T> {
        return new this(a).multiply(b) as InstanceType<T>;
    }
    static divide<T extends typeof Vector>(this: T, a: Value, b: Value): InstanceType<T> {
        return new this(a).divide(b) as InstanceType<T>;
    }
}

export class Vector2 extends Vector {

    get angle() {
        return Math.atan2(this.y, this.x);
    }
    set angle(value: number) {
        const mag = this.magnitude;
        this.x = Math.cos(value) * mag;
        this.y = Math.sin(value) * mag;
    }

    /**
     * Returns a new Vector2 perpendicular to this one.
     * Defaults to (-y, x) — a 90° counter-clockwise rotation.
     * Pass `true` for clockwise: (y, -x).
     */
    public perpendicular(clockwise: boolean = false): Vector2 {
        if (clockwise)
        {
            return new Vector2(this.y, -this.x);
        }
        return new Vector2(-this.y, this.x);
    }

    static perpendicular(a: Value, b: Value, windingorder: "clockwise" | "counter-clockwise" = "clockwise") {
        const aCoerced = Vector2.coerce(a);
        const bCoerced = Vector2.coerce(b);

        if (aCoerced.length < 2) throw new Error("vector dimension missmatch");
        if (bCoerced.length < 2) throw new Error("vector dimension missmatch");

        const delta = {
            x: bCoerced[0] - aCoerced[0],
            y: bCoerced[1] - aCoerced[1],
        }
        if (windingorder === "clockwise") return new Vector2(-delta.y, delta.x);
        return new Vector2(delta.y, -delta.x);
    }
    static cross(a: Value, b: Value) {
        const aCoerced = Vector2.coerce(a);
        const bCoerced = Vector2.coerce(b);

        if (aCoerced.length < 2) throw new Error("vector dimension missmatch");
        if (bCoerced.length < 2) throw new Error("vector dimension missmatch");

        return aCoerced[0] * bCoerced[1] - aCoerced[1] * bCoerced[0];
    }
    static angle(a: Value) {
        return Vector2.create(a).angle;
    }

    static get zero() {
        return new Vector2(2);
    }
}

export class Vector3 extends Vector {

    public rotate(angle: number, plane: number[]): this {
        return this.turn(plane[0] ?? 0, plane[1] ?? 1, angle);
    }

    /** Rotates from axis `a` towards axis `b`. */
    private turn(a: number, b: number, angle: number): this {
        const c = Math.cos(angle);
        const s = Math.sin(angle);

        const x = this[a], y = this[b];

        this[a] = x * c - y * s;
        this[b] = x * s + y * c;

        return this;
    }

    public rotateX(angle: number): this {
        return this.turn(1, 2, angle);
    }

    public rotateY(angle: number): this {
        return this.turn(0, 2, angle);
    }

    public rotateZ(angle: number): this {
        return this.turn(0, 1, angle);
    }


    public cross(v: Value) {
        const coerced = toArray(v);
        if (coerced.length < 3) throw new Error("vector dimension missmatch");

        const x = this[1] * coerced[2] - this[2] * coerced[1];
        const y = this[2] * coerced[0] - this[0] * coerced[2];
        const z = this[0] * coerced[1] - this[1] * coerced[0];

        this[0] = x;
        this[1] = y;
        this[2] = z;

        return this;
    }

    static cross(a: Value, b: Value) {
        const aVec = new Vector3(a);
        return aVec.cross(b);
    }

    static get zero() {
        return new Vector3(3);
    }
}