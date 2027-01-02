import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, hash = "") {
    await page.goto('tests/showcase/' + hash);
    await page.waitForFunction(() => !!document.querySelector("pap-showcase")?.data);
}

test.describe("@papit/showcase sidebar", () => {
    test("featured folders come first and the folder of the current package is open", async ({ page }) => {
        await open(page);
        const sidebar = page.locator("pap-showcase pap-sidebar");
        await expect(sidebar.getByRole("tree")).toHaveCount(3);
        await expect(sidebar.getByRole("tree").first()).toHaveAccessibleName("UI");
        // folders start collapsed
        await expect(sidebar.getByRole("tree", { name: "UI", exact: true }).getByRole("treeitem")).toHaveCount(1);

        await page.evaluate(() => { window.location.hash = "#/ui/input"; });
        await expect(sidebar.getByRole("treeitem", { name: "Atoms" })).toHaveAttribute("aria-expanded", "true");
        await expect(sidebar.getByRole("link", { name: "Input" })).toHaveAttribute("aria-current", "page");
    });

    test("clicking a package navigates to it", async ({ page }) => {
        await open(page);
        const sidebar = page.locator("pap-showcase pap-sidebar");
        await sidebar.getByRole("treeitem", { name: "Runtime" }).click();
        await sidebar.getByRole("link", { name: "lexer" }).click();
        await expect(page).toHaveURL(/#\/runtime\/lexer$/);
        await expect(page.locator("pap-showcase main h1")).toHaveText("lexer");
    });

    test("picking the current folder in the collapsed rail opens the sidebar with it open", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 800 });
        await open(page, "#/ui/input");
        const sidebar = page.locator("pap-showcase pap-sidebar");
        await expect(sidebar).not.toHaveAttribute("open");
        await sidebar.locator("pap-treeitem.holds > pap-icon").click();
        await expect(sidebar).toHaveAttribute("open");
        await expect(sidebar.getByRole("link", { name: "Input" })).toBeVisible();
    });

    test("search finds packages by name and description", async ({ page }) => {
        await open(page);
        const sidebar = page.locator("pap-showcase pap-sidebar");
        await sidebar.getByRole("searchbox").fill("off");
        await expect(sidebar.getByRole("treeitem")).toHaveText(["Switch"]);
        await sidebar.getByRole("searchbox").fill("nothing like this");
        await expect(sidebar.getByText("No packages found.")).toBeVisible();
    });
});

