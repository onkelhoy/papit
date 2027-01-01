const EDGE = 48; // px from the edge where scrolling starts
const SPEED = 0.8; // px per ms, at the very edge

/** The nearest element that scrolls `element` vertically, itself included. */
export function getScroller(element: Element): Element {
    let current: Element | null = element;
    while (current && current !== document.documentElement && current !== document.body)
    {
        if (current.scrollHeight > current.clientHeight && /auto|scroll/.test(getComputedStyle(current).overflowY)) return current;
        current = current.assignedSlot ?? current.parentElement ?? (current.getRootNode() as ShadowRoot).host ?? null;
    }

    return document.scrollingElement ?? document.documentElement;
}

/** Scrolls while `y` (viewport) is close to the top or bottom edge, faster the closer it gets. */
export function autoScroll(scroller: Element, y: number, delta: number) {
    const isPage = scroller === document.scrollingElement;
    const box = scroller.getBoundingClientRect();
    const top = isPage ? 0 : Math.max(0, box.top);
    const bottom = isPage ? window.innerHeight : Math.min(window.innerHeight, box.bottom);

    let strength = 0;
    if (y < top + EDGE) strength = Math.max(-1, (y - top) / EDGE - 1);
    else if (y > bottom - EDGE) strength = Math.min(1, 1 - (bottom - y) / EDGE);

    if (strength !== 0) scroller.scrollBy({ top: strength * SPEED * delta, behavior: "instant" });
}
