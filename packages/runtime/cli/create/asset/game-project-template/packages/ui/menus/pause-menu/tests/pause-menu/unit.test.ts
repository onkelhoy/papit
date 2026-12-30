import { test, expect } from '@playwright/test';

test("available in DOM", async ({ page }) => {
    await page.goto('tests/pause-menu/');
    await expect(page.locator("game-pause-menu")).toHaveCount(1);
});
