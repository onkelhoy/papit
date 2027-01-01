import { test, expect, type Locator, type Page } from "@playwright/test";

const MOD = process.platform === "darwin" ? "Meta" : "Control";

const value = (host: Locator) => host.evaluate((el: any) => el.value);
const canvas = (host: Locator) => host.locator("[part='canvas']");

/** Selects from one place to another, by line and offset in the drawn text. */
async function choose(host: Locator, from: [number, number], to = from) {
    await canvas(host).focus();
    await host.evaluate((el: any, [from, to]) => {
        const leaves = [...el.shadowRoot.querySelectorAll("p:not([part]):not([role]), h1, h2, h3, pre")] as HTMLElement[];
        const place = ([line, offset]: number[]): [Node, number] => {
            const walker = document.createTreeWalker(leaves[line], NodeFilter.SHOW_TEXT);
            let left = offset;
            for (let node = walker.nextNode(); node; node = walker.nextNode())
            {
                if (left <= node.nodeValue!.length) return [node, left];
                left -= node.nodeValue!.length;
            }
            return [leaves[line], 0];
        };
        document.getSelection()!.setBaseAndExtent(...place(from), ...place(to));
    }, [from, to]);
}

const set = (host: Locator, markdown: string) => host.evaluate((el: any, markdown) => { el.value = markdown; }, markdown);

const paste = (host: Locator, text: string) => canvas(host).evaluate((el, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    const event = new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true, composed: true });
    // Firefox hands out an empty clipboardData for an event made by a script
    Object.defineProperty(event, "clipboardData", { value: clipboardData });
    el.dispatchEvent(event);
}, text);

test.beforeEach(async ({ page }) => {
    await page.goto("tests/text-editor/");
});

test.describe("@papit/text-editor typing", () => {
    test("text, Enter, Backspace and Delete", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).click();
        await page.keyboard.type("hello");
        await page.keyboard.press("Enter");
        await page.keyboard.type("world");
        expect(await value(host)).toBe("hello\n\nworld");

        for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
        expect(await value(host)).toBe("hello");
        await page.keyboard.type("!");
        expect(await value(host)).toBe("hello!");

        await choose(host, [0, 1]);
        await page.keyboard.press("Delete");
        expect(await value(host)).toBe("hllo!");
    });

    test("the caret goes where the arrows go", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).click();
        await page.keyboard.type("abcd");
        await page.keyboard.press("ArrowLeft");
        await page.keyboard.press("ArrowLeft");
        await page.keyboard.type("X");
        expect(await value(host)).toBe("abXcd");
        await page.keyboard.press("Shift+ArrowRight");
        await page.keyboard.type("Y");
        expect(await value(host)).toBe("abXYd");
    });

    test("one Backspace takes a whole emoji", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await page.keyboard.insertText("a👨‍👩‍👧");
        await page.keyboard.press("Backspace");
        expect(await value(host)).toBe("a");
    });

    test("selecting over lines and typing replaces them", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "one\n\n**two**\n\nthree");
        await choose(host, [0, 1], [2, 2]);
        await page.keyboard.type("-");
        expect(await value(host)).toBe("o-ree");
    });

    test("backwards selections too", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "one two");
        await choose(host, [0, 7], [0, 4]);
        await page.keyboard.press("Shift+ArrowLeft");
        await page.keyboard.type("!");
        expect(await value(host)).toBe("one!");
    });
});

test.describe("@papit/text-editor input methods", () => {
    test.skip(({ browserName }) => browserName !== "chromium", "only Chromium can be driven to compose");

    test("composed text lands in the value, also in bold and over several lines", async ({ page }) => {
        const host = page.locator("#base");
        const client = await page.context().newCDPSession(page);
        const compose = async (steps: string[], final: string) => {
            for (const text of steps) await client.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
            await client.send("Input.insertText", { text: final });
        };

        await canvas(host).focus();
        await compose(["に", "にほ", "にほん"], "日本");
        expect(await value(host)).toBe("日本");
        await page.keyboard.type("!");
        expect(await value(host)).toBe("日本!");

        await set(host, "**ab** c\n\nd");
        await choose(host, [0, 1]);
        await compose(["x", "xy"], "xy");
        expect(await value(host)).toBe("**axyb** c\n\nd");

        await choose(host, [0, 3], [1, 1]);
        await compose(["z"], "z");
        expect(await value(host)).toBe("**axyz**");
        await page.keyboard.press(`${MOD}+z`);
        await expect(canvas(host)).toContainText("d");
    });
});

