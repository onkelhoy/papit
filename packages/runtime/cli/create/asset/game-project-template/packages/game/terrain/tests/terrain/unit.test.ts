import { test, expect } from '@playwright/test';

test("can be imported", async ({ page }) => {
    await page.goto('tests/terrain/');
    expect(await page.evaluate(async () => Object.keys(await import("VARIABLE_SCOPE/terrain")))).toContain("Terrain");
});
