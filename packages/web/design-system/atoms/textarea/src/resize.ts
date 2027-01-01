/**
 * The browser's resize handle writes a fixed height, which stops an element from growing with its
 * content. With this the dragged height becomes the minimum instead. Returns the cleanup.
 */
export function growFromResize(element: HTMLElement, enabled: () => boolean = () => true): () => void {
    const { style } = element;
    // the sizes when a drag may have started
    let grabbed: { height: string, min: string } | null = null;

    const grab = () => {
        if (!enabled()) return;
        const height = `${element.offsetHeight}px`;
        grabbed = { height, min: style.minHeight };
        style.height = height;
        style.minHeight = "";
        window.addEventListener("pointerup", release);
        window.addEventListener("pointercancel", release);
    };

    const release = () => {
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
        if (!grabbed) return;

        style.minHeight = style.height === grabbed.height ? grabbed.min : style.height;
        style.height = "";
        grabbed = null;
    };

    element.addEventListener("pointerdown", grab);
    return () => {
        element.removeEventListener("pointerdown", grab);
        release();
    };
}