test.describe("@papit/showcase route", () => {
    test("resolves overview, groups, packages, pages and unknown hashes", async ({ page }) => {
        await open(page);
        const routes = await page.evaluate(() => {
            const { data } = document.querySelector("pap-showcase")!;
            const resolve = (hash: string) => {
                const { entry, ...route } = (window as any).showcase.resolveRoute(hash, data);
                return { ...route, ...(entry && { name: entry.name }) };
            };
            return ["#/", "#/overview", "#/docs", "#/docs/guides/start", "#/ui", "#/ui/atoms", "#/ui/input/", "#/ui/input/docs", "#/ui/input/extra", "#/runtime/lexer", "#/ui/input/a/b", "#/ui/inputs"].map(resolve);
        });

        expect(routes).toEqual([
            { group: "", page: "introduction" },
            { group: "", page: "showcase" },
            { group: "", page: "docs" },
            { doc: "guides/start.md" },
            { group: "ui", page: "showcase" },
            { group: "ui/atoms", page: "showcase" },
            { name: "@papit/input", page: "showcase" },
            { name: "@papit/input", page: "docs" },
            { name: "@papit/input", page: "extra" },
            { name: "@papit/lexer", page: "docs" },
            { unknown: "ui/input/a/b" },
            { unknown: "ui/inputs" },
        ]);
    });

    test("an unknown page shows not found", async ({ page }) => {
        await open(page, "#/ui/input/nope");
        await expect(page.locator("pap-showcase [part=not-found]")).toContainText("ui/input/nope");
    });

    test("links to files of the site become routes, others go to the repository", async ({ page }) => {
        await open(page);
        const links = await page.evaluate(() => {
            const { data } = document.querySelector("pap-showcase")!;
            return [
                "https://github.com/x/papit/tree/main/packages/web/atoms/input",
                "https://github.com/x/papit/blob/main/docs/guides/start.md",
                "https://x.dev/papit/packages/web/atoms/input/README.md#usage",
                "https://x.dev/papit/docs/guides/start.md",
                "https://x.dev/papit/README.md",
                "https://x.dev/papit/CONTRIBUTING.md",
                "https://github.com/x/papit/issues",
                "https://example.com/README.md",
            ].map(link => (window as any).showcase.documentLink(link, data, "https://x.dev/papit/") ?? null);
        });
        expect(links).toEqual(["#/ui/input/docs", "#/docs/guides/start", "#/ui/input/docs", "#/docs/guides/start", "#/docs", "https://github.com/x/papit/blob/main/CONTRIBUTING.md", null, null]);
    });

    test("a link in a README opens inside the showcase", async ({ page }) => {
        await open(page, "#/docs");
        await page.locator("pap-showcase main").getByRole("link", { name: "the guide" }).click();
        await expect(page).toHaveURL(/#\/docs\/guides\/start$/);
        await expect(page.locator("pap-showcase main h1")).toHaveText("Getting started");
        await expect(page.locator("pap-showcase pap-sidebar")).toBeVisible();
    });
});

test.describe("@papit/showcase pages", () => {
    test("overview lists every package", async ({ page }) => {
        await open(page, "#/overview");
        await expect(page.locator("pap-showcase-overview").getByRole("link", { name: /text input/ })).toHaveAttribute("href", "#/ui/input");
        await expect(page.locator("pap-showcase-overview").getByRole("listitem")).toHaveCount(3);
    });

    test("a showcase view goes through the router and hides again", async ({ page }) => {
        await open(page, "#/ui/input");
        await expect(page.getByTestId("routed-view")).toHaveText("input showcase view");
        await page.evaluate(() => { window.location.hash = "#/ui/input/docs"; });
        await expect(page.locator("pap-showcase pap-router")).toBeHidden();
        await expect(page.locator("pap-showcase main pap-markdown")).toContainText("Text input readme.");
    });

    test("a framed view is linked as a demo and follows the theme", async ({ page }) => {
        await open(page, "#/ui/input");
        await page.locator("pap-showcase").getByRole("navigation", { name: "Demos" }).getByRole("link", { name: "extra" }).click();
        const frame = page.locator("pap-showcase iframe");
        await expect(frame.contentFrame().getByTestId("framed-view")).toBeVisible();

        await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
        await expect(frame.contentFrame().locator("html")).toHaveAttribute("data-theme", "dark");

        // the page scrolls instead of the frame
        await frame.contentFrame().getByTestId("framed-view").evaluate(el => { el.style.height = "2000px"; });
        await expect.poll(() => frame.evaluate((el: HTMLIFrameElement) => el.clientHeight - el.contentDocument!.documentElement.scrollHeight)).toBe(0);
        await expect.poll(() => frame.evaluate(el => el.clientHeight)).toBeGreaterThanOrEqual(2000);
    });

    test("root README, documentation files and a package without README", async ({ page }) => {
        await open(page, "#/docs");
        const title = page.locator("pap-showcase main h1");
        await expect(title).toHaveText("papit home");
        await page.evaluate(() => { window.location.hash = "#/docs/guides/start"; });
        await expect(title).toHaveText("Getting started");
        await page.evaluate(() => { window.location.hash = "#/runtime/lexer"; });
        await expect(title).toHaveText("lexer");
    });
});

test.describe("@papit/showcase landing", () => {
    test("the first paint has the sample, nothing moves when it arrives", async ({ page }) => {
        // slow enough to paint in between
        await page.route(/showcase\.md|analyse\.json/, async route => { await new Promise(resolve => setTimeout(resolve, 300)); await route.continue(); });
        await page.addInitScript(() => {
            (window as any).heroes = [];
            const watch = () => {
                const hero = document.querySelector("pap-showcase")?.shadowRoot?.querySelector("pap-showcase-landing")?.shadowRoot?.querySelector("[part=hero]");
                if (hero) (window as any).heroes.push(!!hero.querySelector("[part=stage]"));
                requestAnimationFrame(watch);
            };
            watch();
        });
        await open(page, "#/ui/switch");
        await expect(page.locator("pap-showcase-landing").getByRole("heading", { level: 1 })).toHaveText("Switch");
        expect(await page.evaluate(() => (window as any).heroes.includes(false))).toBe(false);
    });

    test("the install button is named by what it shows", async ({ page }) => {
        await open(page, "#/ui/switch");
        await expect(page.locator("pap-showcase-landing").getByRole("button", { name: "npm install @papit/switch" })).toBeVisible();
    });

    test("shows the story, the options and what's related", async ({ page }) => {
        await open(page, "#/ui/switch");
        const landing = page.locator("pap-showcase-landing");
        await expect(landing.getByRole("heading", { level: 1 })).toHaveText("Switch");
        await expect(landing.getByText("On or off, right away.")).toBeVisible();
        await expect(landing.getByRole("heading", { level: 2 })).toHaveText(["For settings", "No sample here", "Every option", "Use it", "More like this"]);

        // the samples are live
        await landing.getByRole("switch", { name: "Notifications" }).click();
        await expect(landing.getByRole("switch", { name: "Notifications" })).toBeChecked();
        await expect(landing.getByRole("link", { name: "Input" })).toHaveAttribute("href", "#/ui/input");
    });

    test("parses a story", async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => (window as any).showcase.parseStory("Tag\nline\n\n```html\n<b>x</b>\n```\n\n## One\nFirst.\n\nSecond.\n"))).toEqual({
            tagline: "Tag line", markup: "<b>x</b>", sections: [{ title: "One", text: ["First.", "Second."], markup: "" }],
        });
    });
});

