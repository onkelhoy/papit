// system
import { CustomElement, html, property, unsafeHTML } from "@papit/web-component";

// local
import sheet from "./landing.css" with { type: "css" };
import { parseStory, splitLinks, type Story, type StorySection } from "../story";
import type { ShowcaseEntry } from "../types";

/**
 * Fetches a story and loads the packages of the elements it uses: `<pap-menu>` is the package that
 * ends in `/menu`. `{packages}` and `{components}` in it become how many there are.
 */
export async function loadStory(url: string | URL, packages: ShowcaseEntry[]) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);

    const source = (await response.text())
        .replaceAll("{packages}", String(packages.length))
        .replaceAll("{components}", String(packages.filter(({ type }) => type.includes("web-component")).length));
    const names = new Set([...source.matchAll(/<[a-z]+-([a-z-]+)/g)].map(match => match[1]));
    const used = packages.filter(({ name }) => names.has(name.split("/").at(-1)!));
    await Promise.all(used.map(({ name }) => import(name).catch(() => null)));
    return parseStory(source);
}

export function renderStage(markup: string) {
    return markup ? html`<div part="stage">${unsafeHTML(`<div part="sample">${markup}</div>`)}</div>` : "";
}

function renderText(text: string) {
    return splitLinks(text).map(({ text, url }) => url
        ? html`<a href="${url}" target="${url.startsWith("#") ? "" : "_blank"}" rel="noopener noreferrer">${text}</a>`
        : html`<span>${text}</span>`);
}

export function renderSection({ title, text, markup }: StorySection) {
    return html`
        <section part="feature" class="${markup ? "" : "plain"}">
            <div part="text">
                <h2>${title}</h2>
                ${text.map(paragraph => html`<p>${renderText(paragraph)}</p>`)}
            </div>
            ${renderStage(markup)}
        </section>
    `;
}

/**
 * A page of the site itself, like the introduction: a banner and sections from one markdown file.
 *
 * @element pap-showcase-story
 * @fires load - when the story is shown
 */
export class ShowcaseStory extends CustomElement {
    static sheet = sheet;

    /** The markdown file. */
    @property({
        rerender: false,
        after(this: ShowcaseStory) {
            this.load();
        }
    }) src = "";
    /** Every package, for the elements the samples use. */
    @property({
        type: Array,
        attribute: false,
        rerender: false,
        after(this: ShowcaseStory) {
            this.load();
        }
    }) packages: ShowcaseEntry[] = [];
    @property({ type: Object, attribute: false, rerender: true }) story?: Story;

    private async load() {
        const { src, packages } = this;
        if (!src || packages.length === 0) return;
        try
        {
            const story = await loadStory(new URL(src, document.baseURI), packages);
            if (src !== this.src) return;
            this.story = story;
            this.update();
            this.dispatchEvent(new Event("load"));
        }
        catch (error)
        {
            console.error("[pap-showcase] could not load", src, error);
        }
    }

    render() {
        if (!this.story) return null;
        const { title, tagline, markup, sections } = this.story;
        return html`
            <header part="hero" class="${markup ? "" : "plain"}">
                <div part="intro">
                    <h1>${title ?? ""}</h1>
                    <p part="lead">${tagline}</p>
                </div>
                ${renderStage(markup)}
            </header>
            ${sections.map(renderSection)}
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-story": ShowcaseStory;
    }
}
