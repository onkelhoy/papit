# CustomElementInternals

`CustomElement` for form controls and for components with custom states. It calls `attachInternals()` and gives you the result as `this._internals`.

## A form control

```ts
import { bind, CustomElementInternals, html, property, query } from "@papit/web-component";

class MyInput extends CustomElementInternals {
    @query("input") input!: HTMLInputElement;

    @property({
        after(this: MyInput, value: string) {
            this._internals.setFormValue(value);
            if (this.input && this.input.value !== value) this.input.value = value;
        },
    }) value = "";

    formResetCallback() {
        this.value = "";
    }

    @bind
    private handleinput(event: Event) {
        this.value = (event.target as HTMLInputElement).value;
    }

    render() {
        return html`<input @input=${this.handleinput} />`;
    }
}

customElements.define("my-input", MyInput);
```

```html
<form>
    <my-input name="city"></my-input>
</form>
```

The form sees whatever `setFormValue` was given last. `value` is set on the inner input as a property, because a template [only writes attributes](./html/README.md#pitfalls).

For a complete field with label, messages and validation, extend [@papit/field](https://github.com/onkelhoy/papit/tree/main/packages/web/design-system/1-foundations/field) instead.

## Form callbacks

| Method | Called when | Base class |
| --- | --- | --- |
| `formDisabledCallback(disabled)` | A surrounding `<fieldset>` is disabled or enabled | Sets `disabled` |
| `formResetCallback()` | The form is reset | Not implemented, add it |
| `formAssociatedCallback(form)` | It joins or leaves a form | Empty |
| `formStateRestoreCallback(state, mode)` | The browser restores or autofills the value | Empty |

`disabled` is written to the attribute and to `aria-disabled`, without a render.

## Validation

`setValidity(flags, message, anchor)`, `checkValidity()` and `reportValidity()` pass on to `ElementInternals`. They are `protected`, so a control that should be validated from outside has to make them public.

`anchor` is the element the browser's message points at. It has to be inside the shadow root.

## Custom states

```ts
import { CustomElementInternals } from "@papit/web-component";

class MyToggle extends CustomElementInternals {
    set on(value: boolean) {
        if (value) this._internals.states.add("on");
        else this._internals.states.delete("on");
    }
}
```

```css
:host(:state(on)) {
    background: var(--primary);
}
```

Use states for what only styling needs, and attributes for what the page sets.
