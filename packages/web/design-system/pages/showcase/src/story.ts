/** A titled part of a story: text next to a live sample. */
export type StorySection = { title: string; text: string[]; markup: string };
export type Story = { tagline: string; markup: string; sections: StorySection[] };

function parseSection(source: string): StorySection {
    let markup = "";
    const text = source.replace(/^```html\n([\s\S]*?)^```$/m, (_, code) => {
        markup = code.trimEnd();
        return "";
    });
    const [first = "", ...rest] = text.split(/\n{2,}/).map(part => part.trim().replace(/\n/g, " ")).filter(Boolean);
    return { title: first, text: rest, markup };
}

/**
 * Reads a package's `views/showcase.md`: a tagline and a sample for the banner,
 * then a `## title` with text and an html sample per section.
 */
export function parseStory(source: string): Story {
    const [intro, ...sections] = source.replace(/\r\n/g, "\n").split(/^## /m);
    const { title: tagline, markup } = parseSection(intro);
    return { tagline, markup, sections: sections.map(section => parseSection(section.replace("\n", "\n\n"))) };
}
