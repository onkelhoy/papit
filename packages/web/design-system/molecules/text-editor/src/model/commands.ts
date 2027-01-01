import { collapse, compare, formatAt, isAtom, isCollapsed, isList, lengthOf, mapRuns, merge, normalize, paragraph, plain, range, slice, stripped, textOf, withMark } from "./document";
import { OBJECT, type Line, type ListType, type Mark, type Point, type Run, type State, type Wrap } from "./types";

// Every command takes a state and returns the next one, or the same one when there's nothing to do.

const put = (state: State, from: number, count: number, lines: Line[], point: Point): State =>
    ({ lines: normalize([...state.lines.slice(0, from), ...lines, ...state.lines.slice(from + count)]), ...collapse(point) });

const replace = (state: State, change: (line: Line, index: number) => Line): State => {
    const [from, to] = range(state);
    const lines = state.lines.map((line, i) => (i < from.line || i > to.line ? line : change(line, i)));
    return lines.some((line, i) => line !== state.lines[i]) ? { ...state, lines: normalize(lines) } : state;
};

const selectedLines = (state: State) => {
    const [from, to] = range(state);
    return state.lines.slice(from.line, to.line + 1);
};

// ---------------------------------------------------------------- text

/** Removes what's between two points, joining the lines around it. */
export function deleteRange(state: State, from: Point, to: Point): State {
    if (compare(from, to) >= 0) return state;
    const first = state.lines[from.line];
    const last = state.lines[to.line];
    if (from.line === to.line)
    {
        if (isAtom(first)) return put(state, from.line, 1, [paragraph([], first.wraps)], { line: from.line, offset: 0 });
        return put(state, from.line, 1, [{ ...first, runs: merge([...slice(first.runs, 0, from.offset), ...slice(first.runs, to.offset)]) }], from);
    }

    const head = isAtom(first) ? paragraph([], first.wraps) : first;
    const tail = isAtom(last) ? [] : slice(last.runs, to.offset);
    const runs = [...slice(head.runs, 0, from.offset), ...(head.kind === "code" ? stripped(tail) : tail)];
    // an empty start takes the look of the line that's left, like a native editor
    const base = from.offset === 0 && !isAtom(last) && tail.length ? { ...last, wraps: head.wraps } : head;
    return put(state, from.line, to.line - from.line + 1, [{ ...base, runs: merge(runs) }], from);
}

export const deleteSelection = (state: State): State => deleteRange(state, ...range(state));

/** Puts text at the caret or over the selection. It gets the formatting around it, or the one that was switched on. */
export function insertText(state: State, text: string): State {
    const marks = state.marks ?? (isCollapsed(state) ? undefined : firstMarks(state));
    const clean = deleteSelection(state);
    const at = clean.focus;
    const line = clean.lines[at.line];
    if (isAtom(line)) return insertText(put(clean, at.line, 1, [line, paragraph()], { line: at.line + 1, offset: 0 }), text);

    const format = formatAt(line, at.offset);
    const run: Run = { text, ...format, ...(marks && line.kind !== "code" ? { marks } : {}) };
    return put(clean, at.line, 1, [{ ...line, runs: merge([...slice(line.runs, 0, at.offset), run, ...slice(line.runs, at.offset)]) }], { line: at.line, offset: at.offset + text.length });
}

// text that replaces a selection looks like its first character
function firstMarks(state: State): Mark[] | undefined {
    const [from, to] = range(state);
    const line = state.lines[from.line];
    if (from.line === to.line || from.offset < lengthOf(line)) return slice(line.runs, from.offset, from.offset + 1)[0]?.marks;
    return undefined;
}

/** Replaces part of a line's text and keeps the formatting around it, for changes the browser made by itself. */
export function replaceText(state: State, line: number, from: number, to: number, text: string): State {
    const marks = state.marks;
    return insertText({ ...state, anchor: { line, offset: from }, focus: { line, offset: to }, marks }, text);
}

export const insertImage = (state: State, src: string, alt = "", title?: string): State =>
    insertRuns(state, [{ text: OBJECT, marks: [], image: { src, alt, ...(title ? { title } : {}) } }]);

export function insertRuns(state: State, runs: Run[]): State {
    const clean = deleteSelection(state);
    const at = clean.focus;
    const line = clean.lines[at.line];
    if (isAtom(line)) return insertRuns(put(clean, at.line, 1, [line, paragraph()], { line: at.line + 1, offset: 0 }), runs);

    const added = line.kind === "code" ? stripped(runs) : runs;
    const length = added.reduce((sum, run) => sum + run.text.length, 0);
    return put(clean, at.line, 1, [{ ...line, runs: merge([...slice(line.runs, 0, at.offset), ...added, ...slice(line.runs, at.offset)]) }], { line: at.line, offset: at.offset + length });
}

