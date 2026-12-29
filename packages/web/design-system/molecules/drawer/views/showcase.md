Slides in from any edge and leaves the page where it was. For filters, carts and menus on small screens.

```html
<pap-button commandfor="story-drawer" command="toggle">Open the cart</pap-button>
<pap-drawer id="story-drawer" placement="right" label="Cart"><p>Your cart is empty.</p><button commandfor="story-drawer" command="close">Close</button></pap-drawer>
```
