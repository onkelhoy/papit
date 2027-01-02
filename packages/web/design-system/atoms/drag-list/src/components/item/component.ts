// import statements 
// system 
import { bind, CustomElement, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";

// foundations
import "@papit/icon";

// local 
import type { DragList } from "component";
import sheet from "./style.css" with { type: "css" };

/**
 * One item of a `pap-drag-list`: a handle to move it by, and its content.
 * Padding, border, background and corners are on the element itself, style it like a `<li>`.
 *
 * @element pap-drag-list-item
 *
 * @slot - The item's content
 * @slot handle - Icon of the handle
 *
 * @attr {string} label - Name of the item in the handle's label, when its text is too long or missing
 * @attr {boolean} disabled - Keeps the user from moving this item. Others can still be moved past it
 *
 * @state lifted - While it's being moved
 * @state dragging - While it follows the pointer
 *
 * @csspart handle - The button the item is moved by
 * @csspart content - Around the content
 * @csspart row - Around the handle and the content
 */
export class DragListItem extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator();

    @property label: string = "";
    @property({
        type: Boolean,
        removeAttribute: true,
        after(this: DragListItem) {
            if (this.disabled && this.states?.has("lifted")) this.list?.cancel();
        }
    }) disabled: boolean = false;

    /** @internal the list measures, focuses and captures the pointer on it */
    @query('[part="handle"]') handle!: HTMLButtonElement;
    /** @internal where the list announces what happens to this item */
    @query('[role="status"]') status!: HTMLElement;

    private _internals = this.attachInternals();
    private states = this._internals.states; // held, WebKit drops the states otherwise

    connectedCallback(): void {
        super.connectedCallback();
        if (!this.hasAttribute("role")) this.setAttribute("role", "listitem");
    }

    /** What the item is called in the handle's label and in announcements. */
    get name(): string {
        if (this.label) return this.label;
        const content = Array.from(this.childNodes).filter(node => !(node instanceof Element && node.slot));
        return content.map(node => node instanceof Comment ? "" : node.textContent ?? "").join("").replace(/\s+/g, " ").trim();
    }

    /** @internal whether the user can't move it */
    get locked(): boolean {
        return this.disabled || !!this.list?.disabled;
    }

    private get list() {
        return this.closest<DragList>("pap-drag-list");
    }

    /** @internal */
    setLifted(lifted: boolean) {
        if (lifted) this.states.add("lifted");
        else this.states.delete("lifted");
        this.handle.setAttribute("aria-pressed", String(lifted));
    }

    /** @internal */
    setDragging(dragging: boolean) {
        if (dragging) this.states.add("dragging");
        else this.states.delete("dragging");
    }

    // the handle is named after the content
    @bind
    private handleslotchange() {
        this.requestUpdate();
    }

    // English until a loaded language has the key
    private getHandleLabel() {
        const text = this.t("drag-list.handle", { item: this.name });
        return text === "drag-list.handle" ? `Reorder ${this.name}`.trim() : text;
    }

    render() {
        return html`
            <div part="row">
                <button type="button" part="handle" aria-pressed="false" aria-label="${this.getHandleLabel()}" ${this.locked && "disabled"}>
                    <slot name="handle"><pap-icon name="drag" aria-hidden="true"></pap-icon></slot>
                </button>
                <div part="content">
                    <slot @slotchange="${this.handleslotchange}"></slot>
                </div>
            </div>
            <span role="status"></span>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-drag-list-item": DragListItem;
    }
}
