import { test, expect, type Page } from "@playwright/test";

declare global {
    interface Window {
        translator: any;
        reorders: { list: string, item: string, from: number, to: number }[];
        marker: any;
    }
}

const handle = (page: Page, name: string) => page.getByRole("button", { name: `Reorder ${name}`, exact: true });
const order = (page: Page, id = "base") => page.evaluate(id => (document.getElementById(id) as any).items.map((item: any) => item.name), id);
const reorders = (page: Page) => page.evaluate(() => window.reorders);
const lifted = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll<any>("pap-drag-list-item"))
    .filter(item => item._internals.states.has("lifted"))
    .map(item => item.name));
const indicator = (page: Page, id = "base") => page.locator(`#${id}`).locator("> [part=indicator], [part=indicator]").first();

// items slide to their place after a drop
const settled = (page: Page) => page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => undefined)));
});

async function center(page: Page, name: string) {
    await settled(page);
    const box = (await handle(page, name).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dragTo(page: Page, name: string, x: number, y: number) {
    const from = await center(page, name);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y + (y > from.y ? 10 : -10));
    await page.mouse.move(x, y, { steps: 5 });
}

test.beforeEach(async ({ page }) => {
    await page.goto("tests/drag-list/");
    await expect(handle(page, "Coffee")).toBeVisible();
});

test.describe("semantics", () => {
    test("is a named list of items", async ({ page }) => {
        const list = page.getByRole("list", { name: "Breakfast" });
        await expect(list).toBeVisible();
        await expect(list.getByRole("listitem")).toHaveCount(4);
    });

    test("handles are buttons named after their item, at least 24px", async ({ page }) => {
        await expect(handle(page, "Porridge")).toBeVisible();
        const box = (await handle(page, "Coffee").boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
    });

    test("elements made with createElement work too", async ({ page }) => {
        await page.evaluate(() => {
            const list = document.createElement("pap-drag-list");
            list.id = "made";
            for (const name of ["A", "B"])
            {
                const item = document.createElement("pap-drag-list-item");
                item.textContent = name;
                list.append(item);
            }
            document.body.prepend(list);
        });

        await handle(page, "A").click();
        await handle(page, "B").click();
        expect(await order(page, "made")).toEqual(["B", "A"]);
    });

    test("labels and announcements are translated", async ({ page }) => {
        await page.evaluate(() => window.translator.change({
            id: "sv",
            meta: { language: "sv", region: "SE" },
            translations: { "drag-list": { handle: "Flytta {item}", lifted: "{item} lyft, {position} av {total}" } },
        }));

        const button = page.getByRole("button", { name: "Flytta Coffee", exact: true });
        await button.click();
        await expect(page.getByRole("status").filter({ hasText: "Coffee lyft, 1 av 4" })).toHaveCount(1);
    });
});

test.describe("pointer", () => {
    test("dragging a handle moves the item, and the order stays until the drop", async ({ page }) => {
        const toast = await center(page, "Toast");
        await dragTo(page, "Coffee", toast.x, toast.y + 5);

        await expect(indicator(page)).toBeVisible();
        expect(await lifted(page)).toEqual(["Coffee"]);
        expect(await order(page)).toEqual(["Coffee", "Porridge", "Juice", "Toast"]);

        await page.mouse.up();
        expect(await order(page)).toEqual(["Porridge", "Juice", "Toast", "Coffee"]);
        expect(await reorders(page)).toEqual([{ list: "base", item: "Coffee", from: 0, to: 3 }]);
        expect(await lifted(page)).toEqual([]);
        await expect(indicator(page)).toBeHidden();
    });

    test("the others make room where it would land, and take it back", async ({ page }) => {
        const top = async (name: string) => Math.round((await handle(page, name).boundingBox())!.y);
        const before = { porridge: await top("Porridge"), juice: await top("Juice"), toast: await top("Toast") };
        const coffee = await center(page, "Coffee");
        const juice = await center(page, "Juice");

        await dragTo(page, "Coffee", juice.x, juice.y + 5);
        await expect.poll(() => top("Porridge")).toBe(Math.round(coffee.y - 20));
        await expect.poll(async () => Math.abs(await top("Juice") - before.porridge)).toBeLessThanOrEqual(1);
        expect(await top("Toast")).toBe(before.toast);

        await page.mouse.move(coffee.x, coffee.y, { steps: 3 });
        await expect.poll(() => top("Juice")).toBe(before.juice);
        await page.mouse.up();
    });

    test("switches when the item is halfway to the next place, wherever it's held", async ({ page }) => {
        const coffee = await center(page, "Coffee");
        const half = ((await center(page, "Porridge")).y - coffee.y) / 2;
        const target = () => page.evaluate(() => (document.getElementById("base") as any).lift.to);

        for (const grab of [-15, 0, 15])
        {
            await center(page, "Coffee");
            await page.mouse.move(coffee.x, coffee.y + grab);
            await page.mouse.down();
            for (const [distance, place] of [[half - 4, 0], [half + 4, 1], [half - 4, 0]])
            {
                await page.mouse.move(coffee.x, coffee.y + grab + distance, { steps: 3 });
                await expect.poll(target).toBe(place);
            }
            await page.mouse.up();
        }
        expect(await reorders(page)).toEqual([]);
    });

    test("dragging up", async ({ page }) => {
        const coffee = await center(page, "Coffee");
        await dragTo(page, "Juice", coffee.x, coffee.y - 5);
        await page.mouse.up();
        expect(await order(page)).toEqual(["Juice", "Coffee", "Porridge", "Toast"]);
    });

    test("it's the same element afterwards, not a copy", async ({ page }) => {
        await page.evaluate(() => window.marker = (document.getElementById("base") as any).items[0]);
        const juice = await center(page, "Juice");
        await dragTo(page, "Coffee", juice.x, juice.y + 5);
        await page.mouse.up();
        expect(await page.evaluate(() => (document.getElementById("base") as any).items[2] === window.marker && window.marker.style.translate === "")).toBe(true);
    });

    test("Escape, letting go far outside, and dragging back all leave the order", async ({ page }) => {
        const coffee = await center(page, "Coffee");
        const juice = await center(page, "Juice");

        await dragTo(page, "Coffee", juice.x, juice.y + 5);
        await page.keyboard.press("Escape");
        await page.mouse.up();
        expect(await lifted(page)).toEqual([]); // letting go after Escape isn't a click

        const list = (await page.locator("#base").boundingBox())!;
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.evaluate(() => document.getElementById("base")!.style.width = "400px");
        await dragTo(page, "Coffee", list.x + 700, juice.y + 5);
        await page.mouse.up();

        await dragTo(page, "Coffee", juice.x, juice.y + 5);
        await page.mouse.move(coffee.x, coffee.y, { steps: 3 });
        await page.mouse.up();

        expect(await order(page)).toEqual(["Coffee", "Porridge", "Juice", "Toast"]);
        expect(await reorders(page)).toEqual([]);
        expect(await lifted(page)).toEqual([]);
    });

    test("scrolls when dragging to the edge", async ({ page }) => {
        await page.locator("#long").scrollIntoViewIfNeeded();
        const box = (await page.locator("#long").boundingBox())!;
        await dragTo(page, "Row 1", box.x + 20, box.y + box.height - 4);
        await expect.poll(() => page.evaluate(() => {
            const list = document.getElementById("long")!;
            return list.scrollTop + list.clientHeight >= list.scrollHeight - 2;
        }), { timeout: 15000 }).toBe(true);
        await page.mouse.up();
        expect((await order(page, "long")).indexOf("Row 1")).toBeGreaterThan(25);
    });
});

test.describe("single clicks", () => {
    test("click a handle, then the item whose place it takes", async ({ page }) => {
        await handle(page, "Coffee").click();
        await expect(handle(page, "Coffee")).toHaveAttribute("aria-pressed", "true");
        await page.getByText("Juice").click();
        expect(await order(page)).toEqual(["Porridge", "Juice", "Coffee", "Toast"]);

        await handle(page, "Toast").click();
        await handle(page, "Porridge").click();
        expect(await order(page)).toEqual(["Toast", "Porridge", "Juice", "Coffee"]);
    });

    test("a link in the chosen item isn't followed, and works otherwise", async ({ page }) => {
        await handle(page, "Coffee").click();
        await page.getByRole("link", { name: "cinnamon" }).click();
        expect(await order(page)).toEqual(["Porridge", "Coffee", "Juice", "Toast"]);
        expect(page.url()).not.toContain("#clicked");

        await page.getByRole("link", { name: "cinnamon" }).click();
        expect(page.url()).toContain("#clicked");
    });

    test("the same handle puts it down, a click outside cancels", async ({ page }) => {
        await handle(page, "Coffee").click();
        await handle(page, "Coffee").click();
        expect(await lifted(page)).toEqual([]);

        await handle(page, "Coffee").click();
        await page.mouse.click(5, (await page.locator("#outside").boundingBox())!.y);
        expect(await lifted(page)).toEqual([]);
        expect(await reorders(page)).toEqual([]);
    });
});

test.describe("keyboard", () => {
    test("Space lifts, arrows move, Space drops, with focus and announcements following", async ({ page }) => {
        const status = (text: string) => page.getByRole("status").filter({ hasText: text });

        await handle(page, "Coffee").focus();
        await page.keyboard.press("Space");
        await expect(status("Coffee lifted, 1 of 4")).toHaveCount(1);

        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("ArrowDown");
        await expect(status("Coffee, 3 of 4")).toHaveCount(1);
        expect(await order(page)).toEqual(["Coffee", "Porridge", "Juice", "Toast"]);

        await page.keyboard.press("Space");
        expect(await order(page)).toEqual(["Porridge", "Juice", "Coffee", "Toast"]);
        await expect(handle(page, "Coffee")).toBeFocused();
        await expect(status("Coffee dropped, 3 of 4")).toHaveCount(1);
    });

    test("Enter works like Space, Home and End go to the ends", async ({ page }) => {
        await handle(page, "Juice").focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Home");
        await page.keyboard.press("ArrowUp");
        await page.keyboard.press("Enter");
        expect(await order(page)).toEqual(["Juice", "Coffee", "Porridge", "Toast"]);

        await page.keyboard.press("Enter");
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
        expect(await order(page)).toEqual(["Coffee", "Porridge", "Toast", "Juice"]);
    });

    test("Escape and leaving with Tab cancel", async ({ page }) => {
        await handle(page, "Coffee").focus();
        for (const key of ["Escape", "Tab"])
        {
            await page.keyboard.press("Space");
            await page.keyboard.press("End");
            await page.keyboard.press(key);
            await expect(page.getByRole("status").filter({ hasText: "Move cancelled. Coffee, 1 of 4" })).toHaveCount(1);
            expect(await lifted(page)).toEqual([]);
        }
        await expect(handle(page, "Coffee")).not.toBeFocused();
        expect(await reorders(page)).toEqual([]);
    });
});

test.describe("rules", () => {
    test("a prevented reorder leaves the DOM to the listener", async ({ page }) => {
        await page.evaluate(() => document.getElementById("base")!.addEventListener("reorder", e => e.preventDefault()));
        await handle(page, "Coffee").click();
        await page.getByText("Juice").click();
        expect(await order(page)).toEqual(["Coffee", "Porridge", "Juice", "Toast"]);
        expect(await reorders(page)).toEqual([{ list: "base", item: "Coffee", from: 0, to: 2 }]);
        await expect(page.getByRole("status").filter({ hasText: "Move cancelled" })).toHaveCount(1);
    });

    test("a disabled item stays put but can be passed", async ({ page }) => {
        await expect(handle(page, "Locked")).toBeDisabled();
        await handle(page, "Free").click();
        await page.getByText("Locked").click();
        expect(await order(page, "partly")).toEqual(["Free", "Locked"]);
    });

    test("disabling the list cancels and locks every handle", async ({ page }) => {
        await handle(page, "Coffee").click();
        await page.evaluate(() => (document.getElementById("base") as any).disabled = true);
        expect(await lifted(page)).toEqual([]);
        await expect(handle(page, "Coffee")).toBeDisabled();
        await page.evaluate(() => (document.getElementById("base") as any).disabled = false);
        await expect(handle(page, "Coffee")).toBeEnabled();
    });

    test("a nested list sorts on its own", async ({ page }) => {
        await handle(page, "Inner A").click();
        await handle(page, "Inner B").click();
        expect(await order(page, "inner")).toEqual(["Inner B", "Inner A"]);

        // a click inside the nested list is a click on the outer item
        await handle(page, "Two").click();
        await handle(page, "Inner A").click();
        expect(await order(page, "nested")).toEqual(["Two", "One"]);
        expect(await order(page, "inner")).toEqual(["Inner B", "Inner A"]);
    });

    test("items added or removed while one is lifted", async ({ page }) => {
        await handle(page, "Juice").click();
        await page.evaluate(() => (document.getElementById("base") as any).items[0].remove());
        await handle(page, "Porridge").click();
        expect(await order(page)).toEqual(["Juice", "Porridge", "Toast"]);

        await handle(page, "Juice").click();
        await page.evaluate(() => (document.getElementById("base") as any).items[0].remove());
        expect(await lifted(page)).toEqual([]);
        await handle(page, "Toast").click();
        expect(await lifted(page)).toEqual(["Toast"]);
    });

    test("removing the list mid-drag lets go of everything", async ({ page }) => {
        const juice = await center(page, "Juice");
        await dragTo(page, "Coffee", juice.x, juice.y + 5);
        await page.evaluate(() => {
            const list = document.getElementById("base")!;
            list.remove();
            document.body.prepend(list);
        });
        await page.mouse.up();
        expect(await order(page)).toEqual(["Coffee", "Porridge", "Juice", "Toast"]);
        expect(await lifted(page)).toEqual([]);

        await handle(page, "Coffee").click();
        await page.getByText("Juice").click();
        expect(await order(page)).toEqual(["Porridge", "Juice", "Coffee", "Toast"]);
    });
});

test.describe("touch", () => {
    test.skip(({ browserName }) => browserName !== "chromium", "touch points are sent over CDP");
    test.use({ hasTouch: true });

    test("dragging a handle with a finger", async ({ page }) => {
        const client = await page.context().newCDPSession(page);
        const coffee = await center(page, "Coffee");
        const juice = await center(page, "Juice");
        const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
            client.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: coffee.x, y }] });

        await touch("touchStart", coffee.y);
        for (let i = 1; i <= 6; i++) await touch("touchMove", coffee.y + (juice.y + 5 - coffee.y) * i / 6);
        await touch("touchEnd");
        expect(await order(page)).toEqual(["Porridge", "Juice", "Coffee", "Toast"]);
    });
});
