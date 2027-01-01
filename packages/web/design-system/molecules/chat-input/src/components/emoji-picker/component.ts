// import statements 
// system 
import { bind, CustomElement, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";
import type { Input } from "@papit/input";

// local 
import sheet from "./style.css" with { type: "css" };
import { focusInGrid, moveInGrid } from "../../grid";
import { label } from "../../labels";
import type { EmojiEvent } from "../../types";
import { loadEmoji, searchEmoji, type Emoji, type EmojiGroup } from "./data";

/**
 * All emoji by category, with search and the recently used ones first. Only reports what's picked.
 *
 * @example
 * ```html
 * <pap-emoji-picker></pap-emoji-picker>
 * ```
 *
 * @element pap-emoji-picker
 *
 * @fires emoji - An emoji was picked, `detail` is `{ emoji }`
 *
 * @csspart list - The scrolling list
 * @csspart categories - The row of buttons that jump to a category
 */
export class EmojiPicker extends CustomElement {
    static sheet = sheet;

    /** Shown as a group of their own, newest first. */
    @property({ attribute: false, after(this: EmojiPicker) { this.draw(); } }) recent: string[] = [];

    @translate t = useTranslator();

    @property({ attribute: false, rerender: true }) private state: "loading" | "ready" | "error" = "loading";
    @property({ attribute: false, rerender: true }) private current: string = "";
    @property({ attribute: false, rerender: true }) private status: string = "";

    @query("pap-input") private field!: Input;
    @query("[part='list']") private list!: HTMLElement;

    private groups: EmojiGroup[] = [];

    connectedCallback() {
        super.connectedCallback();
        if (this.state !== "ready") this.load();
    }

    focus() {
        this.field?.focus();
    }

    @bind
    private async load() {
        this.state = "loading";
        try
        {
            this.groups = await loadEmoji();
            this.state = "ready";
            this.draw();
        }
        catch
        {
            this.state = "error";
        }
    }

    // ---------------------------------------------------------------- list

    // by hand, 1900 buttons don't need to go through the template
    private draw() {
        if (this.state !== "ready" || !this.list) return;
        const { query } = this;
        const groups = query ? [{ id: "results", emojis: searchEmoji(this.groups, query) }] : this.categories;
        this.list.replaceChildren(...groups.filter(group => group.emojis.length).map(group => this.section(group)));
        this.list.scrollTop = 0;
        this.current = query ? "" : groups[0].id;

        const first = this.buttons[0];
        if (first) first.tabIndex = 0;
        this.status = query ? first ? label(this.t, "found", { count: groups[0].emojis.length }) : label(this.t, "emoji-none") : "";
    }

    private get categories(): EmojiGroup[] {
        const recent = this.recent.map(emoji => this.groups.flatMap(group => group.emojis).find(entry => entry.emoji === emoji) ?? { emoji, name: emoji, keywords: "" });
        return recent.length ? [{ id: "recent", emojis: recent }, ...this.groups] : this.groups;
    }

    private get buttons(): HTMLElement[] {
        return [...this.list.querySelectorAll<HTMLElement>("button")];
    }

    private section({ id, emojis }: EmojiGroup): HTMLElement {
        const section = document.createElement("div");
        section.dataset.group = id;
        section.role = "group";
        section.ariaLabel = label(this.t, id);

        const title = document.createElement("p");
        title.ariaHidden = "true";
        title.textContent = section.ariaLabel;
        section.append(title, ...emojis.map(entry => this.button(entry)));
        return section;
    }

    private button({ emoji, name }: Emoji): HTMLElement {
        const button = document.createElement("button");
        button.type = "button";
        button.tabIndex = -1;
        button.ariaLabel = name;
        button.title = name;
        button.textContent = emoji;
        return button;
    }

    private pick(emoji: string) {
        this.dispatchEvent(new CustomEvent<EmojiEvent>("emoji", { detail: { emoji }, bubbles: true, composed: true }));
    }

    private get query(): string {
        return String(this.field?.value ?? "").trim();
    }

    // ---------------------------------------------------------------- event handlers

    @bind
    private handlesearch(e: Event) {
        // or a chat around this takes it for writing
        e.stopPropagation();
        this.draw();
    }

    @bind
    private handlesearchkey(e: KeyboardEvent) {
        if (e.isComposing || this.state !== "ready") return;
        const first = this.buttons[0];
        if (!first || (e.key !== "ArrowDown" && e.key !== "Enter")) return;
        e.preventDefault();
        if (e.key === "ArrowDown") focusInGrid(this.buttons, first);
        else if (this.query) this.pick(first.textContent!);
    }

    @bind
    private handleclick(e: Event) {
        const button = (e.target as HTMLElement).closest("button");
        if (button) this.pick(button.textContent!);
    }

    @bind
    private handlekeydown(e: KeyboardEvent) {
        moveInGrid(this.buttons, e);
    }

    @bind
    private handlecategory(e: Event) {
        const id = (e.currentTarget as HTMLElement).dataset.group!;
        const section = this.list.querySelector<HTMLElement>(`[data-group="${id}"]`);
        if (!section) return;
        // focus first, that scrolls to the button but not to the title above it
        focusInGrid(this.buttons, section.querySelector("button")!);
        this.list.scrollTop = section.offsetTop;
        this.current = id;
    }

    @bind
    private handlecategorykey(e: KeyboardEvent) {
        moveInGrid([...this.shadowRoot!.querySelectorAll<HTMLElement>("[part='categories'] button")], e);
    }

    @bind
    private handlescroll() {
        const sections = [...this.list.querySelectorAll<HTMLElement>("[data-group]")];
        const current = sections.findLast(section => section.offsetTop <= this.list.scrollTop + 8)?.dataset.group;
        if (current && current !== "results") this.current = current;
    }

    render() {
        const ids = this.state === "ready" ? [...(this.recent.length ? ["recent"] : []), ...this.groups.map(group => group.id)] : [];
        // the one Tab stop when nothing is marked
        const stop = ids.includes(this.current) ? this.current : ids[0];

        return html`
            <pap-input
                type="search"
                autocomplete="off"
                placeholder="${label(this.t, "emoji-search")}"
                aria-label="${label(this.t, "emoji-search")}"
                @input="${this.handlesearch}"
                @keydown="${this.handlesearchkey}"
            ></pap-input>
            <p class="status" role="status">${this.state === "loading" ? label(this.t, "emoji-loading") : this.status}</p>
            ${this.state === "error" ? html`<p class="problem" role="alert">${label(this.t, "emoji-error")} <button type="button" @click="${this.load}">${label(this.t, "retry")}</button></p>` : null}
            <div part="list" @click="${this.handleclick}" @keydown="${this.handlekeydown}" @scroll="${this.handlescroll}"></div>
            <div part="categories" role="toolbar" aria-label="${label(this.t, "categories")}" @keydown="${this.handlecategorykey}">
                ${ids.map(id => html`
                    <button key="${id}" type="button" data-group="${id}" tabindex="${id === stop ? "0" : "-1"}" aria-label="${label(this.t, id)}" title="${label(this.t, id)}" aria-current="${id === this.current ? "true" : ""}" @click="${this.handlecategory}">
                        <pap-icon name="${`chat-input-${id}`}" aria-hidden="true"></pap-icon>
                    </button>
                `)}
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-emoji-picker": EmojiPicker;
    }
}
