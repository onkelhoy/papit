Lists people can put in their own order, with a mouse, a finger, the keyboard or two clicks.

```html
<pap-drag-list aria-label="Breakfast order">
    <pap-drag-list-item>Coffee</pap-drag-list-item>
    <pap-drag-list-item>Porridge</pap-drag-list-item>
    <pap-drag-list-item>Orange juice</pap-drag-list-item>
</pap-drag-list>
```

## Nobody has to drag
Click a handle, then the item whose place it should take. Or press Space, use the arrow keys, and press Space again. Every step is announced.
```html
<pap-drag-list aria-label="Priorities">
    <pap-drag-list-item>Fix the login</pap-drag-list-item>
    <pap-drag-list-item>Answer support</pap-drag-list-item>
    <pap-drag-list-item>Plan next week</pap-drag-list-item>
</pap-drag-list>
```

## Some things stay put
A disabled item can't be picked up, the others still move around it.
```html
<pap-drag-list aria-label="Release steps">
    <pap-drag-list-item disabled>Run the tests</pap-drag-list-item>
    <pap-drag-list-item>Write the changelog</pap-drag-list-item>
    <pap-drag-list-item>Tell the team</pap-drag-list-item>
</pap-drag-list>
```
