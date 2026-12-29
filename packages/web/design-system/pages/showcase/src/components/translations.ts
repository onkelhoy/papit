// system
import { CustomElement, html, property, bind, query } from "@papit/web-component";

// foundations
import "@papit/button";
import "@papit/input";
import "@papit/switch";
import type { Switch } from "@papit/switch";

// tools
import { translate, useTranslator } from "@papit/translator";

// local
import sheet from "./translations.css" with { type: "css" };
import { parseCSV, toCSV } from "./csv";
import { zip } from "./zip";
import type { ShowcaseEntry } from "../types";

type Json = { [key: string]: unknown };

/** One translation key of one package, with a value per language id. */
export type TranslationRow = {
    package: string;
    key: string;
    values: Record<string, string>;
    /** Languages whose value was edited or imported. */
    changed: Set<string>;
};

function isObject(value: unknown): value is Json {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Nested translation json → dot keys; `meta` is left out. */
export function flatten(json: Json, prefix = ""): Record<string, string> {
    const result: Record<string, string> = {};
    for (const key in json)
    {
        if (!prefix && key === "meta") continue;
        const value = json[key];
        const name = prefix ? `${prefix}.${key}` : key;
        if (isObject(value)) Object.assign(result, flatten(value, name));
        else result[name] = String(value ?? "");
    }
    return result;
}

/**
 * The reverse of `flatten`, nested like `shape` (a key that itself has a dot stays whole).
 * Keys missing from `shape` nest by their dots; empty values are left out.
 */
export function unflatten(values: Record<string, string>, shape: Json = {}): Json {
    const left = { ...values };
    const walk = (level: Json, prefix: string) => {
        const result: Json = {};
        for (const key in level)
        {
            if (!prefix && key === "meta") continue;
            const name = prefix + key;
            const value = level[key];
            if (isObject(value))
            {
                const nested = walk(value, name + ".");
                if (Object.keys(nested).length > 0) result[key] = nested;
            }
            else if (name in left)
            {
                if (left[name] !== "") result[key] = left[name];
                delete left[name];
            }
        }
        return result;
    };

    const result = walk(shape, "");
    for (const name in left)
    {
        if (left[name] === "") continue;
        const path = name.split(".");
        let level = result;
        for (const key of path.slice(0, -1)) level = (isObject(level[key]) ? level[key] : (level[key] = {})) as Json;
        level[path.at(-1)!] = left[name];
    }
    return result;
}

/** `meta` for a new language file: `sv-SE` → `{ region: "SE", language: "sv-SE" }`, the likely region when the id has none. */
export function metaOf(id: string) {
    try { return { region: new Intl.Locale(id).maximize().region ?? "", language: id } }
    catch { return { region: "", language: id } }
}

/** The package and every workspace package it depends on, transitively, in that order. */
export function withDependencies(entry: ShowcaseEntry, packages: ShowcaseEntry[]) {
    const byName = new Map(packages.map(pkg => [pkg.name, pkg]));
    const result: ShowcaseEntry[] = [];
    const seen = new Set<string>();
    const visit = (pkg: ShowcaseEntry) => {
        if (seen.has(pkg.name)) return;
        seen.add(pkg.name);
        result.push(pkg);
        for (const name of pkg.dependencies)
        {
            const dependency = byName.get(name);
            if (dependency) visit(dependency);
        }
    };
    visit(entry);
    return result;
}

function download(name: string, blob: Blob) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
}

/**
 * Table of a package's translations: a row per key, a column per language, optionally with the
 * packages it depends on. Values are editable, languages can be added by hand or by importing a
 * CSV, and the result exports as CSV or as a zip of json files ready for each `asset/translations/`.
 *
 * @element pap-showcase-translations
 */
