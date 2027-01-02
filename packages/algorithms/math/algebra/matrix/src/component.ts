import { Vector, Vector3, VectorValue } from "@papit/vector";
import { isMatrixObject, isNestedArray, toMatrix } from "./helper";
import type { ClipDepth, Value, MatrixObject } from "./types";

/** Column-major float64 matrix. Use `toFloat32` where WebGL needs float32. */
export class Matrix extends Float64Array {
  rows: number;
  cols: number;

  constructor(matrix: MatrixObject);
  constructor(size: number);
  constructor(size: number, identity: boolean);
  constructor(rows: number, cols: number);
  constructor(value: number, rows: number, cols: number);
  constructor(data: Float32Array | Float64Array | number[] | number[][]);
  constructor(data: Float32Array | Float64Array | number[], rows: number, cols: number);
  constructor(a: Value, b?: number | boolean, c?: number) {
    // identity, what MatrixN, Matrix3 and Matrix4 start from
    if (typeof a === "number" && b === true)
    {
      super(a * a);
      this.rows = a;
      this.cols = a;
      for (let i = 0; i < a; i++) this[i * a + i] = 1;
      return;
    }

    const coerced = Matrix.Coerced(a, b, c);

    super(coerced.data);

    this.rows = coerced.rows;
    this.cols = coerced.cols;
  }

  static create(a: Value, b?: number | boolean, c?: number) {
    return new this(a as any, b as any, c as any);
  }

  protected getIndex(row: number, col: number) {
    return col * this.rows + row;
  }

