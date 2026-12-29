import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Navigate to your test page
  await page.goto('tests/confetti/');
});

declare global {
  interface Window {
    EVENT_EMITTED: any;
  }
}

test.describe("@papit/confetti unit tests", () => {
  test('available in DOM', async ({ page }) => {
    // Interact with your component and make assertions
    const component = await page.$('pap-confetti');
    expect(component).not.toBeNull();
  });

  test('a new burst stops the sounds of the one before', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).starts = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        // the unlock blip is a single sample
        if (this.buffer && this.buffer.length > 1)
        {
          (window as any).starts.push(this);
          const stop = this.stop;
          this.stop = (...args) => { (this as any).stopped = true; stop.apply(this, args); };
        }
        return start.apply(this, args);
      };
    });
    const loaded = Promise.all(["pop", "yay", "horn"].map(name => page.waitForResponse(response => response.url().endsWith(name + ".mp3") && response.ok())));
    await page.reload();
    await loaded;

    await page.evaluate(() => {
      const confetti = document.querySelector<any>("pap-confetti");
      document.body.addEventListener("click", () => confetti.play({ amount: 5 }));
    });
    // a burst is silent until its sounds are decoded
    await expect(async () => {
      await page.locator("body").click({ position: { x: 5, y: 5 } });
      expect(await page.evaluate(() => (window as any).starts.length)).toBeGreaterThan(0);
    }).toPass({ timeout: 5000 });

    // the fade ends on the audio clock, which stands still in Firefox without a sound device
    const running = await page.evaluate(async () => {
      const { context } = (window as any).starts[0];
      const before = context.currentTime;
      await new Promise(resolve => setTimeout(resolve, 1000));
      return context.currentTime > before;
    });
    test.skip(!running, "no sound device: the audio clock doesn't run");

    await expect(async () => {
      await page.evaluate(() => { (window as any).starts = []; });
      await page.locator("body").click({ position: { x: 5, y: 5 } });
      await page.locator("body").click({ position: { x: 5, y: 5 } });
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => (window as any).starts.map((source: any) => !!source.stopped))).toEqual([true, true, true, false, false, false]);
    }).toPass({ timeout: 5000 });
  });
});

test.describe.skip("helpers", () => {
  test("wait for event : enter press", async ({ page }) => {
    const target = page.getByTestId("base-target");
    await page.evaluate(() => {
      window.EVENT_EMITTED = null;
      const target = document.querySelector<HTMLElement>("*[data-testid='base-target']");
      if (!target) return;

      target.addEventListener("event-name", () => {
        window.EVENT_EMITTED = true;
      });

      target.focus();
      target.dispatchEvent(new KeyboardEvent("up", { key: "Enter" }));
      // enter is tricky to capture so we make sure to dispatch inside evalute
    });

    await target.focus();
    await target.press("Enter");

    expect(await page.evaluate(() => window.EVENT_EMITTED)).toBeTruthy();
  });

  test("should submit a form", async ({ page }) => {
    // NOTE this requires in main.js you have form.onsubmit = (e) => { e.preventDefault() }
    // setting this in evaluate did not work.. (maybe with page.evalute)

    await page.getByTestId("a").fill("hello");
    await page.getByTestId("submit").click();

    const results = await page.evaluate(() => {
      const form = document.querySelector("form");
      if (!form) return null;

      const formdata = new FormData(form);
      return {
        a: formdata.get("a"),
        b: formdata.get("b"),
      }
    });

    expect(results).not.toBe(null);
    expect(results).toMatchObject({
      a: "hello",
      b: "value",
    });
  });
});