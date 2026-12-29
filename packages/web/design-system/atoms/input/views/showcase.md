A text field that helps while you type: masks, a clear button and a password you can peek at.

```html
<div style="display:grid;gap:1rem;width:min(20rem,100%)"><pap-input aria-label="Search" clear placeholder="Search..." value="papit"></pap-input><pap-input aria-label="Password" type="password" value="correct horse"></pap-input></div>
```

## Formats as you type
Write the pattern once with an x for every character. Phone numbers and card numbers fall into place on their own.
```html
<div style="display:grid;gap:1rem;width:min(20rem,100%)"><pap-input aria-label="Phone" format="(xxx) xxx-xxxx" placeholder="(070) 123-4567"></pap-input><pap-input aria-label="Card" format="xxxx xxxx xxxx xxxx" placeholder="1234 5678 9012 3456"></pap-input></div>
```