  public get(row: number, col?: number) {
    if (col === undefined) 
    {
      // return by index
      return this[row];
    }

    return this[this.getIndex(row, col)];
  }
  public getRow(row: number) {
    if (row < 0 || row >= this.rows) throw new Error("out of boundary");

    const columns = new Float64Array(this.cols);
    for (let i = 0; i < this.cols; i++)
    {
      columns[i] = this[this.getIndex(row, i)];
    }
    return new Vector(columns);
  }
  public getCol(col: number) {
    if (col < 0 || col >= this.cols) throw new Error("out of boundary");

    const start = col * this.rows;
    const rows = new Float64Array(this.rows);
    for (let i = 0; i < this.rows; i++)
    {
      rows[i] = this[start + i];
    }

    return new Vector(rows);
  }
  public add(value: Value) {

    if (typeof value === "number") 
    {
      for (let i = 0; i < this.length; i++)
      {
        this[i] += value;
      }
      return this;
    }

    const normalized = Matrix.coerce(value);
    const data = normalized instanceof Matrix ? normalized : normalized.data;

    if (data.length !== this.length) console.warn("[matrix] add - size missmatch");
    for (let i = 0; i < this.length; i++)
    {
      this[i] += data[i % data.length];
    }

    return this;
  }
  public multiply(value: Value) {

    if (typeof value === "number")
    {
      for (let i = 0; i < this.length; i++) this[i] *= value;
      return this;
    }

    const other = Matrix.coerce(value);
    const data = other instanceof Matrix ? other : other.data;

    if (this.cols !== other.rows)
    {
      throw new Error(`Matrix dimension mismatch A.cols x B.rows: (${this.cols} x ${other.rows})`);
    }

    const R = this.rows;
    const C = this.cols;
    const M = other.cols;

    const out = new Float64Array(R * M);

    // ---- COLUMN-MAJOR VERSION ----
    for (let c = 0; c < M; c++) // each output col
    {
      for (let r = 0; r < R; r++) // each output row
      {
        let sum = 0;

        for (let k = 0; k < C; k++) // shared dimension
        {
          const a = this[k * R + r];     // A(r,k)
          const b = data[c * C + k];     // B(k,c)
          sum += a * b;
        }

        out[c * R + r] = sum;            // store column-major
      }
    }

    // mutate this:
    this.set(out);
    this.cols = M;

    return this;
  }
  public transpose() {
    const { rows, cols } = this;

    if (rows === cols)
    {
      for (let c = 1; c < cols; c++)
      {
        for (let r = 0; r < c; r++)
        {
          const value = this[c * rows + r];
          this[c * rows + r] = this[r * rows + c];
          this[r * rows + c] = value;
        }
      }
      return this;
    }

    const source = this.slice();

    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        this[r * cols + c] = source[c * rows + r];

    this.rows = cols;
    this.cols = rows;
    return this;
  }
  public get clone(): this {
    // @ts-expect-error TS does not fully understand this dynamic constructor
    return new (this.constructor as { new(values: Value): this })(this, this.rows, this.cols);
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
   * Copies into a float32 array for WebGL (`uniformMatrix4fv`), into `out` at `offset` when given (no allocation).
   * Throws when `out` is too short.
   */
  public toFloat32(out?: Float32Array, offset = 0): Float32Array {
    const target = out ?? new Float32Array(this.length);
    if (target.length < offset + this.length) throw new RangeError("toFloat32: out is too short");
    for (let i = 0; i < this.length; i++) target[offset + i] = this[i];
    return target;
  }

  public print() {
    const rows = [];
    for (let i = 0; i < this.rows; i++)
    {
      rows.push(Array.from(this.getRow(i)));
    }

    console.log(`Matrix (${this.rows},${this.cols})`);
    console.table(rows);
  }

  // static 
  static identity(size: 3): Matrix3;
  static identity(size: 4): Matrix4;
  static identity(size: number): MatrixN;
  static identity(size: number) {
    if (size === 4) return new Matrix4();
    if (size === 3) return new Matrix3();

    return new MatrixN(size);
  }

  static coerce<T extends Matrix = Matrix>(value: Value) {
    if (value instanceof this) return value as T;
    return toMatrix(value);
  }

  private static Coerced(a: Value, b?: number | boolean, c?: number) {

    // the constructor handles the valid case
    if (typeof b === "boolean") throw new Error("identity must have a size");

    if (isNestedArray(a) || isMatrixObject(a))
      return toMatrix(a, b, c);

    if (typeof c === "number")
    {
      const rows = Math.max(b!, 1);
      const cols = Math.max(c, 1);

      return toMatrix({
        rows,
        cols,
        data: a,
      });
    }

    if (typeof a === "number")
      return toMatrix({ rows: a, cols: b ?? a, data: 0 });

    return toMatrix(a, b, c);
  }

  static add<T extends typeof Matrix>(this: T, mat: T | Value, value: Value): InstanceType<T> {
    if (mat instanceof Matrix)
    {
      return mat.clone.add(value) as InstanceType<T>;
    }

    return new this(mat as any).add(value) as InstanceType<T>;
  }
  static multiply<T extends typeof Matrix>(this: T, mat: T | Value, value: Value): InstanceType<T> {
    if (mat instanceof Matrix)
    {
      return mat.clone.multiply(value) as InstanceType<T>;
    }

    return new this(mat as any).multiply(value) as InstanceType<T>;
  }
  static transpose<T extends typeof Matrix>(this: T, mat: T | Value): InstanceType<T> {
    if (mat instanceof Matrix)
    {
      return mat.clone.transpose() as InstanceType<T>;
    }

    return new this(mat as any).transpose() as InstanceType<T>;
  }
}

export class MatrixN extends Matrix {

  constructor(size: number);
  constructor(data: number[]);
  constructor(data: Float32Array | Float64Array);
  constructor(value: number | number[] | Float32Array | Float64Array) {
    let size = 1;
    if (typeof value === "number") size = Math.max(value, size);
    else 
    {
      size = Math.sqrt(value.length);
    }

    super(size, true);

    if (typeof value !== "number")
    {
      for (let i = 0; i < value.length; i++) this[i] = value[i];
    }
  }

  public get size() { return this.cols }

  public identity() {
    for (let i=0; i<this.length; i++)
    {
      this[i] = 0;
    }

    for (let i = 0; i < this.size; i++)
    {
      this[i * this.size + i] = 1;
    }
  }

  public getTranslation() {
    const size = this.cols - 1;
    const output = new Float64Array(size);
    for (let i = 0; i < size; i++)
    {
      output[i] = this.get(i, size);
    }
    return output;
  }
  public getScale(): Float64Array {
    const dim = this.cols - 1;
    const scale = new Float64Array(dim);

    for (let j = 0; j < dim; j++)
    {
      let len2 = 0;
      for (let i = 0; i < dim; i++)
      {
        len2 += this[i + j * this.rows] ** 2;
      }
      scale[j] = Math.sqrt(len2);
    }

    return scale;
  }

