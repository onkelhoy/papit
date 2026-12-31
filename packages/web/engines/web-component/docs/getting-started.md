# Getting started

```bash
npm install @papit/web-component
```

The decorators are TypeScript's legacy ones. Set this in `tsconfig.json`:

```json
{ "compilerOptions": { "experimentalDecorators": true, "useDefineForClassFields": false } }
```

## A component

```ts
import { bind, CustomElement, html, property } from "@papit/web-component";

class MyCounter extends CustomElement {
    @property({ type: Number, rerender: true }) count = 0;

    @bind
    private handleclick() {
        this.count++;
    }

    render() {
        return html`<button @click=${this.handleclick}>Clicked ${this.count} times</button>`;
    }
}

customElements.define("my-counter", MyCounter);
```

```html
<my-counter count="5"></my-counter>
```

- `@property` ties `count` to the attribute. `rerender` draws again when it changes.
- `render()` says what the component looks like. Only what changed is updated.
- `@bind` keeps `this` right in a listener.

## Styles

```ts
import { CustomElement } from "@papit/web-component";
import sheet from "./style.css" with { type: "css" };

class MyCounter extends CustomElement {
    static sheet = sheet;
}
```

`@papit/build` turns the import into a `CSSStyleSheet`. Without a build step, make one with `new CSSStyleSheet()` and `replaceSync()`.

## In a package

`npm run create` sets all of this up, with tests and a demo page. [@papit/react](https://github.com/onkelhoy/papit/tree/main/packages/runtime/cli/react) then makes a React version of it.

Next: [what a template can hold](./html/README.md) and [the lifecycle](./custom-element.md).
