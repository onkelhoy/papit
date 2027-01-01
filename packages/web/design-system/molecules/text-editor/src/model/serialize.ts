import { markdown, markdownInline } from "@papit/lexer";
import { continued, isAtom, isList, merge, sameRuns, textOf, tree, withMark, type Branch } from "./document";
import { runsOf } from "./parse";
import { type Line, type Mark, type Run } from "./types";

/** Lines to markdown. Empty paragraphs are left out unless they're a list item, markdown has no way to write them. */
export function serialize(lines: Line[]): string {
    const kept = lines.filter(line => line.kind !== "paragraph" || textOf(line).trim() || line.wraps.some(wrap => isList(wrap) && wrap.first));
    return kept.length ? blocks(tree(continued(kept))).join("\n") : "";
}

function blocks(branches: Branch[], tight = false): string[] {
    const out: string[] = [];
    branches.forEach((branch, i) => {
        // in an item, a nested list follows its text directly
        if (i > 0 && !(tight && isListBranch(branch))) out.push("");
        out.push(...block(branch));
    });
    return out;
}

const isListBranch = (branch: Branch) => branch.type === "bullets" || branch.type === "numbers";

function block(branch: Branch): string[] {
    if (branch.type === "line") return lineOf(branch.line);
    if (branch.type === "quote") return blocks(branch.children).map(line => (line ? `> ${line}` : ">"));

    return branch.items.flatMap((item, i) => {
        const marker = branch.type === "numbers" ? `${branch.start + i}. ` : "- ";
        const task = item.checked === undefined ? "" : item.checked ? "[x] " : "[ ] ";
        const indent = " ".repeat(marker.length);
        const first = item.children[0];
        // "- | a | b |" reads as a table row and "- ---" as a rule, so those start on the next line
        const table = first?.type === "line" && isAtom(first.line) ? [""] : [];
        return [...table, ...blocks(item.children, true)].map((line, at) => {
            if (at === 0) return (marker + task + line).trimEnd();
            return line ? indent + line : "";
        });
    });
}

// lines never change, so what one reads as doesn't either
const written = new WeakMap<Line, string[]>();

function lineOf(line: Line): string[] {
    let text = written.get(line);
    if (!text) written.set(line, text = write(line));
    return text;
}

