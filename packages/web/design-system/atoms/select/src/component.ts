// import statements 
// system 
import { bind, debounce, html, property, query } from "@papit/web-component";
import { Field } from "@papit/field";

// local 
import sheet from "./style.css" with { type: "css" };
import type { Option } from "components/option";

const PAGE = 10;
const always = () => true;

/**
 * Form-associated select that works like the native one. With `multiple` every option has a checkbox,
 * and the closed select shows what is picked: "Apple", "Apple, Banana", then "3 items selected".
 *
 * @example
 * ```html
 * <label for="fruit">Fruit</label>
 * <pap-select id="fruit" name="fruit" multiple placeholder="Pick some">
 *   <pap-option value="a" selected>Apple</pap-option>
 *   <pap-option value="b">Banana</pap-option>
 * </pap-select>
 * ```
 *
 * @element pap-select
 *
 * @slot - `pap-option` elements, also inside a `role="group"` element
 * @slot prefix - Content before the text
 *
 * @fires input - The user changed the selection
 * @fires change - The user changed the selection, right after `input`
 *
 * @csspart combobox - The closed select
 * @csspart text - The selected text or the placeholder
 * @csspart caret - The arrow
 * @csspart listbox - The popup with the options
 *
 * @see {@link https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/ Select-only combobox}
 */
export class Select extends Field {
    static sheet = sheet;

    /** Several options can be selected. */
    @property({ type: Boolean, rerender: true }) multiple: boolean = false;
    /** Shown while nothing is selected. */
    @property({ rerender: true, reflect: false }) placeholder?: string;
    /** Selected options shown by name, with more of them it's "3 items selected". */
    @property({ type: Number, rerender: true, attribute: "max-shown" }) maxShown: number = 2;
    /** Height, the same as a `pap-button` of that size. */
    @property size: "small" | "medium" | "large" = "medium";
    @property({ rerender: true }) name?: string;
    @property({ type: Boolean, rerender: true }) required: boolean = false;

    /** Value of the first selected option, or `""`. */
    @property({
        reflect: false,
        hasChanged: always, // the user may have picked something else since
        get(this: Select) { return this.selectedOptions[0]?.value ?? ""; },
        after(this: Select, value: string | null) { this.pick(value === null || value === undefined ? [] : [value]); }
    }) value!: string;

    /** Values of every selected option. */
    @property({
        type: Array,
        attribute: false,
        hasChanged: always,
        get(this: Select) { return this.selectedOptions.map(option => option.value); },
        after(this: Select, values: string[]) { this.pick(values ?? []); }
    }) values!: string[];

    @query<HTMLSelectElement>({
        selector: "select",
        load(this: Select, element) { this.target = element; }
    }) private nativeElement!: HTMLSelectElement;
    @query<HTMLButtonElement>({
        selector: "button",
        load(this: Select, element) { element.disabled = this.off; }
    }) private comboboxElement!: HTMLButtonElement;
    @query<HTMLElement>("[role='listbox']") private listboxElement!: HTMLElement;

    private picked: string[] = [];
    private touched = false; // until then the selection follows the markup, like the native select
    private off = false;
    private typed = "";
    private active: Option | null = null;
    private observer = new MutationObserver(() => this.update());

    constructor() {
        super({ delegatesFocus: true });
    }

    /** Every option, in the order they show. */
    get options(): Option[] {
        return Array.from(this.querySelectorAll("pap-option"));
    }

    get selectedOptions(): Option[] {
        const list = this.options.filter(option => this.picked.includes(option.value));
        return this.multiple ? list : list.slice(0, 1);
    }

    private get reachable() {
        return this.options.filter(option => !option.disabled && !option.hidden);
    }

    private get isOpen() {
        return this.listboxElement.matches(":popover-open");
    }

    // the combobox has the focus, so that's the one to name
    protected override get namingTarget() {
        return this.shadowRoot?.querySelector("button") ?? null;
    }

    connectedCallback() {
        super.connectedCallback();
        // Field drops its target on disconnect, a moved element needs it back
        this.target = this.nativeElement;
        this.observer.observe(this, {
            subtree: true,
            childList: true,
            characterData: true,
            attributeFilter: ["value", "label", "selected", "disabled", "hidden"],
        });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.observer.disconnect();
    }

