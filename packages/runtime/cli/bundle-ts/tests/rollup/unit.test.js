import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, after } from "node:test";
import assert from "node:assert";
import { isTypeOnlyImportOrExportDeclaration } from "typescript/ast";
import { API, flattenDiagnosticMessage, ModuleKind, ModuleResolutionKind, ScriptTarget, SymbolFlags } from "typescript/sync";

import { tsBundle } from "@papit/bundle-ts";

const typescript = new API();
const roots = [];

/** Bundles `files` (path under src → content), and returns the rollup of src/index.ts. */
async function bundle(files) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "papit-")));
    roots.push(root);

    const all = {
        "package.json": JSON.stringify({ name: "@papit/fixture-rollup", version: "1.0.0", type: "module", types: "./lib/bundle.d.ts" }),
        "tsconfig.json": JSON.stringify({
            compilerOptions: { target: "es2022", module: "esnext", moduleResolution: "bundler", strict: true, declaration: true, skipLibCheck: true, rootDir: "src", outDir: "lib" },
            include: ["src"],
        }),
        "node_modules/pkg/package.json": JSON.stringify({ name: "pkg", version: "1.0.0", types: "./index.d.ts" }),
        "node_modules/pkg/index.d.ts": "export declare class Thing { size: number }\nexport declare const other: string;\ndeclare const _default: number;\nexport default _default;\n",
        ...Object.fromEntries(Object.entries(files).map(([name, content]) => [`src/${name}`, content])),
    };
    for (const [file, content] of Object.entries(all))
    {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content);
    }

    const result = await tsBundle(new Set(["force"]), root);
    const output = path.join(root, "lib/bundle.d.ts");
    const text = fs.existsSync(output) ? fs.readFileSync(output, "utf-8") : "";
    return { result, text, ...inspect(output) };
}

/** What a consumer sees: compile errors, and each export as "value" or "type". */
function inspect(file) {
    const program = typescript.createProgram([file], { target: ScriptTarget.ES2022, module: ModuleKind.ESNext, moduleResolution: ModuleResolutionKind.Bundler, strict: true, noEmit: true, types: [] });
    const source = program.getSourceFile(file);
    if (!source) return { errors: ["no output"], exports: {} };

    const checker = program.getProject().checker;
    const symbols = checker.getExportsOfModule(checker.getSymbolAtLocation(source));
    return {
        errors: [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)].map(e => flattenDiagnosticMessage(e, "\n")),
        exports: Object.fromEntries(symbols.map(symbol => {
            const target = symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
            const typeOnly = symbol.declarations.some(declaration => isTypeOnlyImportOrExportDeclaration(declaration.resolve()));
            return [symbol.name, target.flags & SymbolFlags.Value && !typeOnly ? "value" : "type"];
        })),
    };
}

function assertClean({ result, errors }) {
    assert.strictEqual(result, undefined);
    assert.deepStrictEqual(errors, []);
}

