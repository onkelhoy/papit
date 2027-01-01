import { test, expect, type Page } from '@playwright/test';

/** Distance from the bottom of the tablist to the top of a panel. */
const gap = (page: Page, id: string, value: string) => page.evaluate(([id, value]) => {
    const tabs = document.getElementById(id)!;
    const tablist = tabs.shadowRoot!.querySelector('[part="tablist"]')!;
    const panel = tabs.querySelector(`pap-tabpanel[value="${value}"]`)!;
    return Math.abs(panel.getBoundingClientRect().top - tablist.getBoundingClientRect().bottom);
}, [id, value]);

const scrollTo = (page: Page, top: number) => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), top);

/** Every value the tabs had while `target` scrolled from start to end in small steps. */
const sweep = (page: Page, id: string, target: string) => page.evaluate(async ([id, target]) => {
    const tabs = document.getElementById(id) as any;
    const scroller = target === 'page' ? document.scrollingElement! : document.getElementById(target)!;
    const seen = [tabs.value];
    tabs.addEventListener('change', () => seen.push(tabs.value));

    const range = scroller.scrollHeight - scroller.clientHeight;
    for (let i = 1; i <= 60; i++)
    {
        scroller.scrollTop = range * i / 60;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    return seen;
}, [id, target]);

const addBox = (page: Page) => page.evaluate(async () => {
    document.body.prepend(document.querySelector('template')!.content.cloneNode(true));
    await new Promise(r => setTimeout(r, 200));
});

test.describe('@papit/tabs scroll mode', () => {
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('tests/scroll/');
        await expect(page.locator('#page pap-tab[value="a"]')).toHaveAttribute('aria-selected', 'true');
    });

    test('shows every panel and leaves the page where it is', async ({ page }) => {
        for (const panel of await page.locator('#page pap-tabpanel').all()) await expect(panel).toBeVisible();
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

    test('scrolling the page selects the tab, down and up', async ({ page }) => {
        await scrollTo(page, 1400);
        await expect(page.locator('#page pap-tab[value="b"]')).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#page pap-tab[value="a"]')).toHaveAttribute('aria-selected', 'false');
        await expect(page.locator('#page pap-tab[value="b"]')).toBeInViewport();

        await scrollTo(page, 0);
        await expect(page.locator('#page pap-tab[value="a"]')).toHaveAttribute('aria-selected', 'true');
    });

    test('a scroll right after it is added counts too, like the one a reload restores', async ({ page }) => {
        await page.evaluate(() => {
            const tabs = document.getElementById('page')!;
            const fresh = tabs.cloneNode(true) as HTMLElement;
            fresh.removeAttribute('value');
            tabs.replaceWith(fresh);
            window.scrollTo({ top: 1400, behavior: 'instant' });
        });
        await expect(page.locator('#page pap-tab[value="b"]')).toHaveAttribute('aria-selected', 'true');
    });

    test('scrolling passes every tab in order, also short panels at the end', async ({ page }) => {
        expect(await sweep(page, 'page', 'page')).toEqual(['a', 'b', 'c', 'd']);
    });

    test('a click scrolls to the panel, and again when it is scrolled half past', async ({ page }) => {
        await page.locator('#page pap-tab[value="b"]').click();
        await expect.poll(() => gap(page, 'page', 'b')).toBeLessThan(2);

        await page.waitForTimeout(300);
        await scrollTo(page, 1600);
        await expect.poll(() => gap(page, 'page', 'b')).toBeGreaterThan(100);
        await page.locator('#page pap-tab[value="b"]').click();
        await expect.poll(() => gap(page, 'page', 'b')).toBeLessThan(2);
    });

    test('a clicked tab stays selected when its panel cannot reach the top', async ({ page }) => {
        await page.locator('#page pap-tab[value="c"]').click();
        await page.waitForTimeout(400);
        await expect(page.locator('#page pap-tab[value="c"]')).toHaveAttribute('aria-selected', 'true');
    });

    test('a smooth scroll does not select the tabs it passes', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const seen = await page.evaluate(async () => {
            const tabs = document.getElementById('page') as any;
            const seen: string[] = [];
            tabs.addEventListener('change', () => seen.push(tabs.value));
            tabs.value = 'd';
            await new Promise(r => setTimeout(r, 1800));
            return { seen, y: window.scrollY };
        });
        expect(seen.seen).toEqual(['d']);
        expect(seen.y).toBeGreaterThan(1000);
    });

    test('keyboard focus enters on the tab scrolled to, and arrows go on from there', async ({ page }) => {
        await scrollTo(page, 1400);
        await expect(page.locator('#page pap-tab[value="b"]')).toHaveAttribute('aria-selected', 'true');

        await page.evaluate(() => (document.getElementById('page')!.shadowRoot!.querySelector('[part="tablist"]') as HTMLElement).focus());
        await expect(page.locator('#page pap-tab[value="b"]')).toBeFocused();
        expect(await page.evaluate(() => window.scrollY)).toBe(1400);

        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#page pap-tab[value="a"]')).toBeFocused();
        await expect.poll(() => gap(page, 'page', 'a')).toBeLessThan(2);
    });

    test('follows the element that scrolls it, and only that one', async ({ page }) => {
        await addBox(page);
        expect(await sweep(page, 'boxed', 'box')).toEqual(['a', 'b', 'c', 'd', 'e']);

        await page.evaluate(() => { document.getElementById('box')!.scrollTop = 0; });
        await expect(page.locator('#boxed pap-tab[value="a"]')).toHaveAttribute('aria-selected', 'true');
        await scrollTo(page, 100);
        await page.waitForTimeout(100);
        await expect(page.locator('#boxed pap-tab[value="a"]')).toHaveAttribute('aria-selected', 'true');
    });

    test('works vertically, with the panels below each other', async ({ page }) => {
        await page.evaluate(() => document.getElementById('page')!.setAttribute('aria-orientation', 'vertical'));
        const [a, b] = await page.evaluate(() => Array.from(document.querySelectorAll('#page pap-tabpanel')).map(p => p.getBoundingClientRect().top));
        expect(b - a).toBeCloseTo(1000, 0);

        await scrollTo(page, 1400);
        await expect(page.locator('#page pap-tab[value="b"]')).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#page pap-tab[value="b"]')).toBeInViewport();
    });

    test('back in default mode only the selected panel shows', async ({ page }) => {
        await page.evaluate(() => { (document.getElementById('page') as any).mode = 'default'; });
        await expect(page.locator('#page pap-tabpanel[value="a"]')).toBeVisible();
        await expect(page.locator('#page pap-tabpanel[value="b"]')).toBeHidden();
    });
});
