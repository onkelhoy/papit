One Tab stop for a whole row of controls. The arrow keys do the rest, just like in a native toolbar.

```html
<pap-group aria-label="Text style"><pap-button variant="outline">Bold</pap-button><pap-button variant="outline">Italic</pap-button><pap-button variant="outline">Underline</pap-button></pap-group>
```

## Click one, then use the arrows
Focus moves with the arrow keys, Home and End. Everything after the group is one Tab away, however many buttons it holds.
```html
<pap-group aria-label="Alignment" loop><pap-button variant="clear">Left</pap-button><pap-button variant="clear">Center</pap-button><pap-button variant="clear">Right</pap-button></pap-group>
```
