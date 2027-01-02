import { test, expect, type Locator, type Page } from "@playwright/test";

const combobox = (page: Page, id: string) => page.locator(`#${id}`).getByRole("combobox");
const options = (page: Page, id: string) => page.locator(`#${id} pap-option`);
const values = (page: Page, id: string) => page.locator(`#${id}`).evaluate((el: any) => el.values);
const events = (page: Page) => page.evaluate(() => (window as any).events);
// what a screen reader follows while the focus stays on the combobox
const active = (box: Locator) => box.evaluate((el: any) => el.ariaActiveDescendantElement?.label ?? null);
const open = (box: Locator) => expect(box).toHaveAttribute("aria-expanded", "true");
const closed = (box: Locator) => expect(box).toHaveAttribute("aria-expanded", "false");

test.beforeEach(async ({ page }) => {
    await page.goto("tests/select/");
    await expect(options(page, "single").first()).toHaveAttribute("role", "option");
});

test.describe("@papit/select text", () => {
    test("names, then a count, then the placeholder again", async ({ page }) => {
        const box = combobox(page, "multiple");
        await expect(box).toHaveText("Pick some");

        await box.click();
        await options(page, "multiple").nth(1).click();
        await expect(box).toHaveText("Banana");
        // in the order of the list, not of the clicks
        await options(page, "multiple").nth(0).click();
        await expect(box).toHaveText("Apple, Banana");
        await options(page, "multiple").nth(2).click();
        await expect(box).toHaveText("3 items selected");
        await open(box);

        for (const index of [0, 1, 2]) await options(page, "multiple").nth(index).click();
        await expect(box).toHaveText("Pick some");
    });

    test("max-shown moves the limit", async ({ page }) => {
        await page.locator("#multiple").evaluate((el: any) => { el.maxShown = 1; el.values = ["a", "b"]; });
        await expect(combobox(page, "multiple")).toHaveText("2 items selected");
    });

    test("label is shown instead of rich content, named slots are left out", async ({ page }) => {
        const box = combobox(page, "rich");
        await expect(box).toHaveText("Ada");
        await box.click();
        await options(page, "rich").nth(1).click();
        await expect(box).toHaveText("Grace");
        expect(await values(page, "rich")).toEqual(["Grace"]);
    });

    test("follows options that change or arrive later", async ({ page }) => {
        const box = combobox(page, "single");
        await page.locator("#single").evaluate((el: any) => { el.value = "late"; });
        await expect(box).toHaveText("Pick one");
        await page.locator("#single").evaluate(el => el.insertAdjacentHTML("beforeend", `<pap-option value="late">Late</pap-option>`));
        await expect(box).toHaveText("Late");
        await options(page, "single").last().evaluate(el => { el.textContent = "Later"; });
        await expect(box).toHaveText("Later");
    });

    test("works when made with innerHTML or createElement", async ({ page }) => {
        await page.evaluate(() => {
            document.body.insertAdjacentHTML("beforeend", `<pap-select id="parsed"><pap-option selected>One</pap-option></pap-select>`);
            const select = document.createElement("pap-select");
            const option = document.createElement("pap-option");
            select.id = "made";
            option.textContent = "Two";
            select.append(option);
            (select as any).value = "Two";
            document.body.append(select);
        });
        await expect(combobox(page, "parsed")).toHaveText("One");
        await expect(combobox(page, "made")).toHaveText("Two");
    });
});

test.describe("@papit/select mouse", () => {
    test("single picks, closes and keeps the focus", async ({ page }) => {
        const box = combobox(page, "single");
        await box.click();
        await open(box);
        await options(page, "single").nth(1).click();
        await closed(box);
        await expect(box).toBeFocused();
        await expect(box).toHaveText("Banana");
        await expect(options(page, "single").nth(1)).toHaveAttribute("aria-selected", "true");
        expect(await events(page)).toEqual(["input:single:b", "change:single:b"]);
    });

    test("toggles on the combobox, closes on a press outside", async ({ page }) => {
        const box = combobox(page, "single");
        await box.click();
        await open(box);
        await box.click();
        await closed(box);
        await box.click();
        await open(box);
        await page.mouse.click(600, 500);
        await closed(box);
        expect(await events(page)).toEqual([]);
    });

    test("a disabled option does nothing", async ({ page }) => {
        const box = combobox(page, "single");
        await box.click();
        await options(page, "single").nth(2).click({ force: true });
        await open(box);
        expect(await values(page, "single")).toEqual([]);
        await expect(options(page, "single").nth(2)).toHaveAttribute("aria-disabled", "true");
    });
});

