// pure logic, no page needed
import { test, expect } from "@playwright/test";
import { indent, insertText, joinBackward, outdent, splitLine, toggleCode, toggleList, toggleMark, toggleQuote } from "../../src/model/commands";
import { create } from "../../src/model/document";
import { parse } from "../../src/model/parse";
import { serialize } from "../../src/model/serialize";
import type { Mark, Point, Run, State } from "../../src/model/types";

const again = (markdown: string) => serialize(parse(markdown));
const open = (markdown: string, anchor: Point, focus = anchor): State => ({ ...create(parse(markdown)), anchor, focus });
const at = (line: number, offset: number): Point => ({ line, offset });
const write = (state: State) => serialize(state.lines);

test.describe("markdown round trip", () => {
    const SAME = [
        "# Title\n\nText with **bold**, *italic*, ~~strike~~ and `code`.",
        "- a\n  - b\n    - c\n- d",
        "3. a\n4. b",
        "- [x] done\n- [ ] not",
        "> quote\n>\n> - with a list\n>\n> ```js\n> code\n> ```",
        "- a\n\n  second paragraph\n\n  > quote",
        "| a | b |\n| :-- | --: |\n| **c** | d \\| e |",
        "---\n\n[link](https://a.b \"title\") ![alt](x.png)",
        "https://papit.dev and snake_case 2*3",
        "````\n```\n````",
        "a\\\nb",
    ];
    for (const markdown of SAME) test(JSON.stringify(markdown).slice(0, 50), () => expect(again(markdown)).toBe(markdown));

    test("other spellings settle after one pass", () => {
        for (const markdown of ["* a\n* b", "__b__ _i_", "Title\n===", "a  \nb", "    code", "1) a", "- a\n\n- b", "-\n  | a |\n  | - |"])
        {
            const once = again(markdown);
            expect(again(once)).toBe(once);
        }
    });

    test("text that looks like markdown stays text", () => {
        for (const text of ["# no", "- no", "1. no", "> no", "---", "**no**", "[a](b)", "`x`", "a\n---", "<b>", "\\", "| a |\n| - |"])
        {
            const markdown = write(insertText(create(), text));
            expect(parse(markdown)).toMatchObject([{ kind: "paragraph", wraps: [], runs: [{ text, marks: [] }] }]);
        }
    });

    // Whatever the formatting, the text itself may never change
    test("random formatting never costs text", () => {
        let seed = 1;
        const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
        const pick = <T>(from: T[]) => from[Math.floor(random() * from.length)];
        const words = (runs: Run[]) => runs.map(run => run.text).join("").trim().replace(/\s+/g, " ");

        for (let i = 0; i < 3000; i++)
        {
            const runs = Array.from({ length: 1 + Math.floor(random() * 5) }, (): Run => ({
                text: pick(["a", "b c", " ", "x ", " y", ".", "*", "_", "`", "[", "\n"]),
                marks: (["bold", "italic", "strike", "code"] as Mark[]).filter(() => random() < 0.3),
                ...(random() < 0.15 ? { href: "https://x.y" } : {}),
            }));
            const markdown = serialize([{ kind: "paragraph", wraps: [], runs }]);
            expect(words(parse(markdown).flatMap(line => line.runs)), markdown).toBe(words(runs));
        }
    });
});

test.describe("commands", () => {
    test("marks: mixed turns on, all on turns off, nothing piles up", () => {
        let state = open("one **two** three", at(0, 2), at(0, 9));
        state = toggleMark(state, "bold");
        expect(write(state)).toBe("on**e two t**hree");
        expect(state.lines[0].runs).toHaveLength(3);
        expect(write(toggleMark(state, "bold"))).toBe("one two three");
        expect(write(toggleMark(open("a\n\nb", at(0, 0), at(1, 1)), "italic"))).toBe("*a*\n\n*b*");
    });

    test("lists: on, other type, off, indent, outdent", () => {
        let state = open("a\n\nb", at(0, 0), at(1, 1));
        state = toggleList(state, "bullets");
        expect(write(state)).toBe("- a\n- b");
        expect(write(toggleList(state, "numbers"))).toBe("1. a\n2. b");
        expect(write(toggleList(state, "bullets"))).toBe("a\n\nb");

        const second = { ...state, anchor: at(1, 0), focus: at(1, 0) };
        expect(write(indent(second))).toBe("- a\n  - b");
        expect(write(outdent(indent(second)))).toBe("- a\n- b");
        // the first item has nothing to go under
        const first = { ...state, anchor: at(0, 0), focus: at(0, 0) };
        expect(indent(first)).toBe(first);
    });

    test("quote around a list, code block and back", () => {
        expect(write(toggleQuote(open("- a\n- b", at(0, 0), at(1, 0))))).toBe("> - a\n> - b");
        const code = toggleCode(open("**a**\n\nb", at(0, 0), at(1, 1)));
        expect(write(code)).toBe("```\na\nb\n```");
        expect(write(toggleCode(code))).toBe("a\n\nb");
    });

    test("Enter and Backspace at the edges", () => {
        expect(write(splitLine(open("# ab", at(0, 2))))).toBe("# ab");
        expect(splitLine(open("# ab", at(0, 2))).lines[1].kind).toBe("paragraph");
        expect(write(splitLine(open("- [x] a", at(0, 1))))).toBe("- [x] a\n- [ ]");
        expect(write(joinBackward(open("- a", at(0, 0))))).toBe("a");
        expect(write(joinBackward(open("# a", at(0, 0))))).toBe("a");
        expect(write(joinBackward(open("a\n\n---\n\nb", at(2, 0))))).toBe("a\n\nb");
        expect(write(joinBackward(open("a\n\nb", at(1, 0))))).toBe("ab");
    });
});
