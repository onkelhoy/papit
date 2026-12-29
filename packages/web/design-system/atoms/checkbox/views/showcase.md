Yes, no, or some of them. One box can speak for a whole list.

```html
<div style="display:grid;gap:.5rem"><pap-checkbox aria-controls="story-a story-b story-c">Everything on it</pap-checkbox><div style="display:grid;gap:.5rem;margin-left:1.75rem"><pap-checkbox id="story-a">Lettuce</pap-checkbox><pap-checkbox id="story-b" checked>Tomato</pap-checkbox><pap-checkbox id="story-c">Mustard</pap-checkbox></div></div>
```

## The parent keeps count
Point a checkbox at others and it follows them: checked when all are, a dash when only some are. Click it to set them all.