  public inverse(mode: "TRS" | "GAUSSIAN" = "TRS"): this {
    if (mode === "TRS") return this.inverseTRS();

    console.warn("Gaussian elimination is not yet implemented");
    return this;
  }

  public inverseTRS(): this {
    const dim = this.cols - 1;

    const { rows } = this;

    // 1️⃣ every column holds a rotation axis times its scale, divide by the scale twice: R * S -> R * S^-1
    for (let j = 0; j < dim; j++)
    {
      let length2 = 0;
      for (let i = 0; i < dim; i++) length2 += this[i + j * rows] ** 2;

      const scale = Math.sqrt(length2);
      const inverse = scale > 1e-12 ? 1 / scale : 1;
      for (let i = 0; i < dim; i++) this[i + j * rows] = this[i + j * rows] / (scale || 1) * inverse;
    }

    // 2️⃣ transpose that block: S^-1 * R^T, the inverse of R * S
    for (let r = 0; r < dim; r++)
    {
      for (let c = r + 1; c < dim; c++)
      {
        const value = this[r + c * rows];
        this[r + c * rows] = this[c + r * rows];
        this[c + r * rows] = value;
      }
    }

    // 3️⃣ invert the translation with it, the bottom row holds the result until all of it is read
    for (let i = 0; i < dim; i++)
    {
      let sum = 0;
      for (let j = 0; j < dim; j++) sum -= this[j + dim * rows] * this[i + j * rows];
      this[dim + i * rows] = sum;
    }

    for (let i = 0; i < dim; i++)
    {
      this[i + dim * rows] = this[dim + i * rows];
      this[dim + i * rows] = 0;
    }

    return this;
  }

  translate(values: number[] | Float32Array | Float64Array): this;
  translate(...values: number[]): this;
  public translate(v: number | number[] | Float32Array | Float64Array, ...rest: number[]): this {
    const values = Array.isArray(v) ? v : ArrayBuffer.isView(v) ? v : [v, ...rest];

    if (values.length !== this.size - 1)
    {
      throw new Error("Translation vector must match dimension - 1");
    }

    const { rows } = this;
    const last = values.length * rows;
    for (let row = 0; row < rows; row++)
    {
      let sum = 0;
      for (let i = 0; i < values.length; i++) sum += this[row + i * rows] * values[i];
      this[row + last] += sum;
    }
    return this;
  }

  public rotate(angle: number, axis: number[] = [], handedness: 'right' | 'left' = 'right'): this {

    if (this.size < 2) throw new Error("Minimum dimension required is 2");

    return this.rotateColumns((axis[0] ?? 0) * this.rows, (axis[1] ?? 1) * this.rows, angle, handedness);
  }

  scale(values: number[] | Float32Array | Float64Array): this;
  scale(...values: number[]): this;
  public scale(v: number | number[] | Float32Array | Float64Array, ...rest: number[]): this {
    const values = Array.isArray(v) ? v : ArrayBuffer.isView(v) ? v : [v, ...rest];
    const { rows } = this;
    for (let i = 0; i < this.size - 1; i++)
    {
      const scale = values[i % values.length];
      for (let row = 0; row < rows; row++) this[row + i * rows] *= scale;
    }
    return this;
  }

  /** Turns the columns `a` and `b` (as start indices) into each other. */
  protected rotateColumns(a: number, b: number, angle: number, handedness: 'right' | 'left'): this {
    const c = Math.cos(angle);
    const s = Math.sin(angle) * (handedness === "right" ? 1 : -1);

    for (let row = 0; row < this.rows; row++)
    {
      const p = this[a + row], q = this[b + row];
      this[a + row] = p * c + q * s;
      this[b + row] = q * c - p * s;
    }
    return this;
  }

