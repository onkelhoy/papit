Write a message the way people do: some bold words, an emoji, a file, and Enter to send.

```html
<pap-chat-input aria-label="Message to Ada" placeholder="Message Ada" giphy-key="c3UrFheIWGdoGysWX6NHR8DceD5pEc8W"></pap-chat-input>
```

## A hidden trick for those who know it
Put two stars around a word and it turns bold, without a toolbar in sight. Links, code and lists work the same way.
```html
<pap-chat-input aria-label="Message" actions="emoji send" value="See you at **eight**, bring `snacks`"></pap-chat-input>
```

## Emoji without leaving the keyboard
Type :smile or :thumbs and pick with the arrows, or open the picker for all of them.
```html
<pap-chat-input aria-label="Message" actions="emoji send" placeholder="Try :thumbs"></pap-chat-input>
```

## GIFs with a GIPHY key
Give it a giphy-key and the GIF button appears: what's popular first, search, and a pause button. Or connect your own server.
```html
<pap-codeblock color="background">
    <pap-chat-input aria-label="Message" actions="gif send" placeholder="Press GIF" giphy-key="c3UrFheIWGdoGysWX6NHR8DceD5pEc8W"></pap-chat-input>
    <script>
        document.querySelector("pap-chat-input").addEventListener("gif", e => {
            console.log(e.detail.gif.url, e.detail.gif.title);
        });
    </script>
</pap-codeblock>
```

## Quiet enough for a game
No buttons, no toolbar. One line that grows, and Enter sends.
```html
<pap-codeblock color="background">
    <pap-chat-input aria-label="Team message" actions="" max-rows="3" placeholder="Say something to your team"></pap-chat-input>
    <script>
        document.querySelector("pap-chat-input").addEventListener("send", e => {
            console.log(e.detail.value); // markdown
        });
    </script>
</pap-codeblock>
```

## More than a line
With the toolbar open and Enter for new lines it's a comment box.
```html
<pap-chat-input aria-label="Comment" actions="format attach send" formatting enter="newline" rows="3" placeholder="Leave a comment"></pap-chat-input>
```
