/** A titled part of a story: text next to a live sample. */
export type StorySection = { title: string; text: string[]; markup: string };
export type Story = { title?: string; tagline: string; markup: string; sections: StorySection[] };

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
 * then a `## title` with text and an html sample per section. A page of its own starts with a `# title`.
 */
export function parseStory(source: string): Story {
    const [intro, ...sections] = source.replace(/\r\n/g, "\n").split(/^## /m);
    const title = intro.match(/^# (.+)$/m)?.[1];
    const { title: tagline, markup } = parseSection(intro.replace(/^# .+$/m, ""));
    return { title, tagline, markup, sections: sections.map(section => parseSection(section.replace("\n", "\n\n"))) };
}

/** Text with its `[label](url)` links apart: label and url take turns with the text around them. */
export function splitLinks(text: string) {
    const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/);
    const result: { text: string; url?: string }[] = [];
    for (let i = 0; i < parts.length; i += 3)
    {
        if (parts[i]) result.push({ text: parts[i] });
        if (i + 2 < parts.length) result.push({ text: parts[i + 1], url: parts[i + 2] });
    }
    return result;
}
