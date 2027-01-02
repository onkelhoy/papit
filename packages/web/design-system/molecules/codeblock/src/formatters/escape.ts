const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Code as text: every piece of it goes through here before it's put between the highlighting spans. */
export function escape(text: string) {
    return text.replace(/[&<>"]/g, char => ENTITIES[char]);
}
