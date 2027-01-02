// import statements 
// system 
import { bind, CustomElement, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";

// local 
import { DragListItem } from "components/item/component";
import { autoScroll, getScroller } from "auto-scroll";
import type { ReorderDetail } from "types";
import sheet from "./style.css" with { type: "css" };

const THRESHOLD = 4; // px the pointer moves before a press becomes a drag
const OUTSIDE = 80; // px from the list where letting go leaves the item where it was
const GLIDE = 180; // ms an item takes to its place after the drop
const SETTLE = 100; // ms for a framework to render the new order
const ANNOUNCED = 5000; // ms a message stays readable

// English until a loaded language has the key
const MESSAGES = {
    lifted: "{item} lifted, {position} of {total}. Use the arrow keys to move, Space to drop, Escape to cancel.",
    moved: "{item}, {position} of {total}",
    dropped: "{item} dropped, {position} of {total}",
    cancelled: "Move cancelled. {item}, {position} of {total}",
};

type Press = { item: DragListItem; pointerId: number; startY: number; y: number; x: number };
type Lift = { item: DragListItem; from: number; to: number };

/** Where an item is in the list's content, whatever its `translate` shows. */
function placeOf({ offsetTop: top, offsetHeight: height }: HTMLElement) {
    return { top, height, bottom: top + height };
}

/** Where the item at `from` would start when it takes the place of the one at `to`. */
function slotOf(places: ReturnType<typeof placeOf>[], from: number, to: number) {
    return to > from ? places[to].bottom - places[from].height : places[to].top;
}

/**
 * A list whose items the user can put in another order: by dragging a handle, with the keyboard,
 * or by clicking a handle and then the item whose place it should take.
 * Give it an accessible name with `aria-label` or `aria-labelledby`.
 *
 * @element pap-drag-list
 *
 * @slot - The `pap-drag-list-item` elements, in order
 *
 * @attr {boolean} disabled - Locks the order
 *
 * @fires reorder - Before an item moves, `detail` is `{ item, from, to }`. Call `preventDefault()` to
 * refuse the move, or to render the new order yourself. Bubbles
 *
 * @state lifted - While one of its items is being moved
 *
 * @csspart indicator - The place that's kept free for the item
 *
 * @example
 * ```html
 * <pap-drag-list aria-label="Breakfast order">
 *   <pap-drag-list-item>Coffee</pap-drag-list-item>
 *   <pap-drag-list-item>Porridge</pap-drag-list-item>
 *   <pap-drag-list-item>Orange juice</pap-drag-list-item>
 * </pap-drag-list>
 * ```
 */
export class DragList extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator();

    @property({
        type: Boolean,
        rerender: false,
        removeAttribute: true,
        after(this: DragList) {
            if (this.disabled) this.cancel();
            this.items.forEach(item => item.requestUpdate());
        }
    }) disabled: boolean = false;

    @query('[part="indicator"]') private indicator!: HTMLElement;

    private _internals = this.attachInternals();
    private states = this._internals.states; // held, WebKit drops the states otherwise

    // the DOM stays as it is until the drop, `lift` says what would change and `translate` shows it
    private lift: Lift | null = null;
    private press: Press | null = null; // pointer down on a handle
    private dragging = false; // the press became a drag
    private suppressClick = false; // the click that ends a drag

    private grab = 0; // where on the item the pointer holds it
    private scroller: Element | null = null;
    private frame = 0;
    private time = 0;

    private moved: DragListItem[] = []; // have a `translate`
    private glides: Animation[] = [];
    private glideFrame = 0;

    private announced: DragListItem | null = null;
    private announceTimer = 0;
    private settleTimer = 0;

    /** The list's own items in order, without those of nested lists. */
    get items(): DragListItem[] {
        return Array.from(this.children).filter((child): child is DragListItem => child instanceof DragListItem);
    }

    connectedCallback(): void {
        super.connectedCallback();
        if (!this.hasAttribute("role")) this.setAttribute("role", "list");

        this.addEventListener("pointerdown", this.handlepointerdown);
        this.addEventListener("pointermove", this.handlepointermove);
        this.addEventListener("pointerup", this.handlepointerup);
        this.addEventListener("lostpointercapture", this.handlelostpointercapture);
        this.addEventListener("mousedown", this.handlemousedown, true);
        this.addEventListener("click", this.handleclick, true);
        this.addEventListener("keydown", this.handlekeydown);
        this.addEventListener("focusout", this.handlefocusout);
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();

        this.removeEventListener("pointerdown", this.handlepointerdown);
        this.removeEventListener("pointermove", this.handlepointermove);
        this.removeEventListener("pointerup", this.handlepointerup);
        this.removeEventListener("lostpointercapture", this.handlelostpointercapture);
        this.removeEventListener("mousedown", this.handlemousedown, true);
        this.removeEventListener("click", this.handleclick, true);
        this.removeEventListener("keydown", this.handlekeydown);
        this.removeEventListener("focusout", this.handlefocusout);

        this.release();
        this.stopGlide();
        this.clearAnnouncement();
        clearTimeout(this.settleTimer);
    }

    // pointer
    @bind
    private handlepointerdown(e: PointerEvent) {
        if (e.isPrimary) this.suppressClick = false;
        if (this.press || e.button !== 0 || !e.isPrimary) return;

        const item = this.findItem(e);
        if (!item || item.locked || !e.composedPath().includes(item.handle)) return;

        this.press = { item, pointerId: e.pointerId, startY: e.clientY, x: e.clientX, y: e.clientY };
        item.handle.setPointerCapture(e.pointerId);
    }

    @bind
    private handlepointermove(e: PointerEvent) {
        if (!this.press || e.pointerId !== this.press.pointerId) return;

        this.press.x = e.clientX;
        this.press.y = e.clientY;

        if (!this.dragging && Math.abs(e.clientY - this.press.startY) > THRESHOLD) this.startDrag();
    }

    @bind
    private handlepointerup(e: PointerEvent) {
        if (!this.press || e.pointerId !== this.press.pointerId) return;
        if (!this.dragging) return void (this.press = null); // a click follows

        this.press.x = e.clientX;
        this.press.y = e.clientY;
        this.drag();

        this.drop();
    }

    // also follows a pointercancel
    @bind
    private handlelostpointercapture(e: PointerEvent) {
        if (!this.press || e.pointerId !== this.press.pointerId) return;
        if (this.dragging) this.cancel();
        this.press = null;
    }

    private startDrag() {
        if (!this.press) return;

        const item = this.press.item;
        this.grab = this.press.startY - item.getBoundingClientRect().top;
        if (this.lift) this.release(true);
        if (!this.pickup(item)) return;

        this.dragging = true;
        this.suppressClick = true; // also when the drag is cancelled before letting go
        item.setDragging(true);
        this.scroller = getScroller(this);
        this.time = performance.now();
        this.frame = requestAnimationFrame(this.handleframe);
    }

    // every frame, because the page can scroll under a pointer that's still
    @bind
    private handleframe(time: number) {
        if (!this.dragging || !this.press || !this.scroller) return;

        autoScroll(this.scroller, this.press.y, Math.max(0, time - this.time));
        this.time = time;
        this.drag();
        this.frame = requestAnimationFrame(this.handleframe);
    }

    private drag() {
        if (!this.lift || !this.press) return;

        const { item, from } = this.lift;
        const { x, y } = this.press;
        const places = this.items.map(placeOf);
        const own = places[from];
        const list = this.getBoundingClientRect();
        const pointer = y - list.top - this.clientTop + this.scrollTop;

        // follow the pointer, within the list
        const last = places[places.length - 1].bottom - own.height;
        const top = Math.max(places[0].top, Math.min(last, pointer - this.grab));
        item.style.translate = `0 ${top - own.top}px`;

        const outside = x < list.left - OUTSIDE || x > list.right + OUTSIDE || y < list.top - OUTSIDE || y > list.bottom + OUTSIDE;
        if (outside) return this.setTarget(from);

        // the place it's closest to, so it switches halfway, wherever on the item the pointer holds it
        const distances = places.map((_, index) => Math.abs(slotOf(places, from, index) - top));
        this.setTarget(distances.indexOf(Math.min(...distances)));
    }

    // click, which is also what Enter and Space on a handle give
    @bind
    private handleclick(e: MouseEvent) {
        // detail is 0 for clicks that don't come from a pointer, like Enter
        if (this.suppressClick && e.detail > 0)
        {
            this.suppressClick = false;
            e.preventDefault();
            e.stopPropagation();
            return;
        }

        const item = this.findItem(e);
        if (!item) return;

        if (this.lift)
        {
            // choosing a place, links and buttons in the items don't react
            e.preventDefault();
            e.stopPropagation();

            if (item !== this.lift.item) this.setTarget(this.items.indexOf(item));
            this.drop();
        }
        else if (!item.locked && e.composedPath().includes(item.handle) && this.pickup(item))
        {
            this.announce("lifted");
        }
    }

    // pressing an item to place the lifted one must not take the focus, that would cancel
    @bind
    private handlemousedown(e: MouseEvent) {
        if (this.lift && !this.dragging) e.preventDefault();
    }

    // keyboard
    @bind
    private handlekeydown(e: KeyboardEvent) {
        // a held Enter would lift and drop over and over
        if (e.key === "Enter" && e.repeat && this.isHandle(e)) return void e.preventDefault();
        if (!this.lift) return;

        if (e.key === "Escape")
        {
            e.preventDefault();
            e.stopPropagation(); // a dialog around the list stays open
            this.cancel();
            return;
        }

        if (this.dragging) return;

        const { to } = this.lift;
        const last = this.items.length - 1;
        let target: number;
        if (e.key === "ArrowUp") target = Math.max(0, to - 1);
        else if (e.key === "ArrowDown") target = Math.min(last, to + 1);
        else if (e.key === "Home") target = 0;
        else if (e.key === "End") target = last;
        else return;

        e.preventDefault();
        e.stopPropagation();
        if (target === to) return;

        this.setTarget(target);
        this.indicator.scrollIntoView({ block: "nearest" }); // already there, the item is on its way
        this.announce("moved");
    }

    @bind
    private handlefocusout() {
        if (this.lift && !this.dragging) this.cancel();
    }

    // items added or removed while one is lifted
    @bind
    private handleslotchange() {
        if (!this.lift) return;

        const items = this.items;
        const from = items.indexOf(this.lift.item);
        if (from < 0) return void this.release();

        const moved = this.lift.to !== this.lift.from;
        this.lift.from = from;
        this.setTarget(moved ? Math.min(this.lift.to, items.length - 1) : from);
    }

    // lift, target, drop and cancel, shared by every way to move an item
    private pickup(item: DragListItem) {
        const from = this.items.indexOf(item);
        if (from < 0) return false;

        clearTimeout(this.settleTimer);
        this.stopGlide();
        item.handle.focus({ preventScroll: true }); // Safari doesn't focus a clicked button
        this.lift = { item, from, to: from };
        item.setLifted(true);
        this.states.add("lifted");
        this.indicator.style.borderRadius = getComputedStyle(item).borderRadius;
        this.setTarget(from);
        return true;
    }

    /** Opens the place the item would get, by moving the items between there and where it was. */
    private setTarget(to: number) {
        if (!this.lift) return;
        this.lift.to = to;

        const { item, from } = this.lift;
        const items = this.items;
        const places = items.map(placeOf);
        const own = places[from];

        const top = slotOf(places, from, to);

        let step = 0; // its height and a gap
        if (to > from) step = own.top - places[from + 1].top;
        else if (to < from) step = own.bottom - places[from - 1].bottom;

        this.moved.filter(other => !items.includes(other)).forEach(other => other.style.translate = "");
        this.moved = items;
        items.forEach((other, index) => {
            if (other === item) return;
            const passed = index >= Math.min(from, to) && index <= Math.max(from, to);
            other.style.translate = passed && step ? `0 ${step}px` : "";
        });
        // without a pointer to follow it goes to its place right away
        if (!this.dragging) item.style.translate = top === own.top ? "" : `0 ${top - own.top}px`;

        this.indicator.hidden = false;
        this.indicator.style.top = `${top}px`;
        this.indicator.style.height = `${own.height}px`;
    }

    /** Lets the items slide from where they look to be now to where they are in the next frame. */
    private glide(raised: DragListItem) {
        this.stopGlide();
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const tops = () => {
            const list = this.getBoundingClientRect().top - this.scrollTop;
            return new Map(this.items.map(item => [item, item.getBoundingClientRect().top - list]));
        };
        const before = tops();
        this.glideFrame = requestAnimationFrame(() => {
            for (const [item, top] of tops())
            {
                const distance = (before.get(item) ?? top) - top;
                if (Math.abs(distance) < 1) continue;
                const zIndex = item === raised ? 1 : 0;
                this.glides.push(item.animate({ translate: [`0 ${distance}px`, "0 0"], zIndex: [zIndex, zIndex] }, { duration: GLIDE, easing: "ease-out" }));
            }
        });
    }

    private stopGlide() {
        cancelAnimationFrame(this.glideFrame);
        this.glides.forEach(animation => animation.cancel());
        this.glides = [];
    }

    private drop() {
        if (!this.lift) return;

        const { item, from, to } = this.lift;
        this.glide(item);
        this.release();
        if (from === to) return this.announce("dropped", item);

        const others = this.items.filter(other => other !== item);
        const allowed = this.dispatchEvent(new CustomEvent<ReorderDetail>("reorder", {
            bubbles: true,
            cancelable: true,
            detail: { item, from, to },
        }));

        if (allowed)
        {
            // next to an item, so other children keep their place
            if (to > from) others[to - 1].after(item);
            else others[to].before(item);
            item.handle.focus();
        }

        // the message needs the item in its place, and whoever prevented the move may still render it
        clearTimeout(this.settleTimer);
        this.settleTimer = window.setTimeout(() => {
            if (item.parentElement !== this) return;

            const { activeElement } = this.getRootNode() as Document | ShadowRoot;
            if (!activeElement || activeElement === document.body) item.handle.focus();
            const moved = this.items.indexOf(item) !== from;
            this.announce(moved ? "dropped" : "cancelled", item);
        }, SETTLE);
    }

    /** Put a lifted item down where it was. Does nothing when none is lifted. */
    cancel() {
        if (!this.lift) return;

        const { item } = this.lift;
        this.glide(item);
        this.release();
        this.announce("cancelled", item);
    }

    private release(keepPress = false) {
        cancelAnimationFrame(this.frame);

        if (this.lift)
        {
            const { item } = this.lift;
            item.setLifted(false);
            item.setDragging(false);
        }
        this.moved.forEach(item => item.style.translate = "");
        this.moved = [];

        this.lift = null;
        this.dragging = false;
        this.scroller = null;
        if (!keepPress) this.press = null;
        this.states.delete("lifted");
        if (this.indicator) this.indicator.hidden = true;
    }

    // announcements. They're made in the item, a list may only contain list items
    private announce(key: keyof typeof MESSAGES, item = this.lift?.item) {
        if (!item) return;

        const items = this.items;
        const position = this.lift ? this.lift.to : items.indexOf(item);
        const variables: Record<string, unknown> = { item: item.name, position: position + 1, total: items.length };
        const translated = this.t(`drag-list.${key}`, variables);
        const message = translated === `drag-list.${key}`
            ? MESSAGES[key].replace(/{(\w+)}/g, (_, name) => String(variables[name]))
            : translated;

        this.clearAnnouncement();
        this.announced = item;
        item.status.textContent = message;
        this.announceTimer = window.setTimeout(this.clearAnnouncement, ANNOUNCED);
    }

    @bind
    private clearAnnouncement() {
        clearTimeout(this.announceTimer);
        if (this.announced?.status) this.announced.status.textContent = "";
        this.announced = null;
    }

    // helper functions
    // the item of this list an event came from, also when that was in a list nested in it
    private findItem(e: Event) {
        return this.items.find(item => e.composedPath().includes(item)) ?? null;
    }

    private isHandle(e: Event) {
        const item = this.findItem(e);
        return !!item && e.composedPath().includes(item.handle);
    }

    render() {
        return html`
            <slot @slotchange="${this.handleslotchange}"></slot>
            <span part="indicator" aria-hidden="true" hidden></span>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-drag-list": DragList;
    }
}
