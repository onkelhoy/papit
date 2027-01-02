import { test, expect, type Page } from '@playwright/test';

const button = (page: Page) => page.getByTestId("base-target").getByRole("button");
const theme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute("data-theme"));
const value = (page: Page) => page.getByTestId("base-target").evaluate((el: any) => el.value);

for (const scheme of ["light", "dark"] as const)
{
  const opposite = scheme === "light" ? "dark" : "light";

  test.describe(`@papit/theme-picker on a ${scheme} system`, () => {
    test.use({ colorScheme: scheme });

    test("starts at system, then only switches between light and dark", async ({ page }) => {
      await page.goto('tests/theme-picker/');
      await expect(button(page)).toHaveAccessibleName(`Switch to ${opposite}`);
      expect(await value(page)).toBe("system");
      expect(await theme(page)).toBeNull();

      for (const next of [opposite, scheme, opposite])
      {
        await button(page).click();
        await expect.poll(() => theme(page)).toBe(next);
        expect(await value(page)).toBe(next);
        await expect(button(page)).toHaveAccessibleName(`Switch to ${next === "light" ? "dark" : "light"}`);
      }
    });
  });
}

test.describe("@papit/theme-picker", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('tests/theme-picker/');
    await expect(button(page)).toHaveCount(1);
  });

  test("system follows the OS until something is picked", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(button(page)).toHaveAccessibleName("Switch to light");
    await button(page).click();
    await expect.poll(() => theme(page)).toBe("light");
    await page.emulateMedia({ colorScheme: "light" });
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await theme(page)).toBe("light");
  });

  test("the keyboard switches once per press", async ({ page }) => {
    await button(page).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => theme(page)).toBe("dark");
    await page.keyboard.press("Space");
    await expect.poll(() => theme(page)).toBe("light");
  });

  test("the reveal starts in the middle of the button", async ({ page }) => {
    await page.getByTestId("base-target").evaluate(el => { el.style.cssText = "position: fixed; top: 200px; left: 300px"; });
    const box = (await button(page).boundingBox())!;
    await button(page).click();
    await expect.poll(() => theme(page)).toBe("dark");

    const supported = await page.evaluate(() => "startViewTransition" in document);
    test.skip(!supported, "no view transitions here");
    const [x, y] = await page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-transition-location").split(" ").map(parseFloat));
    expect(Math.abs(x - (box.x + box.width / 2))).toBeLessThan(1);
    expect(Math.abs(y - (box.y + box.height / 2))).toBeLessThan(1);
  });

  test("follows a theme set by something else", async ({ page }) => {
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await expect(button(page)).toHaveAccessibleName("Switch to light");
    expect(await value(page)).toBe("dark");
  });

  test('tooltip opens when the button is focused and closes on blur', async ({ page }) => {
    const tooltip = page.getByTestId("base-target").locator("pap-tooltip");

    await page.keyboard.press("Tab");
    await expect.poll(() => tooltip.evaluate((el: any) => el.open), { timeout: 3000 }).toBe(true);

    await button(page).blur();
    await expect.poll(() => tooltip.evaluate((el: any) => el.open)).toBe(false);
  });
});
