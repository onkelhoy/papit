import { test, expect } from '@playwright/test';

test("can be imported", async ({ page }) => {
    await page.goto('tests/sound/');
    expect(await page.evaluate(async () => Object.keys(await import("VARIABLE_SCOPE/sound")))).toContain("Sound");
});
