import { test, expect } from '@playwright/test';

test("can be imported", async ({ page }) => {
    await page.goto('tests/session/');
    expect(await page.evaluate(async () => Object.keys(await import("VARIABLE_SCOPE/session")))).toContain("Session");
});
