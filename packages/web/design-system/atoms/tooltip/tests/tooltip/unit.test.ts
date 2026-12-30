import { test, expect, type Page } from '@playwright/test';

const tip = (page: Page) => page.locator("#tip");
const trigger = (page: Page) => page.locator("[popovertarget=tip]");

test.describe("@papit/tooltip unit tests", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('tests/tooltip/');
    });

    test("hover shows it, leaving hides it", async ({ page }) => {
        await trigger(page).hover();
        await expect(tip(page)).toBeVisible();
        await page.getByText("Other").hover();
        await expect(tip(page)).toBeHidden();
    });

    test("keyboard focus shows it, Escape hides it and keeps the focus", async ({ page }) => {
        // Safari on a Mac doesn't tab to buttons by default
        await trigger(page).focus();
        await expect(trigger(page)).toBeFocused();
        await expect(tip(page)).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(tip(page)).toBeHidden();
        await expect(trigger(page)).toBeFocused();
    });

    test("pressing the trigger hides it until the pointer comes back", async ({ page }) => {
        await page.getByText("Save", { exact: true }).hover();
        await expect(tip(page)).toBeVisible();
        await page.mouse.down();
        await page.mouse.up();
        await expect(tip(page)).toBeHidden();
        // moving on inside the trigger
        await page.getByText("now", { exact: true }).hover();
        await expect(tip(page)).toBeHidden();
        await page.getByText("Other").hover();
        await trigger(page).hover();
        await expect(tip(page)).toBeVisible();
    });
});

test("a tap doesn't show it", async ({ browser }) => {
    const page = await browser.newPage({ hasTouch: true });
    await page.goto('tests/tooltip/');
    await trigger(page).tap();
    await page.waitForTimeout(200);
    await expect(tip(page)).toBeHidden();
    await page.close();
});
