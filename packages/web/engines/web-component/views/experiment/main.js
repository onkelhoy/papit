import { CustomElement, html, property } from "@papit/web-component";

class Counter extends CustomElement {
    render() {
        return html`
            <button @click="${() => this.value -= this.step}" aria-label="decrease">-</button>
            <output>${this.value}</output>
            <button @click="${() => this.value += this.step}" aria-label="increase">+</button>
        `;
    }
}

// without a build step the decorators are called by hand, in TypeScript it's `@property({ type: Number }) value = 0`
property({ type: Number, rerender: true })(Counter.prototype, "value");
property({ type: Number })(Counter.prototype, "step");

if (!customElements.get("demo-counter")) customElements.define("demo-counter", Counter);
