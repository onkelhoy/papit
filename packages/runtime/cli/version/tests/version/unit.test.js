import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(import.meta.resolve("@papit/version"));
let root;

const write = (folder, json) => {
    const location = path.join(root, folder);
    fs.mkdirSync(location, { recursive: true });
    fs.writeFileSync(path.join(location, "package.json"), JSON.stringify(json, null, 4));
};
const read = folder => JSON.parse(fs.readFileSync(path.join(root, folder, "package.json"), "utf-8"));

describe("postversion", () => {
    before(() => {
        root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "version-")));
        write(".", { name: "@papit-version-test/root", version: "0.0.0", private: true, workspaces: ["packages/**"] });
        write("packages/base", { name: "@papit-version-test/base", version: "0.0.2", remoteVersion: "0.0.1" });
        write("packages/other", { name: "@papit-version-test/other", version: "0.0.5", remoteVersion: "0.0.5" });
        write("packages/user", {
            name: "@papit-version-test/user", version: "0.0.1", remoteVersion: "0.0.1",
            dependencies: { "@papit-version-test/base": "0.0.1" },
        });
        write("packages/skipped", {
            name: "@papit-version-test/skipped", version: "0.0.1",
            dependencies: { "@papit-version-test/base": "0.0.1", "left-pad": "1.0.0" },
            devDependencies: { "@papit-version-test/user": "*", "@papit-version-test/other": "0.0.4" },
            papit: { skip: true },
        });
        // preversion moved the lockfile out of the way
        fs.writeFileSync(path.join(root, "temp-package-lock.json"), "{}");
        const cwd = path.join(root, "packages/base");
        // npm test points PWD and npm_config_local_prefix at this repo, and the cli would then version that
        execFileSync(process.execPath, [cli, "--post"], { cwd, env: { PATH: process.env.PATH, PWD: cwd } });
    });
    after(() => fs.rmSync(root, { recursive: true, force: true }));

    it("patches dependents and restores the lockfile", () => {
        const user = read("packages/user");
        assert.strictEqual(user.version, "0.0.2");
        assert.strictEqual(user.dependencies["@papit-version-test/base"], "0.0.2");
        assert.ok(fs.existsSync(path.join(root, "package-lock.json")));
    });

    it("updates the dependencies of a skipped package, not its version", () => {
        const skipped = read("packages/skipped");
        assert.strictEqual(skipped.version, "0.0.1");
        assert.deepStrictEqual(skipped.dependencies, { "@papit-version-test/base": "0.0.2", "left-pad": "1.0.0" });
        assert.deepStrictEqual(skipped.devDependencies, { "@papit-version-test/user": "*", "@papit-version-test/other": "0.0.5" });
    });
});