    update() {
        if (!this.touched) this.picked = this.defaults();
        super.update();
        this.syncOptions();
        this.syncForm();
        this.syncErrors();
        return undefined;
    }

    /** Opens the list, on the selected option. */
    showPicker() {
        if (this.off || this.isOpen) return;
        this.listboxElement.showPopover();
        this.start();
    }

    // form callbacks, `disabled` also comes from a <fieldset>
    protected override formDisabledCallback(disabled: boolean) {
        this.off = disabled;
        if (this.comboboxElement) this.comboboxElement.disabled = disabled;
    }

    protected formResetCallback() {
        this.touched = false;
        this.errorState = {};
        this.warningState = {};
        this.update();
    }

    protected override formStateRestoreCallback(state: unknown) {
        if (state instanceof FormData) this.pick(state.getAll("value").map(String));
    }

    // the browser has a real sentence, in the user's language
    protected override fallbackMessage(key: string) {
        return this.target?.validationMessage || key;
    }

    // event handlers 
    @bind
    private handlekeydown(e: KeyboardEvent) {
        if (e.isComposing) return;
        const { key } = e;
        const typing = key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (key !== " " || this.typed !== "");

        if (key === "Tab") return this.isOpen ? this.commit() : undefined;
        if (!typing && !["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp", "Enter", " "].includes(key)) return;

        // Escape isn't here, closing on it is part of `popover`
        e.preventDefault();
        if (typing) return this.find(key);

        if (!this.isOpen)
        {
            if (key.startsWith("Page")) return;
            this.showPicker();
            if (key === "Home" || key === "End") this.move(key === "Home" ? -Infinity : Infinity);
            return;
        }

        switch (key)
        {
            case "ArrowDown": return this.move(1);
            case "ArrowUp": return e.altKey ? this.commit() : this.move(-1);
            case "PageDown": return this.move(PAGE);
            case "PageUp": return this.move(-PAGE);
            case "Home": return this.move(-Infinity);
            case "End": return this.move(Infinity);
            default: return this.choose(this.active);
        }
    }

    // a button clicks on the keyup of space, keydown took care of it
    @bind
    private handlekeyup(e: KeyboardEvent) {
        if (e.key === " ") e.preventDefault();
    }

    @bind
    private handletoggle(e: ToggleEvent) {
        const open = e.newState === "open";
        this.comboboxElement.setAttribute("aria-expanded", String(open));
        if (!open) this.activate(null);
        else if (!this.active) this.start();
    }

    // the focus stays on the combobox
    @bind
    private handlemousedown(e: Event) {
        e.preventDefault();
    }

    @bind
    private handlepointermove(e: Event) {
        const option = this.optionOf(e);
        if (option && option !== this.active && !option.disabled) this.activate(option, false);
    }

    @bind
    private handleclick(e: Event) {
        this.choose(this.optionOf(e));
    }

    @bind
    private handleoptions() {
        this.update();
    }

    render() {
        const selected = this.selectedOptions;

        // Safari only focuses a button, by click or Tab, when it has a tabindex of its own
        return html`
            <button
                type="button"
                tabindex="0"
                part="combobox"
                role="combobox"
                popovertarget="listbox"
                aria-haspopup="listbox"
                aria-controls="listbox"
                aria-expanded="false"
                aria-required="${this.required ? "true" : "false"}"
                @keydown="${this.handlekeydown}"
                @keyup="${this.handlekeyup}"
            >
                <slot name="prefix"></slot>
                <span part="text" data-empty="${selected.length ? "false" : "true"}">${this.summary(selected)}</span>
                <span part="caret" aria-hidden="true"></span>
            </button>
            <div
                id="listbox"
                part="listbox"
                role="listbox"
                popover="auto"
                tabindex="-1"
                aria-multiselectable="${this.multiple ? "true" : "false"}"
                @toggle="${this.handletoggle}"
                @mousedown="${this.handlemousedown}"
                @pointermove="${this.handlepointermove}"
                @click="${this.handleclick}"
            ><slot @slotchange="${this.handleoptions}"></slot></div>
            <select data-target hidden ${this.multiple && "multiple"} ${this.required && "required"}></select>
            ${this.renderStates()}
        `;
    }

