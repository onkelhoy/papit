export const APPLE = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Whether a key press is the shortcut. Digits and brackets go by their place on the keyboard, Shift changes what they type. */
export function matches(e: KeyboardEvent, shortcut: string): boolean {
    const parts = shortcut.split("+");
    const key = parts.pop()!;
    const mod = parts.includes("Mod");
    if (e.shiftKey !== parts.includes("Shift") || e.altKey !== parts.includes("Alt")) return false;
    if (e.metaKey !== (mod && APPLE) || e.ctrlKey !== ((mod && !APPLE) || parts.includes("Ctrl"))) return false;
    if (/^\d$/.test(key)) return e.code === `Digit${key}`;
    // with Alt a letter types something else on a Mac, and brackets need Alt on many keyboards
    if (e.altKey && e.code === `Key${key}`) return true;
    if (key === "]" && e.code === "BracketRight" || key === "[" && e.code === "BracketLeft") return true;
    return e.key.toLowerCase() === key.toLowerCase();
}

/** For `aria-keyshortcuts`. */
export const ariaKeys = (shortcut: string) => shortcut.replace("Mod", APPLE ? "Meta" : "Control").replace("Ctrl", "Control");

/** For people: ⌘⇧X or Ctrl+Shift+X. */
export function readable(shortcut: string) {
    if (!APPLE) return shortcut.replace("Mod", "Ctrl");
    const signs: Record<string, string> = { Mod: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃" };
    return shortcut.split("+").map(part => signs[part] ?? part).join("");
}
