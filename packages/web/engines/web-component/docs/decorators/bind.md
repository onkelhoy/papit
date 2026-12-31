# @bind

Makes a method keep its `this`, so it can be passed as a listener.

```ts
import { bind, CustomElement, html } from "@papit/web-component";

class MyButton extends CustomElement {
    @bind
    private handleclick() {
        console.log(this); // the element
    }

    render() {
        return html`<button @click=${this.handleclick}>Press</button>`;
    }
}
```

The method is bound the first time it's read and kept on the instance. It's the same function every time, so `removeEventListener(name, this.handleclick)` works and a template doesn't replace the listener on each render.

Only for methods. An arrow function in a field is bound already.
