Stops the page for something that matters. The browser traps the focus, dims the rest and gives it back afterwards.

```html
<pap-button commandfor="story-dialog" command="show-modal" color="error">Delete project</pap-button>
<pap-dialog id="story-dialog" header="Delete this project?"><p>This can't be undone.</p><div slot="footer"><button commandfor="story-dialog" command="close">Keep it</button></div></pap-dialog>
```
