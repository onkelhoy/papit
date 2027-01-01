// import statements 
// system 
import { bind, html, property, query } from "@papit/web-component";
import { Field } from "@papit/field";

// local 
import sheet from "./style.css" with { type: "css" };
import { growFromResize } from "./resize";
import type { TextareaMode, TextareaScalable } from "./types";

/**
 * Multi-line text field that grows with its text. The host's `aria-label`, `aria-labelledby`,
 * `aria-describedby` and `<label for>` name the inner textarea.
 *
 * @example
 * ```html
 * <pap-textarea aria-label="Message" name="message" max-rows="10" placeholder="Write something"></pap-textarea>
 * ```
 *
 * @element pap-textarea
 *
 * @fires input - On every edit by the user
 * @fires change - When the user leaves the field after editing it
 *
 * @csspart wrapper - Container of the field
 * @csspart textarea - Native `<textarea>` element
 */
export class Textarea extends Field {
    static sheet = sheet;

    /** `auto` starts at `rows` and grows with the text, `fixed` stays at `rows` and scrolls. */
    @property({ rerender: true }) mode: TextareaMode = "auto";
    /** Lets the user resize the field: in both directions (`true`), sideways (`x`) or in height (`y`). */
    @property({ rerender: true }) scalable: TextareaScalable = false;
    /** Lines shown before the text needs more. */
    @property({ type: Number, rerender: true }) rows: number = 4;
    /** Lines `auto` grows to before it scrolls, without one it never stops growing. */
    @property({ type: Number, rerender: true, attribute: "max-rows" }) maxRows?: number;

    @property({
        reflect: false,
        get(this: Textarea, value) { return value ?? ""; },
        after(this: Textarea) { this.syncValue(); }
    }) value: string = "";

    /** Value to start with, and to go back to on form reset. */
    @property({
        attribute: "defaultvalue",
        reflect: false,
        after(this: Textarea, value) {
            if (!this.value) this.value = value ?? "";
        }
    }) defaultValue?: string;

    @property({ rerender: true }) name?: string;
    @property({ rerender: true, reflect: false }) placeholder?: string;
    @property({ rerender: true, reflect: false }) autocomplete?: string;
    @property({ type: Number, rerender: true, reflect: false }) minlength?: number;
    @property({ type: Number, rerender: true, reflect: false }) maxlength?: number;
    @property({ type: Boolean, rerender: true }) required: boolean = false;
    @property({ type: Boolean, rerender: true }) readonly: boolean = false;

    /** The native textarea, for selection and caret work. */
    @query<HTMLTextAreaElement>({
        selector: "textarea",
        load(this: Textarea, element) {
            this.target = element;
            element.disabled = this.off;
            this.syncValue(element);
        }
    }) textareaElement!: HTMLTextAreaElement;

    private off = false;
    private stopResize?: () => void;

    constructor() {
        super({ delegatesFocus: true });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.stopResize?.();
    }

    connectedCallback() {
        super.connectedCallback();
        // Field drops its target on disconnect, a moved element needs it back
        if (this.textareaElement) this.target = this.textareaElement;
        this.stopResize = growFromResize(this.textareaElement, () => this.mode === "auto" && !!this.resizes);
    }

    update() {
        super.update();
        // required and the lengths may have changed
        this.syncValidity();
        this.syncErrors();
        return undefined;
    }

    // form callbacks, `disabled` also comes from a <fieldset>
    protected override formDisabledCallback(disabled: boolean) {
        this.off = disabled;
        if (this.textareaElement) this.textareaElement.disabled = disabled;
    }

    protected formResetCallback() {
        this.value = this.defaultValue ?? "";
        this.errorState = {};
        this.warningState = {};
    }

    protected override formStateRestoreCallback(state: unknown) {
        if (typeof state === "string") this.value = state;
    }

    // event handlers 
    @bind
    private handleinput() {
        this.value = this.textareaElement.value;
    }

    // a native change event stops at the shadow root
    @bind
    private handlechanged() {
        this.dispatchEvent(new Event("change", { bubbles: true }));
    }

    render() {
        const style = this.maxRows ? `--_max-rows: ${Math.max(this.maxRows, this.rows)}` : "";

        return html`
            <div part="wrapper" data-mode="${this.mode}" data-scalable="${this.resizes}" style="${style}">
                <textarea
                    part="textarea"
                    data-target
                    rows="${this.rows}"
                    name="${this.name ?? ""}"
                    placeholder="${this.placeholder ?? ""}"
                    autocomplete="${this.autocomplete ?? ""}"
                    minlength="${this.minlength ?? ""}"
                    maxlength="${this.maxlength ?? ""}"
                    ${this.required && "required"}
                    ${this.readonly && "readonly"}
                    @input="${this.handleinput}"
                    @change="${this.handlechanged}"
                ></textarea>
            </div>
            ${this.renderStates()}
        `;
    }

    // helper functions 
    // a bare `scalable` attribute is ""
    private get resizes(): "x" | "y" | "true" | "" {
        const value = this.scalable === "" ? "true" : String(this.scalable ?? false);
        return value === "x" || value === "y" || value === "true" ? value : "";
    }

    // without a translation Field shows the raw key ("tooShort"), the browser has a real sentence
    protected override renderStates() {
        const message = this.target?.validationMessage;
        for (const key in this.errorState)
        {
            const name = key as keyof ValidityState;
            if (message) this.errorState[name] = this.errorState[name]?.map(text => text === key ? message : text);
        }
        return super.renderStates();
    }

    private syncValue(element = this.textareaElement) {
        const value = this.value;
        this._internals.setFormValue(value);
        if (!element) return;

        // writing the same value would still move the caret
        if (element.value !== value) element.value = value;
        // the hidden copy that gives `auto` its height, see style.css
        element.parentElement!.dataset.value = value;
        this.syncValidity();
    }

    // ties the shown messages to the textarea
    private syncErrors() {
        const element = this.textareaElement;
        if (!element) return;

        const states = this.shadowRoot?.querySelector("[part='states']");
        const others = (element.ariaDescribedByElements ?? []).filter(described => described.getRootNode() !== this.shadowRoot);
        const described = states ? [...others, states] : others;
        element.ariaDescribedByElements = described.length ? described : null;
        element.ariaInvalid = Object.keys(this.errorState).length ? "true" : null;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-textarea": Textarea;
    }
}
