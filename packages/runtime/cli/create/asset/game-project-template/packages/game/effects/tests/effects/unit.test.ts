import { test, expect } from '@playwright/test';

test("can be imported", async ({ page }) => {
    await page.goto('tests/effects/');
    expect(await page.evaluate(async () => Object.keys(await import("VARIABLE_SCOPE/effects")))).toContain("Effects");
});
