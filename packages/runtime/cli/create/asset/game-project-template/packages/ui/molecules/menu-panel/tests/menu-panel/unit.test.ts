import { test, expect } from '@playwright/test';

test("available in DOM", async ({ page }) => {
    await page.goto('tests/menu-panel/');
    await expect(page.locator("game-menu-panel")).toHaveCount(1);
});
