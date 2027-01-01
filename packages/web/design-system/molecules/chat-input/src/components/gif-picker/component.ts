// import statements 
// system 
import { bind, CustomElement, debounce, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";
import type { Input } from "@papit/input";

// local 
import sheet from "./style.css" with { type: "css" };
import { focusInGrid, moveInGrid } from "../../grid";
import { label } from "../../labels";
import type { Gif, GifEvent, GifSource } from "../../types";

/**
 * Searches GIFs in a `source` and shows them to pick from, starting with what's popular.
 * They can be paused, and are from the start for people who prefer less motion.
 *
 * @element pap-gif-picker
 *
 * @fires gif - A GIF was picked, `detail` is `{ gif }`
 *
 * @csspart list - The scrolling list
 * @csspart footer - The pause button and the credit
 */
export class GifPicker extends CustomElement {
    static sheet = sheet;

    /** Where the GIFs come from, `giphy(key)` or your own. */
    @property({ attribute: false, rerender: true, after(this: GifPicker) { this.search(); } }) source?: GifSource;
    @property({ type: Boolean, rerender: true }) paused: boolean = matchMedia("(prefers-reduced-motion: reduce)").matches;

    @translate t = useTranslator();

    @property({ attribute: false, rerender: true }) private gifs: Gif[] = [];
    @property({ attribute: false, rerender: true }) private state: "loading" | "ready" | "error" = "loading";

    @query("pap-input") private field!: Input;

    private request?: AbortController;

    disconnectedCallback() {
        super.disconnectedCallback();
        this.request?.abort();
    }

    focus() {
        this.field?.focus();
    }

    @bind
    private async search() {
        if (!this.source) return;
        this.request?.abort();
        const { signal } = this.request = new AbortController();
        this.state = "loading";
        try
        {
            const gifs = await this.source.search(this.query, signal);
            if (signal.aborted) return;
            this.gifs = gifs;
            this.state = "ready";
        }
        catch
        {
            if (signal.aborted) return;
            this.gifs = [];
            this.state = "error";
        }
    }

    private get buttons(): HTMLElement[] {
        return [...this.shadowRoot!.querySelectorAll<HTMLElement>("[part='list'] button")];
    }

    private get query(): string {
        return String(this.field?.value ?? "").trim();
    }

    // ---------------------------------------------------------------- event handlers

    @bind
    private handlesearch(e: Event) {
        // or a chat around this takes it for writing
        e.stopPropagation();
        this.searchSoon();
    }

    // not for every letter
    @debounce(300)
    private searchSoon() {
        if (this.isConnected) this.search();
    }

    @bind
    private handlesearchkey(e: KeyboardEvent) {
        if (e.key !== "ArrowDown" || e.isComposing || !this.buttons.length) return;
        e.preventDefault();
        focusInGrid(this.buttons, this.buttons[0]);
    }

    @bind
    private handleclick(e: Event) {
        const button = (e.target as HTMLElement).closest("button");
        const gif = button && this.gifs[this.buttons.indexOf(button)];
        if (gif) this.dispatchEvent(new CustomEvent<GifEvent>("gif", { detail: { gif }, bubbles: true, composed: true }));
    }

    @bind
    private handlekeydown(e: KeyboardEvent) {
        moveInGrid(this.buttons, e);
    }

    @bind
    private handlepause() {
        this.paused = !this.paused;
    }

    private get status(): string {
        if (this.state === "loading") return label(this.t, "gif-loading");
        if (this.state === "error") return "";
        return this.gifs.length ? label(this.t, "found", { count: this.gifs.length }) : label(this.t, "gif-none");
    }

    render() {
        const credit = this.source?.credit;

        return html`
            <pap-input
                type="search"
                autocomplete="off"
                placeholder="${label(this.t, "gif-search")}"
                aria-label="${label(this.t, "gif-search")}"
                @input="${this.handlesearch}"
                @keydown="${this.handlesearchkey}"
            ></pap-input>
            <p role="status">${this.status}</p>
            ${this.state === "error" ? html`<p role="alert">${label(this.t, "gif-error")} <button type="button" @click="${this.search}">${label(this.t, "retry")}</button></p>` : null}
            <div part="list" role="group" aria-label="${label(this.t, "gif")}" @click="${this.handleclick}" @keydown="${this.handlekeydown}">
                ${this.gifs.map((gif, i) => html`
                    <button key="${gif.id}" type="button" tabindex="${i === 0 ? "0" : "-1"}" aria-label="${gif.title || "GIF"}" title="${gif.title || "GIF"}">
                        ${!this.paused || gif.still ? html`<img src="${this.paused ? gif.still! : gif.url}" alt="" width="${gif.width}" height="${gif.height}" loading="lazy" decoding="async">` : html`<span>${gif.title || "GIF"}</span>`}
                    </button>
                `)}
            </div>
            <div part="footer">
                <button type="button" aria-pressed="${this.paused ? "true" : "false"}" @click="${this.handlepause}">${label(this.t, "gif-pause")}</button>
                ${credit ? html`<a href="${credit.href}" target="_blank" rel="noopener noreferrer">${credit.text}</a>` : null}
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-gif-picker": GifPicker;
    }
}
