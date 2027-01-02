// system
import { CustomElement, bind, html, property, unsafeHTML } from "@papit/web-component";

// foundations
import "@papit/button";
import "@papit/icon";

// molecules
import "@papit/codeblock";

// tools
import { translate, useTranslator } from "@papit/translator";

// local
import sheet from "./landing.css" with { type: "css" };
import { applyAttribute, collectProperties, editable, isStandalone, loadElements, optionsOf, propertyKind, sampleOf, type AnalyseElement } from "../analyse";
import { iconOf, nameOf, titleOf } from "../label";
import { href, viewOf } from "../route";
import type { Story } from "../story";
import { turnHeight, turnIn, turnOut } from "../turn";
import type { ShowcaseEntry } from "../types";
import { loadStory, renderSection, renderStage } from "./story";

type Cell = { label: string; markup: string };

/** The sample once per value, the value as its text when the sample is only text. */
function cellsOf(element: AnalyseElement, values: { label: string; attribute: string; value: string | boolean }[]): Cell[] {
    return values.map(({ label, attribute, value }) => {
        const sample = sampleOf(element);
        const target = sample.content.querySelector(element.tagName)!;
        applyAttribute(target, attribute, value);
        if (!element.example && target.childElementCount === 0) target.textContent = label === "icon" ? "+" : titleOf(label); // an icon size has no room for a word
        return { label, markup: sample.innerHTML };
    });
}

/** One group per option property with every value, then one with every boolean on. */
export function variationsOf(element: AnalyseElement) {
    // data attributes are set by the element itself
    const properties = editable(element).filter(property => !(property.attribute as string).startsWith("data-"));
    const result: { name: string; description?: string; cells: Cell[] }[] = [];

    for (const property of properties)
    {
        const options = optionsOf(property);
        // a dozen input types is a reference table, not a showcase
        if (propertyKind(property) !== "options" || options.length < 2 || options.length > 9) continue;
        result.push({
            name: property.name,
            description: property.description?.split("\n")[0].replaceAll("`", ""),
            cells: cellsOf(element, options.map(value => ({ label: value, attribute: property.attribute as string, value }))),
        });
    }

    const booleans = properties.filter(property => propertyKind(property) === "boolean" && property.default !== "true");
    if (booleans.length > 0) result.push({
        name: "",
        cells: cellsOf(element, booleans.map(({ name, attribute }) => ({ label: name, attribute: attribute as string, value: true }))),
    });

    return result;
}

/**
 * The showcase tab of a package: a banner with a live sample, the sections of its
 * `views/showcase.md`, every option from `analyse.json`, how to use it and what's next to it.
 *
 * @element pap-showcase-landing
 * @fires load - when a package's page is complete
 */
