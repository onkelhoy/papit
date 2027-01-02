# @papit/select

A select that works like the native one. With multiple every option gets a checkbox, and the closed select names what's picked or counts it.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-atoms-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/select.svg?logo=npm)](https://www.npmjs.com/package/@papit/select)

---

# Installation

```bash
npm install @papit/select
```

---

# Usage

```html
<script type="module">
  import "@papit/select";
</script>

<label for="fruit">Fruit</label>
<pap-select id="fruit" name="fruit" placeholder="Pick one">
  <pap-option value="a">Apple</pap-option>
  <pap-option value="b">Banana</pap-option>
</pap-select>
```

Nothing is selected until the user picks, unless the markup says so. A native select would take the first option.

## Multiple

```html
<pap-select aria-label="Fruit" multiple>
  <pap-option value="a" selected>Apple</pap-option>
  <pap-option value="b" selected>Banana</pap-option>
  <pap-option value="c">Cherry</pap-option>
</pap-select>
```

```js
select.values;              // ["a", "b"]
select.values = ["c"];
```

`max-shown` is the number of names before it turns into a count.

## Your own options

The `indicator` slot replaces the checkbox or check mark. `label` is the text for the closed select when the option holds more than text.

```html
<style>
  .star::before { content: "☆"; }
  pap-option[aria-selected="true"] .star::before { content: "★"; }
</style>

<pap-select aria-label="Favourites" multiple>
  <pap-option label="Dune">
    <span slot="indicator" class="star" aria-hidden="true"></span>
    <strong>Dune</strong> by Frank Herbert
    <small slot="sufix">1965</small>
  </pap-option>
</pap-select>
```

Keep links and buttons out of an option, they can't be reached.

## Groups

```html
<pap-select aria-label="Food">
  <div role="group" aria-labelledby="greens">
    <div id="greens">Greens</div>
    <pap-option>Kale</pap-option>
  </div>
</pap-select>
```

---

# Attributes / Properties

## pap-select

| Attribute     | Property          | Type       | Default | Description                                                       |
| ------------- | ----------------- | ---------- | ------- | ----------------------------------------------------------------- |
| `value`       | `value`           | `string`   | `""`    | Value of the first selected option. The attribute is the start value |
| -             | `values`          | `string[]` | `[]`    | Values of every selected option                                   |
| `multiple`    | `multiple`        | `boolean`  | `false` | Several options can be selected                                   |
| `max-shown`   | `maxShown`        | `number`   | `2`     | Names shown before it's a count                                   |
| `placeholder` | `placeholder`     | `string`   | -       | Shown while nothing is selected, not a replacement for a label    |
| `size`        | `size`            | `small \| medium \| large` | `medium` | Height, the same as a `pap-button` and `pap-input` of that size |
| `name`        | `name`            | `string`   | -       | Name in the form                                                  |
| `required`    | `required`        | `boolean`  | `false` | Something has to be selected                                      |
| `disabled`    | `disabled`        | `boolean`  | `false` | Turned off, also by a `<fieldset disabled>`                       |
| -             | `options`         | `Option[]` | -       | Every option, read only                                           |
| -             | `selectedOptions` | `Option[]` | -       | The selected options in list order, read only                     |

Messages are set with `error`, `warning` and `hide-states`, see [@papit/field](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/field).

## pap-option

| Attribute  | Property          | Type      | Default  | Description                                     |
| ---------- | ----------------- | --------- | -------- | ----------------------------------------------- |
| `value`    | `value`           | `string`  | its text | Submitted value                                 |
| `label`    | `label`           | `string`  | its text | Shown in the closed select, and found by typing |
| `selected` | `defaultSelected` | `boolean` | `false`  | Selected from the start and after a form reset  |
| `disabled` | `disabled`        | `boolean` | `false`  | Can't be picked                                 |
| -          | `selected`        | `boolean` | -        | Selected right now, read only                   |
| -          | `text`            | `string`  | -        | The text without the named slots, read only     |

---

# Slots

| Element      | Slot        | Description                              |
| ------------ | ----------- | ---------------------------------------- |
| `pap-select` | (default)   | The options                              |
| `pap-select` | `prefix`    | Content before the text                  |
| `pap-option` | (default)   | What the option shows                    |
| `pap-option` | `indicator` | Replaces the checkbox or check mark      |
| `pap-option` | `sufix`     | Content at the end                       |

---

# Events

| Event    | Description                                     |
| -------- | ----------------------------------------------- |
| `input`  | The user changed the selection                  |
| `change` | The user changed the selection, right after `input` |

Setting `value` or `values` from code fires neither, like a native select.

---

# Methods

| Method         | Description                          |
| -------------- | ------------------------------------ |
| `showPicker()` | Opens the list, on the selected option |

---

# Keyboard Interaction

| Key                     | Closed                       | Open                                                    |
| ----------------------- | ---------------------------- | ------------------------------------------------------- |
| `ArrowDown` / `ArrowUp` | Opens                        | Next / previous option                                  |
| `Home` / `End`          | Opens on the first / last    | First / last option                                     |
| `PageUp` / `PageDown`   | -                            | 10 options up / down                                    |
| `Enter` / `Space`       | Opens                        | Picks and closes. With `multiple` it toggles and stays open |
| `Tab`                   | Moves on                     | Picks and moves on. With `multiple` it only closes      |
| `Alt` + `ArrowUp`       | Opens                        | Picks and closes. With `multiple` it only closes        |
| `Escape`                | -                            | Closes, nothing changes                                 |
| Letters                 | Opens on the match           | Goes to the match, the same letter again to the next    |

---

# Form support

Submits every selected value under `name`, like `<select multiple>`. Takes part in validation, and a form reset goes back to the markup. `required` shows your message, a translation (`fields.global.valueMissing`), or else the browser's text.

---

# Accessibility

- Follows the [select-only combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/) pattern. The focus stays on the combobox, `aria-activedescendant` follows the options.
- The host's `aria-label`, `aria-labelledby`, `aria-describedby` and a `<label for>` are passed on to the combobox.
- Selected is a checkbox or check mark, never only a colour. It also works in forced colors.
- The count is the translation `select.selected`, with `{count}`.

---

# Styling

| Name                                     | Kind            | Description                            |
| ---------------------------------------- | --------------- | -------------------------------------- |
| `combobox`, `text`, `caret`, `listbox`   | part            | The closed select and its popup        |
| `indicator`, `content`                   | part            | Inside `pap-option`                    |
| `--select-background`                    | custom property | Background of the select and the popup |
| `--select-border`, `--select-radius`     | custom property | Border colour and corner radius        |
| `--select-height`                        | custom property | Height the popup scrolls from, `18rem` |
| `--option-padding`, `--option-active`    | custom property | Space in an option, and the background of the active one |

It's `12rem` wide. Set another width on the element, like `style="inline-size: 100%"`. The checkboxes follow `accent-color`.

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
- [@papit/menu](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/atoms/menu)
  For actions instead of a value.