/** Puts lines at the caret. Text at either end joins the line that's there. */
export function insertLines(state: State, lines: Line[]): State {
    if (!lines.length) return state;
    const plainLine = (line: Line) => line.kind === "paragraph" && !line.wraps.length;
    if (lines.length === 1 && plainLine(lines[0])) return insertRuns(state, lines[0].runs);

    const clean = deleteSelection(state);
    const at = clean.focus;
    const line = clean.lines[at.line];
    if (line.kind === "code") return insertText(clean, lines.map(textOf).join("\n"));

    const head = isAtom(line) ? line : { ...line, runs: slice(line.runs, 0, at.offset) };
    const tail = isAtom(line) ? [] : slice(line.runs, at.offset);

    const added = [...lines];
    if (!isAtom(line) && plainLine(added[0]) && head.runs.length) added[0] = { ...head, runs: merge([...head.runs, ...added[0].runs]) };
    else if (isAtom(line) || head.runs.length) added.unshift(head);

    const last = added[added.length - 1];
    const joins = !isAtom(last) && last.kind !== "code";
    const end = { line: at.line + added.length - 1, offset: isAtom(last) ? 0 : lengthOf(last) };
    if (tail.length && joins) added[added.length - 1] = { ...last, runs: merge([...last.runs, ...tail]) };
    else if (tail.length) added.push({ ...line, runs: tail });
    return put(clean, at.line, 1, added, end);
}

// ---------------------------------------------------------------- Enter and Backspace

/** Enter: a new line, or out of the list, quote or code block when the line is empty. */
export function splitLine(state: State): State {
    const clean = deleteSelection(state);
    const at = clean.focus;
    const line = clean.lines[at.line];
    const next = { line: at.line + 1, offset: 0 };
    if (isAtom(line)) return put(clean, at.line, 1, [line, paragraph([], line.wraps.map(continues))], next);

    const text = textOf(line);
    if (line.kind === "code")
    {
        // Enter on the last, empty line of a code block leaves it
        if (at.offset === text.length && (text.endsWith("\n") || !text)) return put(clean, at.line, 1, [
            ...(text ? [{ ...line, runs: plain(text.slice(0, -1)) }] : []),
            paragraph([], text ? line.wraps.map(continues) : line.wraps),
        ], text ? next : { line: at.line, offset: 0 });
        return insertText(clean, "\n");
    }

    if (!text && line.wraps.length) return lift(clean);

    // a new item, or another line in the same quote
    const wraps = line.wraps.map((wrap, level) => (level === line.wraps.length - 1 && isList(wrap) && wrap.first ? fresh(wrap) : continues(wrap)));
    const before = { ...line, runs: slice(line.runs, 0, at.offset) };
    const rest = slice(line.runs, at.offset);
    // Enter at the end of a heading goes on with normal text, at its start it moves the heading down
    const after: Line = line.kind === "heading" && !rest.length ? paragraph([], wraps) : { ...line, wraps, runs: rest };
    const above: Line = line.kind === "heading" && !before.runs.length ? paragraph([], line.wraps) : before;
    return { ...put(clean, at.line, 1, [above, after], next), marks: rest.length ? undefined : state.marks };
}

const continues = (wrap: Wrap): Wrap => (isList(wrap) ? { type: wrap.type, first: false } : wrap);
const fresh = (wrap: Extract<Wrap, { first: boolean }>): Wrap => ({ type: wrap.type, first: true, ...(wrap.checked === undefined ? {} : { checked: false }) });

// one step out of the innermost list or quote
function lifted(line: Line): Line {
    const wraps = line.wraps.slice(0, -1);
    const last = wraps[wraps.length - 1];
    if (isList(last) && isList(line.wraps[line.wraps.length - 1])) wraps[wraps.length - 1] = fresh(last);
    return { ...line, wraps };
}

const lift = (state: State) => replace(state, line => (line.wraps.length ? lifted(line) : line));