export class ShowcaseLanding extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator("showcase.landing");

    /** The package to show. */
    @property({
        type: Object,
        attribute: false,
        rerender: true,
        after(this: ShowcaseLanding) {
            this.load();
        }
    }) entry?: ShowcaseEntry;
    /** How far below the next package comes from, in px. It's just there without it. */
    turn?: number;
    /** Every package, for the related ones and the elements a sample uses. */
    @property({ type: Array, attribute: false, rerender: true }) packages: ShowcaseEntry[] = [];
    /** Site base URL the package files resolve against. */
    @property({ rerender: false }) base = "";
    @property({ type: Array, attribute: false, rerender: true }) elements: AnalyseElement[] = [];
    @property({ type: Object, attribute: false, rerender: true }) story?: Story;

    // the package on the page: nothing until the first is loaded, then the one before it until the next is.
    // Painting without the sample would move everything when it arrives
    private shown?: ShowcaseEntry;
    private leaving: Animation[] = [];

    /** What changes from package to package: all but the banner itself and the stage in it. */
    private get moving() {
        const below = Array.from(this.shadowRoot!.children).filter(element => element !== this.banner && !element.matches("slot, style"));
        return [...this.shadowRoot!.querySelectorAll("[part=intro], [part=hero] [part=sample]"), ...below, ...this.children];
    }

    private async load() {
        const { entry, turn } = this;
        this.turn = undefined;
        if (!entry) return;

        if (turn !== undefined && this.leaving.length === 0) this.leaving = this.moving.map(turnOut);

        const [[elements, story]] = await Promise.all([Promise.all([
            entry.analyse ? loadElements(entry, this.base) : [],
            entry.story ? loadStory(new URL(`packages/${entry.path}/view/showcase.md`, this.base || document.baseURI), this.packages) : undefined,
        ]).catch(error => {
            console.error("[pap-showcase] could not load", entry.name, error);
            return [[], undefined] as const;
        }), ...this.leaving.map(animation => animation.finished.catch(() => undefined))]);
        if (entry !== this.entry) return;

        const before = this.banner?.getBoundingClientRect().height;
        this.shown = entry;
        this.story = story;
        this.elements = [...elements];
        this.update();
        this.leaving.forEach(animation => animation.cancel());
        this.leaving = [];
        if (turn !== undefined)
        {
            if (this.banner && before) turnHeight(this.banner, before);
            this.moving.forEach(element => turnIn(element, 0, turn));
        }
        this.dispatchEvent(new Event("load"));
    }
    // event handlers
    @bind
    private async handlecopy(e: Event) {
        const button = e.currentTarget as HTMLElement;
        await navigator.clipboard.writeText(this.install);
        button.classList.add("copied");
        setTimeout(() => button.classList.remove("copied"), 1500);
    }

    private get banner() {
        return this.shadowRoot?.querySelector("[part=hero]");
    }
    private get install() {
        return `npm install ${this.shown?.name}`;
    }
    private get main() {
        return this.elements.find(element => isStandalone(element, this.shown));
    }

    private renderHero(entry: ShowcaseEntry) {
        const markup = this.story?.markup || (entry.variations && this.main ? sampleOf(this.main).innerHTML : "");
        const folder = (entry.group ?? entry.url).split("/").filter((_, index, all) => entry.group || index < all.length - 1).at(-1) ?? "";
        return html`
            <header part="hero" class="${markup ? "" : "plain"}">
                <div part="intro">
                    <p part="eyebrow"><pap-icon aria-hidden="true" name="${iconOf(folder)}"></pap-icon>${titleOf(folder)} · v${entry.version}</p>
                    <h1>${nameOf(entry)}</h1>
                    <p part="lead">${this.story?.tagline || entry.description}</p>
                    <div part="actions">
                        ${entry.tabs.includes("interactive") ? html`<pap-button size="large" href="${href(entry.url, "interactive")}">${this.t("try")}</pap-button>` : ""}
                        <pap-button size="large" variant="outline" href="${href(entry.url, "docs")}">${this.t("docs")}</pap-button>
                    </div>
                    <button part="install" type="button" aria-label="${this.t("copy")}: ${this.install}" @click="${this.handlecopy}">
                        <code>${this.install}</code>
                        <pap-icon aria-hidden="true" name="copy"></pap-icon>
                    </button>
                </div>
                ${renderStage(markup)}
            </header>
        `;
    }

    private renderFacts(entry: ShowcaseEntry) {
        const main = this.main;
        const facts = [
            [main ? collectProperties(main).filter(property => property.attribute).length : 0, "attributes"],
            [main?.events.length ?? 0, "events"],
            [main?.html.slots.length ?? 0, "slots"],
            [entry.translations.length, "languages"],
            [entry.dependencies.length, "dependencies"],
        ].filter(([count]) => count) as [number, string][];
        if (facts.length === 0) return null;
        return html`
            <ul part="facts">
                ${facts.map(([count, name]) => html`<li><strong>${count}</strong> ${this.t(`${count === 1 ? "fact" : "facts"}.${name}`)}</li>`)}
            </ul>
        `;
    }

    private renderOptions(entry: ShowcaseEntry) {
        if (entry.variations !== true) return null;
        const groups = this.elements.filter(element => isStandalone(element, entry)).flatMap(variationsOf);
        if (groups.length === 0) return null;
        return html`
            <h2 part="title">${this.t("options")}</h2>
            <div part="options">
                ${groups.map(({ name, description, cells }) => html`
                    <section part="option" class="${cells.length > 2 ? "wide" : ""}">
                        <h3>${name ? titleOf(name) : this.t("states")}</h3>
                        ${description ? html`<p>${description}</p>` : ""}
                        <div part="cells">
                            ${cells.map(({ label, markup }) => html`
                                <figure>
                                    ${unsafeHTML(`<div part="sample">${markup}</div>`)}
                                    <figcaption><code>${label}</code></figcaption>
                                </figure>
                            `)}
                        </div>
                    </section>
                `)}
            </div>
        `;
    }

    private renderUsage(entry: ShowcaseEntry) {
        if (!this.main) return null;
        // the example is written to be read, the story's sample to be looked at
        const markup = !this.main.example && this.story?.markup || sampleOf(this.main).innerHTML;
        const code = `<script type="module">\n    import "${entry.name}";\n</script>\n\n${markup.trim()}`;
        return html`
            <section part="usage">
                <h2>${this.t("usage")}</h2>
                <pre tabindex="0"><code>${code}</code></pre>
            </section>
        `;
    }

    private renderRelated(entry: ShowcaseEntry) {
        const folder = (path: string) => path.slice(0, path.lastIndexOf("/"));
        const siblings = this.packages.filter(other => folder(other.path) === folder(entry.path));
        const index = siblings.indexOf(entry);
        // the next ones, around the end
        const next = [...siblings.slice(index + 1), ...siblings.slice(0, index)].slice(0, 3);
        if (next.length === 0) return null;
        return html`
            <h2 part="title">${this.t("related")}</h2>
            <ul part="related">
                ${next.map(other => html`
                    <li><a href="${href(other.url)}"><strong>${nameOf(other)}</strong><span>${other.description}</span></a></li>
                `)}
            </ul>
        `;
    }

    render() {
        const entry = this.shown;
        if (!entry) return null;
        return html`
            ${this.renderHero(entry)}
            ${this.renderFacts(entry)}
            ${(this.story?.sections ?? []).map(renderSection)}
            ${this.renderOptions(entry)}
            <slot></slot>
            ${viewOf({ entry, page: "showcase" }) ? "" : html`${this.renderUsage(entry)}${this.renderRelated(entry)}`}
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-landing": ShowcaseLanding;
    }
}
