# @property

A property that stays in sync with an attribute, and can draw the component again. All settings are in the [README](../../README.md#property-settings).

```ts
import { CustomElement, html, property } from "@papit/web-component";

class MyPrice extends CustomElement {
    @property({ type: Number, rerender: true }) amount = 0;
    @property({ attribute: "currency-code", rerender: true }) currency = "SEK";
    @property({ attribute: false }) history: number[] = [];

    render() {
        return html`<p>${this.amount} ${this.currency}</p>`;
    }
}
```

## Attributes

`type` decides how the text is read:

| `type` | Read | Written |
| --- | --- | --- |
| none or `String` | As it is | As it is |
| `Number` | `Number(text)` | As text |
| `Boolean` | `false`, `f` and `0` are false, everything else is true, also `""` | `"true"`, or removed when false |
| `Object`, `Array` | `JSON.parse` | `JSON.stringify` |

Prefer `attribute: false` for objects and lists, and set them from JavaScript.

HTML lowercases attribute names, but `attributeChangedCallback` looks for the exact one. Give a camelCase property an explicit lowercase name, like `currency-code` above.

## When attributes are written

A custom element can't have attributes while it's being constructed. So until it's connected for the first time, values are only stored:

- `document.createElement(tag)` gives an element without attributes.
- On connect the current values are written, then the `after` hooks run, once per property.
- An attribute that was already there wins over the default.
- After that, writing is immediate.

## Reacting to a change

```ts
import { CustomElement, property } from "@papit/web-component";

class MyVolume extends CustomElement {
    @property({
        type: Number,
        after(this: MyVolume, value: number, old: number | undefined, initial: boolean) {
            this.style.setProperty("--volume", String(value));
            if (!initial) this.dispatchEvent(new Event("change", { bubbles: true }));
        },
    }) volume = 50;
}
```

`before` runs before the value is stored, `after` once it is. Check `initial`, or the element fires an event as it appears.

`set` can change what's stored, but the value is then stored after a tick, not immediately.

## Equal values

Setting an equal value does nothing. Objects and lists are compared by content, down to 20 levels, and deeper ones throw. For large data give your own check: `hasChanged: (value, old) => value !== old`.

Changing an object in place isn't noticed. Assign a new one, or call `requestUpdate()`.
