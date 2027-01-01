import { MARKS, type Line, type Mark, type Point, type Run, type State, type Wrap } from "./types";

export const paragraph = (runs: Run[] = [], wraps: Wrap[] = []): Line => ({ kind: "paragraph", wraps, runs });

export const create = (lines: Line[] = [paragraph()]): State => {
    const end = { line: 0, offset: 0 };
    return { lines: normalize(lines), anchor: end, focus: end };
};

export const textOf = (line: Line) => line.runs.map(run => run.text).join("");
export const lengthOf = (line: Line) => line.runs.reduce((sum, run) => sum + run.text.length, 0);

/** Rules and tables hold no text to edit. */
export const isAtom = (line: Line) => line.kind === "rule" || line.kind === "table";
export const isList = (wrap: Wrap | undefined): wrap is Extract<Wrap, { first: boolean }> => !!wrap && wrap.type !== "quote";

export const compare = (a: Point, b: Point) => a.line - b.line || a.offset - b.offset;
export const isCollapsed = (state: State) => compare(state.anchor, state.focus) === 0;

/** The selection in document order. */
export const range = (state: State): [Point, Point] =>
    compare(state.anchor, state.focus) <= 0 ? [state.anchor, state.focus] : [state.focus, state.anchor];

export const collapse = (point: Point) => ({ anchor: point, focus: point });

// ---------------------------------------------------------------- runs

const sameImage = (a: Run["image"], b: Run["image"]) => a === b || (!!a && !!b && a.src === b.src && a.alt === b.alt && a.title === b.title);

const sameFormat = (a: Run, b: Run) =>
    a.href === b.href && a.title === b.title && a.marks.length === b.marks.length && a.marks.every(mark => b.marks.includes(mark));

export const sameRuns = (a: Run[], b: Run[]) =>
    a.length === b.length && a.every((run, i) => run.text === b[i].text && sameFormat(run, b[i]) && sameImage(run.image, b[i].image));

/** Joins neighbours with the same formatting and drops empty runs, so formatting never piles up. */
export function merge(runs: Run[]): Run[] {
    const out: Run[] = [];
    for (const run of runs)
    {
        if (!run.text) continue;
        const last = out[out.length - 1];
        if (last && !last.image && !run.image && sameFormat(last, run)) out[out.length - 1] = { ...last, text: last.text + run.text };
        else out.push(run);
    }
    return out;
}

export function slice(runs: Run[], from: number, to = Infinity): Run[] {
    const out: Run[] = [];
    let at = 0;
    for (const run of runs)
    {
        const text = run.text.slice(Math.max(0, from - at), Math.max(0, to - at));
        if (text) out.push(text === run.text ? run : { ...run, text });
        at += run.text.length;
    }
    return out;
}

/** Changes the runs between two offsets. */
export const mapRuns = (runs: Run[], from: number, to: number, change: (run: Run) => Run) =>
    merge([...slice(runs, 0, from), ...slice(runs, from, to).map(change), ...slice(runs, to)]);

export const withMark = (run: Run, mark: Mark, on: boolean): Run => {
    if (run.marks.includes(mark) === on) return run;
    return { ...run, marks: MARKS.filter(other => (other === mark ? on : run.marks.includes(other))) };
};

export const plain = (text: string): Run[] => (text ? [{ text, marks: [] }] : []);

/** Code blocks hold plain text only. */
export const stripped = (runs: Run[]) => plain(runs.map(run => (run.image ? run.image.alt : run.text)).join(""));

/** Formatting that text typed at a point gets: that of the character before it. */
export function formatAt(line: Line, offset: number): Pick<Run, "marks" | "href" | "title"> {
    if (line.kind === "code") return { marks: [] };
    const before = slice(line.runs, offset - 1, offset)[0];
    const after = slice(line.runs, offset, offset + 1)[0];
    const near = offset > 0 ? before : after;
    // typing at the end of a link goes outside of it
    const link = before?.href !== undefined && before.href === after?.href ? { href: before.href, title: before.title } : {};
    return { marks: near?.marks ?? [], ...link };
}

// ---------------------------------------------------------------- lines

/** Keeps the rules a document always follows: there is a line, and the last one can hold the caret. */
export function normalize(lines: Line[]): Line[] {
    const last = lines[lines.length - 1];
    return continued(!last || isAtom(last) ? [...lines, paragraph()] : lines);
}

/** A line only continues a list item when the line above is in the same one, otherwise it starts an item. */
export function continued(lines: Line[]): Line[] {
    const out = [...lines];

    for (let i = 0; i < out.length; i++)
    {
        const above = out[i - 1]?.wraps ?? [];
        let same = i > 0;
        const wraps = out[i].wraps.map((wrap, level): Wrap => {
            if (same && above[level]?.type !== wrap.type) same = false;
            if (!isList(wrap)) return wrap;
            const fixed = same || wrap.first ? wrap : { ...wrap, first: true };
            if (fixed.first) same = false;
            return fixed;
        });
        if (wraps.some((wrap, level) => wrap !== out[i].wraps[level])) out[i] = { ...out[i], wraps };
    }
    return out;
}

/** Nested view on the lines, for drawing and writing. */
export type Branch =
    | { type: "line"; line: Line }
    | { type: "quote"; children: Branch[] }
    | { type: "bullets" | "numbers"; start: number; items: { checked?: boolean; children: Branch[] }[] };

export function tree(lines: Line[], level = 0): Branch[] {
    const out: Branch[] = [];
    for (let i = 0; i < lines.length;)
    {
        const wrap = lines[i].wraps[level];
        if (!wrap)
        {
            out.push({ type: "line", line: lines[i++] });
            continue;
        }

        let end = i + 1;
        while (end < lines.length && lines[end].wraps[level]?.type === wrap.type) end++;

        if (!isList(wrap)) out.push({ type: "quote", children: tree(lines.slice(i, end), level + 1) });
        else
        {
            const items: { checked?: boolean; children: Branch[] }[] = [];
            for (let from = i; from < end;)
            {
                let to = from + 1;
                while (to < end && !(lines[to].wraps[level] as typeof wrap).first) to++;
                items.push({ checked: (lines[from].wraps[level] as typeof wrap).checked, children: tree(lines.slice(from, to), level + 1) });
                from = to;
            }
            out.push({ type: wrap.type, start: wrap.start ?? 1, items });
        }
        i = end;
    }
    return out;
}

/** The selected part as lines of their own. */
export function selected(state: State): Line[] {
    const [from, to] = range(state);
    return state.lines.slice(from.line, to.line + 1).map((line, i) => {
        if (isAtom(line)) return line;
        const start = i === 0 ? from.offset : 0;
        const end = from.line + i === to.line ? to.offset : undefined;
        return { ...line, runs: slice(line.runs, start, end) };
    });
}
