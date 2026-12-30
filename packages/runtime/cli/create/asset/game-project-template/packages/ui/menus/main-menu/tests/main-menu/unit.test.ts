import { test, expect } from '@playwright/test';

test("available in DOM", async ({ page }) => {
    await page.goto('tests/main-menu/');
    await expect(page.locator("game-main-menu")).toHaveCount(1);
});
