import { markdown, type MarkdownBlock, type MarkdownInline } from "@papit/lexer";
import { merge, normalize, paragraph, plain, withMark } from "./document";
import { OBJECT, type Line, type Mark, type Run, type Wrap } from "./types";

const TYPES: Record<"strong" | "em" | "del", Mark> = { strong: "bold", em: "italic", del: "strike" };

/** `breaks` keeps single line breaks. Markdown itself reads them as spaces. */
export type ParseOptions = { breaks?: boolean };

/** Markdown to lines. */
export function parse(text: string, options: ParseOptions = {}): Line[] {
    const lines: Line[] = [];
    walk(markdown(text), [], lines, options);
    return normalize(lines);
}

function walk(blocks: MarkdownBlock[], wraps: Wrap[], out: Line[], options: ParseOptions) {
    // the first line in an item starts it, the rest continue it
    const add = (line: Omit<Line, "wraps">) => {
        out.push({ ...line, wraps: wraps.map(wrap => ({ ...wrap })) });
        wraps.forEach((wrap, i) => { if (wrap.type !== "quote" && wrap.first) wraps[i] = { type: wrap.type, first: false }; });
    };
    // children share `wraps`, so an outer item also counts as started
    const nest = (wrap: Wrap, children: MarkdownBlock[]) => {
        wraps.push(wrap);
        if (children.length) walk(children, wraps, out, options);
        else add(paragraph());
        wraps.pop();
    };

    for (const block of blocks)
    {
        switch (block.type)
        {
            case "paragraph": add({ kind: "paragraph", runs: runsOf(block.children, options) }); break;
            case "heading": add({ kind: "heading", level: block.level, runs: runsOf(block.children, options) }); break;
            case "code": add({ kind: "code", lang: block.lang || undefined, runs: plain(block.text) }); break;
            case "rule": add({ kind: "rule", runs: [] }); break;
            case "table": add({ kind: "table", runs: [], table: block }); break;
            case "quote": nest({ type: "quote" }, block.children); break;
            case "list":
                block.items.forEach((item, i) => nest({
                    type: block.ordered ? "numbers" : "bullets",
                    first: true,
                    ...(i === 0 && block.ordered && block.start !== 1 ? { start: block.start } : {}),
                    ...(item.checked !== undefined ? { checked: item.checked } : {}),
                }, item.children));
                break;
        }
    }
}

/** Inline markdown nodes to runs. */
export function runsOf(nodes: MarkdownInline[], options: ParseOptions = {}): Run[] {
    return merge(nodes.flatMap((node): Run[] => {
        switch (node.type)
        {
            case "text": return plain(options.breaks ? node.text : node.text.replace(/\n/g, " "));
            case "break": return plain("\n");
            case "code": return node.text ? [{ text: node.text, marks: ["code"] }] : [];
            case "image": return [{ text: OBJECT, marks: [], image: { src: node.src, alt: node.alt, ...(node.title ? { title: node.title } : {}) } }];
            case "link": return runsOf(node.children, options).map(run => ({ ...run, href: node.href, ...(node.title ? { title: node.title } : {}) }));
            default: return runsOf(node.children, options).map(run => withMark(run, TYPES[node.type], true));
        }
    }));
}
