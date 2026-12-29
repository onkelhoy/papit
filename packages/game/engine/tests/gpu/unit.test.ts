import { test, expect } from '@playwright/test';

declare global {
  interface Window {
    test: any;
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('tests/gpu/');
  await page.waitForFunction(() => window.test);
  test.skip(!await page.evaluate(() => window.test.supported), "no WebGPU adapter in this browser");
});

test.describe("@papit/game-engine WebGPU layer", () => {
  test('objects draw through the camera, the nearest in front', async ({ page }) => {
    const color = await page.evaluate(async () => {
      const { create, frame, Square } = window.test;
      const { engine, assets, setup } = create();
      await setup;
      engine.add(new Square(assets, [0, 1, 0, 1])).position.z = 1;
      engine.add(new Square(assets, [1, 0, 0, 1])).position.z = -1;
      return frame(engine);
    });
    expect(color).toEqual([0, 255, 0, 255]);
  });

  test('before setup is done nothing draws, and the game runs on', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { create, Square } = window.test;
      const { engine, layer, assets, setup } = create();
      const square = engine.add(new Square(assets, [1, 1, 1, 1]));
      engine.start();
      const before = [layer.drawable, square.draws, engine.frame];
      await setup;
      await new Promise(resolve => setTimeout(resolve, 200));
      return { before, drawable: layer.drawable, drew: square.draws > 0 };
    });
    expect(result).toEqual({ before: [false, 0, 1], drawable: true, drew: true });
  });

  test('using the device too early says what to do', async ({ page }) => {
    const message = await page.evaluate(() => {
      try { return window.test.create().layer.device && ""; }
      catch (error: any) { return error.message; }
    });
    expect(message).toContain("setup()");
  });

  test('a lost device runs setup again and keeps drawing', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { create, frame, Square } = window.test;
      const { engine, layer, assets, setup } = create();
      await setup;
      engine.add(new Square(assets, [0, 0, 1, 1]));
      await frame(engine);

      const { device } = layer;
      device.destroy();
      await device.lost;
      while (!layer.drawable) await new Promise(resolve => setTimeout(resolve, 20));
      return { color: await frame(engine), setups: assets.setups, replaced: layer.device !== device };
    });
    expect(result).toEqual({ color: [0, 0, 255, 255], setups: 2, replaced: true });
  });

  test('works next to a 2D layer, and the loop callback can draw', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const { create, frame, Square } = window.test;
      const { engine, layer, assets, setup } = create({ name: "flat", query: "#flat" });
      await setup;
      const square = new Square(assets, [1, 0, 1, 1]);
      layer.setting.callbacks.push(() => square.render(layer));
      layer.setting.callbacks.push(() => engine.layers.flat.ctx.fillRect(0, 0, 500, 500));
      return { gpu: await frame(engine), flat: await frame(engine, engine.layers.flat.element) };
    });
    expect(result).toEqual({ gpu: [255, 0, 255, 255], flat: [0, 0, 0, 255] });
  });

  test('the camera uses the depth range of its layer', async ({ page }) => {
    const depths = await page.evaluate(() => {
      const { Camera, GameEngine } = window.test;
      const engine = new GameEngine({ name: "gpu", query: "#gpu", type: "webgpu" }, { name: "gl", query: "#gl", type: "webgl2" });
      return ["perspective", "orthographic"].flatMap(projection => ["gpu", "gl"].map(name => {
        engine.layers[name].camera = new Camera({ projection, near: 1, far: 10 });
        const m = engine.layers[name].camera.projectionMatrix;
        return [1, 10].map(z => (m[10] * -z + m[14]) / (m[11] * -z + m[15]) + 0);
      }));
    });
    const expected = [[0, 1], [-1, 1], [0, 1], [-1, 1]];
    depths.forEach((pair, i) => pair.forEach((depth, k) => expect(depth).toBeCloseTo(expected[i][k], 5)));
  });
});
