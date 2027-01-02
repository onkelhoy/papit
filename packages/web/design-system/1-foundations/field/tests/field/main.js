import { Field } from '@papit/field';
import { html } from '@papit/web-component';

// fixture-only: the focusable element isn't the form target
class NamedField extends Field {
    render() {
        return html`
            <input data-target hidden />
            <div data-naming tabindex="0" role="combobox"></div>
        `;
    }

    get namingTarget() {
        return this.root.querySelector("[data-naming]");
    }
}
customElements.define('named-field', NamedField);
