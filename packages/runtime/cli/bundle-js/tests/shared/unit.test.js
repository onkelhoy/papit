import { describe, it, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { jsBundle } from "@papit/bundle-js";

const roots = [];

/** Builds a package with one entry per name in `entries`, `src/<name>.ts` → `lib/<name>.js`. `index` is the main one. */
async function bundle(entries, files, packageJSON = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "papit-"));
    roots.push(root);

    const exports = Object.fromEntries(entries.map(name => [name === "index" ? "." : `./${name}`, { import: `./lib/${name}.js` }]));
    const all = {
        "package.json": JSON.stringify({ name: "@papit/fixture", version: "1.0.0", type: "module", exports, papit: { type: "node" }, ...packageJSON }),
        "tsconfig.json": JSON.stringify({ compilerOptions: { baseUrl: "src", outDir: "lib", paths: { "@papit/fixture": ["./index"] } }, include: ["src"] }),
        ...Object.fromEntries(Object.entries(files).map(([name, content]) => [`src/${name}.ts`, content])),
    };
    for (const [file, content] of Object.entries(all))
    {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), content);
    }

    assert.deepStrictEqual(await jsBundle(new Set(["force"]), root), []);
    return {
        root,
        load: name => import(pathToFileURL(path.join(root, "lib", `${name}.js`))),
        chunks: () => fs.readdirSync(path.join(root, "lib")).filter(file => file.startsWith("common-")),
    };
}

describe("jsBundle with entries that share source", () => {
    after(() => roots.forEach(root => fs.rmSync(root, { recursive: true, force: true })));

    const box = "export class Box {}\nlet count = 0;\nexport const next = () => ++count;\n";
    const both = { box, index: 'export { Box, next } from "./box";\n', extra: 'export { Box, next } from "./box";\n' };

    it("gives every entry the same class and the same state", async () => {
        const { load, chunks } = await bundle(["index", "sub/extra"], { box, index: both.index, "sub/extra": 'export { Box, next } from "../box";\n' });
        const [main, extra] = [await load("index"), await load("sub/extra")];
        assert.ok(new extra.Box() instanceof main.Box);
        assert.deepStrictEqual([main.next(), extra.next()], [1, 2]);
        assert.strictEqual(chunks().length, 1);
    });

    it("still gives the same class when a shared file imports the package by name", async () => {
        const { load } = await bundle(["index", "extra"], {
            box,
            helper: 'import { Box } from "@papit/fixture";\nexport class Crate extends Box {}\n',
            index: 'export { Box } from "./box";\nexport { Crate } from "./helper";\n',
            extra: 'export { Crate } from "./helper";\n',
        });
        const [main, extra] = [await load("index"), await load("extra")];
        assert.ok(new extra.Crate() instanceof main.Box);
    });

    it("writes no common file when nothing is shared, for other platforms, or for a bin", async () => {
        const apart = await bundle(["index", "extra"], { index: "export const a = 1;\n", extra: "export const b = 1;\n" });
        assert.deepStrictEqual(apart.chunks(), []);

        const platforms = await bundle(["index", "extra"], both, { papit: { type: { bundle: "browser", "./extra": "node" } } });
        assert.deepStrictEqual(platforms.chunks(), []);

        const bin = await bundle(["index"], both, { bin: { fixture: "./lib/extra.js" } });
        assert.deepStrictEqual(bin.chunks(), []);
    });

    it("removes the common file of an older build", async () => {
        const { root, chunks } = await bundle(["index", "extra"], both);
        const [first] = chunks();

        fs.appendFileSync(path.join(root, "src/box.ts"), "export const more = 1;\nconsole.log;\nglobalThis.changed = next;\n");
        assert.deepStrictEqual(await jsBundle(new Set(["force"]), root), []);
        assert.strictEqual(chunks().length, 1);
        assert.notStrictEqual(chunks()[0], first);

        fs.writeFileSync(path.join(root, "src/extra.ts"), "export const b = 1;\n");
        assert.deepStrictEqual(await jsBundle(new Set(["force"]), root), []);
        assert.deepStrictEqual(chunks(), []);
    });
});
