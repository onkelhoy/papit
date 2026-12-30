import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../lib/bin.js");

function write(file, content) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content, null, 2));
}

function read(file) {
    return fs.readFileSync(file, "utf-8");
}

let tmp;
let fakebin;

// runs create from `cwd` with a stubbed npm, so nothing is installed
function create(cwd, args) {
    const env = { ...process.env, PWD: cwd, USER: "tester", PATH: fakebin + path.delimiter + process.env.PATH };
    delete env.npm_config_local_prefix;
    delete env.CI;
    return spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: "utf-8", timeout: 30000 });
}

before(() => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "papit-")));
    fakebin = path.join(tmp, "bin");
    write(path.join(fakebin, "npm"), "#!/bin/sh\nexit 0\n");
    fs.chmodSync(path.join(fakebin, "npm"), 0o755);
});

after(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
});

describe("create --project", () => {
    let cwd;
    let project;

    before(() => {
        cwd = path.join(tmp, "empty");
        fs.mkdirSync(cwd);
        project = path.join(cwd, "demo");
    });

    it("creates the project at --destination without prompting", () => {
        const result = create(cwd, [
            "--project",
            "--name=demo",
            "--description=a demo",
            `--destination=${project}`,
            "--repository=https://github.com/acc/demo",
            "--skip-git",
        ]);
        assert.strictEqual(result.status, 0, result.stderr || result.stdout);
        assert.ok(fs.existsSync(path.join(project, "package.json")));
    });

    it("ships the template gitignore as .gitignore", () => {
        assert.ok(fs.existsSync(path.join(project, ".gitignore")));
        assert.ok(!fs.existsSync(path.join(project, "gitignore")));
        assert.match(read(path.join(project, ".gitignore")), /^packages\/\*\*\/dist\/$/m);
    });

    it("fills repository and logo from --repository", () => {
        const pkg = JSON.parse(read(path.join(project, "package.json")));
        assert.deepStrictEqual(pkg.repository, { type: "git", url: "git+https://github.com/acc/demo.git" });
        assert.ok(pkg.workspaces.includes("!packages/**/dist/**"));
        assert.ok(read(path.join(project, "README.md")).includes("https://raw.githubusercontent.com/acc/demo/refs/heads/main/asset/logo.svg"));
    });

    it("refuses a non-empty --destination and leaves it untouched", () => {
        const occupied = path.join(cwd, "occupied");
        write(path.join(occupied, "keep.txt"), "keep");

        const result = create(cwd, ["--project", "--name=occupied", "--description=x", `--destination=${occupied}`, "--skip-git"]);
        assert.strictEqual(result.status, 1);
        assert.deepStrictEqual(fs.readdirSync(occupied), ["keep.txt"]);
    });
});

describe("create --game", () => {
    let project;
    const packages = {};

    before(() => {
        const cwd = path.join(tmp, "games");
        fs.mkdirSync(cwd);
        project = path.join(cwd, "demo");

        const result = create(cwd, ["--game", "--name=demo", "--description=a demo", `--destination=${project}`, "--skip-git"]);
        assert.strictEqual(result.status, 0, result.stderr || result.stdout);

        for (const file of fs.readdirSync(path.join(project, "packages"), { recursive: true, encoding: "utf-8" }))
        {
            if (path.basename(file) !== "package.json") continue;
            const json = JSON.parse(read(path.join(project, "packages", file)));
            packages[json.name] = { json, location: path.join(project, "packages", path.dirname(file)) };
        }
    });

    it("has the game packages, private and scoped to the project", () => {
        for (const name of ["app", "terrain", "props", "effects", "rig", "character", "player", "sound", "session", "main-menu"])
        {
            assert.ok(packages[`@demo/${name}`], name);
        }
        for (const { json } of Object.values(packages)) assert.strictEqual(json.private, true, json.name);
    });

    it("only depends on packages of the project that exist", () => {
        for (const { json } of Object.values(packages))
        {
            for (const name in json.dependencies)
            {
                if (name.startsWith("@demo/")) assert.ok(packages[name], `${json.name} needs ${name}`);
            }
        }
    });

    it("has its own scripts next to the ones of the project template", () => {
        const root = JSON.parse(read(path.join(project, "package.json")));
        assert.strictEqual(root.scripts.site, "node bin/site.mjs");
        assert.ok(fs.existsSync(path.join(project, "bin/site.mjs")));
        assert.ok(fs.existsSync(path.join(project, "bin/build.mjs")));
    });

    it("replaces every variable", () => {
        for (const file of fs.readdirSync(project, { recursive: true, encoding: "utf-8" }))
        {
            const location = path.join(project, file);
            if (!fs.statSync(location).isFile()) continue;
            assert.doesNotMatch(read(location), /VARIABLE_/, file);
        }
    });
});

describe("create --package", () => {
    let root;

    before(() => {
        root = path.join(tmp, "workspace");
        write(path.join(root, "package.json"), {
            name: "@scope/root",
            workspaces: ["packages/**/*"],
            repository: { type: "git", url: "git+https://github.com/acc/repo.git" },
            papit: {},
        });
        fs.mkdirSync(path.join(root, "packages"));
    });

    it("creates the package inside --destination without prompting for a folder", () => {
        const result = create(root, [
            "--package=node",
            "--name=foo",
            "--description=a foo",
            "--destination=packages/libs",
            "--no",
        ]);
        assert.strictEqual(result.status, 0, result.stderr || result.stdout);

        const location = path.join(root, "packages/libs/foo");
        assert.strictEqual(JSON.parse(read(path.join(location, "package.json"))).name, "@scope/foo");
        assert.ok(read(path.join(location, "README.md")).includes("https://raw.githubusercontent.com/acc/repo/refs/heads/main/asset/logo.svg"));
    });
});

describe("templates", () => {
    const ASSET = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../asset");
    const stubs = fs.readdirSync(ASSET, { recursive: true, encoding: "utf-8" })
        .filter(file => path.basename(path.dirname(file)) === "translations" && file.endsWith(".json"));

    it("has translation stubs", () => {
        assert.ok(stubs.length > 0);
    });

    // the server maps /translations/en.json to its file's language, and a filler key would
    // overwrite a real namespace of the same name
    for (const stub of stubs)
    {
        it(`translation stub declares its file's language and nothing else: ${stub}`, () => {
            const json = JSON.parse(read(path.join(ASSET, stub)));
            assert.strictEqual(json.meta?.language, path.basename(stub, ".json"));
            assert.deepStrictEqual(Object.keys(json), ["meta"]);
        });
    }
});
