/** How long the scroller has to be still before a scroll we started counts as done. */
const SETTLE = 150;

/** The element that scrolls `element`, which can be the element itself. */
function findScroller(element: Element): Element {
    const root = document.scrollingElement ?? document.documentElement;

    let current: Node | null = element;
    while (current)
    {
        if (current === document.documentElement) return root;
        if (current instanceof Element)
        {
            // the overflow of body belongs to the page, unless html has its own
            const page = current === document.body && getComputedStyle(document.documentElement).overflowY === "visible";
            if (!page && /auto|scroll/.test(getComputedStyle(current).overflowY)) return current;
        }

        const slot: Element | null = current instanceof Element ? current.assignedSlot : null;
        current = slot ?? (current instanceof ShadowRoot ? current.host : current.parentNode);
    }

    return root;
}

/**
 * Tells which panel is being read while the page, or any scrolling element
 * around the tabs, scrolls. Used by `pap-tabs` in scroll mode.
 *
 * @internal
 */
export class ScrollSpy {
    private tablist: HTMLElement | null = null;
    private scroller: Element | null = null;
    private frame = 0;
    /** Set while a scroll started by `reveal` runs, it passes panels nobody picked. */
    private held: ReturnType<typeof setTimeout> | null = null;
    private observer = new ResizeObserver(() => this.measure());

    constructor(private host: HTMLElement, private select: (value: string) => void) { }

    private get panels() {
        return Array.from(this.host.querySelectorAll<HTMLElement>(":scope > [role=\"tabpanel\"]"));
    }
    private get vertical() {
        return this.host.getAttribute("aria-orientation") === "vertical";
    }

    start(tablist: HTMLElement) {
        if (this.tablist === tablist) return;
        this.tablist = tablist;
        // the observer first reports after the next scroll event, which would be missed
        this.measure();
        this.observer.observe(this.host);
        this.observer.observe(tablist);
    }

    stop() {
        this.observer.disconnect();
        this.listen(null);
        this.release();
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.tablist = null;
    }

    /** Scroll to the panel with this value. */
    reveal(value: string) {
        const panel = this.panels.find(panel => panel.getAttribute("value") === value);
        if (!this.tablist || !panel) return;

        this.hold();
        const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({ block: "start", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
    }

    // the layout can change which element scrolls and how much the tablist covers
    private measure() {
        if (!this.tablist) return;
        this.listen(findScroller(this.host));

        const slot = this.host.shadowRoot?.querySelector<HTMLElement>("slot:not([name])");
        slot?.style.setProperty("--tablist-size", this.vertical ? "0px" : `${this.tablist.offsetHeight}px`);
    }

    private listen(scroller: Element | null) {
        if (this.scroller === scroller) return;

        const target = (element: Element) => element === document.scrollingElement ? document : element;
        if (this.scroller)
        {
            const old = target(this.scroller);
            old.removeEventListener("scroll", this.handlescroll);
            old.removeEventListener("wheel", this.release);
            old.removeEventListener("touchmove", this.release);
        }
        if (scroller)
        {
            const next = target(scroller);
            next.addEventListener("scroll", this.handlescroll, { passive: true });
            // the user takes over from a scroll we started
            next.addEventListener("wheel", this.release, { passive: true });
            next.addEventListener("touchmove", this.release, { passive: true });
        }
        this.scroller = scroller;
    }

    private hold() {
        if (this.held) clearTimeout(this.held);
        this.held = setTimeout(this.release, SETTLE);
    }

    private release = () => {
        if (this.held) clearTimeout(this.held);
        this.held = null;
    }

    private handlescroll = () => {
        if (this.held) return this.hold();
        if (this.frame) return;

        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            if (this.held) return;
            const value = this.current()?.getAttribute("value");
            if (value) this.select(value);
        });
    }

    /** The last panel that starts above the line right below the tablist. */
    private current(): HTMLElement | undefined {
        const { tablist, scroller, panels } = this;
        if (!tablist || !scroller) return;

        const box = tablist.getBoundingClientRect();
        let line = this.vertical ? box.top : box.bottom;

        // short panels at the end never reach the tablist, so the line goes down to meet them
        const top = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top + scroller.clientTop;
        const below = Math.max(0, top + scroller.clientHeight - line);
        const range = scroller.scrollHeight - scroller.clientHeight;
        const left = Math.max(0, range - scroller.scrollTop);
        const ramp = Math.min(below, range);
        if (left < ramp) line += below * (1 - left / ramp);

        return panels.findLast(panel => panel.getBoundingClientRect().top <= line + 1) ?? panels[0];
    }
}
