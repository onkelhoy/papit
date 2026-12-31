# How rendering works

For work on the engine, or to find out why a template does something odd. The code is in `src/html/`.

## From template to DOM

1. `html` joins the strings, with a marker for each value, and parses the result in a `<template>`. This is kept per template, so it happens once.
2. Every call clones it and remembers the call's values with the clone (`getValues(node)`).
3. On the first render the clone is put in the shadow root and a `TemplateInstance` walks it. It makes a **part** for each marker.
4. On later renders the new clone is only used for its values. Each part gets its value and decides if something has to change.

`update()` compares which template a render came from. The same one is patched, another one replaces it.

## Markers

| Marker | In the DOM | Used for |
| --- | --- | --- |
| `<!--marker-->` | Stays, content goes before it | One value |
| `<!--list-marker-->` | Stays, items go before it | An array. Decided by the value of the first call |
| `__marker__` | Replaced | Inside an attribute's value. Several in one attribute work |
| `marker-standalone-<n>` | Removed | A value in place of an attribute |

## Parts

| Part | Does |
| --- | --- |
| `AttributePart` | Joins the fixed text and the values, writes the attribute when the result changed. `key` is stored on the element instead |
| `EventPart` | Removes the old listener, adds the new one |
| `ValuePart` | Shows text, a node, `unsafeHTML` or a nested template. Reuses the text node |
| `NestedPart` | Keeps a `TemplateInstance` for a template in a template, and replaces it when another template comes |
| `ListPart` | Keeps one `ValuePart` per item |

Attributes are applied first, then events, then content, so an item's `key` is known before its list needs it.

A part has `apply(value)`, `clear()` to empty its place and `remove()` to take its marker away too.

## Lists

An item's identity is its `key` property, else the `key` attribute of its root, else its index. Each item sits between two comments, `item-start` and `item-marker`, so it can be moved whole.

On update, items whose key is gone are removed. The rest are walked in order: found ones are moved if they aren't in place already, new ones are created. A key used twice gets a new item each time.

## Adding a feature

- A new kind of value belongs in `ValuePart`, a new syntax in `compile()` and `getDescriptors()`.
- Every component depends on this. Run the engine's tests in all browsers, then those of a few components: `tabs`, `menu` and `input` use most of it.
