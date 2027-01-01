// import statements 
// system 
import { bind, CustomElement, html, property } from "@papit/web-component";

// foundations 
import { Group } from "@papit/group";
import "@papit/group";

// local 
import { Tab } from "components/tab/component";
import { ScrollSpy } from "scroll-spy";
import sheet from "./style.css" with { type: "css" };

/**
 * # Tabs
 *
 * Container component that manages a tabbed interface consisting of `pap-tab` and
 * `pap-tabpanel` elements. Implements the
 * @see [WAI-ARIA Tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/).
 *
 * ## ARIA roles
 * - Renders a `<pap-group role="tablist">` that wraps all assigned tab elements.
 * - Delegates `aria-orientation` to the internal tablist element.
 *
 * ## Slot behaviour
 * Un-named slot children are inspected on `slotchange`. Any element with
 * `role="tab"` or that is a `Tab` instance is moved to the `tab` named slot
 * (inside the tablist) and assigned a sequential `key` attribute. The first
 * discovered tab value is used as the initial `value` selection.
 *
 * ## Context
 * Provides `value` as a context property consumed by child `Tab` and
 * `TabPanel` elements.
 *
 * @element pap-tabs
 *
 * @slot - Default slot. Accepts `pap-tab` and `pap-tabpanel` elements.
 *         Tabs are automatically re-slotted into the internal tablist.
 * @slot tab - Internal named slot rendered inside the `<pap-group role="tablist">`.
 *             Populated automatically — do not slot content here manually.
 *
 * @attr {"horizontal"|"vertical"} aria-orientation - Orientation of the tab list.
 *        Passed through to the inner `<pap-group>`. Defaults to `"horizontal"`.
 * @attr {string} value - Value of the currently active tab.
 *
 * @csspart tablist - The `<pap-group>` element wrapping the tab buttons.
 * @cssprop [--tabs-top=0px] - scroll mode: where the tablist sticks, for a page with its own sticky header
 * @cssprop [--tabs-background=var(--background)] - scroll mode: background of the sticky tablist
 *
 * @example
 * ```html
 * <pap-tabs>
 *   <pap-tab value="first">First</pap-tab>
 *   <pap-tab value="second">Second</pap-tab>
 *   <pap-tabpanel value="first">Content A</pap-tabpanel>
 *   <pap-tabpanel value="second">Content B</pap-tabpanel>
 * </pap-tabs>
 * ```
 *
 * @example Vertical orientation
 * ```html
 * <pap-tabs aria-orientation="vertical">
 *   <pap-tab value="a">Alpha</pap-tab>
 *   <pap-tabpanel value="a">Alpha panel</pap-tabpanel>
 * </pap-tabs>
 * ```
 */
export class Tabs extends CustomElement {
    static sheet = sheet;

    @property({
        attribute: "aria-orientation",
        rerender: true,
    }) orientation: Group["orientation"] = "horizontal";

    @property({
        context: true,
        attribute: "value",
        after(this: Tabs, value: string | undefined, old: string | undefined) {
            this.syncfocus();
            // the first value is where the page starts, not a reason to scroll
            if (old !== undefined && !this.spying) this.reveal();
            this.dispatchEvent(new Event("change"));
        }
    }) value?: string;

    /**
     * `"default"` shows the selected panel. `"scroll"` shows every panel below each
     * other under a sticky tablist: scrolling selects the tab of the panel being
     * read, and selecting a tab scrolls to its panel.
     */
    @property({
        after(this: Tabs) {
            this.syncmode();
        }
    }) mode: "scroll" | "default" = "default";
    @property({ attribute: "aria-label", rerender: true }) label?: string;

    /** The value comes from scrolling, so there is nothing to scroll to. */
    private spying = false;
    private spy = new ScrollSpy(this, value => {
        this.spying = true;
        this.value = value;
        this.spying = false;
        this.showtab();
    });

    private get tablist() {
        return this.shadowRoot?.querySelector<Group>("[part=\"tablist\"]") ?? null;
    }
    private get tabs() {
        return Array.from(this.querySelectorAll<HTMLElement>(":scope > [role=\"tab\"]"));
    }

    connectedCallback(): void {
        super.connectedCallback();
        this.syncmode();
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.spy.stop();
    }

    /** Scroll to the selected panel. Does nothing outside scroll mode. */
    reveal() {
        if (this.mode === "scroll" && this.value) this.spy.reveal(this.value);
    }

    private syncmode() {
        const tablist = this.tablist;
        if (this.mode === "scroll" && this.isConnected && tablist) this.spy.start(tablist);
        else this.spy.stop();
    }

    /** Keyboard focus enters the tablist on the selected tab, also when it wasn't selected by focus. */
    @bind
    private syncfocus() {
        const index = this.tabs.findIndex(tab => tab.getAttribute("value") === this.value);
        if (index !== -1 && this.tablist) this.tablist["active"] = index;
    }

    /** Bring the selected tab into a tablist that is wider than its box. */
    private showtab() {
        const tablist = this.tablist;
        const tab = this.tabs.find(tab => tab.getAttribute("value") === this.value);
        if (!tablist || !tab) return;

        const box = tablist.getBoundingClientRect();
        const { left, right } = tab.getBoundingClientRect();
        if (left < box.left) tablist.scrollLeft -= box.left - left;
        else if (right > box.right) tablist.scrollLeft += right - box.right;
    }

    @bind
    private handleslotchange(e: Event) {
        if (!(e.currentTarget instanceof HTMLSlotElement)) return;

        const elements = e.currentTarget.assignedElements();
        elements.forEach((elm, index) => {
            const role = elm.getAttribute("role");
            if (!(role === "tab" || elm instanceof Tab)) return;

            if (!this.value) 
            {
                this.value = elm.getAttribute("value") ?? undefined;
            }
            elm.setAttribute("slot", "tab");
        });
    }

    render() {
        return html`
            <pap-group 
                part="tablist" 
                role="tablist" 
                aria-orientation="${this.orientation}"
                aria-label="${this.label ?? ""}"
            >
                <slot name="tab" @slotchange="${this.syncfocus}"></slot>
            </pap-group>

            <slot @slotchange="${this.handleslotchange}"></slot>
        `
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-tabs": Tabs;
    }
}