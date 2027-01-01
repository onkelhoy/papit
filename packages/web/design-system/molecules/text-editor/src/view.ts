import { isAtom, lengthOf, textOf, tree, type Branch } from "./model/document";
import { OBJECT, type Line, type Point, type Run } from "./model/types";
import type { MarkdownInline } from "@papit/lexer";
import { runsOf } from "./model/parse";

/**
 * Draws the lines and translates between places in the DOM and places in the document.
 * The DOM is only ever written from the lines, never the other way around.
 */
export class View {
    private lines: Line[] = [];
    /** The element of each line, by index. */
    private leaves: HTMLElement[] = [];

    constructor(readonly root: HTMLElement) { }

    /** `dirty` lists lines the browser has changed by itself, those are drawn from scratch. */
    draw(lines: Line[], dirty?: "all" | number) {
        const old = new Map(this.lines.map((line, i) => [line, this.leaves[i]]));
        const fits = dirty === undefined && lines.length === this.lines.length && lines.every((line, i) => sameFrame(line, this.lines[i]));

        const leaves = lines.map((line, i) => {
            const stale = dirty === "all" || dirty === i;
            const known = old.get(line);
            if (known && !stale)
            {
                old.delete(line);
                return known;
            }
            if (fits)
            {
                fill(this.leaves[i], line);
                return this.leaves[i];
            }
            return create(line);
        });

        this.lines = lines;
        this.leaves = leaves;
        this.root.toggleAttribute("data-empty", lines.length === 1 && lines[0].kind === "paragraph" && !lines[0].wraps.length && !lengthOf(lines[0]));
        if (fits) return;

        const byLine = new Map(lines.map((line, i) => [line, leaves[i]]));
        // the same line object twice would share one element
        this.root.replaceChildren(...build(tree(lines), line => byLine.get(line)!));
    }

    /** Whether every line is still where it was drawn. */
    get intact() {
        return this.leaves.every(leaf => this.root.contains(leaf));
    }

    /** What a line's element holds now, which differs from the document while the browser edits by itself. */
    textAt(index: number) {
        return read(this.leaves[index]);
    }

    element(index: number): HTMLElement | undefined {
        return this.leaves[index];
    }

    toPoint(node: Node, offset: number): Point | null {
        if (!this.root.contains(node)) return null;

        let leaf: Node | null = node;
        while (leaf && leaf !== this.root && !this.leaves.includes(leaf as HTMLElement)) leaf = leaf.parentNode;
        if (leaf && leaf !== this.root)
        {
            const line = this.leaves.indexOf(leaf as HTMLElement);
            if (isAtom(this.lines[line])) return { line, offset: 0 };

            let at = node.nodeType === Node.TEXT_NODE ? offset : sum(Array.from(node.childNodes).slice(0, offset));
            for (let current: Node = node; current !== leaf; current = current.parentNode!)
            {
                for (let before = current.previousSibling; before; before = before.previousSibling) at += measure(before);
            }
            return { line, offset: Math.min(at, lengthOf(this.lines[line])) };
        }

        // between lines: the start of the next one, or the very end
        const next = node.childNodes[offset];
        const index = next
            ? this.leaves.findIndex(leaf => next === leaf || next.contains(leaf))
            : this.leaves.findIndex(leaf => !!(node.compareDocumentPosition(leaf) & Node.DOCUMENT_POSITION_FOLLOWING) && !node.contains(leaf));
        if (index >= 0) return { line: index, offset: 0 };
        const last = this.lines.length - 1;
        return { line: last, offset: isAtom(this.lines[last]) ? 0 : lengthOf(this.lines[last]) };
    }

    toDom({ line, offset }: Point): [Node, number] {
        const leaf = this.leaves[line];
        if (!leaf) return [this.root, 0];
        if (isAtom(this.lines[line])) return [leaf.parentNode!, Array.from(leaf.parentNode!.childNodes).indexOf(leaf)];

        let left = offset;
        const walker = document.createTreeWalker(leaf, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let node = walker.nextNode(); node; node = walker.nextNode())
        {
            const length = node instanceof HTMLImageElement ? 1 : node.nodeType === Node.TEXT_NODE ? node.nodeValue!.length : 0;
            if (!length) continue;
            if (node.nodeType === Node.TEXT_NODE && left <= length) return [node, left];
            if (left === 0) return [node.parentNode!, Array.from(node.parentNode!.childNodes).indexOf(node as ChildNode)];
            if (left <= length && !follows(node, leaf)) return [node.parentNode!, Array.from(node.parentNode!.childNodes).indexOf(node as ChildNode) + 1];
            left -= length;
        }
        return [leaf, 0];
    }
}

const follows = (node: Node, leaf: Node) => {
    for (let current: Node | null = node; current && current !== leaf; current = current.parentNode) if (current.nextSibling) return true;
    return false;
};

const sum = (nodes: Node[]) => nodes.reduce((total, node) => total + measure(node), 0);
const measure = (node: Node): number => read(node).length;

function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue!;
    if (node instanceof HTMLImageElement) return OBJECT;
    if (node instanceof HTMLBRElement) return node.hasAttribute("data-filler") ? "" : "\n";
    return Array.from(node.childNodes).map(read).join("");
}

// ---------------------------------------------------------------- lines to elements

