import { test, expect, type Locator } from "@playwright/test";

const LINES = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n");

const height = (host: Locator) => host.locator("textarea").evaluate(el => el.offsetHeight);
const scrolls = (host: Locator) => host.locator("textarea").evaluate(el => el.scrollHeight > el.clientHeight + 1);

test.beforeEach(async ({ page }) => {
    await page.goto("tests/textarea/");
});

test.describe("@papit/textarea size", () => {
    test("auto stays at 4 rows, then grows and shrinks with the text", async ({ page }) => {
        const host = page.locator("#base");
        const start = await height(host);

        await host.locator("textarea").fill("1\n2\n3\n4");
        expect(Math.abs(await height(host) - start)).toBeLessThanOrEqual(1);

        await host.locator("textarea").fill(LINES);
        expect(await height(host)).toBeGreaterThan(start * 2);
        expect(await scrolls(host)).toBe(false);

        await host.locator("textarea").fill("");
        expect(Math.abs(await height(host) - start)).toBeLessThanOrEqual(1);
    });

    test("auto follows a value set from code and a narrower field", async ({ page }) => {
        const host = page.locator("#base");
        const start = await height(host);
        await host.evaluate((el: any) => { el.value = "word ".repeat(300); });
        const wide = await height(host);
        expect(wide).toBeGreaterThan(start);

        await host.evaluate(el => { el.style.width = "100px"; });
        expect(await height(host)).toBeGreaterThan(wide);
        expect(await scrolls(host)).toBe(false);
    });

    test("max-rows stops the growth", async ({ page }) => {
        const host = page.locator("#max");
        const start = await height(host);
        await host.locator("textarea").fill(LINES);
        const grown = await height(host);
        expect(grown).toBeGreaterThan(start);
        expect(grown).toBeLessThan(start * 3);
        expect(await scrolls(host)).toBe(true);
    });

    test("fixed never grows", async ({ page }) => {
        const host = page.locator("#fixed");
        const start = await height(host);
        await host.locator("textarea").fill(LINES);
        expect(await height(host)).toBe(start);
        expect(await scrolls(host)).toBe(true);
    });

    test("a dragged height is the new minimum, and auto still grows past it", async ({ page }) => {
        const host = page.locator("#scalable");
        const start = await height(host);
        // what the browser's resize handle does, WebKit on Linux has none to drag
        await host.locator("textarea").evaluate(el => {
            el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
            el.style.height = `${el.offsetHeight + 60}px`;
            window.dispatchEvent(new PointerEvent("pointerup"));
        });

        const dragged = await height(host);
        expect(Math.abs(dragged - start - 60)).toBeLessThanOrEqual(1);

        await host.locator("textarea").fill(LINES + "\n" + LINES);
        expect(await height(host)).toBeGreaterThan(dragged);
        await host.locator("textarea").fill("");
        expect(Math.abs(await height(host) - dragged)).toBeLessThanOrEqual(1);
    });
});

test.describe("@papit/textarea form", () => {
    test("value, input and change", async ({ page }) => {
        const host = page.locator("#base");
        await host.locator("textarea").pressSequentially("hi");
        expect(await host.evaluate((el: any) => el.value)).toBe("hi");
        await host.locator("textarea").blur();
        expect(await page.evaluate(() => (window as any).events)).toEqual(["input:base", "input:base", "change:base"]);
    });

    test("submits, resets, and blocks when required and empty", async ({ page }) => {
        const field = page.locator("#field textarea");
        await expect(field).toHaveValue("hello");

        await field.fill("");
        await page.locator("#submit").click();
        expect(await page.evaluate(() => (window as any).submitted)).toBeUndefined();
        await expect(field).toHaveAttribute("aria-invalid", "true");
        await expect(page.locator("#field [part='error']")).not.toHaveText("valueMissing");
        // the message is tied to the field, next to the hint the page gave it
        expect(await field.evaluate((el: any) => el.ariaDescribedByElements.length)).toBe(2);

        await field.fill("line 1\nline 2");
        await expect(field).not.toHaveAttribute("aria-invalid", "true");
        await page.locator("#submit").click();
        expect((await page.evaluate(() => (window as any).submitted)).message.replace(/\r\n/g, "\n")).toBe("line 1\nline 2");

        await page.locator("#reset").click();
        await expect(field).toHaveValue("hello");
    });

    test("a label focuses it", async ({ page }) => {
        await page.locator("label").click();
        expect(await page.evaluate(() => document.activeElement?.id)).toBe("field");
    });

    test("disabled from itself and from a fieldset, readonly keeps focus", async ({ page }) => {
        const field = page.locator("#field textarea");
        await page.evaluate(() => { document.querySelector("fieldset")!.disabled = true; });
        await expect(field).toBeDisabled();
        await page.evaluate(() => { document.querySelector("fieldset")!.disabled = false; });
        await expect(field).toBeEnabled();

        const base = page.locator("#base");
        await base.evaluate((el: any) => { el.disabled = true; });
        await expect(base.locator("textarea")).toBeDisabled();
        await base.evaluate((el: any) => { el.disabled = false; el.readonly = true; });
        await expect(base.locator("textarea")).toHaveAttribute("readonly");
        await base.locator("textarea").focus();
        await expect(base.locator("textarea")).toBeFocused();
    });

    test("createElement and moving it around", async ({ page }) => {
        const value = await page.evaluate(async () => {
            const element = document.createElement("pap-textarea") as any;
            element.value = "made";
            document.body.append(element);
            document.querySelector("form")!.append(element);
            await new Promise(resolve => setTimeout(resolve, 100));
            return [element.shadowRoot.querySelectorAll("textarea").length, element.textareaElement.value];
        });
        expect(value).toEqual([1, "made"]);
    });
});
