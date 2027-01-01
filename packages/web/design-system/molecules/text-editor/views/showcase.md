A text editor that speaks markdown: write it, paste it, or never notice it's there.

```html
<pap-text-editor aria-label="Article" value="# Trip notes&#10;&#10;Left at *six*, back by **midnight**.&#10;&#10;- bring the good map&#10;- and more coffee">
    <pap-text-editor-toolbar slot="toolbar" tools="bold italic strike | heading-1 heading-2 | bullets quote | link"></pap-text-editor-toolbar>
</pap-text-editor>
```

## Type it the way you already do
Put two stars around a word and it turns bold. A dash makes a list, a # a heading, and > a quote. No buttons needed.
```html
<pap-text-editor aria-label="Try markdown" rows="5" value="Stars make it **bold**, and `backticks` make it code.&#10;&#10;> This started with a >&#10;&#10;- and this with a dash"></pap-text-editor>
```

## Only the tools you need
Name them in the order you want them. What you leave out still works by shortcut.
```html
<pap-codeblock color="background">
    <pap-text-editor aria-label="Comment" rows="3" placeholder="What do you think?">
        <pap-text-editor-toolbar slot="toolbar" tools="bold italic | bullets | link"></pap-text-editor-toolbar>
    </pap-text-editor>
</pap-codeblock>
```

## Small enough for a chat
One row that grows, and Enter sends. For emoji, GIFs and files there's [chat input](#/ui/chat-input).
```html
<pap-codeblock color="background">
    <pap-text-editor aria-label="Message" rows="1" max-rows="5" enter="send" placeholder="Write a message, **stars** work here too"></pap-text-editor>
    <script>
        document.querySelector("pap-text-editor").addEventListener("send", e => {
            console.log(e.detail.value); // markdown
        });
    </script>
</pap-codeblock>
```

## Good at the long stuff too
Nested lists, tasks, code blocks and tables. What comes out is plain markdown.
```html
<pap-text-editor aria-label="Release notes" value="### Before the release&#10;&#10;1. Run the tests&#10;2. Write it down&#10;   - [x] readme&#10;   - [ ] changelog&#10;&#10;```sh&#10;npm version patch&#10;```"></pap-text-editor>
```
