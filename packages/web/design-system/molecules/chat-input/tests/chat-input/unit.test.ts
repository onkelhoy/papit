import { test, expect, type Locator, type Page } from "@playwright/test";

const text = (host: Locator) => host.locator("[part='canvas']");
const value = (host: Locator) => host.evaluate((el: any) => el.value);
const button = (host: Locator, name: string) => host.locator(`[data-action='${name}']`);
const events = (page: Page, name: string) => page.evaluate(name => (window as any).events.filter((event: any) => event.name === name), name);

const give = (host: Locator, type: "paste" | "drop", names: string[], extra = "") => text(host).evaluate((el, [type, names, extra]) => {
    const data = new DataTransfer();
    for (const name of names) data.items.add(new File(["content"], name, { type: name.endsWith("png") ? "image/png" : "text/plain" }));
    if (extra) data.setData("text/plain", extra);
    const options = { bubbles: true, cancelable: true, composed: true };
    const event = type === "paste" ? new ClipboardEvent("paste", { ...options, clipboardData: data }) : new DragEvent("drop", { ...options, dataTransfer: data });
    // Firefox hands out an empty clipboardData for an event made by a script
    if (type === "paste") Object.defineProperty(event, "clipboardData", { value: data });
    el.dispatchEvent(event);
}, [type, names, extra] as const);

test.beforeEach(async ({ page }) => {
    await page.goto("tests/chat-input/");
});

test.describe("@papit/chat-input sending", () => {
    test("Enter and the button send markdown, Shift+Enter is a new line", async ({ page }) => {
        const host = page.locator("#base");
        await expect(text(host)).toHaveAccessibleName("Message to Ada");
        await expect(button(host, "send")).toHaveAttribute("disabled");

        await text(host).click();
        await page.keyboard.type("hi **there**");
        await page.keyboard.press("Shift+Enter");
        await page.keyboard.type("Ada");
        await page.keyboard.press("Enter");
        expect(await events(page, "send")).toEqual([{ name: "send", id: "base", value: "hi **there**\n\nAda", files: [] }]);
        expect(await value(host)).toBe("");

        await page.keyboard.type("again");
        await button(host, "send").click();
        expect((await events(page, "send"))[1].value).toBe("again");
        await expect(text(host)).toBeFocused();
        await expect(button(host, "send")).toHaveAttribute("disabled");
        expect((await events(page, "typing")).length).toBeGreaterThan(0);
    });

    test("nothing is sent when empty, and preventDefault keeps the text", async ({ page }) => {
        const host = page.locator("#base");
        await text(host).click();
        await page.keyboard.type("  ");
        await page.keyboard.press("Enter");
        expect(await events(page, "send")).toEqual([]);

        await host.evaluate(el => el.addEventListener("send", e => e.preventDefault()));
        await page.keyboard.type("keep");
        await page.keyboard.press("Enter");
        expect(await events(page, "send")).toHaveLength(1);
        expect((await value(host)).trim()).toBe("keep");
    });

    test("only the text, with a limit", async ({ page }) => {
        const host = page.locator("#game");
        await expect(host.locator("pap-button")).toHaveCount(0);
        await text(host).click();
        await page.keyboard.type("much too long");
        await page.keyboard.press("Enter");
        expect(await events(page, "send")).toEqual([]);
        await expect(text(host)).toHaveAttribute("aria-invalid", "true");

        for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
        await page.keyboard.press("Enter");
        expect((await events(page, "send"))[0].value).toBe("much too");
    });

    test("with enter=newline it's Mod+Enter that sends", async ({ page }) => {
        const host = page.locator("#images");
        await text(host).click();
        await page.keyboard.type("a");
        await page.keyboard.press("Enter");
        await page.keyboard.type("b");
        expect(await events(page, "send")).toEqual([]);
        await page.keyboard.press("ControlOrMeta+Enter");
        expect((await events(page, "send"))[0].value).toBe("a\n\nb");
    });

    test("value and disabled from code", async ({ page }) => {
        const host = page.locator("#base");
        await host.evaluate((el: any) => { el.value = "a **draft**"; });
        await expect(host.locator("strong")).toHaveText("draft");
        await expect(button(host, "send")).not.toHaveAttribute("disabled");

        await host.evaluate((el: any) => { el.disabled = true; });
        await expect(text(host)).toHaveAttribute("contenteditable", "false");
        for (const name of ["format", "emoji", "gif", "attach", "send"]) await expect(button(host, name)).toHaveAttribute("disabled");
        await host.evaluate((el: any) => el.send());
        expect(await events(page, "send")).toEqual([]);
    });
});

