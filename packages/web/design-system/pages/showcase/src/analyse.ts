import type { ShowcaseEntry } from "./types";

export type AnalyseProperty = { name: string; type: string; resolvedType?: string; attribute?: string | false; default?: string; description?: string; readonly?: boolean };
export type AnalyseNamed = { name: string | null; description?: string; kind?: string; default?: string };
export type AnalyseCore = {
    className: string;
    description?: string;
    example?: string;
    source?: { package?: string };
    properties?: AnalyseProperty[];
    events: AnalyseNamed[];
    states: string[];
    html: { slots: AnalyseNamed[]; parts: AnalyseNamed[] };
    css: { variables: AnalyseNamed[] };
    extends?: AnalyseCore | null;
};
export type AnalyseElement = AnalyseCore & { tagName: string };

/** Loads a package's `analyse.json` elements and registers their custom elements. */
export async function loadElements(entry: ShowcaseEntry, base: string): Promise<AnalyseElement[]> {
    const response = await fetch(new URL(`packages/${entry.path}/analyse.json`, base || document.baseURI));
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const data = await response.json() as { elements?: AnalyseElement[] };
    // the live element needs its definition
    await import(entry.name).catch(() => null);
    return (data.elements ?? []).filter(element => element.tagName);
}

/** The string literals of a union type, `'"a" | "b"'` → `["a", "b"]`; empty when it's not one. */
export function unionOptions(type: string) {
    const parts = type.split("|").map(part => part.trim()).filter(part => part && part !== "undefined" && part !== "null");
    if (parts.length === 0 || !parts.every(part => /^(["'])[^"']*\1$/.test(part))) return [];
    return parts.map(part => part.slice(1, -1));
}

/** The kind of value a property takes, `null` when a plain control can't set it. */
export function propertyKind(property: AnalyseProperty): "boolean" | "options" | "string" | "number" | null {
    const type = (property.resolvedType ?? property.type).replace(/\s*\|\s*(undefined|null)/g, "").trim();
    if (type === "boolean" || type === "true | false" || type === "false | true") return "boolean";
    if (unionOptions(type).length > 0) return "options";
    // `"a" | "b" | (string & {})` still takes any text
    if (type === "string" || /\bstring\b/.test(type) && !/[[\]<>=]/.test(type)) return "string";
    return type === "number" ? "number" : null;
}
export function optionsOf(property: AnalyseProperty) {
    return unionOptions(property.resolvedType ?? property.type);
}

/** The initializer as a plain value: `'"filled"'` → `filled`; empty when it's an expression. */
export function defaultOf(property: AnalyseProperty) {
    const value = property.default ?? "";
    const text = value.match(/^(["'`])([^"'`$]*)\1$/);
    if (text) return text[2];
    return /^(true|false|-?[\d.]+)$/.test(value) ? value : "";
}

/** Own properties plus those inherited from other design-system packages, never the engine's. */
export function collectProperties(element: AnalyseCore) {
    const seen = new Set<string>();
    const result: AnalyseProperty[] = [];
    let current: AnalyseCore | null | undefined = element;
    while (current?.properties)
    {
        if (current !== element && current.source?.package === "@papit/web-component") break;
        for (const property of current.properties)
        {
            if (seen.has(property.name)) continue;
            seen.add(property.name);
            result.push(property);
        }
        current = current.extends;
    }
    return result;
}

/** Properties that can be changed from markup. */
export function editable(element: AnalyseCore) {
    return collectProperties(element).filter(property => property.attribute && !property.readonly && propertyKind(property));
}

/** The element's sample markup: its `@example`, or the bare tag with its name as text. */
export function sampleOf(element: AnalyseElement) {
    const template = document.createElement("template");
    if (element.example) template.innerHTML = element.example;
    if (!template.content.querySelector(element.tagName)) template.innerHTML = `<${element.tagName}>${element.className}</${element.tagName}>`;
    return template;
}

/** Worth showing on its own: the package's main element or one with an `@example`; a lone tab or menu item isn't. */
export function isStandalone(element: AnalyseElement, entry?: ShowcaseEntry) {
    return !!element.example || element.tagName.endsWith("-" + entry?.name.split("/").at(-1));
}

/** Sets an attribute the way the element reads it: `true` is a bare attribute, `false` and `""` remove it. */
export function applyAttribute(target: Element, name: string, value: string | boolean) {
    if (value === false || value === "") target.removeAttribute(name);
    else target.setAttribute(name, value === true ? "" : value);
}