  static inverse<T extends typeof MatrixN>(this: T, mat: T | Value, ...args: Parameters<InstanceType<T>['inverse']>): InstanceType<T> {
    if (mat instanceof MatrixN)
    {
      return mat.clone.inverse(...args) as InstanceType<T>;
    }

    return new this(mat as any).inverse(...args) as InstanceType<T>;
  }
  static scale<T extends typeof MatrixN>(this: T, mat: T | Value, ...args: Parameters<InstanceType<T>['scale']>): InstanceType<T> {
    if (mat instanceof MatrixN)
    {
      return mat.clone.scale(...args) as InstanceType<T>;
    }

    return new this(mat as any).scale(...args) as InstanceType<T>;
  }
  static translate<T extends typeof MatrixN>(this: T, mat: T | Value, ...args: Parameters<InstanceType<T>['translate']>): InstanceType<T> {
    if (mat instanceof MatrixN)
    {
      return mat.clone.translate(...args) as InstanceType<T>;
    }

    return new this(mat as any).translate(...args) as InstanceType<T>;
  }
  static rotate<T extends typeof MatrixN>(this: T, mat: T | Value, angle: number, axis: number[] = []): InstanceType<T> {
    if (mat instanceof MatrixN)
    {
      return mat.clone.rotate(angle, axis) as InstanceType<T>;
    }

    return new this(mat as any).rotate(angle, axis) as InstanceType<T>;
  }
  static override create(value: number | number[] | Float32Array | Float64Array) {
    return new this(value as any);
  }
}

export class Matrix3 extends MatrixN {
  constructor();
  constructor(data: Float32Array | Float64Array);
  constructor(data: number[]);
  constructor(data: number | Float32Array | Float64Array | number[] = 3) {
    super(data as any);

    this.cols = 3;
    this.rows = 3;
  }

  public override rotate(angle: number): this {
    return this.rotateColumns(0, 3, angle, "right");
  }

  /** `this * value`. With another `Matrix3` nothing is allocated. */
  public override multiply(value: Value): this {
    if (!(value instanceof Matrix3) || value.cols !== 3 || this.cols !== 3) return super.multiply(value);

    // read all of `value` first, it can be this matrix
    const b00 = value[0], b10 = value[1], b20 = value[2];
    const b01 = value[3], b11 = value[4], b21 = value[5];
    const b02 = value[6], b12 = value[7], b22 = value[8];

    for (let row = 0; row < 3; row++)
    {
      const x = this[row], y = this[row + 3], z = this[row + 6];
      this[row] = x * b00 + y * b10 + z * b20;
      this[row + 3] = x * b01 + y * b11 + z * b21;
      this[row + 6] = x * b02 + y * b12 + z * b22;
    }
    return this;
  }

  static override create(value: number | number[] | Float32Array | Float64Array = 3) {
    return new this(value as any);
  }


  // static rotate<T extends typeof Matrix3>(this: T, mat: T, angle: number): InstanceType<T> {
  //   if (mat instanceof Matrix3)
  //   {
  //     return mat.clone.rotateX(angle) as InstanceType<T>;
  //   }

  //   return new this(mat as any).rotateX(angle) as InstanceType<T>;
  // }
}

export class Matrix4 extends MatrixN {
  constructor();
  constructor(data: Float32Array | Float64Array);
  constructor(data: number[]);
  constructor(data: number | Float32Array | Float64Array | number[] = 4) {
    super(data as any);

    this.cols = 4;
    this.rows = 4;
  }

  static override create(value: number | number[] | Float32Array | Float64Array = 4) {
    return new this(value as any);
  }

  // rotations 
  static rotationX(angle: number, handedness: "right" | "left" = "right") {
    const hand = handedness == "right" ? 1 : -1;
    const c = Math.cos(angle);
    const s = Math.sin(angle) * hand;

    return new Matrix4([
      1, 0, 0, 0,
      0, c, s, 0,
      0, -s, c, 0,
      0, 0, 0, 1
    ]);
  }
  static rotationY(angle: number, handedness: "right" | "left" = "right") {
    const hand = handedness == "right" ? 1 : -1;
    const c = Math.cos(angle);
    const s = Math.sin(angle) * hand;

    return new Matrix4([
      c, 0, -s, 0,
      0, 1, 0, 0,
      s, 0, c, 0,
      0, 0, 0, 1
    ]);
  }
  static rotationZ(angle: number, handedness: "right" | "left" = "right") {
    const hand = handedness == "right" ? 1 : -1;
    const c = Math.cos(angle);
    const s = Math.sin(angle) * hand;

    return new Matrix4([
      c, s, 0, 0,
      -s, c, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ]);
  }

