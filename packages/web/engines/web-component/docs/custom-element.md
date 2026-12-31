# CustomElement

The base class: it attaches a shadow root, renders into it and patches it on each update. Its members and settings are in the [README](../README.md#customelement).

## Lifecycle

| When | What happens |
| --- | --- |
| Constructed | The shadow root is attached (not with `lightDOM`). Nothing is rendered and no attribute is written, so `document.createElement` works |
| Connected | Properties set so far are written to their attributes, then the first `update()` runs |
| First update | `firstRender()` adopts the stylesheets, then `first-render` fires. This happens even when `render()` returns nothing |
| Each update | `render()` runs, the changed parts are patched, then `@query` references are looked up |
| Disconnected | Nothing. Remove your own listeners and observers here |

Call `super` in every callback you override. Without `super.firstRender()` there are no styles, without `super.connectedCallback()` nothing is rendered.

```ts
import { bind, CustomElement, html } from "@papit/web-component";

class MyWidth extends CustomElement {
    connectedCallback() {
        super.connectedCallback();
        window.addEventListener("resize", this.handleresize);
    }

    disconnectedCallback() {
        window.removeEventListener("resize", this.handleresize);
        super.disconnectedCallback();
    }

    @bind
    private handleresize() {
        this.requestUpdate();
    }

    render() {
        return html`<p>${window.innerWidth}px</p>`;
    }
}
```

## Updating

| Method | Use it for |
| --- | --- |
| `requestUpdate()` | The default. Waits until changes have been quiet for 50 ms, then renders once |
| `throttleUpdate()` | Continuous changes, like dragging. Renders right away, then at most every 50 ms |
| `update()` | When the result is needed immediately |

A property with `rerender: true` calls `requestUpdate()` itself. Change the waits in the constructor:

```ts
import { CustomElement } from "@papit/web-component";

class MyElement extends CustomElement {
    constructor() {
        super({ requestUpdateTimeout: 0, delegatesFocus: true });
    }
}
```

In a test, wait for the result rather than reading the DOM straight after a change.

## What render() may return

| Value | Result |
| --- | --- |
| An `html` template | Patched in place while it's the same template |
| Another template | Replaces what's there |
| A string | Parsed as HTML, replaced when it changes |
| `null`, `undefined` or `""` | Nothing is shown |

Replacing also resets the `@query` references into the old content.

## Styles

`static sheets` are adopted first, then `static sheet`. In light DOM mode there is no shadow root, so neither is used and the page has to style the element.

## Finding elements

`shadowClosest(selector)` and `shadowQuery(selector)` search upward through shadow roots, where the native methods stop. For a lasting reference use [`@query`](./decorators/query.md).
