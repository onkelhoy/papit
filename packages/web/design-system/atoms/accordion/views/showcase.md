Long pages, made short. Headings stay in view and the details open when someone asks for them.

```html
<pap-accordion>
    <pap-accordion-header>What does shipping cost?</pap-accordion-header>
    <pap-accordion-panel>Free over 500 kr, otherwise 49 kr.</pap-accordion-panel>
    <pap-accordion-header>Can I return an order?</pap-accordion-header>
    <pap-accordion-panel>Within 30 days, as long as it's unused.</pap-accordion-panel>
</pap-accordion>
```

## One at a time, or all of them
In single mode an opened panel closes the one before it. Multiple lets readers compare answers side by side.
```html
<pap-accordion mode="multiple">
    <pap-accordion-header>Ingredients</pap-accordion-header>
    <pap-accordion-panel>Flour, water, salt and time.</pap-accordion-panel>
    <pap-accordion-header>Method</pap-accordion-header>
    <pap-accordion-panel>Mix, wait, fold, wait, bake.</pap-accordion-panel>
</pap-accordion>
```
