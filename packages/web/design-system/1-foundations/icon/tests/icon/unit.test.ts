import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Navigate to your test page
  await page.goto('tests/icon/');
});

declare global {
  interface Window {
    EVENT_EMITTED: any;
  }
}

test.describe("@papit/icon unit tests", () => {
  test('available in DOM', async ({ page }) => {
    // Interact with your component and make assertions
    const component = await page.$('pap-icon');
    expect(component).not.toBeNull();
  });

  test('an empty or null name renders nothing and does not throw', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));

    await page.getByTestId('base-target').evaluate(async (el: any) => {
      el.name = "";
      await new Promise(r => setTimeout(r, 50));
      el.name = null;
      await new Promise(r => setTimeout(r, 50));
    });

    expect(errors).toEqual([]);
    expect(await page.getByTestId('base-target').evaluate((el: any) => el.shadowRoot.querySelector('svg'))).toBeNull();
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

test.describe("@papit/icon fetched svg", () => {
  const load = async (page: any, body: string) => {
    await page.route("**/probe.svg", (route: any) => route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1 1" onload="window.ran = 1">${body}</svg>` }));
    return page.evaluate(async () => {
      const icon = document.createElement("pap-icon");
      icon.setAttribute("name", "/probe.svg");
      document.body.append(icon);
      await new Promise(resolve => setTimeout(resolve, 300));
      const svg = icon.shadowRoot!.querySelector("svg");
      return { ran: (window as any).ran ?? null, names: Array.from(svg!.querySelectorAll("*"), e => e.localName), html: svg!.outerHTML, attributes: [svg!, ...svg!.querySelectorAll("*")].flatMap(e => Array.from(e.attributes, a => a.name)), strays: icon.shadowRoot!.querySelectorAll("img").length };
    });
  };

  test("nothing in it runs", async ({ page }) => {
    const result = await load(page, `
      <script>window.ran = 2</script>
      <image href="x:" onerror="window.ran = 3"/>
      <foreignObject><img xmlns="http://www.w3.org/1999/xhtml" src="x:" onerror="window.ran = 4"/></foreignObject>
      <a xlink:href="javascript:window.ran = 5"><path d="M0 0"/></a>
      <use xlink:href=" java&#10;script:window.ran = 6"/>
      <!--><img src="x:" onerror="window.ran = 7">-->
      <desc><![CDATA[x><img src="x:" onerror="window.ran = 8">]]></desc>
      <path d="M0 0h1"/>`);
    expect(result.ran).toBeNull();
    expect(result.strays).toBe(0);
    expect(result.names).toEqual(["image", "use", "desc", "path"]);
    expect(result.attributes.filter(name => /^on|href$/.test(name))).toEqual(["href"]); // the image's
  });

  test("gradients, references and relative images stay", async ({ page }) => {
    const { html } = await load(page, `<defs><linearGradient id="g"><stop offset="0"/></linearGradient><filter id="f"><feBlend/></filter></defs><use href="#g"/><image href="data.svg"/><image href="data:image/png;base64,AA"/><rect fill="url(#g)" style="opacity: 1"/>`);
    for (const part of ["linearGradient", "feBlend", 'href="#g"', 'href="data.svg"', "data:image/png", "url(#g)", "opacity"]) expect(html).toContain(part);
  });
});