  /** `this * value`. With another `Matrix4` nothing is allocated. */
  public override multiply(value: Value): this {
    if (!(value instanceof Matrix4) || value.cols !== 4 || this.cols !== 4) return super.multiply(value);

    // read all of `value` first, it can be this matrix
    const b00 = value[0], b10 = value[1], b20 = value[2], b30 = value[3];
    const b01 = value[4], b11 = value[5], b21 = value[6], b31 = value[7];
    const b02 = value[8], b12 = value[9], b22 = value[10], b32 = value[11];
    const b03 = value[12], b13 = value[13], b23 = value[14], b33 = value[15];

    for (let row = 0; row < 4; row++)
    {
      const x = this[row], y = this[row + 4], z = this[row + 8], w = this[row + 12];
      this[row] = x * b00 + y * b10 + z * b20 + w * b30;
      this[row + 4] = x * b01 + y * b11 + z * b21 + w * b31;
      this[row + 8] = x * b02 + y * b12 + z * b22 + w * b32;
      this[row + 12] = x * b03 + y * b13 + z * b23 + w * b33;
    }
    return this;
  }

  override translate(values: number[] | Float32Array | Float64Array): this;
  override translate(...values: number[]): this;
  public override translate(v: number | number[] | Float32Array | Float64Array, y?: number, z?: number, ...rest: number[]): this {
    if (typeof v !== "number")
    {
      if (v.length !== 3) throw new Error("Translation vector must match dimension - 1");
      return this.translate3(v[0], v[1], v[2]);
    }
    if (y === undefined || z === undefined || rest.length > 0) throw new Error("Translation vector must match dimension - 1");
    return this.translate3(v, y, z);
  }

  override scale(values: number[] | Float32Array | Float64Array): this;
  override scale(...values: number[]): this;
  public override scale(v: number | number[] | Float32Array | Float64Array, ...rest: number[]): this {
    // fewer than 3 values repeat, one value scales evenly
    const values = typeof v === "number" ? [v, ...rest] : v;
    const { length } = values;
    return this.scale3(values[0], values[1 % length], values[2 % length]);
  }

  private translate3(x: number, y: number, z: number): this {
    for (let row = 0; row < 4; row++)
    {
      this[row + 12] += this[row] * x + this[row + 4] * y + this[row + 8] * z;
    }
    return this;
  }

  private scale3(x: number, y: number, z: number): this {
    for (let row = 0; row < 4; row++)
    {
      this[row] *= x;
      this[row + 4] *= y;
      this[row + 8] *= z;
    }
    return this;
  }

  public rotateX(angle: number, handedness: 'right' | 'left' = 'right') {
    return this.rotateColumns(4, 8, angle, handedness);
  }

  public rotateY(angle: number, handedness: 'right' | 'left' = 'right') {
    return this.rotateColumns(8, 0, angle, handedness);
  }

  public rotateZ(angle: number, handedness: 'right' | 'left' = 'right') {
    return this.rotateColumns(0, 4, angle, handedness);
  }

  /**
   * Creates a perspective projection matrix from explicit frustum bounds.
   *
   * @param {number} left  - Left plane of the frustum.
   * @param {number} right - Right plane of the frustum.
   * @param {number} bottom - Bottom plane of the frustum.
   * @param {number} top    - Top plane of the frustum.
   * @param {number} near   - Distance to the near clipping plane (must be > 0).
   * @param {number} far    - Distance to the far clipping plane (must be > near).
   * @param {ClipDepth} depth - `"webgpu"` maps near..far to 0..1, `"webgl"` (default) to -1..1.
   * @returns {Matrix} A 4×4 projection matrix mapping the specified frustum
   *                   into clip space.
   *
   * @description
   * This is the low-level version of perspective projection.
   * `perspective(fov, aspect, near, far)` is just a convenience wrapper that
   * computes `left, right, top, bottom` and then calls `frustum(...)`.
   */
  public frustum(left: number, right: number, bottom: number, top: number, near: number, far: number, handedness: 'right' | 'left' = 'right', depth: ClipDepth = 'webgl'): this {
    const rl = 1 / (right - left);
    const tb = 1 / (top - bottom);
    const fn = 1 / (far - near);

    const hand = handedness === "right" ? 1 : -1;
    const webgpu = depth === "webgpu";

    this.fill(0);
    this[0] = 2 * near * rl;
    this[5] = 2 * near * tb;
    this[8] = (right + left) * rl;
    this[9] = (top + bottom) * tb;
    this[10] = -(webgpu ? far : far + near) * fn * hand;
    this[11] = -hand;
    this[14] = -(webgpu ? 1 : 2) * far * near * fn;

    return this;
  }

