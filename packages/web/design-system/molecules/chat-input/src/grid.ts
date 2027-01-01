/**
 * Arrow keys in a grid of buttons that's one Tab stop. Returns whether the key was for the grid.
 * Goes by where the buttons are on screen, as rows can have different lengths.
 */
export function moveInGrid(buttons: HTMLElement[], e: KeyboardEvent): boolean {
    const from = buttons.find(button => button === (e.target as HTMLElement));
    if (!from) return false;

    const at = buttons.indexOf(from);
    const next = getComputedStyle(from).direction === "rtl" ? -1 : 1;
    let to: HTMLElement | undefined;
    switch (e.key)
    {
        case "ArrowRight": to = buttons[at + next]; break;
        case "ArrowLeft": to = buttons[at - next]; break;
        case "ArrowDown": to = nearestRow(buttons, from, 1); break;
        case "ArrowUp": to = nearestRow(buttons, from, -1); break;
        case "Home": to = buttons[0]; break;
        case "End": to = buttons[buttons.length - 1]; break;
        default: return false;
    }
    e.preventDefault();
    if (to) focusInGrid(buttons, to);
    return true;
}

export function focusInGrid(buttons: HTMLElement[], to: HTMLElement) {
    for (const button of buttons) if (button.tabIndex === 0) button.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
}

function nearestRow(buttons: HTMLElement[], from: HTMLElement, direction: 1 | -1): HTMLElement | undefined {
    const start = from.getBoundingClientRect();
    let best: HTMLElement | undefined;
    let bestRow = Infinity;
    let bestColumn = Infinity;
    for (const button of buttons)
    {
        const rect = button.getBoundingClientRect();
        const row = (rect.top - start.top) * direction;
        if (row < start.height / 2) continue;
        const column = Math.abs(rect.left - start.left);
        if (row < bestRow - 1 || (Math.abs(row - bestRow) <= 1 && column < bestColumn)) [best, bestRow, bestColumn] = [button, row, column];
    }
    return best;
}