test.describe("@papit/chat-input emoji", () => {
    test("suggestions: typed, chosen with the arrows, put in with Enter", async ({ page }) => {
        const host = page.locator("#base");
        await text(host).click();
        await page.keyboard.type("well :thumbs");
        const options = host.getByRole("option");
        await expect(options.first()).toBeVisible();
        await expect(options.first()).toHaveAttribute("aria-selected", "true");
        expect(await text(host).evaluate((el: any) => el.ariaActiveDescendantElement?.textContent)).toContain("thumbs up");

        await page.keyboard.press("ArrowDown");
        await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
        expect(await text(host).evaluate((el: any) => el.ariaActiveDescendantElement?.textContent)).toContain("thumbs down");
        await page.keyboard.press("Enter");
        expect(await value(host)).toBe("well 👎");
        await expect(options).toHaveCount(0);
        expect(await events(page, "send")).toEqual([]);
        expect(await text(host).evaluate((el: any) => el.ariaActiveDescendantElement)).toBeNull();
    });

    test("suggestions stay away after Escape, in code and in words", async ({ page }) => {
        const host = page.locator("#base");
        const options = host.getByRole("option");
        await text(host).click();
        await page.keyboard.type(":smile");
        await expect(options.first()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(options).toHaveCount(0);

        await page.keyboard.type(" at 10:45 ");
        await expect(options).toHaveCount(0);
        await host.evaluate((el: any) => { el.value = "`a :smile`"; });
        await page.keyboard.press("End");
        await page.keyboard.type("y");
        await expect(options).toHaveCount(0);
    });

    test("picker: search, keyboard, back to the caret, recent", async ({ page }) => {
        const host = page.locator("#base");
        const picker = host.locator("pap-emoji-picker");
        const list = picker.locator("[part='list'] button");
        await text(host).click();
        await page.keyboard.type("ab");
        await page.keyboard.press("ArrowLeft");
        await button(host, "emoji").click();
        await expect(button(host, "emoji")).toHaveAttribute("aria-expanded", "true");
        await expect(picker.locator("input")).toBeFocused();
        await expect(list).not.toHaveCount(0);

        await page.keyboard.type("red heart");
        await expect(picker.getByRole("status")).toHaveText(/^\d+ found$/);
        await page.keyboard.press("ArrowDown");
        await expect(list.first()).toBeFocused();
        await page.keyboard.press("Enter");
        expect(await value(host)).toBe("a❤️b");
        await expect(text(host)).toBeFocused();
        await expect(picker).toHaveCount(0);

        await button(host, "emoji").click();
        await expect(picker.getByRole("group", { name: "Recently used" }).locator("button")).toHaveText(["❤️"]);
        await page.keyboard.press("Escape");
        await expect(picker).toHaveCount(0);
        await expect(text(host)).toBeFocused();
    });

    test("picker: arrows, categories, and it closes when left", async ({ page }) => {
        const host = page.locator("#base");
        const picker = host.locator("pap-emoji-picker");
        const list = picker.locator("[part='list'] button");
        await button(host, "emoji").click();
        await expect(list).not.toHaveCount(0);
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowRight");
        await expect(list.nth(1)).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowUp");
        await expect(list.nth(1)).toBeFocused();

        await picker.getByRole("button", { name: "Flags", exact: true }).click();
        await expect(picker.getByRole("group", { name: "Flags" }).locator("button").first()).toBeFocused();
        await expect(picker.locator("[part='list'] [tabindex='0']")).toHaveCount(1);
        await expect(picker.locator("[part='categories'] [tabindex='0']")).toHaveCount(1);

        await page.locator("#after").click();
        await expect(picker).toHaveCount(0);
        await expect(button(host, "emoji")).toHaveAttribute("aria-expanded", "false");
    });
});

test.describe("@papit/chat-input GIFs", () => {
    test("popular first, search, pause, pick", async ({ page }) => {
        const host = page.locator("#base");
        const picker = host.locator("pap-gif-picker");
        const list = picker.locator("[part='list'] button");
        await button(host, "gif").click();
        await expect(picker.locator("input")).toBeFocused();
        await expect(list.first()).toHaveAccessibleName("popular one");
        await expect(picker.getByRole("link", { name: "Made here" })).toBeVisible();

        await page.keyboard.type("cat");
        await expect(list.first()).toHaveAccessibleName("cat one");
        await expect(picker.getByRole("status")).toHaveText("3 found");

        await expect(picker.locator("img").first()).toHaveAttribute("src", /red/);
        await picker.getByRole("button", { name: "Pause GIFs" }).click();
        await expect(picker.getByRole("button", { name: "Pause GIFs" })).toHaveAttribute("aria-pressed", "true");
        await expect(picker.locator("img").first()).toHaveAttribute("src", /blue/);

        await list.nth(1).click();
        const [picked] = await events(page, "gif");
        expect(picked.gif.title).toBe("cat two");
        await expect(picker).toHaveCount(0);
        await expect(text(host)).toBeFocused();
    });

    test("nothing found, and trying again after an error", async ({ page }) => {
        const host = page.locator("#base");
        const picker = host.locator("pap-gif-picker");
        await button(host, "gif").click();
        await picker.locator("input").fill("nothing");
        await expect(picker.getByRole("status")).toHaveText("No GIFs found");
        await picker.locator("input").fill("fail");
        await expect(picker.getByRole("alert")).toContainText("Couldn't load");
        await host.evaluate((el: any) => { el.shadowRoot.querySelector("pap-gif-picker").source = { search: async () => [{ id: "1", title: "back", url: "data:,", width: 1, height: 1 }] }; });
        await expect(picker.getByRole("button", { name: "back" })).toBeVisible();
        await expect(picker.getByRole("alert")).toHaveCount(0);
    });

    test("paused from the start for people who prefer less motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const host = page.locator("#base");
        await button(host, "gif").click();
        await expect(host.locator("pap-gif-picker img").first()).toHaveAttribute("src", /blue/);
    });

    test("no button without a source, GIPHY's answer is read right", async ({ page }) => {
        await expect(button(page.locator("#images"), "gif")).toHaveCount(0);

        let asked = "";
        await page.route("https://api.giphy.com/**", route => {
            asked = route.request().url();
            return route.fulfill({ json: { data: [
                { id: "1", title: "Cat", images: { fixed_width: { url: "https://media.giphy.com/1.gif", webp: "https://media.giphy.com/1.webp", width: "200", height: "150" }, fixed_width_still: { url: "https://media.giphy.com/1_s.gif" } } },
                { id: "2", title: "Bad", images: { fixed_width: { url: "javascript:alert(1)" } } },
                { id: "3" },
            ] } });
        });
        const gifs = await page.evaluate(() => (window as any).giphy("KEY").search("a cat", new AbortController().signal));
        expect(gifs).toEqual([{ id: "1", title: "Cat", url: "https://media.giphy.com/1.webp", still: "https://media.giphy.com/1_s.gif", width: 200, height: 150 }]);
        const url = new URL(asked);
        expect(url.pathname).toBe("/v1/gifs/search");
        expect(url.searchParams.get("q")).toBe("a cat");
        expect(url.searchParams.get("api_key")).toBe("KEY");
    });
});

