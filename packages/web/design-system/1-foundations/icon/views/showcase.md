Icons by name, loaded once and shared by every instance. Flags are just two letters.

```html
<pap-icon name="sun" style="width:3rem;height:3rem"></pap-icon>
<pap-icon name="moon" style="width:3rem;height:3rem"></pap-icon>
<pap-icon name="globe" style="width:3rem;height:3rem"></pap-icon>
<pap-icon flag="se" style="font-size:3rem;width:3rem;height:3rem"></pap-icon>
```

## They take the color of the text
An icon draws in the current color and at the size you give it, so it fits the text it sits next to.
```html
<pap-icon name="done" style="color:var(--success)"></pap-icon>
<pap-icon name="eye" style="color:var(--info)"></pap-icon>
<pap-icon name="trash" style="color:var(--error)"></pap-icon>
```

## Every country in two letters
Give it a country code instead of a name. No image files and nothing to download.
```html
<pap-icon flag="se"></pap-icon>
<pap-icon flag="hu"></pap-icon>
<pap-icon flag="gb"></pap-icon>
<pap-icon flag="jp"></pap-icon>
<pap-icon flag="br"></pap-icon>
```
