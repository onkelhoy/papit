The button every other papit component presses. Three weights, seven colors, and it works in a form like a native one.

```html
<pap-button size="large">Get started</pap-button>
<pap-button size="large" variant="outline">Learn more</pap-button>
```

## One loud, the rest quiet
Filled is for the one thing you want people to do. Outline and clear step back, so the choice is made before anyone reads a word.
```html
<pap-button>Publish</pap-button>
<pap-button variant="outline">Save draft</pap-button>
<pap-button variant="clear">Cancel</pap-button>
```

## Color that means something
Success, warning and error come from the theme, so they keep their contrast in light and dark. Pair them with a clear label, never with color alone.
```html
<pap-button color="success">Approve</pap-button>
<pap-button color="warning">Pause</pap-button>
<pap-button color="error">Delete</pap-button>
```

## At home in a form
Set the type to submit or reset and it takes part in the form around it, Enter key included.
```html
<form style="display:grid;gap:1rem;max-width:20rem" onsubmit="return false">
    <pap-field><label style="display:block;margin-bottom:.25rem">Email</label><pap-input type="email" name="email" required placeholder="you@example.com"></pap-input></pap-field>
    <div><pap-button type="submit">Subscribe</pap-button> <pap-button type="reset" variant="clear">Reset</pap-button></div>
</form>
```
