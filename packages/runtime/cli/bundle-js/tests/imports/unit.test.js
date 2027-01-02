import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { staticImports } from "@papit/bundle-js";

describe("staticImports", () => {
    it("lists static imports once, without dynamic ones and lookalikes in strings", async () => {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "papit-imports-"));
        const file = path.join(folder, "bundle.js");
        fs.writeFileSync(file, `import "a"; import { b } from "@x/b"; export * from "./c.js"; import "a"; import("later"); console.log(b, 'import "text"');`);
        try { assert.deepStrictEqual((await staticImports(file)).sort(), ["./c.js", "@x/b", "a"]); }
        finally { fs.rmSync(folder, { recursive: true, force: true }); }
    });
});
