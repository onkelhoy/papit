import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, before, after } from "node:test";
import assert from "node:assert";

import { tsBundle } from "@papit/bundle-ts";

const name = "@papit/fixture-paths";

for (const [title, options] of [
    ["paths relative to the tsconfig", { paths: { [name]: ["./src/index"], "*": ["./src/*"] } }],
    ["a baseUrl", { baseUrl: "src", paths: { [name]: ["./index"] } }],
])
{
    describe(`tsBundle with ${title}`, () => {
        let root;
        let result;

        before(async () => {
            root = fs.mkdtempSync(path.join(os.tmpdir(), "papit-"));
            const files = {
                "package.json": JSON.stringify({ name, version: "1.0.0", type: "module", types: "./lib/bundle.d.ts", exports: { ".": { import: "./lib/bundle.js", types: "./lib/bundle.d.ts" } } }),
                "tsconfig.json": JSON.stringify({
                    compilerOptions: { target: "es2022", module: "esnext", moduleResolution: "bundler", strict: true, declaration: true, skipLibCheck: true, noEmitOnError: true, rootDir: "src", outDir: "lib", types: [], ...options },
                    include: ["src"],
                }),
                "src/index.ts": `export * from "components/shape";\n`,
                "src/components/shape.ts": `import type { Point } from "types";\n\nexport class Shape {\n    points: Point[] = [];\n}\n`,
                "src/types.ts": "export type Point = { x: number, y: number };\n",
            };
            for (const file in files)
            {
                fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
                fs.writeFileSync(path.join(root, file), files[file]);
            }
            result = await tsBundle(new Set(["force"]), root);
        });

        after(() => fs.rmSync(root, { recursive: true, force: true }));

        it("includes what the source imports from its own src folder", () => {
            assert.strictEqual(result, undefined);
            const bundle = fs.readFileSync(path.join(root, "lib/bundle.d.ts"), "utf-8");
            assert.match(bundle, /export declare class Shape/);
            assert.match(bundle, /type Point = /);
            assert.doesNotMatch(bundle, /from ['"](components|types)/);
        });
    });
}