function write(line: Line): string[] {
    switch (line.kind)
    {
        case "rule": return ["---"];
        case "code":
        {
            const text = textOf(line);
            const longest = Math.max(2, ...Array.from(text.matchAll(/`+/g), match => match[0].length));
            const fence = "`".repeat(longest + 1);
            return [fence + (line.lang ?? ""), ...text.split("\n"), fence];
        }
        case "table":
        {
            const table = line.table!;
            const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
            const cells = (row: typeof table.head) => row.map(cell => inline(runsOf(cell)).replace(/\n/g, " ").replace(/\|/g, "\\|"));
            const align = table.align.map(side => (side === "center" ? ":-:" : side === "right" ? "--:" : side === "left" ? ":--" : "---"));
            return [row(cells(table.head)), row(align), ...table.rows.map(cellsOf => row(cells(cellsOf)))];
        }
        case "heading":
        {
            const text = inline(line.runs.map(run => (run.image ? run : { ...run, text: run.text.replace(/\n/g, " ") })));
            // closing #s would be read as decoration
            return [`${"#".repeat(line.level ?? 1)} ${text.replace(/#+$/, hashes => "\\#".repeat(hashes.length))}`.trimEnd()];
        }
        default:
        {
            let text = "";
            for (const careful of [false, true])
            {
                text = inline(line.runs, careful);
                const read = markdown(text);
                if (!text || (read.length === 1 && read[0].type === "paragraph")) return text.split("\n");
            }
            // text that looks like a heading, list, rule... stays text
            return text.split("\n").map(part => part.replace(/^(\d+)([.)])/, "$1\\$2").replace(/^[^\p{L}\p{N}\s\\]/u, "\\$&"));
        }
    }
}

// ---------------------------------------------------------------- inline

/**
 * Runs to inline markdown. Markdown can't say everything in every place ("**a *b***c*"), so this tries
 * the nicest spelling first and keeps the first one that reads back as the same runs. When none does,
 * formatting is given up before the text is. `careful` escapes everything that could mean something.
 */
export function inline(runs: Run[], careful = false): string {
    const source = trim(runs);
    for (const dropped of DROPS)
    {
        const kept = dropped.reduce((out, mark) => merge(out.map(run => withMark(run, mark, false))), source);
        const wanted = comparable(kept);
        for (const escape of careful ? [true] : [false, true])
        {
            for (const order of ORDERS)
            {
                for (const italic of ["*", "_"])
                {
                    const text = nest(kept, order, { escape, italic });
                    if (sameRuns(comparable(runsOf(markdownInline(text))), wanted)) return text;
                }
            }
        }
    }
    return nest(trim(source.map(run => ({ ...run, marks: [], href: undefined }))), [], { escape: true, italic: "*" });
}

const ORDERS: Mark[][] = [
    ["bold", "italic", "strike"], ["italic", "bold", "strike"], ["bold", "strike", "italic"],
    ["strike", "bold", "italic"], ["strike", "italic", "bold"], ["italic", "strike", "bold"],
];
const DROPS: Mark[][] = [[], ["strike"], ["italic"], ["bold"], ["bold", "italic", "strike"], ["bold", "italic", "strike", "code"]];

// What doesn't count as a difference: formatting on spaces, and a typed URL that reads back as a link
function comparable(runs: Run[]): Run[] {
    return merge(runs.flatMap(run => {
        const same = run.href !== undefined && run.href === run.text ? { ...run, href: undefined } : run;
        if (run.image) return [{ ...same, marks: [] }];
        if (run.marks.includes("code")) return [{ ...same, text: run.text.replace(/\n/g, " ") }];
        return same.text.split(/(\s+)/).map(text => ({ ...same, text, marks: text.trim() ? same.marks : [] }));
    }));
}

// a line can't start or end on a space, nor have spaces around a break
function trim(runs: Run[]): Run[] {
    // code can't hold a break, so it's code on both sides of one
    const whole = runs.flatMap(run => (run.marks.includes("code") ? run.text.split(/(\n)/).map(text => withMark({ ...run, text }, "code", text !== "\n")) : [run]));
    const spaced = merge(whole).map(run => (run.image || run.marks.includes("code") ? run : { ...run, text: run.text.replace(/ *\n */g, "\n") }));
    const isText = (run: Run | undefined) => !!run && !run.image && !run.marks.includes("code");
    while (isText(spaced[0]) && !spaced[0].text.trimStart()) spaced.shift();
    while (isText(spaced[spaced.length - 1]) && !spaced[spaced.length - 1].text.trimEnd()) spaced.pop();
    if (isText(spaced[0])) spaced[0] = { ...spaced[0], text: spaced[0].text.trimStart() };
    const last = spaced.length - 1;
    if (isText(spaced[last])) spaced[last] = { ...spaced[last], text: spaced[last].text.trimEnd() };
    return merge(spaced);
}

type Style = { escape: boolean; italic: string };

// links outermost, then the marks in `order`, code innermost
function nest(runs: Run[], order: Mark[], style: Style): string {
    return groups(runs, run => (run.href === undefined ? undefined : `${run.href}\n${run.title ?? ""}`)).map(group => {
        const { href, title } = group[0];
        if (href === undefined) return marked(group, order, style);

        const text = marked(group, order, style);
        if (!title && group.length === 1 && group[0].text === href && !group[0].marks.length && /^https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]}]$/i.test(href)) return href;
        return `[${text}](${target(href, title)})`;
    }).join("");
}

function marked(runs: Run[], order: Mark[], style: Style): string {
    const [mark, ...rest] = order;
    if (!mark) return runs.map(run => leaf(run, style)).join("");

    const sign = mark === "bold" ? "**" : mark === "italic" ? style.italic : "~~";
    return groups(runs, run => run.marks.includes(mark)).map(group => {
        const text = marked(group, rest, style);
        if (!group[0].marks.includes(mark)) return text;
        // a mark can't open before a space or close after one
        const [, lead, body, trail] = text.match(/^((?:\\\n|\s)*)([^]*?)((?:\\\n|\s)*)$/)!;
        return body ? lead + sign + body + sign + trail : text;
    }).join("");
}

function leaf(run: Run, style: Style): string {
    if (run.image) return `![${run.image.alt.replace(/[[\]\\]/g, "\\$&")}](${target(run.image.src, run.image.title)})`;
    if (run.marks.includes("code"))
    {
        const text = run.text.replace(/\n/g, " ");
        const ticks = Array.from(text.matchAll(/`+/g), match => match[0].length);
        let size = 1;
        while (ticks.includes(size)) size++;
        const pad = /^`|`$|^ .* $/.test(text) && text.trim() ? " " : "";
        return "`".repeat(size) + pad + text + pad + "`".repeat(size);
    }
    const text = style.escape ? run.text.replace(/[\\`*_[\]<>~!]/g, "\\$&") : run.text;
    return text.replace(/ *\n */g, "\\\n");
}

function target(href: string, title?: string): string {
    const url = /[\s()<>]/.test(href) || !href ? `<${href.replace(/[<>\n]/g, encodeURIComponent)}>` : href;
    if (!title) return url;
    const quote = title.includes('"') ? (title.includes("'") ? "()" : "''") : '""';
    return `${url} ${quote[0]}${title}${quote[1]}`;
}

function groups<T>(items: T[], key: (item: T) => unknown): T[][] {
    const out: T[][] = [];
    items.forEach((item, i) => {
        if (i > 0 && key(items[i - 1]) === key(item)) out[out.length - 1].push(item);
        else out.push([item]);
    });
    return out;
}