test.describe("@papit/text-editor formatting", () => {
    test("a mixed selection becomes all bold, then not bold", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "one **two** three");
        await choose(host, [0, 0], [0, 13]);
        await page.keyboard.press(`${MOD}+b`);
        expect(await value(host)).toBe("**one two three**");
        await page.keyboard.press(`${MOD}+b`);
        expect(await value(host)).toBe("one two three");
    });

    test("bold switched on without a selection applies to what's typed next", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await page.keyboard.type("a ");
        await page.keyboard.press(`${MOD}+b`);
        await expect(host.locator("[role='status']")).toHaveText("Bold on");
        await page.keyboard.type("b");
        await page.keyboard.press(`${MOD}+b`);
        await page.keyboard.type(" c");
        expect(await value(host)).toBe("a **b** c");
    });

    test("typed markdown turns into formatting, undo gives it back", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await page.keyboard.type("# Title");
        await page.keyboard.press("Enter");
        await page.keyboard.type("some **bold**");
        expect(await value(host)).toBe("# Title\n\nsome **bold**");
        await expect(host.locator("h1")).toHaveText("Title");
        await expect(host.locator("strong")).toHaveText("bold");

        await page.keyboard.press(`${MOD}+z`);
        await expect(host.locator("strong")).toHaveCount(0);
        await expect(canvas(host)).toContainText("some **bold**");
        await page.keyboard.press(`${MOD}+Shift+z`);
        await expect(host.locator("strong")).toHaveText("bold");
    });

    test("lists: typed, continued, indented and left again", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await page.keyboard.type("- one");
        await page.keyboard.press("Enter");
        await page.keyboard.type("two");
        await host.evaluate((el: any) => el.run("indent"));
        expect(await value(host)).toBe("- one\n  - two");
        await expect(host.locator("ul ul li")).toHaveText("two");

        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await page.keyboard.type("three");
        expect(await value(host)).toBe("- one\n  - two\n- three");
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await page.keyboard.type("out");
        expect(await value(host)).toBe("- one\n  - two\n- three\n\nout");
    });

    test("code blocks keep text as typed and Enter twice leaves", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await page.keyboard.type("```js");
        await page.keyboard.press("Enter");
        await page.keyboard.type("a **b**");
        await page.keyboard.press("Enter");
        await page.keyboard.type("c");
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await page.keyboard.type("after");
        expect(await value(host)).toBe("```js\na **b**\nc\n```\n\nafter");
    });

    test("links: set from code, unsafe ones refused", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "see docs");
        await choose(host, [0, 4], [0, 8]);
        expect(await host.evaluate((el: any) => el.run("link", "javascript:alert(1)"))).toBe(false);
        expect(await host.evaluate((el: any) => el.run("link", "https://a.b"))).toBe(true);
        expect(await value(host)).toBe("see [docs](https://a.b)");

        await set(host, "[x](javascript:alert(1))");
        await expect(host.locator("a")).not.toHaveAttribute("href");
    });
});

test.describe("@papit/text-editor markdown", () => {
    test("pasted markdown is shown formatted", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await page.keyboard.type("x ");
        await paste(host, "a **b**\n\n- c\n- d\n\n| h |\n| --- |\n| i |");
        await expect(host.locator("strong")).toHaveText("b");
        await expect(host.locator("li")).toHaveCount(2);
        await expect(host.locator("th")).toHaveText("h");
        expect(await value(host)).toBe("x a **b**\n\n- c\n- d\n\n| h |\n| --- |\n| i |");
    });

    test("pasted plain text keeps its line breaks", async ({ page }) => {
        const host = page.locator("#base");
        await canvas(host).focus();
        await paste(host, "a\nb");
        expect(await value(host)).toBe("a\\\nb");
        await expect(canvas(host).locator("p")).toHaveText("a\nb", { useInnerText: true });
    });

    test("HTML in the text stays text", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "<img src=x onerror=alert(1)>");
        await expect(host.locator("img")).toHaveCount(0);
        await expect(canvas(host)).toContainText("<img src=x");
    });

    test("the value is returned as it was set until someone edits", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "* a\n* __b__");
        expect(await value(host)).toBe("* a\n* __b__");
        await choose(host, [1, 1]);
        await page.keyboard.type("!");
        expect(await value(host)).toBe("- a\n- **b!**");
        // also back to something it was before
        await set(host, "");
        expect(await value(host)).toBe("");
    });

    test("markdown view and back", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "a **b**");
        await host.evaluate((el: any) => { el.view = "markdown"; });
        const source = host.locator("textarea");
        await expect(source).toHaveValue("a **b**");
        await expect(canvas(host)).toBeHidden();
        await source.fill("# c");
        expect(await value(host)).toBe("# c");
        await host.evaluate((el: any) => { el.view = "rich"; });
        await expect(host.locator("h1")).toHaveText("c");
    });
});

