import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, hash = "") {
    await page.goto('tests/showcase/' + hash);
    await page.waitForFunction(() => !!document.querySelector("pap-showcase")?.data);
}

test.describe("@papit/showcase sidebar", () => {
    test("renders the manifest tree and opens the folder of the current package", async ({ page }) => {
        await open(page);
        const tree = page.locator("pap-showcase pap-treeview[part=packages]");
        // folders start collapsed, so only the top level is exposed
        await expect(tree.getByRole("treeitem")).toHaveCount(2);

        await page.evaluate(() => { window.location.hash = "#/ui/input"; });
        await expect(tree.getByRole("treeitem", { name: "ui" })).toHaveAttribute("aria-expanded", "true");
        await expect(tree.getByRole("link", { name: "input" })).toHaveAttribute("aria-current", "page");
    });

    test("clicking a package navigates to it", async ({ page }) => {
        await open(page);
        await page.locator("pap-showcase").getByRole("treeitem", { name: "runtime" }).click();
        await page.locator("pap-showcase pap-sidebar").getByRole("link", { name: "lexer" }).click();
        await expect(page).toHaveURL(/#\/runtime\/lexer$/);
        await expect(page.locator("pap-showcase main h1")).toHaveText("lexer");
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
            return ["#/", "#/docs", "#/docs/guides/start", "#/ui", "#/ui/input/", "#/ui/input/docs", "#/ui/input/extra", "#/runtime/lexer", "#/ui/input/a/b", "#/ui/inputs"].map(resolve);
        });

        expect(routes).toEqual([
            { group: "", page: "showcase" },
            { group: "", page: "docs" },
            { doc: "guides/start.md" },
            { group: "ui", page: "showcase" },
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

    test("a repository link to a package stays in the showcase", async ({ page }) => {
        await open(page);
        const route = (link: string) => page.evaluate(link => (window as any).showcase.repositoryRoute(link, document.querySelector("pap-showcase")!.data), link);
        expect(await route("https://github.com/x/papit/tree/main/packages/web/atoms/input")).toBe("#/ui/input/docs");
        expect(await route("https://github.com/x/papit/issues")).toBeUndefined();
    });
});

test.describe("@papit/showcase pages", () => {
    test("overview lists every package", async ({ page }) => {
        await open(page);
        await expect(page.locator("pap-showcase-overview").getByRole("link", { name: /text input/ })).toHaveAttribute("href", "#/ui/input");
        await expect(page.locator("pap-showcase-overview").getByRole("listitem")).toHaveCount(2);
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

test.describe("@papit/showcase pill", () => {
    test("focus opens the tabs, a tab navigates", async ({ page }) => {
        await open(page, "#/ui/input");
        const tabs = page.locator("pap-showcase").getByRole("navigation", { name: "Pages of input" }).getByRole("link");
        await expect(tabs).toHaveText(["showcase", "docs", "interactive", "assets"]);

        await tabs.first().focus();
        await tabs.nth(1).click();
        await expect(page).toHaveURL(/#\/ui\/input\/docs$/);
        await expect(tabs.nth(1)).toHaveAttribute("aria-current", "page");
    });

    test("a tap on the current tab pins it open, Escape closes", async ({ page }) => {
        await open(page, "#/ui/input");
        const current = page.locator("pap-showcase [part=tabs] a[aria-current=page]");
        const pinned = () => page.evaluate(() => document.querySelector("pap-showcase")!.pillopen);
        await current.click();
        expect(await pinned()).toBe(true);
        await page.keyboard.press("Escape");
        expect(await pinned()).toBe(false);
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
        await open(page, "#/ui/input/assets");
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