const sameFrame = (a: Line, b: Line) =>
    a.kind === b.kind && a.level === b.level && a.lang === b.lang && !isAtom(a) && (a.wraps === b.wraps || JSON.stringify(a.wraps) === JSON.stringify(b.wraps));

function build(branches: Branch[], leafOf: (line: Line) => HTMLElement): HTMLElement[] {
    return branches.map(branch => {
        if (branch.type === "line") return leafOf(branch.line);
        if (branch.type === "quote")
        {
            const quote = document.createElement("blockquote");
            quote.append(...build(branch.children, leafOf));
            return quote;
        }

        const list = document.createElement(branch.type === "numbers" ? "ol" : "ul");
        if (branch.start !== 1) list.setAttribute("start", String(branch.start));
        for (const item of branch.items)
        {
            const element = document.createElement("li");
            if (item.checked !== undefined) element.dataset.checked = String(item.checked);
            element.append(...build(item.children, leafOf));
            list.append(element);
        }
        return list;
    });
}

function create(line: Line): HTMLElement {
    if (line.kind === "rule" || line.kind === "table")
    {
        const atom = document.createElement("div");
        atom.contentEditable = "false";
        atom.dataset.atom = line.kind;
        atom.append(line.kind === "rule" ? document.createElement("hr") : tableOf(line));
        return atom;
    }

    const element = document.createElement(line.kind === "heading" ? `h${line.level}` : line.kind === "code" ? "pre" : "p");
    if (line.lang) element.dataset.lang = line.lang;
    if (line.kind === "code") element.spellcheck = false;
    fill(element, line);
    return element;
}

function fill(element: HTMLElement, line: Line) {
    const nodes = line.runs.map(nodeOf);
    const text = textOf(line);
    // an empty line, or one after a break, has no height without this
    if (!text || text.endsWith("\n"))
    {
        const filler = document.createElement("br");
        filler.dataset.filler = "";
        nodes.push(filler);
    }
    element.replaceChildren(...nodes);
}

const TAGS = { bold: "strong", italic: "em", strike: "s", code: "code" } as const;

function nodeOf(run: Run): Node {
    let node: Node = document.createTextNode(run.text);
    if (run.image)
    {
        const image = document.createElement("img");
        const src = safeUrl(run.image.src);
        if (src) image.src = src;
        image.alt = run.image.alt;
        if (run.image.title) image.title = run.image.title;
        node = image;
    }
    for (const mark of [...run.marks].reverse())
    {
        const element = document.createElement(TAGS[mark]);
        element.append(node);
        node = element;
    }
    if (run.href === undefined) return node;

    const anchor = document.createElement("a");
    const href = safeUrl(run.href, true);
    if (href) anchor.href = href;
    if (run.title) anchor.title = run.title;
    anchor.append(node);
    return anchor;
}

function tableOf(line: Line) {
    const { head, rows, align } = line.table!;
    const table = document.createElement("table");
    const add = (cells: MarkdownInline[][], tag: "th" | "td") => {
        const row = table.insertRow();
        cells.forEach((cell, i) => {
            const element = document.createElement(tag);
            if (align[i]) element.style.textAlign = align[i]!;
            element.append(...runsOf(cell).map(nodeOf));
            row.append(element);
        });
    };
    add(head, "th");
    rows.forEach(row => add(row, "td"));
    return table;
}

/** The address when it's safe to show: http(s) and relative ones, and for links also mailto and tel. */
export function safeUrl(raw: string, link = false): string | null {
    try
    {
        const { protocol } = new URL(raw, document.baseURI);
        return /^https?:$/.test(protocol) || (link && /^(mailto|tel):$/.test(protocol)) ? raw : null;
    }
    catch
    {
        return null;
    }
}

/** Lines as HTML, for the clipboard. */
export function htmlOf(lines: Line[]): string {
    const holder = document.createElement("div");
    const leaves = new Map(lines.map(line => [line, create(line)]));
    holder.append(...build(tree(lines), line => leaves.get(line)!));
    holder.querySelectorAll("[data-filler]").forEach(filler => filler.remove());
    holder.querySelectorAll("[contenteditable]").forEach(atom => atom.replaceWith(...Array.from(atom.childNodes)));
    return holder.innerHTML;
}

// ---------------------------------------------------------------- selection

type Ends = { anchor: [Node, number]; focus: [Node, number] };

/** The selection inside a shadow root, where browsers don't agree on how to ask for it. */
export function readSelection(root: ShadowRoot | Document): Ends | null {
    const selection = document.getSelection();
    if (!selection) return null;

    if (typeof selection.getComposedRanges === "function" && root instanceof ShadowRoot)
    {
        const range = selection.getComposedRanges({ shadowRoots: [root] })[0];
        if (!range) return null;
        const start: [Node, number] = [range.startContainer, range.startOffset];
        const end: [Node, number] = [range.endContainer, range.endOffset];
        return selection.direction === "backward" ? { anchor: end, focus: start } : { anchor: start, focus: end };
    }

    // older Chromium has it on the root, older Firefox looks into shadow roots by itself
    const own = (root as { getSelection?: () => Selection | null }).getSelection?.() ?? selection;
    if (!own.anchorNode || !own.focusNode) return null;
    return { anchor: [own.anchorNode, own.anchorOffset], focus: [own.focusNode, own.focusOffset] };
}
