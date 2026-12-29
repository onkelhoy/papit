// system
import { CustomElement, html, property } from "@papit/web-component";

// tools
import { translate, useTranslator } from "@papit/translator";

// local
import sheet from "./assets.css" with { type: "css" };
import "./translations";
import { href, previewAssets } from "../route";
import type { ShowcaseEntry } from "../types";

const IMAGE = /\.(svg|png|jpe?g|gif|webp|avif|ico)$/i;
const AUDIO = /\.(mp3|wav|ogg|m4a|flac)$/i;
const VIDEO = /\.(mp4|webm|mov)$/i;

/** Which preview a file gets, by extension. */
export function assetKind(file: string): "icon" | "image" | "audio" | "video" | "file" {
    if (/^icons\/.+\.svg$/i.test(file)) return "icon";
    if (IMAGE.test(file)) return "image";
    if (AUDIO.test(file)) return "audio";
    if (VIDEO.test(file)) return "video";
    return "file";
}

/**
 * What a package ships in `asset/`: icons and images in a grid, audio and video with native
 * players, other files as downloads, its translations, and links to the packages it uses.
 *
 * @element pap-showcase-assets
 */
export class ShowcaseAssets extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator("showcase.assets");

    /** The package whose assets are shown. */
    @property({ type: Object, attribute: false, rerender: true }) entry?: ShowcaseEntry;
    /** Every package in the manifest, for the links to dependencies. */
    @property({ type: Array, attribute: false, rerender: true }) packages: ShowcaseEntry[] = [];
    /** Site base URL the package files resolve against. */
    @property({ rerender: true }) base = "";

    private url(file: string) {
        return new URL(`packages/${this.entry!.path}/files/${file}`, this.base || document.baseURI).href;
    }

    private renderFile(kind: string, file: string) {
        const url = this.url(file);
        const name = file.split("/").pop();

        if (kind === "icon" || kind === "image") return html`
            <li><figure>
                <img src="${url}" alt="" loading="lazy" />
                <figcaption><a href="${url}" download>${name}</a></figcaption>
            </figure></li>
        `;
        if (kind === "audio") return html`<li><span>${name}</span><audio controls preload="none" src="${url}"></audio></li>`;
        if (kind === "video") return html`<li><span>${name}</span><video controls preload="none" src="${url}"></video></li>`;
        return html`<li><a href="${url}" download>${file}</a></li>`;
    }

    private renderGroup(kind: string, files: string[]) {
        if (files.length === 0) return null;
        return html`
            <section aria-label="${this.t(kind)}">
                <h2>${this.t(kind)} <small>(${files.length})</small></h2>
                <ul part="${kind}">${files.map(file => this.renderFile(kind, file))}</ul>
            </section>
        `;
    }

    /** The workspace packages this one is built on, linked rather than repeated here. */
    private renderUses() {
        const uses = this.packages.filter(entry => this.entry!.dependencies.includes(entry.name));
        if (uses.length === 0) return null;
        return html`
            <section aria-label="${this.t("uses")}">
                <h2>${this.t("uses")}</h2>
                <ul part="uses">
                    ${uses.map(entry => html`<li><a href="${href(entry.url, entry.tabs.includes("assets") ? "assets" : undefined)}">${entry.name.replace(/^@[^/]+\//, "")}</a></li>`)}
                </ul>
            </section>
        `;
    }

    /** Hands the packages to the translations table (the template has no property bindings). */
    update() {
        super.update();
        const table = this.shadowRoot?.querySelector("pap-showcase-translations");
        if (table && this.entry && table.entry !== this.entry)
        {
            table.packages = this.packages;
            table.entry = this.entry;
        }
        return undefined;
    }

    render() {
        if (!this.entry) return null;

        const groups: Record<string, string[]> = { icon: [], image: [], audio: [], video: [], file: [] };
        for (const file of previewAssets(this.entry)) groups[assetKind(file)].push(file);

        return html`
            ${Object.keys(groups).map(kind => this.renderGroup(kind, groups[kind]))}
            ${this.entry.translations.length > 0 ? html`
                <section aria-label="${this.t("translations")}">
                    <h2>${this.t("translations")}</h2>
                    <pap-showcase-translations base="${this.base}"></pap-showcase-translations>
                </section>
            ` : ""}
            ${this.renderUses()}
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-assets": ShowcaseAssets;
    }
}
