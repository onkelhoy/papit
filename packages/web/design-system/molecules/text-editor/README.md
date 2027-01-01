# @papit/text-editor

Rich text editor that reads and writes markdown. Form-associated, scriptable through commands, with an optional toolbar.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-molecules-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/text-editor.svg?logo=npm)](https://www.npmjs.com/package/@papit/text-editor)

---

# Installation

```bash
npm install @papit/text-editor
```

---

# Usage

```html
<script type="module">
  import "@papit/text-editor";
</script>

<pap-text-editor aria-label="Article" value="Some **bold** text">
  <pap-text-editor-toolbar slot="toolbar"></pap-text-editor-toolbar>
</pap-text-editor>
```

`value` is markdown, both ways. Show it somewhere else with [@papit/markdown](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/markdown).

## Just a chat box

Leave out the toolbar, and import `/core` to not load its code either. Markdown that's typed or pasted is still formatted.

```html
<pap-text-editor aria-label="Message" rows="1" max-rows="5" enter="send"></pap-text-editor>

<script type="module">
  import "@papit/text-editor/core";

  document.querySelector("pap-text-editor").addEventListener("send", e => {
    console.log(e.detail.value);
  });
</script>
```

## Pick the tools, add your own

`tools` chooses and orders the built-in buttons. Anything in the toolbar with `data-command` runs that command and shows its state.

```html
<pap-text-editor id="comment" aria-label="Comment">
  <pap-text-editor-toolbar slot="toolbar" tools="bold italic | bullets numbers | link">
    <button type="button" data-command="sign">Sign</button>
  </pap-text-editor-toolbar>
</pap-text-editor>

<script type="module">
  import { parse } from "@papit/text-editor";

  document.querySelector("#comment").register("sign", {
    run: state => ({ ...state, lines: [...state.lines, ...parse("*Ada*")] }),
    key: "Mod+Shift+S",
  });
</script>
```

## From code

```js
const editor = document.querySelector("pap-text-editor");

editor.run("bold");
editor.run("link", "https://github.com/onkelhoy/papit");
editor.isActive("bold");
editor.insert("**markdown** at the caret");
```

---

# pap-text-editor

## Attributes / Properties

| Attribute      | Property       | Type                     | Default     | Description                                                   |
| -------------- | -------------- | ------------------------ | ----------- | ------------------------------------------------------------- |
| `value`        | `value`        | `string`                 | `""`        | The markdown. Returned as it was set until someone edits it    |
| `defaultvalue` | `defaultValue` | `string`                 | -           | Markdown to start with, restored on form reset                |
| `mode`         | `mode`         | `"auto" \| "fixed"`      | `"auto"`    | Grow with the text, or stay at `rows` and scroll              |
| `rows`         | `rows`         | `number`                 | `4`         | Rows shown from the start                                     |
| `max-rows`     | `maxRows`      | `number`                 | -           | Rows `auto` grows to before it scrolls                        |
| `scalable`     | `scalable`     | `boolean \| "x" \| "y"`  | `false`     | Directions the user can resize in, bare or `true` is both     |
| `view`         | `view`         | `"rich" \| "markdown"`   | `"rich"`    | Formatted text, or the markdown behind it                     |
| `enter`        | `enter`        | `"newline" \| "send"`    | `"newline"` | With `send`, Enter fires `send` and Shift+Enter is a new line |
| `name`         | `name`         | `string`                 | -           | Name in the form                                              |
| `placeholder`  | `placeholder`  | `string`                 | -           | Hint while empty, not a replacement for a label               |
| `required`     | `required`     | `boolean`                | `false`     | Has to be filled in                                           |
| `maxlength`    | `maxlength`    | `number`                 | -           | Most characters of markdown a form accepts                    |
| `readonly`     | `readonly`     | `boolean`                | `false`     | Can be focused and copied, not changed                        |
| `disabled`     | `disabled`     | `boolean`                | `false`     | Turned off, also by a `<fieldset disabled>`                   |

Read only: `text` (without formatting), `textBefore` (on the caret's line), `link` (at the caret) and `collapsed` (nothing selected).

## Methods

| Method                     | Description                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------ |
| `run(name, ...args)`       | Runs a command, returns whether it changed something                                 |
| `isActive(name)`           | Whether the command applies to the selection                                         |
| `can(name)`                | Whether it can run now                                                               |
| `register(name, command)`  | Adds or replaces a command: `{ run, active?, can?, key? }`                           |
| `command(name)`            | The command behind a name                                                            |
| `insert(markdown)`         | Puts markdown at the caret, or over the selection                                    |
| `insertText(text, over?)`  | Puts text at the caret as it is, replacing the `over` characters before it           |
| `send()`                   | Fires `send` like Enter does with `enter="send"`, not when it's empty or invalid      |
| `suggest(list?, option?)`  | Tells screen readers which option of your suggestion list is picked                  |
| `clear()`                  | Empties the text and the undo history                                                |
| `focus()`                  | Goes to the text, with the caret where it was                                        |

## Commands

| Name                                        | Shortcut                        |
| ------------------------------------------- | ------------------------------- |
| `bold`, `italic`, `code`                    | Mod+B, Mod+I, Mod+E             |
| `strike`                                    | Mod+Shift+X                     |
| `link` (address, text?), `unlink`           | Mod+K asks for the address      |
| `heading-1` to `heading-6`, `paragraph`     | Mod+Alt+1 to 6, Mod+Alt+0       |
| `numbers`, `bullets`, `quote`               | Mod+Shift+7, 8, 9               |
| `codeblock` (language?)                     | Mod+Alt+C                       |
| `indent`, `outdent`                         | Mod+], Mod+[                    |
| `undo`, `redo`                              | Mod+Z, Mod+Shift+Z or Ctrl+Y    |
| `image` (src, alt?, title?), `rule`, `source`, `select-all` | -                       |

Mod is Cmd on Apple devices and Ctrl elsewhere. `link` and `image` refuse addresses like `javascript:`.

A command gets the document and returns the next one, without changing what it got:

```ts
type State = { lines: Line[]; anchor: Point; focus: Point };
type Line = { kind: "paragraph" | "heading" | "code" | "rule" | "table"; wraps: Wrap[]; runs: Run[] };
type Run = { text: string; marks: ("bold" | "italic" | "strike" | "code")[]; href?: string };
```

`parse(markdown)` and `serialize(lines)` translate between the two.

## Events

| Event    | Detail      | Description                                                                          |
| -------- | ----------- | ------------------------------------------------------------------------------------ |
| `input`  | -           | On every edit by the user or a command                                               |
| `change` | -           | When the user leaves the editor after editing                                        |
| `send`   | `{ value }` | On Enter with `enter="send"`, then the text is cleared. `preventDefault()` keeps it. Not for empty text |
| `state`  | -           | The text, selection or formatting at the caret changed. Doesn't bubble               |
| `link`   | -           | Mod+K was pressed, for a toolbar to ask for an address. Doesn't bubble               |

## Slots

| Slot      | Description                            |
| --------- | -------------------------------------- |
| `toolbar` | Above the text                         |
| `footer`  | Below the text, for buttons or a counter |

---

# pap-text-editor-toolbar

| Attribute | Property | Type         | Description                                                                              |
| --------- | -------- | ------------ | ---------------------------------------------------------------------------------------- |
| `tools`   | `tools`  | `string`     | Buttons to show, `\|` starts a new group. The common ones by default                     |
| -         | `editor` | `TextEditor` | The editor it works on, the one it's in by default. Set it to put the toolbar elsewhere  |

Built-in buttons: `bold italic strike code heading-1 heading-2 heading-3 bullets numbers quote codeblock rule indent outdent link undo redo source`. The default slot takes your own.

`source` shows the markdown itself and isn't there by default. People don't need it to write markdown: `**hello**` turns bold as it's typed or pasted.

---

# Writing markdown

Typing it formats right away: `# `, `- `, `1. `, `> `, `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, and ` ``` ` or `---` with Enter. Undo gives back what was typed.

- A selection that's partly bold becomes all bold, and the next time not bold.
- Empty lines aren't kept, markdown can't write them.
- Tables are shown but edited in the markdown view. HTML stays text.
- In the middle of a word some combinations, like bold next to bold italic, can't be written in markdown. The formatting goes before the text does.
- There's no underline, markdown has none.

---

# Keyboard interaction

| Key                         | Behavior                                                            |
| --------------------------- | ------------------------------------------------------------------- |
| `Tab`                       | Always leaves the text, it never indents                            |
| `Enter`                     | New line or list item. On an empty one: out of the list, quote or code |
| `Backspace` at the start    | Takes away the heading, list or quote first, then joins the line above |
| `Alt+F10`                   | To the toolbar                                                      |
| Arrows, `Home`, `End`       | Between the toolbar's buttons                                       |
| `Escape`                    | From the toolbar back to the text, with the selection kept          |
| Ctrl or Cmd + click         | Opens a link                                                        |

---

# Accessibility

- The text is a `textbox` with `aria-multiline`, named by the host's `aria-label`, `aria-labelledby` or a `<label for>`. Headings, lists and quotes in it are real elements.
- The toolbar follows the [APG toolbar pattern](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/): one Tab stop, `aria-pressed` on what's active, and unavailable buttons keep their focus.
- Formatting switched by shortcut is announced ("Bold on").
- Validation messages are text, tied to the field.
- The toolbar wraps at narrow widths, buttons are 32px.

Texts come from [@papit/translator](https://github.com/onkelhoy/papit/tree/main/packages/web/tools/translator) under `text-editor.`, in English until a loaded language has the keys. They're all in `asset/translations/en.json`.

---

# Form support

Submits the markdown under `name`, takes part in validation (`required`, `maxlength`) and resets to `defaultvalue`.

---

# Styling

It takes the full width. Set one for less, like `style="inline-size: 30rem"`.

| Name                                                 | Kind            | Description                            |
| ---------------------------------------------------- | --------------- | -------------------------------------- |
| `wrapper`, `canvas`, `source`, `error`               | part            | The box, the text, the markdown view, the message |
| `tools`, `tool`, `link`                              | part            | On the toolbar: the row, a button, the link form |
| `--text-editor-border`, `--text-editor-background`   | custom property | Colours of the box                     |
| `--text-editor-padding`, `--text-editor-radius`      | custom property | Space around the text, corner radius   |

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

- [@papit/markdown](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/markdown)
  Shows what was written.
- [@papit/textarea](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/atoms/textarea)
  For plain text.