/** Backspace at the start of a line: first its look goes, then it joins the line above. */
export function joinBackward(state: State): State {
    const at = state.focus;
    const line = state.lines[at.line];
    const above = state.lines[at.line - 1];
    if (isAtom(line)) return put(state, at.line, 1, [paragraph([], line.wraps)], { line: at.line, offset: 0 });
    if (line.kind !== "paragraph") return put(state, at.line, 1, [{ ...paragraph(line.runs, line.wraps) }], at);

    const last = line.wraps[line.wraps.length - 1];
    if (last && (!isList(last) || last.first)) return lift(state);
    if (!above) return state;
    if (isAtom(above)) return put(state, at.line - 1, 2, [line], { line: at.line - 1, offset: 0 });
    return deleteRange(state, { line: at.line - 1, offset: lengthOf(above) }, at);
}

/** Delete at the end of a line. */
export function joinForward(state: State): State {
    const at = state.focus;
    const below = state.lines[at.line + 1];
    if (isAtom(state.lines[at.line])) return joinBackward(state);
    if (!below) return state;
    if (isAtom(below)) return put(state, at.line, 2, [state.lines[at.line]], at);
    return deleteRange(state, at, { line: at.line + 1, offset: 0 });
}

// ---------------------------------------------------------------- formatting

/** Whether everything selected has the mark, or what's typed next will. */
export function hasMark(state: State, mark: Mark): boolean {
    if (isCollapsed(state)) return (state.marks ?? formatAt(state.lines[state.focus.line], state.focus.offset).marks).includes(mark);
    const runs = selectedRuns(state);
    return runs.length > 0 && runs.every(run => run.marks.includes(mark));
}

function selectedRuns(state: State): Run[] {
    const [from, to] = range(state);
    return selectedLines(state).flatMap((line, i) => {
        if (isAtom(line) || line.kind === "code") return [];
        return slice(line.runs, i === 0 ? from.offset : 0, from.line + i === to.line ? to.offset : Infinity).filter(run => !run.image);
    });
}

/** With a mixed selection everything gets the mark first, and loses it the next time. */
export function toggleMark(state: State, mark: Mark): State {
    const on = !hasMark(state, mark);
    if (isCollapsed(state))
    {
        const line = state.lines[state.focus.line];
        if (isAtom(line) || line.kind === "code") return state;
        const marks = state.marks ?? formatAt(line, state.focus.offset).marks;
        return { ...state, marks: withMark({ text: "", marks }, mark, on).marks };
    }
    return mapSelection(state, run => (run.image ? run : withMark(run, mark, on)));
}

function mapSelection(state: State, change: (run: Run) => Run): State {
    const [from, to] = range(state);
    return replace(state, (line, i) => {
        if (isAtom(line) || line.kind === "code") return line;
        return { ...line, runs: mapRuns(line.runs, i === from.line ? from.offset : 0, i === to.line ? to.offset : Infinity, change) };
    });
}

/** The link at the caret or the start of the selection. */
export function linkAt(state: State): { href: string; title?: string; from: number; to: number; line: number } | null {
    const [at] = range(state);
    const line = state.lines[at.line];
    let from = 0;
    for (let i = 0; i < line.runs.length; i++)
    {
        const { href, title } = line.runs[i];
        let to = from + line.runs[i].text.length;
        // a link can have several runs, like one with a bold word
        while (href !== undefined && line.runs[i + 1]?.href === href) to += line.runs[++i].text.length;
        if (href !== undefined && at.offset >= from && (at.offset < to || (isCollapsed(state) && at.offset === to))) return { href, title, from, to, line: at.line };
        from = to;
    }
    return null;
}

/**
 * Links the selection, changes the link at the caret, or puts in a new one. Without `href` the link goes.
 * `text` is what's shown for a new one, the address by default.
 */
export function setLink(state: State, href?: string, text?: string): State {
    const link = linkAt(state);
    const change = ({ href: _, title: __, ...run }: Run): Run => (href ? { ...run, href } : run);

    if (!isCollapsed(state)) return mapSelection(state, change);
    if (link) return { ...state, lines: state.lines.map((line, i) => (i === link.line ? { ...line, runs: mapRuns(line.runs, link.from, link.to, change) } : line)) };
    if (!href) return state;
    return insertRuns(state, [{ text: text || href, marks: [], href }]);
}

// ---------------------------------------------------------------- lines

export const headingLevel = (state: State): number | undefined => {
    const lines = selectedLines(state);
    return lines.every(line => line.kind === "heading" && line.level === lines[0].level) ? lines[0].level : undefined;
};

/** Makes the selected lines headings, or normal text again when they already are (or with level 0). */
export function setHeading(state: State, level: number): State {
    const off = level === 0 || headingLevel(state) === level;
    return replace(state, line => {
        if (isAtom(line)) return line;
        const { kind, level: _, lang, ...rest } = line;
        return off ? { ...rest, kind: "paragraph" } : { ...rest, kind: "heading", level };
    });
}