  /**
   * Sets this matrix to a perspective projection.
   *
   * This is a wrapper around `frustum()` for symmetric frustums.
   *
   * @param {number} fovY - Vertical field of view in radians.
   * @param {number} aspect - Aspect ratio of the viewport (width / height).
   * @param {number} near - Distance to the near clipping plane (must be > 0).
   * @param {number} far - Distance to the far clipping plane (must be > near).
   * @param {ClipDepth} depth - `"webgpu"` maps near..far to 0..1, `"webgl"` (default) to -1..1.
   * @returns {this} Returns this matrix for chaining.
   *
   * @example
   * ```
   * const m = new Matrix4();
   * m.perspective(Math.PI / 3, canvas.width / canvas.height, 0.1, 100);
   * ```
   */
  public perspective(fovY: number, aspect: number, near: number, far: number, depth: ClipDepth = 'webgl'): this {
    // 1. Compute the top/bottom/left/right of the near plane
    const t = near * Math.tan(fovY / 2);
    const b = -t;

    const r = t * aspect;
    const l = -r;

    // 2. Use your frustum() function
    return this.frustum(l, r, b, t, near, far, 'right', depth);
  }

  /**
   * Applies an orthographic projection to this matrix.
   * 
   * Maps a rectangular box in 3D space to normalized device coordinates (NDC) [-1, 1].
   * This projection is linear (no perspective), so objects do not get smaller with distance.
   *
   * @param left   The minimum x-coordinate of the view box (left side of the box)
   * @param right  The maximum x-coordinate of the view box (right side of the box)
   * @param bottom The minimum y-coordinate of the view box (bottom side of the box)
   * @param top    The maximum y-coordinate of the view box (top side of the box)
   * @param near   The minimum z-coordinate of the view box (nearest plane to camera)
   * @param far    The maximum z-coordinate of the view box (farthest plane from camera)
   * @param depth  `"webgpu"` maps near..far to 0..1, `"webgl"` (default) to -1..1
   * @returns      A new Matrix4 that is this matrix multiplied by the orthographic projection
   *
   * Example:
   * ```
   * const m = Matrix.identity(4);
   * m.orthographic(-1, 1, -1, 1, 0, 10);
   * ```
   */
  public orthographic(left: number, right: number, bottom: number, top: number, near: number, far: number, depth: ClipDepth = 'webgl') {
    const lr = 1 / (right - left);
    const bt = 1 / (top - bottom);
    const nf = 1 / (far - near);
    const webgpu = depth === "webgpu";

    // the projection only scales and moves, so this is `this * translation * scale`
    this.translate3(
      -(right + left) * lr,
      -(top + bottom) * bt,
      -(webgpu ? near : far + near) * nf,
    );
    return this.scale3(2 * lr, 2 * bt, -(webgpu ? 1 : 2) * nf);
  }

  public lookAt(eye: VectorValue, target: VectorValue, up: VectorValue, handedness: 'right' | 'left' = 'right'): this {
    const E = new Vector3(eye);
    const T = new Vector3(target);
    const U = new Vector3(up);

    const F = T.subtract(E).normalize();

    let R, U2;
    if (handedness === 'right')
    {
      R = Vector3.cross(F, U).normalize();
      U2 = Vector3.cross(R, F);
    } else
    {
      R = Vector3.cross(U, F).normalize();
      U2 = Vector3.cross(F, R);
    }

    this.set([
      R.x, U2.x, -F.x, 0,
      R.y, U2.y, -F.y, 0,
      R.z, U2.z, -F.z, 0,
      -R.dot(E), -U2.dot(E), F.dot(E), 1
    ]);

    return this;
  }