test.describe("@papit/select keyboard", () => {
    test("arrows move past disabled options and stop at the ends", async ({ page }) => {
        const box = combobox(page, "single");
        await box.focus();
        await box.press("ArrowDown");
        await open(box);
        expect(await active(box)).toBe("Apple");
        await box.press("ArrowDown");
        await box.press("ArrowDown");
        expect(await active(box)).toBe("Blueberry");
        await box.press("ArrowDown");
        expect(await active(box)).toBe("Blueberry");
        await box.press("Home");
        expect(await active(box)).toBe("Apple");
        await box.press("End");
        await box.press("Enter");
        await closed(box);
        await expect(box).toHaveText("Blueberry");

        // opens on what is selected
        await box.press("ArrowUp");
        expect(await active(box)).toBe("Blueberry");
    });

    test("Space opens and picks, and stays open with multiple", async ({ page }) => {
        const box = combobox(page, "multiple");
        await box.focus();
        await box.press("Space");
        await open(box);
        await box.press("Space");
        await box.press("ArrowDown");
        await box.press("Space");
        await open(box);
        expect(await values(page, "multiple")).toEqual(["a", "b"]);
        await box.press("Space");
        expect(await values(page, "multiple")).toEqual(["a"]);
    });

    test("Escape leaves the selection, Tab takes the active option along", async ({ page }) => {
        const box = combobox(page, "single");
        await box.focus();
        await box.press("ArrowDown");
        await box.press("ArrowDown");
        await box.press("Escape");
        await closed(box);
        await expect(box).toBeFocused();
        expect(await values(page, "single")).toEqual([]);

        await box.press("ArrowDown");
        await box.press("ArrowDown");
        await box.press("Tab");
        await closed(box);
        expect(await values(page, "single")).toEqual(["b"]);
        await expect(combobox(page, "multiple")).toBeFocused();
    });

    test("Tab never toggles a checkbox", async ({ page }) => {
        const box = combobox(page, "multiple");
        await box.focus();
        await box.press("ArrowDown");
        await box.press("Tab");
        await closed(box);
        expect(await values(page, "multiple")).toEqual([]);
    });

    test("typing finds, the same letter goes to the next match", async ({ page }) => {
        const box = combobox(page, "single");
        await box.focus();
        await box.press("b");
        await open(box);
        expect(await active(box)).toBe("Banana");
        await box.press("b");
        expect(await active(box)).toBe("Blueberry");

        await page.waitForTimeout(600);
        await page.keyboard.type("bl");
        expect(await active(box)).toBe("Blueberry");
    });
});

test.describe("@papit/select form", () => {
    test("submits every value under its name", async ({ page }) => {
        await page.locator("#size").evaluate((el: any) => { el.value = "m"; });
        await page.locator("#submit").click();
        expect(await page.evaluate(() => (window as any).submitted)).toEqual([["size", "m"], ["extras", "gift"], ["extras", "card"]]);
        // like a native select, code is silent
        expect(await events(page)).toEqual([]);
    });

    test("required blocks, explains itself and clears after a pick", async ({ page }) => {
        const box = combobox(page, "size");
        await expect(box).toHaveAttribute("aria-required", "true");
        await page.locator("#submit").click();
        await expect(box).toHaveAttribute("aria-invalid", "true");
        expect(await page.evaluate(() => (window as any).submitted)).toBeUndefined();

        const message = page.locator("#size [part='error']");
        await expect(message).toBeVisible();
        expect(await message.textContent()).not.toContain("valueMissing");

        await box.click();
        await options(page, "size").first().click();
        await expect(message).toHaveCount(0);
        await expect(box).not.toHaveAttribute("aria-invalid", "true");
        await page.locator("#submit").click();
        expect(await page.evaluate(() => (window as any).submitted[0])).toEqual(["size", "s"]);
    });

    test("reset goes back to the markup", async ({ page }) => {
        await page.evaluate(() => {
            (document.querySelector("#extras") as any).values = ["fast"];
            (document.querySelector("#size") as any).value = "s";
        });
        await page.locator("#reset").click();
        expect(await values(page, "extras")).toEqual(["gift", "card"]);
        expect(await values(page, "size")).toEqual([]);
    });

    test("a disabled fieldset turns it off", async ({ page }) => {
        const box = combobox(page, "size");
        await page.locator("fieldset").evaluate((el: HTMLFieldSetElement) => { el.disabled = true; });
        await expect(box).toBeDisabled();
        await page.locator("fieldset").evaluate((el: HTMLFieldSetElement) => { el.disabled = false; });
        await expect(box).toBeEnabled();
    });
});

test.describe("@papit/select accessibility", () => {
    test("label and description reach the combobox, and the label focuses it", async ({ page }) => {
        const box = combobox(page, "single");
        expect(await box.evaluate((el: any) => el.ariaLabelledByElements.map((label: Element) => label.textContent))).toEqual(["Fruit"]);
        await page.getByText("Fruit", { exact: true }).click();
        await expect(box).toBeFocused();

        await box.press("ArrowDown");
        expect(await page.locator("#single [role='listbox']").evaluate((el: any) => el.ariaLabelledByElements.length)).toBe(1);
        expect(await combobox(page, "size").evaluate((el: any) => el.ariaDescribedByElements.map((hint: Element) => hint.id))).toEqual(["hint"]);
    });

    test("the listbox says if several can be picked", async ({ page }) => {
        await expect(page.locator("#multiple [role='listbox']")).toHaveAttribute("aria-multiselectable", "true");
        await expect(page.locator("#single [role='listbox']")).toHaveAttribute("aria-multiselectable", "false");
    });

    test("moving it in the page keeps it working", async ({ page }) => {
        await page.evaluate(() => document.body.append(document.querySelector("#single")!));
        const box = combobox(page, "single");
        await box.click();
        await options(page, "single").first().click();
        await expect(box).toHaveText("Apple");
    });
});