const listAt = (line: Line) => line.wraps.reduce((found, wrap, i) => (isList(wrap) ? i : found), -1);

export const inList = (state: State, type?: ListType): boolean => selectedLines(state).every(line => {
    const wrap = line.wraps[listAt(line)];
    return !!wrap && (!type || wrap.type === type);
});

export function toggleList(state: State, type: ListType): State {
    const off = inList(state, type);
    return replace(state, line => {
        const at = listAt(line);
        if (at < 0) return off ? line : { ...line, wraps: [...line.wraps, { type, first: true }] };
        const wraps = [...line.wraps];
        if (off) wraps.splice(at, 1);
        else wraps[at] = { type, first: (wraps[at] as { first: boolean }).first };
        return { ...line, wraps };
    });
}

export const inQuote = (state: State) => selectedLines(state).every(line => line.wraps.some(wrap => wrap.type === "quote"));

export function toggleQuote(state: State): State {
    const off = inQuote(state);
    return replace(state, line => {
        const at = line.wraps.map(wrap => wrap.type).lastIndexOf("quote");
        if (off) return { ...line, wraps: line.wraps.filter((_, i) => i !== at) };
        return at < 0 ? { ...line, wraps: [{ type: "quote" }, ...line.wraps] } : line;
    });
}

export const inCode = (state: State) => selectedLines(state).every(line => line.kind === "code");

/** Turns the selected lines into one code block, or a code block back into a line each. */
export function toggleCode(state: State, lang?: string): State {
    const [from, to] = range(state);
    const lines = selectedLines(state);
    if (inCode(state))
    {
        const out = lines.flatMap(line => textOf(line).split("\n").map((text, i) => paragraph(plain(text), i === 0 ? line.wraps : line.wraps.map(continues))));
        return put(state, from.line, lines.length, out, { line: from.line, offset: 0 });
    }

    const texts = lines.map(line => stripped(line.runs)[0]?.text ?? "");
    const offset = texts.slice(0, -1).reduce((sum, text) => sum + text.length + 1, 0) + Math.min(to.offset, texts[texts.length - 1].length);
    return put(state, from.line, lines.length, [{ kind: "code", wraps: lines[0].wraps, runs: plain(texts.join("\n")), ...(lang ? { lang } : {}) }], { line: from.line, offset });
}

export function insertRule(state: State): State {
    const clean = deleteSelection(state);
    const line = clean.lines[clean.focus.line];
    const rule: Line = { kind: "rule", wraps: line.wraps.map(continues), runs: [] };
    if (lengthOf(line)) return put(clean, clean.focus.line, 1, [line, rule, paragraph([], rule.wraps)], { line: clean.focus.line + 2, offset: 0 });
    return put(clean, clean.focus.line, 1, [{ ...rule, wraps: line.wraps }, paragraph([], rule.wraps)], { line: clean.focus.line + 1, offset: 0 });
}

/** One level deeper in the list. Needs an item above to go under. */
export function indent(state: State): State {
    const [from] = range(state);
    const first = state.lines[from.line];
    const at = listAt(first);
    const above = state.lines[from.line - 1];
    if (at < 0 || listAt(above ?? paragraph()) < at) return state;
    return replace(state, line => {
        const own = listAt(line);
        if (own < 0) return line;
        const wrap = line.wraps[own] as Extract<Wrap, { first: boolean }>;
        return { ...line, wraps: [...line.wraps.slice(0, own), continues(wrap), { ...wrap, start: undefined }, ...line.wraps.slice(own + 1)] };
    });
}

/** One level out, and out of the list from the first level. */
export const outdent = (state: State): State => replace(state, line => {
    const at = listAt(line);
    if (at < 0) return line;
    const wraps = line.wraps.filter((_, i) => i !== at);
    const outer = wraps[at - 1];
    if (isList(outer)) wraps[at - 1] = fresh(outer);
    return { ...line, wraps };
});

// ---------------------------------------------------------------- selection

export const clamp = (state: State, point: Point): Point => {
    const line = Math.max(0, Math.min(point.line, state.lines.length - 1));
    return { line, offset: Math.max(0, Math.min(point.offset, isAtom(state.lines[line]) ? 0 : lengthOf(state.lines[line]))) };
};

export const select = (state: State, anchor: Point, focus = anchor): State =>
    ({ lines: state.lines, anchor: clamp(state, anchor), focus: clamp(state, focus) });

export const selectAll = (state: State): State =>
    select(state, { line: 0, offset: 0 }, { line: state.lines.length - 1, offset: Infinity });
