# @papit/chat-input

Chat message box with rich text, emoji, GIFs and attachments. Enter sends markdown, and every extra can be left out.

![Logo](https://raw.githubusercontent.com/onkelhoy/papit/refs/heads/main/asset/logo.svg)

---

![Type](https://img.shields.io/badge/Type-molecules-orange)
[![Tests](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml/badge.svg)](https://github.com/onkelhoy/papit/actions/workflows/pull-request.yml)
[![NPM version](https://img.shields.io/npm/v/@papit/chat-input.svg?logo=npm)](https://www.npmjs.com/package/@papit/chat-input)

---

# Installation

```bash
npm install @papit/chat-input
```

---

# Usage

```html
<pap-chat-input aria-label="Message to Ada"></pap-chat-input>

<script type="module">
  import "@papit/chat-input";

  document.querySelector("pap-chat-input").addEventListener("send", e => {
    console.log(e.detail.value, e.detail.files);
  });
</script>
```

`value` is markdown: someone who types `**hello**` sees it turn bold, and that's what you get. Show it with [@papit/markdown](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/markdown).

## In a game

`actions` says which buttons there are. Empty is only the text, where typed markdown still works.

```html
<pap-chat-input aria-label="Team message" actions="" maxlength="80"></pap-chat-input>
```

To not load the code of the extras either, use [`@papit/text-editor/core`](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/text-editor) with `enter="send"`.

## GIFs

There's no GIF button until there's somewhere to get them. For GIPHY that's a [key](https://developers.giphy.com/dashboard/), which anyone can read in your page, and what people search for goes to GIPHY.

```html
<pap-chat-input aria-label="Message" giphy-key="your-key"></pap-chat-input>
```

Or ask your own server:

```js
const chat = document.querySelector("pap-chat-input");

chat.gifs = {
  search: async (query, signal) => (await fetch(`/gifs?q=${encodeURIComponent(query)}`, { signal })).json(),
};
chat.addEventListener("gif", e => console.log(e.detail.gif.url));
```

A message from someone else can hold any address, so check where a GIF comes from before showing it.

## Remember the recent emoji

```js
chat.recent = JSON.parse(localStorage.getItem("emoji") ?? "[]");
chat.addEventListener("emoji", () => localStorage.setItem("emoji", JSON.stringify(chat.recent)));
```

---

# pap-chat-input

## Attributes / Properties

| Attribute     | Property      | Type                   | Default                          | Description                                                          |
| ------------- | ------------- | ---------------------- | -------------------------------- | -------------------------------------------------------------------- |
| `value`       | `value`       | `string`               | `""`                             | The text as markdown                                                 |
| `actions`     | `actions`     | `string`               | `"format emoji gif attach send"` | Buttons to show, in this order. What's left out is turned off        |
| `tools`       | `tools`       | `string`               | text, lists, quote, code, link   | Tools in the formatting toolbar, see [@papit/text-editor](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/text-editor) |
| `formatting`  | `formatting`  | `boolean`              | `false`                          | Whether the formatting toolbar is open                               |
| `enter`       | `enter`       | `"send" \| "newline"`  | `"send"`                         | What Enter does. Ctrl or Cmd+Enter always sends                      |
| `rows`        | `rows`        | `number`               | `1`                              | Lines shown from the start                                           |
| `max-rows`    | `maxRows`     | `number`               | `8`                              | Lines it grows to before it scrolls                                  |
| `maxlength`   | `maxlength`   | `number`               | -                                | Most characters of markdown. A longer message isn't sent             |
| `placeholder` | `placeholder` | `string`               | -                                | Hint while empty                                                     |
| `disabled`    | `disabled`    | `boolean`              | `false`                          | Turns all of it off                                                  |
| `accept`      | `accept`      | `string`               | `""`                             | File types that can be attached, like `image/*, .pdf`                |
| `giphy-key`   | `giphyKey`    | `string`               | -                                | Shows GIFs from GIPHY                                                |
| -             | `gifs`        | `GifSource`            | -                                | Shows GIFs from somewhere else: `{ search(query, signal), credit? }` |
| -             | `recent`      | `string[]`             | `[]`                             | Recently used emoji, newest first                                    |
| -             | `files`       | `File[]`               | `[]`                             | Files that go with the next message                                  |

## Methods

| Method             | Description                                              |
| ------------------ | -------------------------------------------------------- |
| `send()`           | Sends what's there, like the send button                 |
| `attach(files)`    | Adds files, the ones `accept` allows                     |
| `insert(markdown)` | Puts markdown at the caret                               |
| `clear()`          | Empties the text and the files                           |
| `focus()`          | Goes to the text                                         |

## Events

| Event    | Detail             | Description                                                                              |
| -------- | ------------------ | ---------------------------------------------------------------------------------------- |
| `send`   | `{ value, files }` | Enter or the send button, one of them can be empty. Then it's cleared, `preventDefault()` keeps it |
| `gif`    | `{ gif }`          | A GIF was picked: `{ id, url, still?, width, height, title }`. Send it as a message       |
| `emoji`  | `{ emoji }`        | An emoji was put in, `recent` is updated already                                         |
| `attach` | `{ files }`        | Files were chosen, pasted or dropped. `preventDefault()` refuses them                    |
| `typing` | -                  | At most once a second while someone writes                                               |
| `input`  | -                  | On every edit of the text                                                                |

---

# The pickers by themselves

| Element            | Properties                  | Event                 |
| ------------------ | --------------------------- | --------------------- |
| `pap-emoji-picker` | `recent`                    | `emoji` `{ emoji }`   |
| `pap-gif-picker`   | `source`, `paused`          | `gif` `{ gif }`       |

```js
import { giphy } from "@papit/chat-input";

document.querySelector("pap-gif-picker").source = giphy("your-key", { rating: "g", limit: 12 });
```

The emoji are a file of their own, about 160 kB, that's loaded when someone first looks for one. Their names are in English, up to Emoji 15.1, from [unicode-emoji-json](https://github.com/muan/unicode-emoji-json) and [emojilib](https://github.com/muan/emojilib) (both MIT, see `asset/emoji`).

---

# Keyboard interaction

| Key                         | Behavior                                                                  |
| --------------------------- | ------------------------------------------------------------------------- |
| `Enter`                     | Sends, or a new line with `enter="newline"`                               |
| `Shift+Enter`               | New line                                                                  |
| `:smi`                      | Suggests emoji: arrows, `Enter` or `Tab` to pick, `Escape` to dismiss     |
| `Arrow down` in a search    | To the results, then arrows, `Home` and `End`                             |
| `Enter` in the emoji search | Picks the first one                                                       |
| `Escape` in a picker        | Closes it, back to the text                                               |

Everything the editor does works too, see [@papit/text-editor](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/text-editor).

---

# Accessibility

- The host's `aria-label` names the text. Without one it's "Message".
- Suggestions are a `listbox` and the focus stays in the text, as in the [APG combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/). The pickers are dialogs, and their grids are one Tab stop.
- GIFs can be paused, and start paused for people who prefer less motion. Do the same where you show the sent ones.
- Attached and removed files, and how much a search found, are announced.
- Every button is at least 24 by 24 pixels.

Texts come from [@papit/translator](https://github.com/onkelhoy/papit/tree/main/packages/web/tools/translator) under `chat-input.`, in English until a loaded language has the keys. They're all in `asset/translations/en.json`.

---

# Styling

It takes the full width. Set one for less, like `style="inline-size: 30rem"`.

| Part                        | Description                             |
| --------------------------- | --------------------------------------- |
| `editor`, `actions`, `files` | The box, the row of buttons, the files |
| `list`, `categories`        | On `pap-emoji-picker`                   |
| `list`, `footer`            | On `pap-gif-picker`                     |

The editor's custom properties, like `--text-editor-border`, work here too.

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

- [@papit/text-editor](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/text-editor)
  The text in it, for anything that isn't a chat.
- [@papit/markdown](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/molecules/markdown)
  Shows the messages.
