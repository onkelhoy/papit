A text field that makes room for what you write.

```html
<pap-textarea aria-label="Message" placeholder="Write more than four lines and watch it grow"></pap-textarea>
```

## Grows, until you say stop
It starts at the rows you give it and grows with the text. With max-rows it scrolls from there.
```html
<pap-codeblock color="background">
    <pap-textarea aria-label="Notes" rows="2" max-rows="6" value="Two rows to start with.&#10;Six at most.&#10;Add a few more lines and it scrolls."></pap-textarea>
</pap-codeblock>
```

## Or let people decide
Drag the corner: in height, sideways or both. The height someone picks is kept while the field grows.
```html
<pap-textarea aria-label="Feedback" scalable="y" rows="3" placeholder="Drag the corner down"></pap-textarea>
```

## Stays where you put it
A fixed field keeps its rows and scrolls, for a layout that can't move.
```html
<pap-textarea aria-label="Address" mode="fixed" rows="3" value="1 Analytical Street&#10;London&#10;W1&#10;United Kingdom"></pap-textarea>
```
