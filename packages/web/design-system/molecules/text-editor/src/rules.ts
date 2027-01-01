import { isCollapsed, mapRuns, merge, slice, textOf, withMark } from "./model/document";
import { insertRule, replaceText, setHeading, toggleCode, toggleList, toggleQuote } from "./model/commands";
import type { Line, Mark, State } from "./model/types";

// Markdown typed by hand turns into formatting. Each returns null when there's nothing to do.

const INLINE: [RegExp, Mark][] = [
    [/(?<![*\\])\*\*([^\s*](?:[^*]*[^\s*])?)\*\*$/, "bold"],
    [/(?<![\p{L}\p{N}_\\])__([^\s_](?:[^_]*[^\s_])?)__$/u, "bold"],
    [/(?<![*\\])\*([^\s*](?:[^*]*[^\s*])?)\*$/, "italic"],
    [/(?<![\p{L}\p{N}_\\])_([^\s_](?:[^_]*[^\s_])?)_$/u, "italic"],
    [/(?<![~\\])~~([^\s~](?:[^~]*[^\s~])?)~~$/, "strike"],
    [/(?<![`\\])`([^`]+)`$/, "code"],
];

// drops the typed prefix before the line changes
const without = (state: State, length: number) => replaceText(state, state.focus.line, 0, length, "");

/** After typing `text`, usually one character. */
export function afterText(state: State, text: string): State | null {
    if (!isCollapsed(state) || !text) return null;
    const line = state.lines[state.focus.line];
    if (line.kind === "code") return null;
    const before = textOf(line).slice(0, state.focus.offset);

    if (text === " " && line.kind === "paragraph")
    {
        const list = line.wraps.some(wrap => wrap.type !== "quote");
        const heading = before.match(/^(#{1,6}) $/);
        if (heading) return setHeading(without(state, before.length), heading[1].length);
        if (before === "> ") return toggleQuote(without(state, 2));
        if (!list && /^[-*+] $/.test(before)) return toggleList(without(state, 2), "bullets");

        const number = list ? null : before.match(/^(\d{1,9})[.)] $/);
        if (number) return startAt(toggleList(without(state, before.length), "numbers"), Number(number[1]));
    }

    if (!/[*_~`]$/.test(text)) return null;
    for (const [pattern, mark] of INLINE)
    {
        const match = before.match(pattern);
        if (!match) continue;
        const from = before.length - match[0].length;
        const sign = (match[0].length - match[1].length) / 2;
        // code is shown as typed
        if (slice(line.runs, from, before.length).some(run => run.marks.includes("code"))) return null;
        return marked(state, line, mark, from, sign, match[1].length);
    }
    return null;
}

function marked(state: State, line: Line, mark: Mark, from: number, sign: number, length: number): State {
    const runs = merge([
        ...slice(line.runs, 0, from),
        ...slice(line.runs, from + sign, from + sign + length),
        ...slice(line.runs, from + 2 * sign + length),
    ]);
    const end = { line: state.focus.line, offset: from + length };
    const next = { ...line, runs: mapRuns(runs, from, end.offset, run => withMark(run, mark, true)) };
    // what's typed after it isn't formatted
    const marks = slice(line.runs, from, from + 1)[0]?.marks ?? [];
    return { lines: state.lines.map((other, i) => (i === end.line ? next : other)), anchor: end, focus: end, marks };
}

function startAt(state: State, start: number): State {
    if (start === 1) return state;
    return {
        ...state,
        lines: state.lines.map((line, i) => (i !== state.focus.line ? line : {
            ...line,
            wraps: line.wraps.map((wrap, level) => (level === line.wraps.length - 1 && wrap.type === "numbers" ? { ...wrap, start } : wrap)),
        })),
    };
}

/** On Enter: ``` starts a code block and --- draws a rule. */
export function onEnter(state: State): State | null {
    if (!isCollapsed(state)) return null;
    const line = state.lines[state.focus.line];
    const text = textOf(line);
    if (line.kind !== "paragraph" || state.focus.offset !== text.length) return null;

    const fence = text.match(/^```(\S*)$/);
    if (fence) return toggleCode(without(state, text.length), fence[1]);
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(text)) return insertRule(without(state, text.length));
    return null;
}
