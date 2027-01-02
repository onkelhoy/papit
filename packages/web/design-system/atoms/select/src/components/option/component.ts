// import statements 
// system 
import { CustomElementInternals, html, property, query } from "@papit/web-component";

// local 
import sheet from "./style.css" with { type: "css" };

/**
 * A choice in a `pap-select`. With `multiple` it has a checkbox, otherwise a check mark when selected.
 *
 * @example
 * ```html
 * <pap-select aria-label="Country">
 *     <pap-option value="se" selected>Sweden</pap-option>
 *     <pap-option value="no" label="Norway"><strong>Norway</strong> ships tomorrow</pap-option>
 * </pap-select>
 * ```
 *
 * @element pap-option
 *
 * @slot - What the option shows
 * @slot indicator - Replaces the checkbox or check mark, style it with `pap-option[aria-selected="true"]`
 * @slot sufix - Content at the end
 *
 * @csspart indicator - The checkbox or check mark
 * @csspart content - Around the default slot
 */
export class Option extends CustomElementInternals {
    static sheet = sheet;
    // it belongs to its select, not to the form
    static formAssociated = false;

    /** Submitted value, the text without one. */
    @property({ reflect: false, get(this: Option, value) { return value ?? this.text; } }) value!: string;
    /** Shown in the closed select and used when typing to find, the text without one. */
    @property({ reflect: false, get(this: Option, value) { return value || this.text; } }) label!: string;
    /** Selected from the start and after a form reset. */
    @property({ type: Boolean, attribute: "selected" }) defaultSelected?: boolean;

    @query<HTMLInputElement>("input") private markElement!: HTMLInputElement | null;

    /** The text of the option, without what is in the named slots. */
    get text() {
        return Array.from(this.childNodes)
            .filter(node => node.nodeType === Node.TEXT_NODE || (node instanceof Element && !node.slot))
            .map(node => node.textContent)
            .join("")
            .replace(/\s+/g, " ")
            .trim();
    }

    /** If it's selected right now, change it with `values` on the select. */
    get selected() {
        return this.getAttribute("aria-selected") === "true";
    }

    connectedCallback() {
        super.connectedCallback();
        this.setAttribute("role", "option");
        if (!this.hasAttribute("aria-selected")) this.setAttribute("aria-selected", "false");
    }

    /** @internal called by the select, which owns the state */
    sync(selected: boolean, multiple: boolean) {
        this.setAttribute("aria-selected", String(selected));
        if (this.disabled) this.setAttribute("aria-disabled", "true");
        else this.removeAttribute("aria-disabled");

        if (multiple) this._states.add("multiple");
        else this._states.delete("multiple");

        if (this.markElement) this.markElement.checked = selected;
    }

    /** @internal called by the select, the option the keyboard is on */
    set active(value: boolean) {
        if (value) this._states.add("active");
        else this._states.delete("active");
    }

    render() {
        // the checkbox is only a picture, `aria-selected` is what gets announced
        return html`
            <slot name="indicator"><input type="checkbox" part="indicator" tabindex="-1" aria-hidden="true" inert /></slot>
            <span part="content"><slot></slot></span>
            <slot name="sufix"></slot>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-option": Option;
    }
}
