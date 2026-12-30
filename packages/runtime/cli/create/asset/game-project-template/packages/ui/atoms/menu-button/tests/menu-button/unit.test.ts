import { test, expect } from '@playwright/test';

test("available in DOM", async ({ page }) => {
    await page.goto('tests/menu-button/');
    await expect(page.locator("game-menu-button")).toHaveCount(1);
});