    // helper functions 
    private summary(selected: Option[]) {
        if (!selected.length) return this.placeholder ?? "";
        if (selected.length <= this.maxShown) return selected.map(option => option.label).join(", ");

        // English until a loaded language has the key
        const text = this.t("select.selected", { count: selected.length });
        return text === "select.selected" ? `${selected.length} items selected` : text;
    }

    private defaults() {
        const value = this.getAttribute("value");
        if (value !== null) return [value];

        const list = this.options.filter(option => option.defaultSelected).map(option => option.value);
        return this.multiple ? list : list.slice(-1);
    }

    private pick(values: string[]) {
        this.touched = true;
        this.picked = values.map(String);
        if (this.isConnected) this.update();
    }

    private optionOf(e: Event) {
        return e.target instanceof Element ? e.target.closest("pap-option") : null;
    }

    private choose(option: Option | null) {
        if (!option || option.disabled) return;

        const { value, selected } = option;
        if (!this.multiple) this.listboxElement.hidePopover();
        if (!this.multiple && selected) return;

        if (this.multiple) this.pick(selected ? this.picked.filter(item => item !== value) : [...this.picked, value]);
        else this.pick([value]);

        // Field listens to its target, to clear the messages
        this.target?.dispatchEvent(new Event("change"));
        this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        this.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // leaving the list takes the active option along, but never toggles a checkbox
    private commit() {
        if (!this.multiple) this.choose(this.active);
        this.listboxElement.hidePopover();
    }

    private start() {
        // named here, the host's naming can change at any time
        this.listboxElement.ariaLabel = this.comboboxElement.ariaLabel;
        this.listboxElement.ariaLabelledByElements = this.comboboxElement.ariaLabelledByElements;

        const list = this.reachable;
        this.activate(list.find(option => option.selected) ?? list[0] ?? null);
    }

    private activate(option: Option | null, scroll = true) {
        if (this.active) this.active.active = false;
        this.active = option;
        this.comboboxElement.ariaActiveDescendantElement = option;
        if (!option) return;

        option.active = true;
        if (scroll) option.scrollIntoView({ block: "nearest" });
    }

    private move(steps: number) {
        const list = this.reachable;
        if (!list.length) return;

        const index = this.active ? list.indexOf(this.active) : -1;
        this.activate(list[Math.max(0, Math.min(list.length - 1, index + steps))]);
    }

    private find(key: string) {
        this.showPicker();
        this.forget();
        this.typed += key.toLowerCase();

        // the same letter again goes to the next match, "sw" narrows it down
        const repeated = [...this.typed].every(char => char === this.typed[0]);
        const text = repeated ? this.typed[0] : this.typed;

        const list = this.reachable;
        const from = (this.active ? list.indexOf(this.active) : -1) + (repeated ? 1 : 0);
        const match = [...list.slice(from), ...list.slice(0, from)].find(option => option.label.toLowerCase().startsWith(text));
        if (match) this.activate(match);
    }

    @debounce(500)
    private forget() {
        this.typed = "";
    }

    private syncOptions() {
        const options = this.options;
        const selected = this.selectedOptions;
        for (const option of options) option.sync(selected.includes(option), this.multiple);
        if (this.active && !options.includes(this.active)) this.activate(null);
    }

    private syncForm() {
        const data = new FormData();
        const state = new FormData();
        for (const { value } of this.selectedOptions)
        {
            if (this.name) data.append(this.name, value);
            state.append("value", value);
        }
        this._internals.setFormValue(data, state);

        // the hidden native select answers `required`, in the user's language
        this.nativeElement.replaceChildren(...this.selectedOptions.map(({ value }) => {
            const option = document.createElement("option");
            option.value = value;
            option.selected = true;
            return option;
        }));
        this.syncValidity();
    }

    // ties the shown messages to the combobox
    private syncErrors() {
        const element = this.comboboxElement;
        const states = this.shadowRoot?.querySelector("[part='states']");
        const others = (element.ariaDescribedByElements ?? []).filter(described => described.getRootNode() !== this.shadowRoot);
        const described = states ? [...others, states] : others;
        element.ariaDescribedByElements = described.length ? described : null;
        element.ariaInvalid = Object.keys(this.errorState).length ? "true" : null;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-select": Select;
    }
}
