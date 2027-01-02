# @papit/drag-list

A reorderable list web component. Users move items by dragging a handle, with the keyboard, or by clicking a handle and then a target.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-atoms-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/drag-list.svg?logo=npm)](https://www.npmjs.com/package/@papit/drag-list)

---

# Installation

```bash
npm install @papit/drag-list
```

---

# Usage

## Import

```javascript
import "@papit/drag-list";
```

The handle's icon is fetched as `/drag.svg`. It ships in the package's `asset/icons`, or register your own with `Icon.icons.set("drag", "<svg>…</svg>")` from [@papit/icon](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/icon).

## Basic example

```html
<pap-drag-list aria-label="Breakfast order">
  <pap-drag-list-item>Coffee</pap-drag-list-item>
  <pap-drag-list-item>Porridge</pap-drag-list-item>
  <pap-drag-list-item>Orange juice</pap-drag-list-item>
</pap-drag-list>
```

## Save the new order

`reorder` fires before the item moves. Apply `from` and `to` to your own data:

```javascript
const list = document.querySelector("pap-drag-list");
const data = ["Coffee", "Porridge", "Orange juice"];

list.addEventListener("reorder", (e) => {
  const [moved] = data.splice(e.detail.from, 1);
  data.splice(e.detail.to, 0, moved);
});
```

## Render the order yourself

Frameworks that own the DOM, like React, should prevent the move and render the new order from their state. Keep a stable key per item.

```tsx
import { useState } from "react";
import { DragList, DragListItem } from "@papit/drag-list/react";

export function Breakfast() {
    const [items, setItems] = useState(["Coffee", "Porridge", "Orange juice"]);

    function handleReorder(event: CustomEvent) {
        event.preventDefault();
        const { from, to } = event.detail;
        setItems(current => current.toSpliced(from, 1).toSpliced(to, 0, current[from]));
    }

    return (
        <DragList aria-label="Breakfast order" onReorder={handleReorder}>
            {items.map(item => <DragListItem key={item}>{item}</DragListItem>)}
        </DragList>
    );
}
```

## Long content and locked items

`label` names an item whose text is too long to be read out. A `disabled` item can't be picked up, but others can still be moved past it.

```html
<pap-drag-list aria-label="Release steps">
  <pap-drag-list-item label="Changelog">
    <strong>Write the changelog</strong>
    <p>Group the merged pull requests by package.</p>
  </pap-drag-list-item>
  <pap-drag-list-item disabled>Run the tests</pap-drag-list-item>
  <pap-drag-list-item>Publish</pap-drag-list-item>
</pap-drag-list>
```

## Your own look

An item is styled like a `<li>`: its padding, border, background and corners are on the element itself. Anything goes in it, and the `handle` slot takes your own icon.

```html
<style>
  pap-drag-list-item {
    padding: 4px;
    border: none;
    border-radius: 999px;
    background: lightblue;
  }
  pap-drag-list-item:state(dragging) { background: gold; }
</style>

<pap-drag-list aria-label="Breakfast order">
  <pap-drag-list-item>
    <span slot="handle" aria-hidden="true">⠿</span>
    Porridge
  </pap-drag-list-item>
</pap-drag-list>
```

The place kept free takes over the corners of the item.

---

# Attributes / Properties

## pap-drag-list

| Attribute  | Property   | Type             | Default | Description                                                    |
| ---------- | ---------- | ---------------- | ------- | -------------------------------------------------------------- |
| `disabled` | `disabled` | `boolean`        | `false` | Locks the order                                                |
| —          | `items`    | `DragListItem[]` | —       | Read only. Its own items in order, without those of nested lists |

## pap-drag-list-item

| Attribute  | Property   | Type      | Default | Description                                                      |
| ---------- | ---------- | --------- | ------- | ---------------------------------------------------------------- |
| `label`    | `label`    | `string`  | `""`    | Name in the handle's label and in announcements, instead of its text |
| `disabled` | `disabled` | `boolean` | `false` | Keeps the user from moving this item                             |
| —          | `name`     | `string`  | —       | Read only. `label`, or else the item's text                      |

---

# Events

| Event     | Detail               | Description                                                                                         |
| --------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| `reorder` | `{ item, from, to }` | Before an item moves, only when its place changes. Cancelable: `preventDefault()` leaves the DOM as it is. Bubbles, so with nested lists check `event.target` |

---

# Methods

| Method     | Description                                                              |
| ---------- | ------------------------------------------------------------------------ |
| `cancel()` | On the list. Puts a lifted item down where it was, does nothing otherwise |

---

# Slots

| Element              | Slot      | Description                                 |
| -------------------- | --------- | ------------------------------------------- |
| `pap-drag-list`      | (default) | The `pap-drag-list-item`s, as direct children |
| `pap-drag-list-item` | (default) | The item's content                          |
| `pap-drag-list-item` | `handle`  | Icon of the handle                          |

---

# Keyboard Interaction

| Key                     | Behavior                                         |
| ----------------------- | ------------------------------------------------ |
| `Tab`                   | Goes from handle to handle. Cancels a move       |
| `Space` / `Enter`       | Lifts the item, and drops it at its new place    |
| `ArrowUp` / `ArrowDown` | Moves the item one place                         |
| `Home` / `End`          | Moves the item to the start or the end           |
| `Escape`                | Cancels, also while dragging                     |

---

# Accessibility

- Dragging is never needed ([WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)): click a handle to lift an item, then click the item whose place it should take. Clicking the handle again puts it down, clicking outside cancels.
- The other items make room while you choose, but the order only changes on the drop. It's kept when letting go far outside the list. Under `prefers-reduced-motion` they don't slide.
- The list has `role="list"`, items `role="listitem"`. Name the list with `aria-label` or `aria-labelledby`.
- Handles are buttons named after their item, with `aria-pressed` while it's lifted. They're 40px.
- Lifting, moving, dropping and cancelling are announced with the position, and focus stays on the handle of the moved item.
- The lifted item and the place kept free for it get a dashed outline, so neither relies on colour. Both hold in forced colours.

Texts come from [@papit/translator](https://github.com/onkelhoy/papit/tree/main/packages/web/tools/translator), in English until a loaded language has the keys:

| Key                   | Variables                       |
| --------------------- | ------------------------------- |
| `drag-list.handle`    | `{item}`                        |
| `drag-list.lifted`    | `{item}` `{position}` `{total}` |
| `drag-list.moved`     | `{item}` `{position}` `{total}` |
| `drag-list.dropped`   | `{item}` `{position}` `{total}` |
| `drag-list.cancelled` | `{item}` `{position}` `{total}` |

---

# Styling

| Element              | Name                    | Kind            | Description                       |
| -------------------- | ----------------------- | --------------- | --------------------------------- |
| `pap-drag-list`      | `indicator`             | part            | The place kept free for the item  |
| `pap-drag-list`      | `lifted`                | state           | While one of its items is moved   |
| `pap-drag-list-item` | `handle`, `content`     | part            | The button, and what's beside it  |
| `pap-drag-list-item` | `row`                   | part            | Around those two                  |
| `pap-drag-list-item` | `lifted`                | state           | While it's being moved            |
| `pap-drag-list-item` | `dragging`              | state           | While it follows the pointer      |

```css
pap-drag-list {
  gap: 0;
}

pap-drag-list::part(indicator) {
  border-color: green;
}

pap-drag-list-item:state(lifted) {
  outline-color: green;
}
```

---

# License

Licensed under the **@Papit License 1.0**
Copyright (c) 2024 Henry Pap (@onkelhoy)

**Key points**

- ✅ Free to use in commercial projects
- ✅ Free to modify and distribute
- ✅ Attribution required
- ❌ Cannot resell the component itself as a standalone product

See the [LICENSE](https://github.com/onkelhoy/papit/blob/main/LICENSE) file for full details.

---

# Related Components

- [@papit/icon](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/icon)
  Draws the handle's icon.
- [@papit/translator](https://github.com/onkelhoy/papit/tree/main/packages/web/tools/translator)
  Labels and announcements in other languages.
