One stylesheet with the colors, spacing and corners every papit component uses. Light and dark come with it.

```html
<style>
    .light { color-scheme: light }
    .dark { color-scheme: dark }
    .theme-pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-4) }
    .theme-card { display: grid; justify-items: start; gap: var(--space-3); padding: var(--space-5); border: 1px solid var(--background-dark); border-radius: var(--radius-medium); background: var(--background); color: var(--text) }
    .theme-card p { color: var(--text-secondary); font-size: 0.875rem }
    .theme-dots { display: flex; gap: var(--space-2) }
    .theme-dots i { width: var(--space-5); height: var(--space-5); border-radius: var(--radius-full) }
    .theme-swatches { display: grid; grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); gap: var(--space-4) }
    .theme-swatch { display: grid; grid-template-columns: 1fr 1fr; overflow: hidden; border: 1px solid color-mix(in srgb, currentColor 14%, transparent); border-radius: var(--radius-medium); background: var(--background-light) }
    .theme-swatch span { height: 5rem }
    .theme-swatch span:not(.dark) { color-scheme: light }
    .theme-swatch code { grid-column: 1 / -1; padding: var(--space-2) var(--space-3); font-size: 0.75rem }
    .theme-bars { display: grid; gap: var(--space-2) }
    .theme-bars div { display: flex; align-items: center; gap: var(--space-3) }
    .theme-bars code { width: 6rem; font-size: 0.75rem }
    .theme-bars i { height: var(--space-4); border-radius: var(--space-1); background: #efa527 }
    .theme-corners { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr)); gap: var(--space-4); text-align: center; font-size: 0.75rem }
    .theme-corners i { display: block; height: 5rem; margin-bottom: var(--space-2); border: 2px solid #efa527; background: color-mix(in srgb, #efa527 18%, transparent) }
</style>
<div class="theme-pair fill">
    <article class="theme-card light">
        <strong>Light</strong>
        <p>Same markup, same tokens.</p>
        <div class="theme-dots"><i style="background:var(--success)"></i><i style="background:var(--info)"></i><i style="background:var(--warning)"></i><i style="background:var(--error)"></i></div>
        <pap-button>Save</pap-button>
    </article>
    <article class="theme-card dark">
        <strong>Dark</strong>
        <p>Same markup, same tokens.</p>
        <div class="theme-dots"><i style="background:var(--success)"></i><i style="background:var(--info)"></i><i style="background:var(--warning)"></i><i style="background:var(--error)"></i></div>
        <pap-button>Save</pap-button>
    </article>
</div>
```

## Neutral first
Black, white and grays carry the page, so your own content and brand get the attention. The left half is light mode, the right half is dark.
```html
<div class="theme-swatches fill">
    <div class="theme-swatch"><span style="background:var(--primary)"></span><span class="dark" style="background:var(--primary)"></span><code>--primary</code></div>
    <div class="theme-swatch"><span style="background:var(--secondary)"></span><span class="dark" style="background:var(--secondary)"></span><code>--secondary</code></div>
    <div class="theme-swatch"><span style="background:var(--tertiary)"></span><span class="dark" style="background:var(--tertiary)"></span><code>--tertiary</code></div>
</div>
```

## Color with a meaning
Four colors say how something went. The hue stays the same in both modes, only the lightness moves to keep it readable.
```html
<div class="theme-swatches fill">
    <div class="theme-swatch"><span style="background:var(--success)"></span><span class="dark" style="background:var(--success)"></span><code>--success</code></div>
    <div class="theme-swatch"><span style="background:var(--info)"></span><span class="dark" style="background:var(--info)"></span><code>--info</code></div>
    <div class="theme-swatch"><span style="background:var(--warning)"></span><span class="dark" style="background:var(--warning)"></span><code>--warning</code></div>
    <div class="theme-swatch"><span style="background:var(--error)"></span><span class="dark" style="background:var(--error)"></span><code>--error</code></div>
</div>
```

## Depth in three steps
Light for what lies on top, the middle for the page and dark for borders and wells. That's enough to separate things without shadows.
```html
<div class="theme-swatches fill">
    <div class="theme-swatch"><span style="background:var(--background-light)"></span><span class="dark" style="background:var(--background-light)"></span><code>--background-light</code></div>
    <div class="theme-swatch"><span style="background:var(--background)"></span><span class="dark" style="background:var(--background)"></span><code>--background</code></div>
    <div class="theme-swatch"><span style="background:var(--background-dark)"></span><span class="dark" style="background:var(--background-dark)"></span><code>--background-dark</code></div>
</div>
```

## Everything on a 4 pixel grid
Each step is a multiple of one unit, up to 80 pixels. Change the base unit and every space and corner scales along.
```html
<div class="theme-bars fill">
    <div><code>--space-1</code><i style="width:var(--space-1)"></i></div>
    <div><code>--space-2</code><i style="width:var(--space-2)"></i></div>
    <div><code>--space-3</code><i style="width:var(--space-3)"></i></div>
    <div><code>--space-4</code><i style="width:var(--space-4)"></i></div>
    <div><code>--space-6</code><i style="width:var(--space-6)"></i></div>
    <div><code>--space-8</code><i style="width:var(--space-8)"></i></div>
    <div><code>--space-12</code><i style="width:var(--space-12)"></i></div>
    <div><code>--space-16</code><i style="width:var(--space-16)"></i></div>
    <div><code>--space-20</code><i style="width:var(--space-20)"></i></div>
</div>
```

## Four kinds of corners
From a small tag to a full pill.
```html
<div class="theme-corners fill">
    <div><i style="border-radius:var(--radius-small)"></i><code>--radius-small</code></div>
    <div><i style="border-radius:var(--radius-medium)"></i><code>--radius-medium</code></div>
    <div><i style="border-radius:var(--radius-large)"></i><code>--radius-large</code></div>
    <div><i style="border-radius:var(--radius-full)"></i><code>--radius-full</code></div>
</div>
```

## Make it yours
Override a token on the page or on one part of it, and every component inside follows. These buttons only got other colors.
```html
<div style="--primary:#efa527;--text-inverse:#2e1c00"><pap-button>Orange</pap-button> <pap-button variant="outline">Outline</pap-button></div>
<div style="--primary:light-dark(#0f766e,#5eead4)"><pap-button>Teal</pap-button> <pap-button variant="outline">Outline</pap-button></div>
<div style="--primary:light-dark(#7c3aed,#c4b5fd)"><pap-button>Violet</pap-button> <pap-button variant="outline">Outline</pap-button></div>
```
