import type { MarkdownBlock } from "@papit/lexer";

/** Formatting a piece of text can have, in the order it's nested when written. */
export type Mark = "bold" | "italic" | "strike" | "code";
export const MARKS: Mark[] = ["bold", "italic", "strike", "code"];

/** A piece of text with the same formatting throughout. An image is a run of one character, `OBJECT`. */
export type Run = {
    text: string;
    marks: Mark[];
    href?: string;
    title?: string;
    image?: { src: string; alt: string; title?: string };
};

/** Stands for an image in a line's text, so it takes one position. */
export const OBJECT = "\uFFFC";

/**
 * What a line sits in, outermost first. `first` says the line starts a new item of that list,
 * otherwise it continues the item above.
 */
export type Wrap =
    | { type: "quote" }
    | { type: "bullets" | "numbers"; first: boolean; start?: number; checked?: boolean };

export type ListType = "bullets" | "numbers";

export type LineKind = "paragraph" | "heading" | "code" | "rule" | "table";

/** One line of the document, like a paragraph or a heading. Lines are never changed, only replaced. */
export type Line = {
    kind: LineKind;
    wraps: Wrap[];
    runs: Run[];
    /** 1 to 6, headings only. */
    level?: number;
    /** Language of a code block. */
    lang?: string;
    /** Tables are shown as they are and edited as markdown. */
    table?: Extract<MarkdownBlock, { type: "table" }>;
};

export type Point = { line: number; offset: number };

/** The document and its selection. Commands take one and return the next. */
export type State = {
    lines: Line[];
    /** Where the selection started, and where it is now. The same point when nothing is selected. */
    anchor: Point;
    focus: Point;
    /** Formatting for the next typed text, when it was switched without a selection. */
    marks?: Mark[];
};
