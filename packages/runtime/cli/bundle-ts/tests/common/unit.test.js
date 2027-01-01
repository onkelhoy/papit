import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, after } from "node:test";
import assert from "node:assert";
import { API, flattenDiagnosticMessage, ModuleKind, ModuleResolutionKind, ScriptTarget } from "typescript/sync";

import { tsBundle } from "@papit/bundle-ts";

const typescript = new API();
const roots = [];

/** Bundles a package with one entry per name in `entries`, `src/<name>.ts` → `lib/<name>.d.ts`. `index` is the main one. */
async function bundle(entries, files) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "papit-")));
    roots.push(root);

    const exports = Object.fromEntries(entries.map(name => [name === "index" ? "." : `./${name}`, { types: `./lib/${name}.d.ts`, import: `./lib/${name}.js` }]));
    write(root, {
        "package.json": JSON.stringify({ name: "@papit/fixture", version: "1.0.0", type: "module", exports }),
        "tsconfig.json": JSON.stringify({
            compilerOptions: {
                target: "es2022", module: "esnext", moduleResolution: "bundler", strict: true, declaration: true, skipLibCheck: true,
                rootDir: "src", outDir: "lib", baseUrl: "src", paths: { "@papit/fixture": ["./index"] }, types: [],
            },
            include: ["src"],
        }),
        ...Object.fromEntries(Object.entries(files).map(([name, content]) => [`src/${name}.ts`, content])),
    });

    return { root, result: await tsBundle(new Set(["force"]), root), read: name => read(root, name) };
}

function write(root, files) {
    for (const [file, content] of Object.entries(files))
    {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content);
    }
}

function read(root, name) {
    const file = path.join(root, "lib", `${name}.d.ts`);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : undefined;
}

/** Type errors of `code` in a project that has the package installed, per module resolution. */
function consume(root, code) {
    const project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "papit-")));
    roots.push(project);
    write(project, { "package.json": JSON.stringify({ type: "module" }), "use.ts": code });
    fs.mkdirSync(path.join(project, "node_modules/@papit"), { recursive: true });
    fs.cpSync(path.join(root, "lib"), path.join(project, "node_modules/@papit/fixture/lib"), { recursive: true });
    fs.cpSync(path.join(root, "package.json"), path.join(project, "node_modules/@papit/fixture/package.json"));

    const check = (module, moduleResolution) => {
        const program = typescript.createProgram([path.join(project, "use.ts")], { target: ScriptTarget.ES2022, module, moduleResolution, strict: true, noEmit: true, types: [] });
        return [...program.getProgramDiagnostics(), ...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()].map(e => flattenDiagnosticMessage(e, "\n"));
    };
    const bundler = check(ModuleKind.ESNext, ModuleResolutionKind.Bundler);
    assert.deepStrictEqual(check(ModuleKind.NodeNext, ModuleResolutionKind.NodeNext), bundler);
    return bundler;
}

