import { hasMark, headingLevel, inCode, indent, inList, inQuote, insertImage, insertRule, linkAt, outdent, selectAll, setHeading, setLink, toggleCode, toggleList, toggleMark, toggleQuote } from "./model/commands";
import { isAtom } from "./model/document";
import type { Mark, State } from "./model/types";
import type { Command } from "./types";
import { safeUrl } from "./view";

const inText = (state: State) => !isAtom(state.lines[state.focus.line]) && !inCode(state);

const mark = (name: Mark, key: string): Command => ({
    run: state => toggleMark(state, name),
    active: state => hasMark(state, name),
    can: inText,
    key,
});

const heading = (level: number): Command => ({
    run: state => setHeading(state, level),
    active: state => headingLevel(state) === level,
    key: `Mod+Alt+${level}`,
});

/** What every editor can do. Undo, redo and the view are added by the editor itself. */
export const COMMANDS: Record<string, Command> = {
    bold: mark("bold", "Mod+B"),
    italic: mark("italic", "Mod+I"),
    strike: mark("strike", "Mod+Shift+X"),
    code: mark("code", "Mod+E"),
    paragraph: { run: state => setHeading(state, 0), key: "Mod+Alt+0" },
    "heading-1": heading(1),
    "heading-2": heading(2),
    "heading-3": heading(3),
    "heading-4": heading(4),
    "heading-5": heading(5),
    "heading-6": heading(6),
    bullets: { run: state => toggleList(state, "bullets"), active: state => inList(state, "bullets"), key: "Mod+Shift+8" },
    numbers: { run: state => toggleList(state, "numbers"), active: state => inList(state, "numbers"), key: "Mod+Shift+7" },
    quote: { run: toggleQuote, active: inQuote, key: "Mod+Shift+9" },
    codeblock: { run: (state, lang?: string) => toggleCode(state, lang), active: inCode, key: "Mod+Alt+C" },
    indent: { run: indent, can: state => indent(state) !== state, key: "Mod+]" },
    outdent: { run: outdent, can: state => inList(state), key: "Mod+[" },
    rule: { run: insertRule },
    image: {
        run: (state, src: string, alt?: string, title?: string) => (src && safeUrl(src) ? insertImage(state, src, alt, title) : null),
        can: inText,
    },
    unlink: { run: state => setLink(state), can: state => linkAt(state) !== null },
    "select-all": { run: selectAll },
};
