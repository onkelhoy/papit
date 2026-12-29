// system
import { CustomElement, html, property, unsafeHTML } from "@papit/web-component";

// molecules
import "@papit/codeblock";

// tools
import { translate, useTranslator } from "@papit/translator";

// local
import sheet from "./variations.css" with { type: "css" };
import { applyAttribute, editable, isStandalone, loadElements, optionsOf, propertyKind, sampleOf, type AnalyseElement } from "../analyse";
import type { ShowcaseEntry } from "../types";

/** The sample once per value, the value as its text when the sample is only text. */
function repeat(element: AnalyseElement, values: { label: string; attribute: string; value: string | boolean }[]) {
    return values.map(({ label, attribute, value }) => {
        const sample = sampleOf(element);
        const target = sample.content.querySelector(element.tagName)!;
        applyAttribute(target, attribute, value);
        if (!element.example && target.childElementCount === 0) target.textContent = label;
        return sample.innerHTML;
    }).join("\n");
}

/** One section per option property with every value, then one with every boolean on. */
export function variationsOf(element: AnalyseElement) {
    const properties = editable(element);
    const result: { name: string; description?: string; markup: string }[] = [];

    for (const property of properties)
    {
        const options = optionsOf(property);
        if (propertyKind(property) !== "options" || options.length < 2) continue;
        result.push({
            name: property.name,
            description: property.description?.split("\n")[0],
            markup: repeat(element, options.map(value => ({ label: value, attribute: property.attribute as string, value }))),
        });
    }

    const booleans = properties.filter(property => propertyKind(property) === "boolean" && property.default !== "true");
    if (booleans.length > 0) result.push({
        name: "",
        markup: repeat(element, booleans.map(({ name, attribute }) => ({ label: name, attribute: attribute as string, value: true }))),
    });

    return result;
}

/**
 * Showcase page generated from a package's `analyse.json`: each element as it comes, then in
 * every value of its options and booleans, live with the markup below.
 *
 * @element pap-showcase-variations
 */
export class ShowcaseVariations extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator("showcase.variations");

    /** The package to show. */
    @property({
        type: Object,
        attribute: false,
        after(this: ShowcaseVariations) {
            this.load();
        }
    }) entry?: ShowcaseEntry;
    /** Site base URL the package files resolve against. */
    @property({ rerender: false }) base = "";
    @property({ type: Array, attribute: false, rerender: true }) elements: AnalyseElement[] = [];

    private async load() {
        const entry = this.entry;
        this.elements = [];
        if (!entry) return;

        const elements = await loadElements(entry, this.base).catch(error => {
            console.error("[pap-showcase] could not load", entry.name, error);
            return [];
        });
        if (entry === this.entry) this.elements = elements.filter(element => isStandalone(element, entry));
    }

    render() {
        return html`${this.elements.map(element => html`
            <section aria-labelledby="${element.tagName}">
                <h2 id="${element.tagName}">${element.className}</h2>
                ${element.description ? html`<p>${element.description.split("\n\n")[0]}</p>` : ""}
                ${unsafeHTML(`<pap-codeblock>${sampleOf(element).innerHTML}</pap-codeblock>`)}
                ${variationsOf(element).map(({ name, description, markup }) => html`
                    <h3>${name || this.t("states")}</h3>
                    ${description ? html`<p>${description}</p>` : ""}
                    ${unsafeHTML(`<pap-codeblock>${markup}</pap-codeblock>`)}
                `)}
            </section>
        `)}`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-variations": ShowcaseVariations;
    }
}