test.describe("@papit/showcase home", () => {
    test("the introduction comes first, written in markdown, the overview is the second tab", async ({ page }) => {
        await open(page);
        const main = page.locator("pap-showcase main");
        const tabs = page.locator("pap-showcase [part=tabs]");
        await expect(tabs.getByRole("link")).toHaveText(["introduction", "overview"]);
        await expect(main.getByRole("heading", { level: 1 })).toHaveText("Welcome");
        await expect(main.getByText("3 packages")).toBeVisible();
        await expect(main.getByRole("link", { name: "a link" })).toHaveAttribute("href", "#/ui/input");
        await expect(tabs.getByRole("link", { name: "introduction" })).toHaveAttribute("aria-current", "page");

        await page.evaluate(() => { window.location.hash = "#/overview"; });
        await expect(main.getByRole("heading", { level: 1 })).toHaveText("papit");
        await expect(tabs.getByRole("link", { name: "overview" })).toHaveAttribute("aria-current", "page");
    });

    test("the pill rests below the banner and sticks to the top once scrolled past", async ({ page }) => {
        await open(page, "#/ui/switch");
        const top = () => page.evaluate(() => document.querySelector("pap-showcase")!.shadowRoot!.querySelector("[part=pill]")!.getBoundingClientRect().top);
        const banner = page.locator("pap-showcase [part=hero]");
        await expect.poll(async () => await top() - await banner.evaluate(el => el.getBoundingClientRect().bottom)).toBeGreaterThan(0);

        await page.evaluate(() => { document.body.style.paddingBottom = "0"; document.querySelector("pap-showcase")!.style.minHeight = "4000px"; window.scrollTo(0, 2000); });
        await expect.poll(top).toBeGreaterThan(0);
        await expect.poll(top).toBeLessThan(80);
    });
});