test.describe("@papit/chat-input files and formatting", () => {
    test("chosen, pasted, dropped, removed, sent without text", async ({ page }) => {
        const host = page.locator("#base");
        const files = host.getByRole("list", { name: "Attachments" }).getByRole("listitem");
        const chooser = page.waitForEvent("filechooser");
        await button(host, "attach").click();
        await (await chooser).setFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("a") });
        await expect(files).toHaveCount(1);

        await give(host, "paste", ["b.png"]);
        await give(host, "drop", ["c.txt", "d.txt"]);
        await expect(files).toHaveCount(4);
        await expect(files.nth(1).locator("img")).toHaveAttribute("src", /^blob:/);

        await host.getByRole("button", { name: "Remove a.txt" }).click();
        await expect(files).toHaveCount(3);
        await expect(host.getByRole("button", { name: "Remove b.png" })).toBeFocused();
        await expect(host.getByText("a.txt removed")).toHaveRole("status");

        await text(host).click();
        await page.keyboard.press("Enter");
        expect(await events(page, "send")).toEqual([{ name: "send", id: "base", value: "", files: ["b.png", "c.txt", "d.txt"] }]);
        await expect(files).toHaveCount(0);
    });

    test("accept refuses by type, a pasted table stays text, the page can refuse", async ({ page }) => {
        const host = page.locator("#images");
        const files = host.getByRole("listitem");
        await give(host, "drop", ["a.png", "b.txt"]);
        await expect(files).toHaveCount(1);
        await expect(host.locator(".refused")).toHaveText("b.txt can't be attached here");

        await text(host).click();
        await give(host, "paste", ["table.png"], "1 2 3");
        expect(await value(host)).toBe("1 2 3");
        await host.evaluate(el => el.addEventListener("attach", e => e.preventDefault()));
        await give(host, "drop", ["c.png"]);
        await expect(files).toHaveCount(1);
    });

    test("the formatting toolbar opens, also for a link by shortcut", async ({ page }) => {
        const host = page.locator("#base");
        const toolbar = host.locator("pap-text-editor-toolbar");
        await text(host).click();
        await page.keyboard.type("papit");
        await expect(toolbar).toHaveCount(0);
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.press("ControlOrMeta+k");
        await expect(toolbar).toHaveCount(1);
        await page.keyboard.type("papit.dev");
        await page.keyboard.press("Enter");
        expect(await value(host)).toBe("[papit](https://papit.dev)");
        expect(await events(page, "send")).toEqual([]);

        await button(host, "format").click();
        await expect(toolbar).toHaveCount(0);
        await expect(text(host)).toBeFocused();
    });
});
