import { describe, it } from "node:test";
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createMarkdown, wantsPreview } from "@papit/server";

const location = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const render = text => createMarkdown(text, "docs/a.md", location);

describe("createMarkdown", () => {
    it("renders the file in the page, with its path and a raw link", () => {
        const page = render("# Hello there\n\nSome **bold** [link](./b.md).");
        assert.match(page, /<title>docs\/a\.md<\/title>/);
        assert.match(page, /<a href="\?raw">/);
        assert.match(page, /<h1 id="hello-there">Hello there<\/h1>\n<p>Some <strong>bold<\/strong> <a href="\.\/b\.md">link<\/a>\.<\/p>/);
    });

    it("keeps code as written", () => {
        assert.match(render("```js\nif (a < b)\n{\n    $& VARIABLE_LOCATION\n}\n```"), /<pre><code class="language-js">if \(a &lt; b\)\n\{\n    \$&amp; VARIABLE_LOCATION\n\}<\/code><\/pre>/);
    });

    it("escapes html and drops script urls", () => {
        const page = render("<img src=x onerror=alert(1)> [x](javascript:alert(1))");
        assert.doesNotMatch(page, /<img src=x|javascript:/);
    });
});

describe("wantsPreview", () => {
    it("is for pages, not for scripts", () => {
        assert.strictEqual(wantsPreview({ headers: { "sec-fetch-dest": "document" } }), true);
        assert.strictEqual(wantsPreview({ headers: { "sec-fetch-dest": "empty", accept: "text/html" } }), false);
        assert.strictEqual(wantsPreview({ headers: { accept: "text/html,*/*" } }), true);
        assert.strictEqual(wantsPreview({ headers: { accept: "*/*" } }), false);
    });
});