test.describe("@papit/showcase turning pages", () => {
    // where the new page came from, per navigation
    const turns = (page: Page) => page.evaluate(() => (window as any).turns as string[]);
    const go = (page: Page, hash: string) => page.evaluate(hash => { window.location.hash = hash; }, hash);

    test.beforeEach(async ({ page }) => {
        await page.addInitScript(() => {
            (window as any).turns = [];
            const animate = Element.prototype.animate;
            Element.prototype.animate = function (this: Element, frames: any, options: any) {
                if (this.matches("main, [part=intro]") && frames.translate) (window as any).turns.push(`${this.getAttribute("part")} ${frames.translate[0]}`);
                if (this.matches("main, [part=hero]") && "opacity" in frames) (window as any).faded = ((window as any).faded ?? 0) + 1;
                return animate.call(this, frames, options);
            };
        });
    });

    test("tabs come from the side, packages from above or below, the first page is just there", async ({ page }) => {
        await open(page, "#/ui/input");
        await expect(page.locator("pap-showcase main h1").first()).toBeVisible();
        expect(await turns(page)).toEqual([]);

        for (const [hash, from] of [["#/ui/input/docs", "main 12px 0px"], ["#/ui/input", "main -12px 0px"], ["#/ui/switch", "intro 0px 12px"], ["#/ui/input", "intro 0px -12px"], ["#/runtime/lexer", "main 0px 12px"]])
        {
            await go(page, hash);
            await expect.poll(async () => (await turns(page)).at(-1)).toBe(from);
        }
        expect(await turns(page)).toHaveLength(5);
        await expect(page.locator("pap-showcase main")).toHaveCSS("opacity", "1");
    });

    test("the banner stays from package to package, with the old text until the new one is there", async ({ page }) => {
        await open(page, "#/ui/input");
        const title = page.locator("pap-showcase main h1").first();
        await expect(title).toHaveText("Input");
        await page.evaluate(() => { (window as any).banner = document.querySelector("pap-showcase")!.shadowRoot!.querySelector("pap-showcase-landing")!.shadowRoot!.querySelector("[part=hero]"); });
        await go(page, "#/ui/switch");
        await expect(title).toHaveText("Switch");
        expect(await page.evaluate(() => (window as any).banner.isConnected)).toBe(true);
        expect(await page.evaluate(() => (window as any).faded)).toBeUndefined();
    });

    test("only the last of a few quick ones shows", async ({ page }) => {
        await open(page, "#/ui/input");
        await page.evaluate(async () => {
            for (const hash of ["#/runtime/lexer", "#/ui/input", "#/runtime/lexer"])
            {
                window.location.hash = hash;
                await new Promise(resolve => window.addEventListener("hashchange", resolve, { once: true }));
            }
        });
        await expect(page.locator("pap-showcase main h1").first()).toHaveText("lexer");
        await expect.poll(async () => (await turns(page)).length).toBe(1);
        await expect(page.locator("pap-showcase main")).toHaveCSS("opacity", "1");
    });

    test("nothing moves with reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, "#/ui/input");
        await go(page, "#/runtime/lexer");
        await expect(page.locator("pap-showcase main h1").first()).toHaveText("lexer");
        expect(await turns(page)).toEqual([]);
    });
});

