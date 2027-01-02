// changing page: quick enough to never wait for, in px and ms
export const TURN_DISTANCE = 12;
const TURN_OUT = 60;
const TURN_IN = 200;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

/** Fades to nothing and stays there until it's cancelled. */
export function turnOut(element: Element) {
    return element.animate({ opacity: 0 }, { duration: TURN_OUT, fill: "forwards" });
}

/** Fades in from `x`, `y` px away. */
export function turnIn(element: Element, x: number, y: number) {
    return element.animate({ opacity: [0, 1], translate: [`${x}px ${y}px`, "0 0"] }, { duration: TURN_IN, easing: EASING });
}

/** Glides from a height it had before to the one it has now. */
export function turnHeight(element: Element, before: number) {
    const { height } = element.getBoundingClientRect();
    if (Math.abs(height - before) < 1) return;
    element.animate({ height: [`${before}px`, `${height}px`] }, { duration: TURN_IN, easing: EASING });
}