test.describe("@papit/text-editor toolbar", () => {
    const tool = (page: Page, name: string) => page.locator(`#base pap-text-editor-toolbar [part='tool'][data-command='${name}']`);

    test("buttons run commands, show what's active and keep the caret in the text", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "one two");
        await choose(host, [0, 0], [0, 3]);
        await tool(page, "bold").click();
        expect(await value(host)).toBe("**one** two");
        await expect(tool(page, "bold")).toHaveAttribute("aria-pressed", "true");
        await expect(tool(page, "italic")).toHaveAttribute("aria-pressed", "false");

        // one of the page's own
        await page.locator("#own").click();
        expect(await value(host)).toBe("one two");
        await page.keyboard.type("1");
        expect(await value(host)).toBe("1 two");
    });

    test("by keyboard: Alt+F10, arrows, Enter, Escape, and Tab is never trapped", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "one");
        await choose(host, [0, 0], [0, 3]);
        await page.keyboard.press("Alt+F10");
        await expect(tool(page, "bold")).toBeFocused();
        await page.keyboard.press("ArrowRight");
        await expect(tool(page, "italic")).toBeFocused();
        await page.keyboard.press("Enter");
        expect(await value(host)).toBe("*one*");
        await page.keyboard.press("Escape");
        await expect(canvas(host)).toBeFocused();
        await page.keyboard.type("x");
        expect(await value(host)).toBe("*x*");

        await page.keyboard.press("Tab");
        await expect(page.locator("#after")).toBeFocused();
    });

    test("link form: fills in the scheme, refuses unsafe ones, gives focus back", async ({ page }) => {
        const host = page.locator("#base");
        await set(host, "see docs");
        await choose(host, [0, 4], [0, 8]);
        await page.keyboard.press(`${MOD}+k`);
        const address = host.locator("pap-text-editor-toolbar input").first();
        await expect(address).toBeFocused();

        await page.keyboard.type("javascript:alert(1)");
        await page.keyboard.press("Enter");
        await expect(host.locator("pap-text-editor-toolbar [role='alert']")).not.toBeEmpty();

        await address.fill("papit.dev");
        await page.keyboard.press("Enter");
        expect(await value(host)).toBe("see [docs](https://papit.dev)");
        await expect(canvas(host)).toBeFocused();
    });
});

test.describe("@papit/text-editor chat and form", () => {
    test("enter=send sends and clears, Shift+Enter is a new line", async ({ page }) => {
        const host = page.locator("#chat");
        await canvas(host).focus();
        await page.keyboard.press("Enter");
        await page.keyboard.type("hi");
        await page.keyboard.press("Shift+Enter");
        await page.keyboard.type("there");
        await page.keyboard.press("Enter");
        expect(await page.evaluate(() => (window as any).events.filter((e: string) => e.startsWith("send")))).toEqual(["send:chat:hi\n\nthere"]);
        expect(await value(host)).toBe("");
        // and it's ready for the next one
        await page.keyboard.type("more");
        expect(await value(host)).toBe("more");
    });

    test("grows to max-rows, then scrolls", async ({ page }) => {
        const host = page.locator("#chat");
        const height = () => canvas(host).evaluate((el: HTMLElement) => el.offsetHeight);
        const start = await height();
        await host.evaluate((el: any) => { el.value = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n\n"); });
        const grown = await height();
        expect(grown).toBeGreaterThan(start * 2);
        expect(grown).toBeLessThan(start * 5);
    });

    test("submits, validates, resets and follows a fieldset", async ({ page }) => {
        const host = page.locator("#field");
        expect(await value(host)).toBe("hello");
        await set(host, "");
        await page.locator("#submit").click();
        expect(await page.evaluate(() => (window as any).submitted)).toBeUndefined();
        await expect(canvas(host)).toHaveAttribute("aria-invalid", "true");
        await expect(host.locator("[part='error']")).not.toBeEmpty();
        await expect(canvas(host)).toBeFocused();

        await page.keyboard.type("**yes**");
        await expect(canvas(host)).not.toHaveAttribute("aria-invalid", "true");
        await page.locator("#submit").click();
        expect(await page.evaluate(() => (window as any).submitted)).toEqual({ story: "**yes**" });

        await page.locator("#reset").click();
        expect(await value(host)).toBe("hello");

        await page.evaluate(() => { document.querySelector("fieldset")!.disabled = true; });
        await expect(canvas(host)).toHaveAttribute("contenteditable", "false");
        await page.evaluate(() => { document.querySelector("fieldset")!.disabled = false; });
        await expect(canvas(host)).toHaveAttribute("contenteditable", "true");
    });

    test("named by its label, and readonly can be focused but not changed", async ({ page }) => {
        const host = page.locator("#field");
        expect(await canvas(host).evaluate((el: any) => el.ariaLabelledByElements.map((label: Element) => label.textContent))).toEqual(["Story"]);
        await host.evaluate((el: any) => { el.readonly = true; });
        await expect(canvas(host)).toHaveAttribute("aria-readonly", "true");
        await canvas(host).focus();
        await page.keyboard.type("x");
        expect(await host.evaluate((el: any) => el.run("bold"))).toBe(false);
        expect(await value(host)).toBe("hello");
    });

    test("createElement, own commands and input events", async ({ page }) => {
        const result = await page.evaluate(async () => {
            const element = document.createElement("pap-text-editor") as any;
            element.id = "made";
            element.value = "a";
            document.body.append(element);
            await new Promise(resolve => setTimeout(resolve, 100));
            element.register("shout", { run: (state: any) => ({ ...state, lines: state.lines.map((line: any) => ({ ...line, runs: line.runs.map((run: any) => ({ ...run, text: run.text.toUpperCase() })) })) }) });
            const ran = element.run("shout");
            element.insert("**b**");
            return [ran, element.value, element.text, (window as any).events];
        });
        expect(result).toEqual([true, "**b**A", "bA", ["input:made", "input:made"]]);
    });
});
