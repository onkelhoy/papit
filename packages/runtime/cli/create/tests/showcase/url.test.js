import { describe, it } from "node:test";
import assert from "node:assert";

import { packageGroup, packageUrl, checkUrls } from "@papit/create";

const urls = { "web/design-system/*": "ui", "algorithms/math/*": "math", "algorithms/math/intersection": "math/collision" };

describe("packageUrl", () => {
    it("replaces the longest matching prefix", () => {
        assert.strictEqual(packageUrl("web/design-system/atoms/switch", urls), "ui/switch");
        assert.strictEqual(packageUrl("algorithms/math/algebra/matrix", urls), "math/matrix");
    });

    it("prefers a named folder over a wildcard", () => {
        assert.strictEqual(packageUrl("algorithms/math/intersection/box", urls), "math/collision/box");
    });

    it("keeps unmapped paths and the package's own folder", () => {
        assert.strictEqual(packageUrl("game/audio", urls), "game/audio");
        assert.strictEqual(packageUrl("web/design-system/theme", urls), "web/design-system/theme");
    });
});

describe("checkUrls", () => {
    it("throws on a shared url", () => {
        assert.throws(() => checkUrls([{ name: "a", url: "ui/x" }, { name: "b", url: "ui/x" }]), /a and b/);
        checkUrls([{ name: "a", url: "ui/x" }, { name: "b", url: "ui/y" }]);
    });
});

describe("packageGroup", () => {
    it("is the group of the longest prefix the package is in", () => {
        const groups = { "web": "web", "web/design-system/atoms": "ui/atoms" };
        assert.strictEqual(packageGroup("web/design-system/atoms/switch", groups), "ui/atoms");
        assert.strictEqual(packageGroup("web/tools/router", groups), "web");
        assert.strictEqual(packageGroup("website/x", groups), undefined);
        assert.strictEqual(packageGroup("web/tools/router"), undefined);
    });
});
