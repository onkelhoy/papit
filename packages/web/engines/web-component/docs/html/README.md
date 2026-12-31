# html

A tagged template that describes a component's content. The browser parses it once. After that only the values are updated.

```ts
import { html } from "@papit/web-component";

const greeting = (name: string) => html`<p>Hello <b>${name}</b></p>`;
```

## What a value can be

| Place | Value | Result |
| --- | --- | --- |
| Content | Text or a number | A text node, never parsed as HTML |
| Content | `null`, `undefined`, `false`, `""` | Nothing. `0` is shown |
| Content | Another `html` template or a DOM node | Inserted |
| Content | An array | One item per value |
| Content | `unsafeHTML(text)` | Parsed as HTML. Only for text you trust |
| `class="card ${x}"` | Anything | Written as text. The attribute is removed when all of it is empty |
| `<button ${on && "disabled"}>` | A name or a falsy value | That attribute is added or removed |
| `@click=${fn}` or `onclick=${fn}` | A function | A listener, replaced when the function changes |

## Lists

Give each item a `key`, so it keeps its element when the order changes:

```ts
import { html } from "@papit/web-component";

const list = (items: { id: string, name: string }[]) => html`
    <ul>${items.map(item => html`<li key=${item.id}>${item.name}</li>`)}</ul>
`;
```

Without one, the position is the key. It has to be on the root element of the item, and isn't written to the DOM.

## Conditions

```ts
import { html } from "@papit/web-component";

const status = (busy: boolean, error?: string) => html`
    ${busy ? html`<progress></progress>` : null}
    ${error && html`<p role="alert">${error}</p>`}
`;
```

## Pitfalls

- **A list must be an array from the first render.** Its place is marked as a list the first time the template is used. Start with `undefined` and a later array is printed as text. Use `${(items ?? []).map(...)}`.
- **Only attributes, no properties.** There is no `.value=` or `?disabled=`, they end up as attributes with those names. Set a property through [`@query`](../decorators/query.md), and switch an attribute with `${on && "disabled"}`.
- **`undefined` in a quoted attribute is the text "undefined".** Write `title="${title ?? ""}"`.
- **An empty attribute is removed**, so `alt="${""}"` leaves no `alt`. Write a fixed empty one as plain HTML.

How it works inside is in [How rendering works](../advanced.md).
