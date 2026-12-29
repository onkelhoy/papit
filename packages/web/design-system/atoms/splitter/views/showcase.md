Two panes and a handle between them. Drag it, or focus it and use the arrow keys.

```html
<pap-splitter label="Files" style="height:14rem"><div slot="primary" style="display:grid;place-items:center;height:100%;background:#efa527;color:#4d1a15">Files</div><div slot="secondary" style="display:grid;place-items:center;height:100%;background:#4d1a15;color:#fff">Editor</div></pap-splitter>
```

## Limits where you need them
Set a smallest and a largest size, and neither side can be dragged out of sight.
```html
<pap-splitter label="Inbox" min="25" max="75" style="height:12rem"><div slot="primary" style="display:grid;place-items:center;height:100%;background:#2f5d50;color:#fff">Inbox</div><div slot="secondary" style="display:grid;place-items:center;height:100%;background:#e8efe9;color:#1d2b25">Message</div></pap-splitter>
```
