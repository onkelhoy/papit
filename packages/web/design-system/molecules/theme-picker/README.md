# @papit/theme-picker

Button that switches a page between light and dark, starting at whatever the system says. Sets data-theme on a target element and can remember the choice in local or session storage.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-molecules-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/theme-picker.svg?logo=npm)](https://www.npmjs.com/package/@papit/theme-picker)

---

# Installation

```bash
npm install @papit/theme-picker
```

---

# Usage

## Import

```javascript
import "@papit/theme-picker";
```

The icons load from `/icons/sun.svg` and `/icons/moon.svg`. Serve the package's `asset/icons/` folder at `/icons/`.

## Basic example

Starts at `system`, which follows the OS. The first press picks the opposite of what's shown, from there it switches between light and dark on `<html>`. Pair it with `@papit/theme`, which reads `data-theme`.

```html
<pap-theme-picker></pap-theme-picker>
```

## Remember the choice

```html
<pap-theme-picker storage="local"></pap-theme-picker>
```

Back to following the OS:

```javascript
picker.value = "system";
```

## Theme one part of the page

```html
<section id="preview">…</section>
<pap-theme-picker target="#preview"></pap-theme-picker>
```

## React to changes

```javascript
const picker = document.querySelector("pap-theme-picker");
picker.addEventListener("change", () => console.log(picker.value));
```

---

# Attributes / Properties

| Attribute | Property  | Type                              | Default    | Description                                                            |
| --------- | --------- | --------------------------------- | ---------- | ---------------------------------------------------------------------- |
| `value`   | `value`   | `"light" \| "dark" \| "system"`   | `"system"` | Current choice                                                         |
| `target`  | `target`  | `string`                          | `"html"`   | CSS selector of the element that gets the theme                        |
| `storage` | `storage` | `"local" \| "session"`            | —          | Save the choice under the `pap-theme` key and restore it on connect    |

What happens on the target:

- `light` / `dark`: sets `data-theme` and `style.colorScheme` to the value.
- `system`: removes `data-theme`, `colorScheme` and the `theme-light` / `theme-dark` classes. The trigger shows the sun or moon in effect (following `prefers-color-scheme`).
- The target is watched: if something else sets `data-theme` or a `theme-light` / `theme-dark` class, `value` follows.
- The switch runs inside `document.startViewTransition` when available. It sets `--theme-transition-location` on `<html>` to the middle of the button, so the reveal of `@papit/theme` grows out of it.

Changing `storage` removes the value saved under the old storage.

---

# Events

| Event    | Description                                             |
| -------- | ------------------------------------------------------- |
| `change` | Fired whenever the theme is applied, including on setup |

---

# Styling

| Part      | Description            |
| --------- | ---------------------- |
| `trigger` | The icon button        |

---

# Keyboard Interaction

| Key               | Behavior                        |
| ----------------- | ------------------------------- |
| `Enter` / `Space` | Switches between light and dark |
| `Escape`          | Hides the tooltip               |

---

# Accessibility

- The button's name and tooltip say what a press does: "Switch to dark" or "Switch to light". They're the translations `theme-picker.dark` and `theme-picker.light`.
- The reveal is skipped under `prefers-reduced-motion`.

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

- [@papit/web-component](https://github.com/onkelhoy/papit/tree/main/packages/web/engines/web-component)
  Core utilities, decorators, and base component class.
- [@papit/theme](https://github.com/onkelhoy/papit/tree/main/packages/web/themes/theme)
  The tokens that respond to `data-theme`.
- [@papit/tooltip](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/atoms/tooltip)
  The hint on the button.