export class ShowcaseTranslations extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator("showcase.translations");
    @query("input[type=file]") private fileElement!: HTMLInputElement;

    /** The package whose translations are shown. */
    @property({
        type: Object,
        attribute: false,
        after(this: ShowcaseTranslations) {
            this.added = [];
            this.message = "";
            this.load();
        }
    }) entry?: ShowcaseEntry;
    /** Every package in the manifest, used to follow dependencies. */
    @property({
        type: Array,
        attribute: false,
        after(this: ShowcaseTranslations) {
            if (this.all) this.load();
        }
    }) packages: ShowcaseEntry[] = [];
    /** Site base URL the package files resolve against. */
    @property({ rerender: false }) base = "";
    /** Lists every package there is instead of one. */
    @property({ type: Boolean, rerender: true }) all = false;
    /** Also list every package this one depends on. */
    @property({
        type: Boolean,
        rerender: true,
        after(this: ShowcaseTranslations) {
            this.load();
        }
    }) dependencies = false;

    @property({ type: Array, attribute: false, rerender: true }) rows: TranslationRow[] = [];
    /** Languages added here, on top of the shipped ones. */
    @property({ type: Array, attribute: false, rerender: true }) added: string[] = [];
    /** Result of the last import. */
    @property({ attribute: false, rerender: true }) message = "";

    /** Shipped files, `<package>/<language>` → json. Gives exports their nesting and meta. */
    private files = new Map<string, Json>();
    private loading = 0;

    /** Language ids in column order: shipped ones, then added ones. */
    get languages() {
        const ids = new Set<string>();
        for (const file of this.files.keys()) ids.add(file.slice(file.lastIndexOf("/") + 1));
        for (const id of this.added) ids.add(id);
        return [...ids];
    }

    private async load() {
        const entry = this.entry;
        if (!entry && !this.all) return;
        const run = ++this.loading;

        const targets = !entry ? this.packages.filter(pkg => pkg.translations.length > 0)
            : this.dependencies ? withDependencies(entry, this.packages) : [entry];
        const files = new Map<string, Json>();
        await Promise.all(targets.flatMap(pkg => pkg.translations.map(async language => {
            const response = await fetch(new URL(`packages/${pkg.path}/files/translations/${language}.json`, this.base || document.baseURI));
            if (response.ok) files.set(`${pkg.name}/${language}`, await response.json());
        }))).catch(error => console.error("[pap-showcase] could not load translations", error));
        if (run !== this.loading) return;

        // edits survive switching dependencies on and off
        const edited = new Map(this.rows.filter(row => row.changed.size > 0).map(row => [row.package + " " + row.key, row]));
        const rows: TranslationRow[] = [];
        for (const pkg of targets)
        {
            const byKey = new Map<string, TranslationRow>();
            for (const language of pkg.translations)
            {
                const values = flatten(files.get(`${pkg.name}/${language}`) ?? {});
                for (const key in values)
                {
                    if (!byKey.has(key)) byKey.set(key, edited.get(pkg.name + " " + key) ?? { package: pkg.name, key, values: {}, changed: new Set() });
                    const row = byKey.get(key)!;
                    if (!row.changed.has(language)) row.values[language] = values[key];
                }
            }
            rows.push(...byKey.values());
        }

        this.files = files;
        this.rows = rows;
    }

    // csv and json
    /** The table as CSV text. */
    toCSV() {
        const languages = this.languages;
        return toCSV([
            ["package", "key", ...languages],
            ...this.rows.map(row => [row.package, row.key, ...languages.map(id => row.values[id] ?? "")]),
        ]);
    }

    /** Merges CSV text with the columns `package`, `key` and one per language. Unknown rows are skipped and empty cells ignored. */
    importCSV(text: string) {
        const [header = [], ...lines] = parseCSV(text);
        const columns = header.map(name => name.trim());
        const packageColumn = columns.indexOf("package");
        const keyColumn = columns.indexOf("key");
        if (keyColumn === -1)
        {
            this.message = this.t("invalid");
            return;
        }

        const languages = columns.map((id, index) => ({ id, index })).filter(({ id, index }) => id && index !== packageColumn && index !== keyColumn);
        const known = this.languages;
        let changes = 0;
        let skipped = 0;

        for (const line of lines)
        {
            const row = this.rows.find(row => row.key === line[keyColumn] && (packageColumn === -1 || row.package === line[packageColumn]));
            if (!row)
            {
                skipped++;
                continue;
            }
            for (const { id, index } of languages)
            {
                const value = line[index] ?? "";
                if (value === "" || value === row.values[id]) continue;
                row.values[id] = value;
                row.changed.add(id);
                changes++;
            }
        }

        this.added = [...this.added, ...languages.map(({ id }) => id).filter(id => !known.includes(id))];
        this.rows = [...this.rows];
        this.message = this.t("imported", { changes, skipped });
    }

    /** Every language of every listed package: `<package>/translations/<language>.json` → file content. */
    toFiles() {
        const result: Record<string, string> = {};
        for (const name of new Set(this.rows.map(row => row.package)))
        {
            const rows = this.rows.filter(row => row.package === name);
            const shape = [...this.files].find(([file]) => file.startsWith(name + "/"))?.[1];
            for (const id of this.languages)
            {
                const values = Object.fromEntries(rows.filter(row => row.values[id]).map(row => [row.key, row.values[id]]));
                if (Object.keys(values).length === 0) continue;
                const meta = this.files.get(`${name}/${id}`)?.meta ?? metaOf(id);
                result[`${name.replace(/^@[^/]+\//, "")}/translations/${id}.json`] = JSON.stringify({ meta, ...unflatten(values, shape) }, null, 4) + "\n";
            }
        }
        return result;
    }

    // event handlers
    private get filename() {
        return `${this.entry?.name.replace(/^@/, "").replace(/\//g, "-") ?? "all"}-translations`;
    }
    @bind
    private handledependencies(e: Event) {
        this.dependencies = !!(e.currentTarget as Switch).checked;
    }
    @bind
    private handleadd(e: Event) {
        e.preventDefault();
        const form = e.target as HTMLFormElement;
        const id = String(new FormData(form).get("language") ?? "").trim();
        if (!id || this.languages.includes(id)) return;
        this.added = [...this.added, id];
        form.reset();
    }
    private handlecell(row: TranslationRow, language: string, e: Event) {
        row.values[language] = (e.currentTarget as HTMLInputElement).value;
        row.changed.add(language);
    }
    @bind
    private handleexport() {
        // the BOM makes Excel read it as utf-8
        download(this.filename + ".csv", new Blob(["\uFEFF" + this.toCSV()], { type: "text/csv" }));
    }
    @bind
    private handledownload() {
        download(this.filename + ".zip", zip(this.toFiles()));
    }
    @bind
    private handlechoose() {
        this.fileElement.click();
    }
    @bind
    private async handleimport() {
        const file = this.fileElement.files?.[0];
        if (!file) return;
        this.importCSV(await file.text());
        this.fileElement.value = "";
    }

    private renderRow(row: TranslationRow, languages: string[]) {
        return html`
            <tr key="${row.package + " " + row.key}">
                <th scope="row"><code>${row.key}</code></th>
                ${languages.map(id => html`
                    <td lang="${id}" class="${row.changed.has(id) ? "changed" : ""}">
                        <pap-input
                            aria-label="${row.key} ${id}"
                            value="${row.values[id] ?? ""}"
                            @input="${(e: Event) => this.handlecell(row, id, e)}"
                        ></pap-input>
                    </td>
                `)}
            </tr>
        `;
    }

    render() {
        const languages = this.languages;
        const packages = [...new Set(this.rows.map(row => row.package))];

        return html`
            <div part="toolbar">
                ${this.all ? "" : html`<label>
                    <pap-switch aria-label="${this.t("dependencies")}" @change="${this.handledependencies}"></pap-switch>
                    <span aria-hidden="true">${this.t("dependencies")}</span>
                </label>`}
                <form @submit="${this.handleadd}">
                    <pap-input name="language" aria-label="${this.t("language")}" placeholder="${this.t("language")}, sv-SE"></pap-input>
                    <pap-button type="submit" variant="outline">${this.t("add")}</pap-button>
                </form>
                <div part="files">
                    <input type="file" accept=".csv,text/csv" hidden @change="${this.handleimport}" />
                    <pap-button variant="outline" @click="${this.handlechoose}">${this.t("import")}</pap-button>
                    <pap-button variant="outline" @click="${this.handleexport}">${this.t("export")}</pap-button>
                    <pap-button @click="${this.handledownload}">${this.t("download")}</pap-button>
                </div>
            </div>
            <p part="message" role="status">${this.message}</p>
            <div part="scroll">
                <table>
                    <thead>
                        <tr>
                            <th scope="col">${this.t("key")}</th>
                            ${languages.map(id => html`<th scope="col">${id}</th>`)}
                        </tr>
                    </thead>
                    ${packages.map(name => html`
                        <tbody>
                            ${packages.length > 1 ? html`<tr part="group"><th scope="rowgroup" colspan="${languages.length + 1}">${name}</th></tr>` : ""}
                            ${this.rows.filter(row => row.package === name).map(row => this.renderRow(row, languages))}
                        </tbody>
                    `)}
                </table>
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-translations": ShowcaseTranslations;
    }
}
