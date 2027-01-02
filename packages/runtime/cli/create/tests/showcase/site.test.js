import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { writeSite, describePackage } from "@papit/create";

let root, template, output, source;
const write = (file, content = "") => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
};

before(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "showcase-site-"));
    template = path.join(root, "template");
    output = path.join(root, "out");
    write(path.join(template, "index.html"), "<title>VARIABLE_TITLE</title>");
    write(path.join(root, "README.md"), "# root");

    const location = path.join(root, "packages", "web", "button");
    write(path.join(location, "views", "showcase", "index.html"), "<p>button</p>");
    write(path.join(location, "views", "showcase", "node_modules", "x.js"));
    write(path.join(location, "asset", "icons", "x.svg"), "<svg/>");
    write(path.join(location, "README.md"), "# button");
    write(path.join(location, "src", "index.ts"), "export {}");
    source = { name: "@x/button", location, packageJSON: { version: "1.0.0", papit: { type: "web-component" } } };

    write(path.join(root, "docs", "intro.md"), "# intro");
    write(path.join(root, "docs", "guides", "start.md"), "# start");
    write(path.join(root, "docs", "guides", "image.png"), "png");
    write(path.join(output, "stale.txt"));
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

describe("writeSite", () => {
    it("writes shell, manifest, readme and package files", () => {
        const entries = [describePackage(root, source, { workspace: new Map() })];
        const manifest = writeSite({ root, name: "x", version: "2.0.0", sources: [source], entries, template, output, docs: path.join(root, "docs") });

        const read = file => fs.readFileSync(path.join(output, file), "utf-8");
        assert.strictEqual(read("index.html"), "<title>x</title>");
        assert.strictEqual(read("README.md"), "# root");
        assert.strictEqual(read("packages/web/button/view/showcase/index.html"), "<p>button</p>");
        assert.strictEqual(read("packages/web/button/README.md"), "# button");
        assert.ok(fs.existsSync(path.join(output, "packages/web/button/files/icons/x.svg")));

        assert.ok(!fs.existsSync(path.join(output, "stale.txt")), "output is emptied first");
        assert.ok(!fs.existsSync(path.join(output, "packages/web/button/src")), "sources are not copied");
        assert.ok(!fs.existsSync(path.join(output, "packages/web/button/view/showcase/node_modules")));

        assert.deepStrictEqual(JSON.parse(read("manifest.json")), JSON.parse(JSON.stringify(manifest)));
        assert.strictEqual(manifest.readme, true);
        assert.strictEqual(manifest.tree[0].children[0].package, "@x/button");

        assert.strictEqual(read("docs/guides/start.md"), "# start");
        assert.ok(fs.existsSync(path.join(output, "docs/guides/image.png")), "doc images come along");
        assert.deepStrictEqual(manifest.docs.map(n => n.path), ["guides", "intro"]);
        assert.deepStrictEqual(manifest.docs[0].children[0], { name: "start", path: "guides/start", package: "guides/start.md", children: [] });
    });

    it("fills in the head, escaped", () => {
        const head = path.join(root, "head");
        write(path.join(head, "index.html"), `<title>VARIABLE_TITLE</title><meta name="description" content="VARIABLE_DESCRIPTION"><link rel="icon" href="VARIABLE_ICON">`);
        write(path.join(root, "asset", "logo.svg"), "<svg/>");
        const site = { root, name: "x", version: "1", description: "from the root", sources: [], entries: [], template: head, output };
        const index = () => fs.readFileSync(path.join(output, "index.html"), "utf-8");

        writeSite({ ...site, config: { title: "a & b", description: 'say "hi"', logo: "asset/logo.svg" } });
        assert.strictEqual(index(), `<title>a &amp; b</title><meta name="description" content="say &quot;hi&quot;"><link rel="icon" href="logo.svg">`);

        writeSite(site);
        assert.strictEqual(index(), `<title>x</title><meta name="description" content="from the root"><link rel="icon" href="data:,">`);
    });

    it("copies the introduction and about pages the root points at", () => {
        write(path.join(root, "asset", "me.md"), "# me");
        const manifest = writeSite({ root, name: "x", version: "1", sources: [], entries: [], template, output, config: { about: "asset/me.md" } });
        assert.strictEqual(fs.readFileSync(path.join(output, "pages/about.md"), "utf-8"), "# me");
        assert.strictEqual(manifest.about, true);
        assert.strictEqual(manifest.introduction, undefined);
    });

    it("refuses an output that contains the workspace root", () => {
        assert.throws(() => writeSite({ root, name: "x", version: "1", sources: [], entries: [], template, output: path.dirname(root) }));
        assert.throws(() => writeSite({ root, name: "x", version: "1", sources: [], entries: [], template, output: root }));
    });
});