describe("tsBundle with entries that share declarations", () => {
    after(() => roots.forEach(root => fs.rmSync(root, { recursive: true, force: true })));

    const box = "type Secret = { deep: number };\nexport class Box { private id = 1; secret: Secret = { deep: 1 }; }\n";

    it("declares a shared class once, so both entries give the same one", async () => {
        const { root, result, read } = await bundle(["index", "extra"], {
            box,
            index: 'export { Box } from "./box";\nexport const main = 1;\n',
            extra: 'import { Box } from "./box";\nexport { Box };\nexport function open(box: Box) { return box.secret; }\n',
        });
        assert.strictEqual(result, undefined);
        assert.match(read("common"), /export declare class Box/);
        assert.doesNotMatch(read("index") + read("extra"), /declare class Box/);
        assert.doesNotMatch(read("common"), /main|open/);

        assert.deepStrictEqual(consume(root, `
            import { Box } from "@papit/fixture";
            import { Box as Other, open } from "@papit/fixture/extra";
            export const same: Box = new Other();
            export const deep: number = open(new Box()).deep;
        `), []);
    });

    it("only exposes the public names", async () => {
        const { root, read } = await bundle(["index", "extra"], {
            box,
            index: 'export { Box } from "./box";\n',
            extra: 'export { Box } from "./box";\n',
        });
        assert.match(read("common"), /^declare type Secret/m);
        const errors = consume(root, `
            import type { Secret } from "@papit/fixture";
            import { Box } from "@papit/fixture/common";
        `);
        assert.strictEqual(errors.length, 2);
    });

    it("writes no common file for one entry, or when nothing is shared", async () => {
        const one = await bundle(["index"], { box, index: 'export { Box } from "./box";\n' });
        assert.strictEqual(one.read("common"), undefined);

        const apart = await bundle(["index", "extra"], { index: "export const a = 1;\n", extra: "export const b = 1;\n" });
        assert.strictEqual(apart.result, undefined);
        assert.strictEqual(apart.read("common"), undefined);
    });

    it("keeps names apart across all three files", async () => {
        const { root, result } = await bundle(["index", "extra"], {
            one: "export type Options = { one: 1 };\nexport class One { private x = 1; options: Options = { one: 1 }; }\n",
            two: "export type Options = { two: 2 };\nexport type Map<T> = { mine: T };\nexport function two(o: Options, m: Map<string>) { return new globalThis.Map<string, Options>([[m.mine, o]]); }\n",
            index: 'export { One } from "./one";\nexport { two, type Options, type Map } from "./two";\n',
            extra: 'import type { Options as Base } from "./one";\nexport { One } from "./one";\nexport { two } from "./two";\nexport type Options = Base & { extra: 3 };\nexport class Generic<One> { value!: One; base!: Base }\n',
        });
        assert.strictEqual(result, undefined);
        assert.deepStrictEqual(consume(root, `
            import { One, two, type Options, type Map } from "@papit/fixture";
            import { One as Same, Generic, two as sameTwo, type Options as Extra } from "@papit/fixture/extra";
            const options: Options = { two: 2 };
            const map: Map<string> = { mine: "a" };
            const extra: Extra = { one: 1, extra: 3 };
            export const a: 2 | undefined = two(options, map).get("a")?.two;
            export const b: typeof two = sameTwo;
            export const c: One = new Same();
            export const d: { one: 1 } = new Generic<string>().base;
            export const e: string = new Generic<string>().value;
            export const f: { one: 1 } = extra;
        `), []);
    });

    it("keeps defaults, aliases, type-only exports and namespaces", async () => {
        const { root, result } = await bundle(["index", "extra"], {
            box,
            thing: "export default function () { return 1; }\n",
            index: 'export { default } from "./thing";\nexport type { Box } from "./box";\nexport * as boxes from "./box";\n',
            extra: 'export { default as thing } from "./thing";\nexport { Box as Crate } from "./box";\nexport * as boxes from "./box";\n',
        });
        assert.strictEqual(result, undefined);
        assert.deepStrictEqual(consume(root, `
            import thing, { boxes, type Box } from "@papit/fixture";
            import { thing as same, Crate, boxes as others } from "@papit/fixture/extra";
            export const a: number = thing() + same();
            export const b: Box = new Crate();
            export const c: Box = new others.Box();
            export const d: typeof boxes = others;
        `), []);
        assert.strictEqual(consume(root, 'import { Box } from "@papit/fixture";\nnew Box();\n').length, 1);
    });

    it("shares between an entry and the ones that import the package by name", async () => {
        const { root, result, read } = await bundle(["index", "react", "vue"], {
            box,
            helper: 'import { Box } from "@papit/fixture";\nexport type Props = { box: Box };\n',
            index: 'export { Box } from "./box";\n',
            react: 'import type { Props } from "./helper";\nexport declare const react: Props;\n',
            vue: 'import type { Props } from "./helper";\nexport declare const vue: Props;\n',
        });
        assert.strictEqual(result, undefined);
        assert.match(read("common"), /type Props/);
        assert.deepStrictEqual(consume(root, `
            import { Box } from "@papit/fixture";
            import { react } from "@papit/fixture/react";
            import { vue } from "@papit/fixture/vue";
            export const a: Box = react.box;
            export const b: Box = vue.box;
        `), []);
    });

    it("takes another name when an entry is called common, and imports across folders", async () => {
        const { root, result, read } = await bundle(["index", "common", "sub/deep"], {
            box,
            index: 'export { Box } from "./box";\n',
            common: 'export { Box } from "./box";\n',
            "sub/deep": 'export { Box } from "../box";\n',
        });
        assert.strictEqual(result, undefined);
        assert.match(read("sub/deep"), /'\.\.\/common_2\.js'/);
        assert.deepStrictEqual(consume(root, `
            import { Box } from "@papit/fixture";
            import { Box as Common } from "@papit/fixture/common";
            import { Box as Deep } from "@papit/fixture/sub/deep";
            export const same: [Box, Box] = [new Common(), new Deep()];
        `), []);
    });

    it("rebuilds a missing common file, and removes one that is no longer needed", async () => {
        const { root, read } = await bundle(["index", "extra"], { box, index: 'export { Box } from "./box";\n', extra: 'export { Box } from "./box";\n' });
        await tsBundle(new Set(), root); // a forced build doesn't record the timestamps
        assert.strictEqual(await tsBundle(new Set(), root), "skipped");

        fs.rmSync(path.join(root, "lib/common.d.ts"));
        assert.strictEqual(await tsBundle(new Set(), root), undefined);
        assert.ok(read("common"));

        write(root, { "src/extra.ts": "export const b = 1;\n" });
        assert.strictEqual(await tsBundle(new Set(["force"]), root), undefined);
        assert.strictEqual(read("common"), undefined);
    });

    it("still writes the good entries when one fails", async () => {
        const { result, read } = await bundle(["index", "extra", "bad"], {
            box,
            index: 'export { Box } from "./box";\n',
            extra: 'export { Box } from "./box";\n',
            bad: 'import fs = require("./box");\nexport { fs };\n',
        });
        assert.strictEqual(result?.length, 1, JSON.stringify(result));
        assert.match(result[0].input, /bad\.ts$/);
        assert.match(read("index"), /common/);
    });
});
