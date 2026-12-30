# papIT
When you can't fix it, then pap it. Creating things for the web should be easy, so this is everything I needed for that, built from scratch and kept in one place.

```html
<style>
    .terminal { margin: 0; padding: var(--space-5); overflow-x: auto; border-radius: var(--radius-medium); background: oklch(21% 0.012 70); color: oklch(95% 0.01 70); font-size: 0.875rem; line-height: 1.9; text-align: start }
    .terminal i { color: #efa527; font-style: normal }
    .numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: var(--space-4); text-align: center }
    .numbers strong { display: block; font-size: 3.5rem; line-height: 1.1; letter-spacing: -0.03em }
    .numbers span { color: var(--text-secondary); font-size: 0.875rem }
    .keyboard { display: grid; gap: var(--space-5) }
    .keyboard label { display: flex; align-items: center; justify-content: space-between; gap: var(--space-5) }
    .projects { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: var(--space-3) }
    .projects a { display: grid; align-content: start; gap: var(--space-1); padding: var(--space-4); border: 1px solid color-mix(in srgb, currentColor 14%, transparent); border-radius: var(--radius-medium); background: var(--background-light); color: var(--text); text-decoration: none }
    .projects a:hover, .projects a:focus-visible { border-color: #efa527 }
    .projects span { color: var(--text-secondary); font-size: 0.875rem; line-height: 1.5 }
</style>
<pre class="terminal fill" tabindex="0"><i>$</i> npm create @papit -- --project
<i>$</i> npm start
<i>$</i> npm test</pre>
<pap-button size="large" href="#/overview">See every package</pap-button>
```

## Everything close together
Documentation, tests and development belong in the same place. I don't like having them apart, because that's when they stop agreeing with each other.

So a package carries its own docs, demos, translations and tests, and this site is made from exactly those files.
```html
<pap-treeview aria-label="Files of a package"><pap-treeitem aria-expanded="true">switch<pap-treeitem aria-expanded="true">src<pap-treeitem>component.ts</pap-treeitem></pap-treeitem><pap-treeitem aria-expanded="true">tests<pap-treeitem>unit.test.ts</pap-treeitem></pap-treeitem><pap-treeitem aria-expanded="true">views<pap-treeitem>showcase.md</pap-treeitem></pap-treeitem><pap-treeitem>README.md</pap-treeitem></pap-treeitem></pap-treeview>
```

## Zero dependencies, because hacks
Every package you install is a stranger's code in your project, and it only takes one of them getting hacked. So the components, the router, the translations and the math are all written here.

A few development tools do lean on something from outside, like TypeScript and esbuild. None of that ends up in your page.
```html
<div class="numbers fill">
    <div><strong>{packages}</strong><span>packages</span></div>
    <div><strong>{components}</strong><span>components</span></div>
    <div><strong>0</strong><span>strangers in your page</span></div>
</div>
```

## For everyone, keyboard included
WCAG is the goal for every component, and the [WAI-ARIA patterns](https://www.w3.org/WAI/ARIA/apg/patterns/) are the recipe. 16 components follow one of them, with the roles and the keys people already know.

Put the mouse away and try these with tab, space and the arrow keys.
```html
<div class="keyboard fill">
    <pap-tabs aria-label="Try the arrow keys"><pap-tab value="one">Left</pap-tab><pap-tab value="two">And</pap-tab><pap-tab value="three">Right</pap-tab><pap-tabpanel value="one"><p>The arrow keys move between the tabs.</p></pap-tabpanel><pap-tabpanel value="two"><p>Home and End jump to the first and the last.</p></pap-tabpanel><pap-tabpanel value="three"><p>And one more press goes around to the start.</p></pap-tabpanel></pap-tabs>
    <label>Space flips this one <pap-switch aria-label="Space flips this one"></pap-switch></label>
</div>
```

## Tests first, then trust
A small test says what something should do before it exists. After that I can change anything, and find out in seconds if I broke it.

Components are tested in the engines behind Chrome, Firefox and Safari.
```html
<pre class="terminal fill" tabindex="0"><i>test</i>("space turns it on", async ({ page }) => {
    const toggle = page.getByRole("switch");
    await toggle.press("Space");
    await <i>expect</i>(toggle).toBeChecked();
});</pre>
```

## No server to look after
This whole site is plain files on GitHub Pages. Merge to main and it builds itself from the packages, demos included.

The same tools are there for your project: [create](#/cli/create) collects the pages and [static](#/cli/static) publishes them.

## Made with papIT
Things that are out there and use it. More to come.
```html
<div class="projects fill">
    <a href="https://onkelhoy.github.io/papshooter/" target="_blank" rel="noopener"><strong>papshooter</strong><span>A fast shooter on one big cargo ship.</span></a>
    <a href="https://onkelhoy.github.io/arrow-warfare/" target="_blank" rel="noopener"><strong>Arrow Warfare</strong><span>First person archery with friends, on your phone.</span></a>
    <a href="https://onkelhoy.github.io/CowboyGame/" target="_blank" rel="noopener"><strong>Cowboy</strong><span>An online duel with one button. Hold to shoot.</span></a>
    <a href="https://onkelhoy.github.io/cards/" target="_blank" rel="noopener"><strong>Cards</strong><span>A deck of cards for everyone around the table.</span></a>
    <a href="https://onkelhoy.github.io/papchat/" target="_blank" rel="noopener"><strong>papchat</strong><span>Chat and calls straight between browsers.</span></a>
    <a href="https://onkelhoy.github.io/magic-of-vaxjo/" target="_blank" rel="noopener"><strong>Magic of Växjö</strong><span>A wizard academy in a real Swedish city.</span></a>
</div>
```
