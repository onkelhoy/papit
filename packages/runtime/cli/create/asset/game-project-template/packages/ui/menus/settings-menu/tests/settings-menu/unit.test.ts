import { test, expect } from '@playwright/test';

test("available in DOM", async ({ page }) => {
    await page.goto('tests/settings-menu/');
    await expect(page.locator("game-settings-menu")).toHaveCount(1);
});