describe("tsBundle roll-up", () => {
    after(() => roots.forEach(root => fs.rmSync(root, { recursive: true, force: true })));

    it("takes only what the exports reach, with its docs", async () => {
        const out = await bundle({
            "index.ts": `export { make } from "./make";`,
            "make.ts": `import type { Shape } from "./shape";\n/** Makes one. */\nexport function make(): Shape { return { size: 1 }; }\nexport const unused = 1;`,
            "shape.ts": `/** A shape. */\nexport interface Shape { size: number }\nexport interface Lonely { a: 1 }`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { make: "value" });
        assert.match(out.text, /\/\*\* Makes one\. \*\/\nexport declare function make\(\): Shape;/);
        assert.match(out.text, /\/\*\* A shape\. \*\/\ndeclare interface Shape/);
        assert.doesNotMatch(out.text, /unused|Lonely|\.\//);
    });

    it("keeps two things with the same name apart", async () => {
        const out = await bundle({
            "index.ts": `export * from "./a";\nexport { b } from "./b";`,
            "a.ts": `export interface Options { a: string }\nexport const a = (o: Options) => o.a;`,
            "b.ts": `interface Options { b: number }\nexport const b = (o: Options) => o.b;`,
        });
        assertClean(out);
        assert.match(out.text, /const a: \(o: Options\) => string/);
        assert.match(out.text, /const b: \(o: Options_2\) => number/);
        assert.match(out.text, /interface Options_2 \{\s*b: number/);
    });

    it("tells an exported function from a private type with the same name", async () => {
        const out = await bundle({
            "index.ts": `type Query = { tag: string };\nexport function Query(text: string): Query[] { return [{ tag: text }]; }`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { Query: "value" });
        assert.match(out.text, /function Query\(text: string\): Query_2\[\]/);
    });

    it("tells an exported function from an imported type with the same name", async () => {
        const out = await bundle({
            "index.ts": `import type { Query } from "./types";\nexport function Query(text: string): Query[] { return [{ tag: text }]; }`,
            "types.ts": `export type Query = { tag: string };`,
        });
        assertClean(out);
        assert.match(out.text, /function Query\(text: string\): Query_2\[\]/);
    });

    it("doesn't shadow a global that is used", async () => {
        const out = await bundle({
            "index.ts": `export * from "./event";\nexport function listen(callback: (e: Event) => void) { callback(new Event("x")); }`,
            "event.ts": `export type Event = { mine: true };\nexport const mine: Event = { mine: true };`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { Event: "type", listen: "value", mine: "value" });
        assert.match(out.text, /listen\(callback: \(e: Event\) => void\)/);
        assert.match(out.text, /mine: Event_2;/);
    });

    it("doesn't let a type parameter capture a renamed reference", async () => {
        const out = await bundle({
            "index.ts": `import { T as Real } from "./t";\nexport function pick<T>(a: T, b: Real): Real { return b; }`,
            "t.ts": `export interface T { real: true }`,
        });
        assertClean(out);
        assert.match(out.text, /pick<T>\(a: T, b: T_2\): T_2/);
    });

    it("exports under another name, and as default", async () => {
        const out = await bundle({
            "index.ts": `export { a as first, a as second } from "./a";\nexport { default } from "./b";\nexport { default as named } from "./c";`,
            "a.ts": `export const a = 1;`,
            "b.ts": `export default function (): number { return 1; }`,
            "c.ts": `export default class { size = 1 }`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { first: "value", second: "value", default: "value", named: "value" });
    });

    it("keeps type-only exports type-only", async () => {
        const out = await bundle({
            "index.ts": `export type { Box } from "./box";\nexport { type Lid, size } from "./box";`,
            "box.ts": `export class Box { a = 1 }\nexport class Lid { b = 1 }\nexport const size = 1;`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { Box: "type", Lid: "type", size: "value" });
    });

    it("leaves packages as imports", async () => {
        const out = await bundle({
            "index.ts": `import number, { Thing } from "pkg";\nimport * as all from "pkg";\nexport { other as text } from "pkg";\nexport * from "./more";\nexport class Mine extends Thing { n: typeof number = number; o: typeof all.other = all.other; }`,
            "more.ts": `export * from "pkg";`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { text: "value", Mine: "value", Thing: "value", other: "value" });
        assert.match(out.text, /export \* from 'pkg';/);
        assert.doesNotMatch(out.text, /class Thing/);
    });

    it("turns a namespace export of a file into a namespace", async () => {
        const out = await bundle({
            "index.ts": `export * as ring from "./ring";\nexport const size = 1;`,
            "ring.ts": `export const size = "big";\nexport function upTo(n: number) { return n; }`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { ring: "value", size: "value" });
        assert.match(out.text, /export declare namespace ring \{\s*export \{\s*size_2 as size,\s*upTo\s*\}/);
    });

    it("resolves inline import types and files that import each other", async () => {
        const out = await bundle({
            "index.ts": `import { make } from "./a";\nexport const made = make();\nexport * from "./a";`,
            "a.ts": `import type { B } from "./b";\nexport interface A { b?: B }\nexport const make = (): A => ({});`,
            "b.ts": `import type { A } from "./a";\nexport interface B { a?: A }\nexport * from "./a";`,
        });
        assertClean(out);
        assert.deepStrictEqual(out.exports, { A: "type", make: "value", made: "value" });
        assert.doesNotMatch(out.text, /import\(/);
    });

    it("keeps overloads, and every variable of one statement", async () => {
        const out = await bundle({
            "index.ts": `export function f(a: string): string;\nexport function f(a: number): number;\nexport function f(a: any) { return a; }\nexport let one = 1, two = "2";`,
        });
        assertClean(out);
        assert.strictEqual(out.text.match(/export declare function f/g).length, 2);
        assert.deepStrictEqual(out.exports, { f: "value", one: "value", two: "value" });
    });

    it("follows nested star exports, leaving a default behind", async () => {
        const bundled = await bundle({
            "index.ts": 'export * from "./node";\nexport * from "./entry";\nexport * from "pkg";\n',
            "node.ts": 'export default class Node { hello = "world"; }\n',
            "entry.ts": 'import { A } from "./a";\nexport { A };\nexport * from "./b";\n',
            "a.ts": "export type A = true;\n",
            "b.ts": "export const b = 1;\n",
        });
        assertClean(bundled);
        assert.deepStrictEqual(bundled.exports, { A: "type", b: "value", Thing: "value", other: "value" });
    });

    it("re-exports every kind of default under a name", async () => {
        const bundled = await bundle({
            "index.ts": 'import iClass from "./class";\nexport { iClass };\nexport { default as iConst } from "./const";\nexport { default as iFunction } from "./function";\nexport { default as iType } from "./type";\n',
            "class.ts": "export default class CLASS {}\n",
            "const.ts": "const CONST = true;\nexport default CONST;\n",
            "function.ts": 'export default function FUNCTION() { return "alright"; }\n',
            "type.ts": 'type TYPE = "a";\nexport default TYPE;\n',
        });
        assertClean(bundled);
        assert.deepStrictEqual(bundled.exports, { iClass: "value", iConst: "value", iFunction: "value", iType: "type" });
    });
});