test.describe("@papit/showcase pill", () => {
    test("focus opens the tabs, a tab navigates", async ({ page }) => {
        await open(page, "#/ui/input");
        const tabs = page.locator("pap-showcase").getByRole("navigation", { name: "Pages of input" }).getByRole("link");
        await expect(tabs).toHaveText(["showcase", "docs", "interactive", "translations"]);

        await tabs.first().focus();
        await tabs.nth(1).click();
        await expect(page).toHaveURL(/#\/ui\/input\/docs$/);
        await expect(tabs.nth(1)).toHaveAttribute("aria-current", "page");
    });

    test("a tap on the current tab pins it open, Escape closes", async ({ browser }) => {
        // a real tap: a mouse unfolds the tabs by hovering, which moves the link away during the click
        const page = await browser.newPage({ hasTouch: true });
        await open(page, "#/ui/input");
        const current = page.locator("pap-showcase [part=tabs] a[aria-current=page]");
        const pinned = () => page.evaluate(() => document.querySelector("pap-showcase")!.pillopen);
        await current.tap();
        expect(await pinned()).toBe(true);
        await page.keyboard.press("Escape");
        expect(await pinned()).toBe(false);
        await page.close();
    });
});

test.describe("@papit/showcase interactive", () => {
    test("a control changes the live element and its markup", async ({ page }) => {
        await open(page, "#/ui/input/interactive");
        const playground = page.locator("pap-showcase-interactive [part=playground]");
        const size = playground.getByRole("combobox");
        await expect(size).toHaveValue("large");

        await size.selectOption("small");
        await expect(playground.locator("pap-codeblock > pap-input")).toHaveAttribute("size", "small");
        await expect(playground.locator("pap-codeblock pre code")).toContainText("small");
    });
});

test.describe("@papit/showcase translations", () => {
    test("importing a CSV adds a language and exports it as json", async ({ page }) => {
        await open(page, "#/ui/input/translations");
        const table = page.locator("pap-showcase-translations");
        await expect(table.getByRole("rowheader")).toHaveText(["input.clear"]);

        await table.locator("input[type=file]").setInputFiles({
            name: "sv.csv", mimeType: "text/csv", buffer: Buffer.from("package;key;sv-SE\r\n@papit/input;input.clear;Rensa\r\n@papit/input;gone;x\r\n"),
        });
        await expect(table.getByRole("status")).toHaveText("1 values changed, 1 rows skipped.");
        await expect(table.getByRole("columnheader")).toHaveText(["Key", "en", "sv-SE"]);

        const files = await table.evaluate((el: any) => el.toFiles());
        expect(Object.keys(files)).toEqual(["input/translations/en.json", "input/translations/sv-SE.json"]);
        expect(JSON.parse(files["input/translations/sv-SE.json"])).toEqual({ meta: { region: "SE", language: "sv-SE" }, input: { clear: "Rensa" } });
    });

    test("one table has every package", async ({ page }) => {
        await open(page);
        await page.locator("pap-showcase pap-sidebar").getByRole("link", { name: "Translations" }).click();
        const table = page.locator("pap-showcase-translations");
        await expect(table.getByRole("rowheader")).toHaveText(["input.clear"]);
        await expect(table.getByRole("switch")).toHaveCount(0);
        expect(Object.keys(await table.evaluate((el: any) => el.toFiles()))).toEqual(["input/translations/en.json"]);
    });

    test("csv and json survive a round trip", async ({ page }) => {
        await open(page);
        const result = await page.evaluate(() => {
            const { toCSV, parseCSV, flatten, unflatten } = (window as any).showcase;
            const rows = [["key", 'say "hi"'], ["a,b", "line\nbreak"], ["", "x"]];
            const json = { meta: { x: 1 }, a: { b: "c" }, "with.dot": "d" };
            return { rows: parseCSV("\uFEFF" + toCSV(rows)), json: unflatten(flatten(json), json) };
        });
        expect(result.rows).toEqual([["key", 'say "hi"'], ["a,b", "line\nbreak"], ["", "x"]]);
        expect(result.json).toEqual({ a: { b: "c" }, "with.dot": "d" });
    });

    test("zip has a local header, a directory and the stored content", async ({ page }) => {
        await open(page);
        const bytes = Buffer.from(await page.evaluate(async () => {
            const blob: Blob = (window as any).showcase.zip({ "a/å.json": "{}", "b.json": "123456789" });
            return [...new Uint8Array(await blob.arrayBuffer())];
        }));
        expect(bytes.readUInt32LE(0)).toBe(0x04034B50);
        const end = bytes.length - 22;
        expect(bytes.readUInt32LE(end)).toBe(0x06054B50);
        expect(bytes.readUInt16LE(end + 10)).toBe(2);
        expect(bytes.readUInt32LE(bytes.readUInt32LE(end + 16))).toBe(0x02014B50);
        // the standard CRC-32 check value of "123456789"
        expect(bytes.includes(Buffer.from([0x26, 0x39, 0xF4, 0xCB]))).toBe(true);
    });
});
