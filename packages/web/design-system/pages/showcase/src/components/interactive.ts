// system
import { CustomElement, html, property, unsafeHTML } from "@papit/web-component";

// foundations
import "@papit/checkbox";
import "@papit/input";

// molecules
import "@papit/codeblock";
import type { Codeblock } from "@papit/codeblock";

// tools
import { translate, useTranslator } from "@papit/translator";

// local
import sheet from "./interactive.css" with { type: "css" };
import { applyAttribute, collectProperties, defaultOf, editable, isStandalone, loadElements, optionsOf, propertyKind, sampleOf, type AnalyseElement, type AnalyseNamed, type AnalyseProperty } from "../analyse";
import type { ShowcaseEntry } from "../types";

/**
 * Playground and reference built from a package's `analyse.json`: a live element with a control
 * per property and its current markup, then tables of properties, events, slots, parts, states
 * and CSS variables.
 *
 * @element pap-showcase-interactive
 */
export class ShowcaseInteractive extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator("showcase.interactive");

    /** The package to describe. */
    @property({
        type: Object,
        attribute: false,
        after(this: ShowcaseInteractive) {
            this.load();
        }
    }) entry?: ShowcaseEntry;
    /** Site base URL the package files resolve against. */
    @property({ rerender: false }) base = "";

    @property({ type: Array, attribute: false, rerender: true }) elements: AnalyseElement[] = [];
    @property({ attribute: false, rerender: true }) error = "";

    /** The markup shown per tag: the sample with the changes made so far, without what the live element adds itself. */
    private samples = new Map<string, HTMLTemplateElement>();

    private async load() {
        const entry = this.entry;
        this.elements = [];
        this.error = "";
        if (!entry) return;

        try
        {
            const elements = await loadElements(entry, this.base);
            if (entry !== this.entry) return;
            this.samples = new Map(elements.map(element => [element.tagName, sampleOf(element)]));
            this.elements = elements;
        }
        catch (error)
        {
            this.error = error instanceof Error ? error.message : String(error);
        }
    }

    /** Applies a change to the live element and to the markup below it. */
    private change(tagName: string, apply: (element: Element) => void) {
        const preview = this.shadowRoot?.querySelector<Codeblock>(`[data-preview="${tagName}"] > pap-codeblock`);
        const sample = this.samples.get(tagName);
        const live = preview?.querySelector(tagName);
        const shown = sample?.content.querySelector(tagName);
        if (!preview || !sample || !live || !shown) return;

        apply(live);
        apply(shown);
        preview.code = sample.innerHTML;
    }

    private renderControl(tagName: string, property: AnalyseProperty) {
        const { name } = property;
        const attribute = property.attribute as string;
        const kind = propertyKind(property);
        const initial = this.samples.get(tagName)?.content.querySelector(tagName)?.getAttribute(attribute);
        const value = initial ?? defaultOf(property);
        const set = (value: string | boolean) => this.change(tagName, element => applyAttribute(element, attribute, value));

        if (kind === "boolean")
        {
            const on = initial !== undefined && initial !== null ? initial !== "false" : value === "true";
            return html`
                <pap-checkbox
                    checked="${on ? "true" : ""}"
                    @change="${(e: Event) => {
                        const checked = !!(e.currentTarget as HTMLInputElement).checked;
                        // a property that defaults to true needs a written "false"
                        set(checked || (property.default === "true" ? "false" : false));
                    }}"
                >${name}</pap-checkbox>
            `;
        }

        if (kind === "options") return html`
            <label>
                <span>${name}</span>
                <select @change="${(e: Event) => set((e.target as HTMLSelectElement).value)}">
                    ${value ? "" : html`<option value=""></option>`}
                    ${optionsOf(property).map(option => option === value
                        ? html`<option value="${option}" selected>${option}</option>`
                        : html`<option value="${option}">${option}</option>`)}
                </select>
            </label>
        `;

        return html`
            <label>
                <span aria-hidden="true">${name}</span>
                <pap-input
                    aria-label="${name}"
                    type="${kind === "number" ? "number" : "text"}"
                    value="${value}"
                    @input="${(e: Event) => set((e.currentTarget as HTMLInputElement).value ?? "")}"
                ></pap-input>
            </label>
        `;
    }

    /** Text of the element, when its sample holds nothing but text. */
    private renderContent(tagName: string) {
        const target = this.samples.get(tagName)?.content.querySelector(tagName);
        if (!target || target.childElementCount > 0) return null;
        return html`
            <label>
                <span aria-hidden="true">${this.t("content")}</span>
                <pap-input
                    aria-label="${this.t("content")}"
                    value="${target.textContent?.trim() ?? ""}"
                    @input="${(e: Event) => {
                        const text = (e.currentTarget as HTMLInputElement).value ?? "";
                        this.change(tagName, element => element.textContent = text);
                    }}"
                ></pap-input>
            </label>
        `;
    }

    private renderTable(title: string, rows: AnalyseNamed[], extra?: "kind" | "default") {
        if (rows.length === 0) return null;
        return html`
            <h3>${title}</h3>
            <div part="scroll"><table>
                <thead><tr><th scope="col">${this.t("name")}</th>${extra ? html`<th scope="col">${this.t(extra)}</th>` : ""}<th scope="col">${this.t("description")}</th></tr></thead>
                <tbody>
                    ${rows.map(row => html`
                        <tr><td><code>${row.name ?? this.t("unnamed")}</code></td>${extra ? html`<td><code>${row[extra] ?? ""}</code></td>` : ""}<td>${row.description ?? ""}</td></tr>
                    `)}
                </tbody>
            </table></div>
        `;
    }

    private renderElement(element: AnalyseElement) {
        const properties = collectProperties(element);

        return html`
            <section part="element" aria-labelledby="${element.tagName}">
                <h2 id="${element.tagName}"><code>&lt;${element.tagName}&gt;</code></h2>

                ${isStandalone(element, this.entry) ? html`<div part="playground">
                    <div part="preview" data-preview="${element.tagName}">
                        ${unsafeHTML(`<pap-codeblock color="background">${sampleOf(element).innerHTML}</pap-codeblock>`)}
                    </div>
                    <form part="controls" aria-label="${this.t("controls")}" @submit="${(e: Event) => e.preventDefault()}">
                        ${this.renderContent(element.tagName)}
                        ${editable(element).map(property => this.renderControl(element.tagName, property))}
                    </form>
                </div>` : ""}

                ${properties.length > 0 ? html`
                    <h3>${this.t("properties")}</h3>
                    <div part="scroll"><table>
                        <thead><tr><th scope="col">${this.t("name")}</th><th scope="col">${this.t("attribute")}</th><th scope="col">${this.t("type")}</th><th scope="col">${this.t("default")}</th><th scope="col">${this.t("description")}</th></tr></thead>
                        <tbody>
                            ${properties.map(property => html`
                                <tr>
                                    <td><code>${property.name}</code></td>
                                    <td>${property.attribute ? html`<code>${property.attribute}</code>` : "—"}</td>
                                    <td><code>${property.resolvedType ?? property.type}</code></td>
                                    <td>${property.default ? html`<code>${property.default}</code>` : ""}</td>
                                    <td>${(property.description ?? "").split("\n")[0]}</td>
                                </tr>
                            `)}
                        </tbody>
                    </table></div>
                ` : ""}
                ${this.renderTable(this.t("events"), element.events, "kind")}
                ${this.renderTable(this.t("slots"), element.html.slots)}
                ${this.renderTable(this.t("parts"), element.html.parts)}
                ${this.renderTable(this.t("states"), element.states.map(name => ({ name })))}
                ${this.renderTable(this.t("variables"), element.css.variables, "default")}
            </section>
        `;
    }

    render() {
        if (this.error) return html`<p part="error">${this.t("error")} ${this.error}</p>`;
        return html`${this.elements.map(element => this.renderElement(element))}`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-interactive": ShowcaseInteractive;
    }
}
