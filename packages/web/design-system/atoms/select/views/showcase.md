A select that tells you what you picked, and doesn't make you hold Ctrl.

```html
<pap-select aria-label="Fruit" multiple placeholder="Pick some fruit">
    <pap-option selected>Apple</pap-option>
    <pap-option selected>Banana</pap-option>
    <pap-option>Cherry</pap-option>
    <pap-option>Mango</pap-option>
</pap-select>
```

## One is enough
Without multiple it picks and closes. Arrow keys, Escape and typing a name work the way you're used to.
```html
<pap-select aria-label="Size" placeholder="Pick a size">
    <pap-option value="s">Small</pap-option>
    <pap-option value="m">Medium</pap-option>
    <pap-option value="l">Large</pap-option>
</pap-select>
```

## More than a line of text
Put anything in an option, and give it a label for when the select is closed.
```html
<pap-select aria-label="Assignee" placeholder="Nobody yet">
    <pap-option label="Ada"><strong>Ada</strong><br><small>Frontend</small><small slot="sufix">2 tasks</small></pap-option>
    <pap-option label="Grace"><strong>Grace</strong><br><small>Backend</small><small slot="sufix">5 tasks</small></pap-option>
</pap-select>
```
