# @papit/textarea

Multi-line text field that grows as you type. Form-associated, with validation messages and optional user resizing.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-atoms-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/textarea.svg?logo=npm)](https://www.npmjs.com/package/@papit/textarea)

---

# Installation

```bash
npm install @papit/textarea
```

---

# Usage

```html
<script type="module">
  import "@papit/textarea";
</script>

<label for="message">Message</label>
<pap-textarea id="message" name="message"></pap-textarea>
```

## Size

It starts at 4 rows and grows when the text needs more.

```html
<pap-textarea aria-label="Notes" rows="2" max-rows="8"></pap-textarea>
<pap-textarea aria-label="Address" mode="fixed"></pap-textarea>
```

## Let the user resize it

```html
<pap-textarea aria-label="Both directions" scalable></pap-textarea>
<pap-textarea aria-label="Height only" scalable="y"></pap-textarea>
```

It takes the full width. Set one for less, like `style="inline-size: 20rem"`.

With `mode="auto"` the height the user drags to becomes the new minimum, so the field keeps growing.

---

# Attributes / Properties

| Attribute                 | Property                  | Type                        | Default  | Description                                                |
| ------------------------- | ------------------------- | --------------------------- | -------- | ---------------------------------------------------------- |
| `mode`                    | `mode`                    | `"auto" \| "fixed"`         | `"auto"` | Grow with the text, or stay at `rows` and scroll           |
| `rows`                    | `rows`                    | `number`                    | `4`      | Rows shown from the start                                  |
| `max-rows`                | `maxRows`                 | `number`                    | -        | Rows `auto` grows to before it scrolls                     |
| `scalable`                | `scalable`                | `boolean \| "x" \| "y"`     | `false`  | Directions the user can resize in, bare or `true` is both  |
| `value`                   | `value`                   | `string`                    | `""`     | Current text                                               |
| `defaultvalue`            | `defaultValue`            | `string`                    | -        | Text to start with, restored on form reset                 |
| `name`                    | `name`                    | `string`                    | -        | Name in the form                                           |
| `placeholder`             | `placeholder`             | `string`                    | -        | Hint while empty, not a replacement for a label            |
| `required`                | `required`                | `boolean`                   | `false`  | Has to be filled in                                        |
| `minlength` / `maxlength` | `minlength` / `maxlength` | `number`                    | -        | Native length limits                                       |
| `autocomplete`            | `autocomplete`            | `string`                    | -        | Native autocomplete                                        |
| `readonly`                | `readonly`                | `boolean`                   | `false`  | Can be focused and copied, not changed                     |
| `disabled`                | `disabled`                | `boolean`                   | `false`  | Turned off, also by a `<fieldset disabled>`                |

Messages are set with `error`, `warning` and `hide-states`, see [@papit/field](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/field). `textareaElement` is the native element, for selection and caret work.

---

# Events

| Event    | Description                                    |
| -------- | ---------------------------------------------- |
| `input`  | On every edit by the user                      |
| `change` | When the user leaves the field after editing it |

Setting `value` from code fires neither, like a native textarea.

---

# Helpers

`growFromResize(element, enabled?)` gives any element with CSS `resize` the same behaviour: the dragged height becomes its minimum, so it still grows. Returns the cleanup.

---

# Form support

Submits `value` under `name`, takes part in validation and resets to `defaultvalue`. A failed validation shows its messages under the field: your own, a translation (`fields.global.tooShort`), or else the browser's text.

---

# Accessibility

- The textbox is the native `<textarea>`. The host's `aria-label`, `aria-labelledby`, `aria-describedby` and a `<label for>` are passed on to it.
- Validation messages are text, tied to the field as its description, with `aria-invalid` while they show.
- The height follows the text in any font size or text spacing, so nothing is cut off.
- Resizing is the browser's own handle. It's never needed, since `auto` grows by itself.

---

# Styling

| Name                                    | Kind            | Description                       |
| --------------------------------------- | --------------- | --------------------------------- |
| `wrapper`, `textarea`                   | part            | The container and the native field |
| `--textarea-padding`                    | custom property | Space around the text             |
| `--textarea-border`                     | custom property | Border colour                     |
| `--textarea-background`                 | custom property | Background colour                 |
| `--textarea-radius`                     | custom property | Corner radius                     |

Change the padding with the property rather than through `::part`, the height depends on it.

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

- [@papit/field](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/field)
  Base class with the validation messages.
- [@papit/input](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/atoms/input)
  For a single line.