  static RodriguesRotation(angle: number, x: number = 0, y: number = 0, z: number = 1) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    // --- canonical axes optimization ---
    // if rotation around X, Y, or Z, just modify 2x2 plane in-place
    if ((x === 1 && y === 0 && z === 0) ||
      (x === 0 && y === 1 && z === 0) ||
      (x === 0 && y === 0 && z === 1)) 
    {
      let a: number, b: number;

      if (x === 1) [a, b] = [1, 2];       // X axis rotates YZ plane
      else if (y === 1) [a, b] = [0, 2];  // Y axis rotates XZ plane
      else[a, b] = [0, 1];               // Z axis rotates XY plane

      const rot = new Matrix4(); // copy current matrix
      const size = 4;

      // 2x2 plane update
      const ai = a * size + a, aj = a * size + b;
      const bi = b * size + a, bj = b * size + b;

      const aa = rot[ai], ab = rot[aj], ba = rot[bi], bb = rot[bj];

      rot[ai] = c * aa - s * ba;
      rot[aj] = c * ab - s * bb;
      rot[bi] = s * aa + c * ba;
      rot[bj] = s * ab + c * bb;

      return rot;
    }

    // --- arbitrary axis case ---
    const len = Math.hypot(x, y, z);
    if (len === 0) throw new Error("Rotation axis cannot be zero");
    const nx = x / len, ny = y / len, nz = z / len;
    const t = 1 - c;

    const rot = new Matrix4();
    rot.set([
      t * nx * nx + c, t * nx * ny - s * nz, t * nx * nz + s * ny, 0,
      t * nx * ny + s * nz, t * ny * ny + c, t * ny * nz - s * nx, 0,
      t * nx * nz - s * ny, t * ny * nz + s * nx, t * nz * nz + c, 0,
      0, 0, 0, 1
    ]);

    return rot;
  }

  // static clone based 

  static rotateX<T extends typeof Matrix4>(this: T, mat: T | Value, angle: number): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.rotateX(angle) as InstanceType<T>;
    }

    return new this(mat as any).rotateX(angle) as InstanceType<T>;
  }
  static rotateY<T extends typeof Matrix4>(this: T, mat: T | Value, angle: number): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.rotateY(angle) as InstanceType<T>;
    }

    return new this(mat as any).rotateY(angle) as InstanceType<T>;
  }
  static rotateZ<T extends typeof Matrix4>(this: T, mat: T | Value, angle: number): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.rotateZ(angle) as InstanceType<T>;
    }

    return new this(mat as any).rotateZ(angle) as InstanceType<T>;
  }
  static frustum<T extends typeof Matrix4>(this: T, mat: T | Value, left: number, right: number, bottom: number, top: number, near: number, far: number, handedness: 'right' | 'left' = 'right', depth: ClipDepth = 'webgl'): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.frustum(left, right, bottom, top, near, far, handedness, depth) as InstanceType<T>;
    }

    return new this(mat as any).frustum(left, right, bottom, top, near, far, handedness, depth) as InstanceType<T>;
  }
  static perspective<T extends typeof Matrix4>(this: T, mat: T | Value, fovY: number, aspect: number, near: number, far: number, depth: ClipDepth = 'webgl'): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.perspective(fovY, aspect, near, far, depth) as InstanceType<T>;
    }

    return new this(mat as any).perspective(fovY, aspect, near, far, depth) as InstanceType<T>;
  }
  static orthographic<T extends typeof Matrix4>(this: T, mat: T | Value, left: number, right: number, bottom: number, top: number, near: number, far: number, depth: ClipDepth = 'webgl'): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.orthographic(left, right, bottom, top, near, far, depth) as InstanceType<T>;
    }

    return new this(mat as any).orthographic(left, right, bottom, top, near, far, depth) as InstanceType<T>;
  }
  static lookAt<T extends typeof Matrix4>(this: T, mat: T | Value, eye: VectorValue, target: VectorValue, up: VectorValue, handedness: 'right' | 'left' = 'right'): InstanceType<T> {
    if (mat instanceof Matrix4)
    {
      return mat.clone.lookAt(eye, target, up, handedness) as InstanceType<T>;
    }

    return new this(mat as any).lookAt(eye, target, up, handedness) as InstanceType<T>;
  }
}