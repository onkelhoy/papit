// import statements 
// system 
import { bind, CustomElement, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";
import type { Popover } from "@papit/popover";
import type { SendEvent, TextEditor } from "@papit/text-editor";

// local 
import sheet from "./style.css" with { type: "css" };
import "./icons";
import { loadEmoji, searchEmoji, type Emoji } from "./components/emoji-picker/data";
import { giphy } from "./giphy";
import { label } from "./labels";
import type { AttachEvent, ChatSendEvent, EmojiEvent, GifEvent, GifSource } from "./types";

// `:smi` at the start or after a space, two letters so a smiley like `:D` is left alone
const EMOJI_TYPED = /(?:^|\s):([\w+-]{2,})$/;
const SUGGESTIONS = 6;
const RECENT = 24;
const TYPING_EVERY = 1000;

/**
 * Where a chat message is written: rich text that's sent as markdown, emoji, GIFs and files.
 * `actions` says which of the extras there are, `actions=""` is only the text.
 *
 * @example
 * ```html
 * <pap-chat-input aria-label="Message to Ada"></pap-chat-input>
 * ```
 *
 * @element pap-chat-input
 *
 * @fires send - On Enter or the send button, `detail` is `{ value, files }`. Text and files are cleared, unless `preventDefault()` is called
 * @fires gif - A GIF was picked, `detail` is `{ gif }`. Send it as a message
 * @fires emoji - An emoji was put in, `detail` is `{ emoji }`. `recent` is updated already, store it to keep it
 * @fires attach - Files were chosen, pasted or dropped, `detail` is `{ files }`. `preventDefault()` refuses them
 * @fires typing - At most once a second while someone writes
 * @fires input - On every edit of the text
 *
 * @csspart editor - The text editor, which is the box around it all
 * @csspart actions - The row of buttons
 * @csspart files - The attached files
 */
export class ChatInput extends CustomElement {
    static sheet = sheet;

    /** The text as markdown. */
    @property({
        reflect: false,
        after(this: ChatInput, value) {
            if (this.editor && this.editor.value !== value) this.editor.value = value ?? "";
            this.filled = !!value?.trim();
        }
    }) value: string = "";
    @property({ rerender: true, reflect: false }) placeholder?: string;
    @property({ type: Boolean, rerender: true }) disabled: boolean = false;
    /** The buttons to show and their order: `format`, `emoji`, `gif`, `attach` and `send`. */
    @property({ rerender: true }) actions: string = "format emoji gif attach send";
    /** Tools in the formatting toolbar, like `tools` on `pap-text-editor-toolbar`. */
    @property({ rerender: true }) tools: string = "bold italic strike code | bullets numbers quote codeblock | link";
    /** Whether the formatting toolbar is open. */
    @property({ type: Boolean, rerender: true }) formatting: boolean = false;
    /** What Enter does. With `newline` it's Ctrl+Enter, or Cmd+Enter, that sends. */
    @property({ rerender: true }) enter: "send" | "newline" = "send";
    /** Lines shown from the start. */
    @property({ type: Number, rerender: true }) rows: number = 1;
    /** Lines it grows to before it scrolls. */
    @property({ type: Number, rerender: true, attribute: "max-rows" }) maxRows: number = 8;
    /** Most characters of markdown in a message. */
    @property({ type: Number, rerender: true, reflect: false }) maxlength?: number;
    /** File types that can be attached, like `accept` on a file input. */
    @property({ rerender: true }) accept: string = "";
    /** Shows GIFs from GIPHY. Anyone can read the key, use one that's made for browsers. */
    @property({
        attribute: "giphy-key",
        reflect: false,
        after(this: ChatInput, key) { this.gifs = key ? giphy(key) : undefined; }
    }) giphyKey?: string;
    /** Where GIFs come from when it isn't GIPHY. Without this there's no GIF button. */
    @property({ attribute: false, rerender: true }) gifs?: GifSource;
    /** Recently used emoji, newest first. */
    @property({ attribute: false, rerender: true }) recent: string[] = [];
    /** Files that go with the next message. */
    @property({
        attribute: false,
        rerender: true,
        after(this: ChatInput) { this.forgetPreviews(); }
    }) files: File[] = [];

    // the host's name, given to the text since that's what gets focus
    @property({ attribute: "aria-label", reflect: false, rerender: true }) private _arialabel?: string;

    @property({ attribute: false, rerender: true }) private filled: boolean = false;
    @property({ attribute: false, rerender: true }) private picking: "" | "emoji" | "gif" = "";
    @property({ attribute: false, rerender: true }) private found: Emoji[] = [];
    @property({ attribute: false, rerender: true }) private chosen: number = 0;
    @property({ attribute: false, rerender: true }) private refused: string = "";
    @property({ attribute: false, rerender: true }) private dragging: boolean = false;

    @translate t = useTranslator();

    @query<TextEditor>({
        selector: "pap-text-editor",
        load(this: ChatInput, element) {
            this.editor = element;
            element.value = this.value ?? "";
            element.addEventListener("state", this.handlestate);
            element.addEventListener("link", this.handlelink);
            // before the editor gets them
            element.addEventListener("keydown", this.handlekeydown, true);
            element.addEventListener("paste", this.handlepaste, true);
        }
    }) private editor!: TextEditor;
    @query("#picker") private picker!: Popover;
    @query("#suggestions") private suggestions!: Popover;
    @query("input[type='file']") private chooser!: HTMLInputElement;
    @query(".status") private status!: HTMLElement;

    private previews = new Map<File, string>();
    private typed = -Infinity;

    disconnectedCallback() {
        super.disconnectedCallback();
        this.close();
        this.forgetPreviews(true);
    }

    update() {
        super.update();
        this.syncSuggestions();
        return undefined;
    }

    // ---------------------------------------------------------------- what you can call

    /** Sends what's there, like the send button. */
    send() {
        if (this.disabled) return;
        // the editor checks the text and answers with its own `send`
        if (this.value.trim()) this.editor.send();
        else if (this.files.length) this.submit("");
    }

    /** Adds files to the message, the ones `accept` allows. */
    attach(files: File[]) {
        if (this.disabled || !files.length) return;
        const refused = files.filter(file => !accepts(file, this.accept));
        const fine = files.filter(file => !refused.includes(file));
        this.refused = refused.length ? label(this.t, "refused", { name: names(refused) }) : "";
        if (!fine.length || !this.dispatchEvent(new CustomEvent<AttachEvent>("attach", { detail: { files: fine }, bubbles: true, composed: true, cancelable: true }))) return;

        this.files = [...this.files, ...fine];
        this.announce(label(this.t, "attached", { name: names(fine) }));
    }

    /** Puts markdown at the caret. */
    insert(markdown: string) {
        this.editor.insert(markdown);
    }

    /** Empties the text and the files. */
    clear() {
        this.editor.clear();
        this.value = "";
        this.files = [];
        this.refused = "";
    }

    focus(options?: FocusOptions) {
        this.editor?.focus(options);
    }

    // ---------------------------------------------------------------- sending

    private submit(value: string) {
        const detail = { value, files: this.files };
        if (this.dispatchEvent(new CustomEvent<ChatSendEvent>("send", { detail, bubbles: true, composed: true, cancelable: true }))) this.clear();
        this.focus();
    }

    @bind
    private handlesend(e: CustomEvent<SendEvent>) {
        // the editor's own, a chat message has files too
        e.stopPropagation();
        e.preventDefault();
        this.submit(e.detail.value.trim());
    }

    @bind
    private handleinput(e: Event) {
        // the toolbar is in the editor too, and has fields
        if (e.target !== this.editor) return;
        const filled = this.filled;
        this.value = this.editor.value;
        // the send button can be pressed right away
        if (filled !== this.filled) this.update();

        if (performance.now() - this.typed < TYPING_EVERY) return;
        this.typed = performance.now();
        this.dispatchEvent(new Event("typing", { bubbles: true, composed: true }));
    }

    @bind
    private handlekeydown(e: KeyboardEvent) {
        if (e.target !== this.editor || e.isComposing || e.keyCode === 229) return;
        if (this.found.length && this.suggestionKey(e)) return void e.preventDefault();
        if (e.key !== "Enter") return;

        const sends = e.metaKey || e.ctrlKey || (this.enter === "send" && !e.shiftKey && !e.altKey);
        if (!sends) return;
        e.preventDefault();
        this.send();
    }

    // ---------------------------------------------------------------- emoji suggestions

    private get emojiTyped(): string {
        const editor = this.editor;
        if (!this.has("emoji") || !editor.collapsed || editor.isActive("code") || editor.isActive("codeblock")) return "";
        return editor.textBefore.match(EMOJI_TYPED)?.[1] ?? "";
    }

    @bind
    private async handlestate() {
        const typed = this.emojiTyped;
        if (!typed)
        {
            if (this.found.length) this.found = [];
            return;
        }
        const groups = await loadEmoji().catch(() => []);
        // someone kept typing while it loaded
        if (typed !== this.emojiTyped) return;
        const found = searchEmoji(groups, typed, SUGGESTIONS);
        if (found.map(({ emoji }) => emoji).join() === this.found.map(({ emoji }) => emoji).join()) return;
        this.chosen = 0;
        this.found = found;
        if (found.length) this.announce(label(this.t, "found", { count: found.length }));
    }

    private suggestionKey(e: KeyboardEvent): boolean {
        const count = this.found.length;
        switch (e.key)
        {
            case "ArrowDown": this.chosen = (this.chosen + 1) % count; break;
            case "ArrowUp": this.chosen = (this.chosen - 1 + count) % count; break;
            case "Enter":
            case "Tab":
                if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return false;
                this.pickSuggestion(this.chosen);
                break;
            case "Escape": this.found = []; break;
            default: return false;
        }
        return true;
    }

    private pickSuggestion(index: number) {
        const { emoji } = this.found[index];
        const typed = this.emojiTyped;
        this.found = [];
        if (typed) this.insertEmoji(emoji, typed.length + 1);
    }

    private syncSuggestions() {
        if (!this.suggestions || !this.editor) return;
        const open = this.found.length > 0;
        if (open !== this.suggestions.open)
        {
            this.editor.style.setProperty("anchor-name", "--chat-input-text");
            this.suggestions.toggle(this.editor);
        }
        const list = open ? this.shadowRoot!.querySelector<HTMLElement>("[role='listbox']") : null;
        this.editor.suggest(list ?? undefined, list?.querySelector<HTMLElement>("[aria-selected='true']") ?? undefined);
    }

    @bind
    private handlesuggestion(e: Event) {
        this.pickSuggestion(Number((e.currentTarget as HTMLElement).dataset.index));
    }

    @bind
    private handleblur() {
        if (this.found.length) this.found = [];
    }

    private insertEmoji(emoji: string, over = 0) {
        this.editor.insertText(emoji, over);
        this.recent = [emoji, ...this.recent.filter(other => other !== emoji)].slice(0, RECENT);
        this.dispatchEvent(new CustomEvent<EmojiEvent>("emoji", { detail: { emoji }, bubbles: true, composed: true }));
    }

    // ---------------------------------------------------------------- pickers

    @bind
    private handlepicker(e: Event) {
        const button = e.currentTarget as HTMLElement;
        const name = button.dataset.action as "emoji" | "gif";
        if (this.picking === name) return this.close();

        this.picking = name;
        // now, so there's something to put the focus in
        this.update();
        const emoji = this.picker.querySelector("pap-emoji-picker");
        if (emoji) emoji.recent = this.recent;
        const gifs = this.picker.querySelector("pap-gif-picker");
        if (gifs) gifs.source = this.gifs;
        button.style.setProperty("anchor-name", `--chat-input-${name}`);
        this.picker.show(button);
        document.addEventListener("pointerdown", this.handleoutside);
        (emoji ?? gifs)?.focus();
    }

    private close() {
        document.removeEventListener("pointerdown", this.handleoutside);
        this.picker?.hide();
        this.picking = "";
    }

    @bind
    private handleoutside(e: PointerEvent) {
        // the buttons close it by themselves
        if (!e.composedPath().some(node => node === this.picker || (node instanceof HTMLElement && node.ariaHasPopup === "dialog" && this.shadowRoot!.contains(node)))) this.close();
    }

    @bind
    private handlepickerkey(e: KeyboardEvent) {
        if (e.key !== "Escape") return;
        // or it closes the dialog this chat is in as well
        e.preventDefault();
        e.stopPropagation();
        this.close();
        this.focus();
    }

    @bind
    private handlepickerblur(e: FocusEvent) {
        const next = e.relatedTarget as Node | null;
        if (next && !this.picker.contains(next) && !(next as HTMLElement).dataset?.action) this.close();
    }

    @bind
    private handleemoji(e: CustomEvent<EmojiEvent>) {
        e.stopPropagation();
        this.close();
        this.focus();
        this.insertEmoji(e.detail.emoji);
    }

    @bind
    private handlegif(e: CustomEvent<GifEvent>) {
        e.stopPropagation();
        this.close();
        this.focus();
        this.dispatchEvent(new CustomEvent<GifEvent>("gif", { detail: e.detail, bubbles: true, composed: true }));
    }

    // ---------------------------------------------------------------- formatting

    @bind
    private handleformat() {
        this.formatting = !this.formatting;
    }

    // Mod+K needs the form that's in the toolbar
    @bind
    private handlelink() {
        if (this.formatting || !this.has("format")) return;
        this.formatting = true;
        this.update();
        this.editor.run("link");
    }

    // ---------------------------------------------------------------- files

    @bind
    private handlechoose() {
        this.chooser.click();
    }

    @bind
    private handlechosen() {
        this.attach([...this.chooser.files ?? []]);
        // or the same file can't be chosen again
        this.chooser.value = "";
        this.focus();
    }

    @bind
    private handlepaste(e: ClipboardEvent) {
        if (e.target !== this.editor) return;
        const files = [...e.clipboardData?.files ?? []];
        // a copied table or paragraph can have a picture of itself with it
        if (!files.length || e.clipboardData?.getData("text/plain") || !this.has("attach")) return;
        e.preventDefault();
        this.attach(files);
    }

    @bind
    private handledrag(e: DragEvent) {
        if (!e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        this.dragging = e.type === "dragover" && this.has("attach") && !this.disabled;
        if (e.type === "drop" && this.has("attach")) this.attach([...e.dataTransfer.files]);
    }

    @bind
    private handleremove(e: Event) {
        const index = Number((e.currentTarget as HTMLElement).dataset.index);
        const file = this.files[index];
        this.files = this.files.filter(other => other !== file);
        this.announce(label(this.t, "removed", { name: file.name }));
        // the button is gone, its neighbour or the text takes the focus
        this.update();
        const buttons = this.shadowRoot!.querySelectorAll<HTMLElement>("[part='files'] button");
        (buttons[Math.min(index, buttons.length - 1)] ?? this).focus();
    }

    private preview(file: File): string {
        if (!this.previews.has(file)) this.previews.set(file, URL.createObjectURL(file));
        return this.previews.get(file)!;
    }

    // the browser keeps a file in memory for as long as it has an address
    private forgetPreviews(all = false) {
        this.previews?.forEach((url, file) => {
            if (!all && this.files.includes(file)) return;
            URL.revokeObjectURL(url);
            this.previews.delete(file);
        });
    }

    // ---------------------------------------------------------------- render

    private has(action: string): boolean {
        if (action === "gif" && !this.gifs) return false;
        return this.actions.split(/\s+/).includes(action);
    }

    private announce(text: string) {
        // the same text twice isn't read twice
        this.status.textContent = this.status.textContent === text ? `${text}\u00A0` : text;
    }

    // pressing a button leaves the caret, and a phone's keyboard, where they are
    @bind
    private handlemousedown(e: Event) {
        e.preventDefault();
    }

    private action(name: string) {
        const picks = name === "emoji" || name === "gif";
        const click = { format: this.handleformat, emoji: this.handlepicker, gif: this.handlepicker, attach: this.handlechoose, send: this.handlesendbutton }[name];
        const empty = name === "send" && !this.filled && !this.files.length;

        return html`
            <pap-button
                key="${name}"
                type="button"
                variant="${name === "send" ? "filled" : "clear"}"
                size="icon"
                data-action="${name}"
                aria-label="${label(this.t, name)}"
                title="${label(this.t, name)}"
                aria-haspopup="${picks ? "dialog" : ""}"
                aria-expanded="${picks ? String(this.picking === name) : ""}"
                aria-pressed="${name === "format" ? String(this.formatting) : ""}"
                ${(this.disabled || empty) && "disabled"}
                @click="${click}"
            ><pap-icon name="${`chat-input-${name}`}" aria-hidden="true"></pap-icon></pap-button>
        `;
    }

    @bind
    private handlesendbutton() {
        this.send();
    }

    render() {
        const actions = this.actions.split(/\s+/).filter(name => ["format", "emoji", "gif", "attach", "send"].includes(name) && this.has(name));

        return html`
            <div class="wrapper" data-dragging="${this.dragging ? "true" : ""}" @dragover="${this.handledrag}" @dragleave="${this.handledrag}" @drop="${this.handledrag}">
                <pap-text-editor
                    part="editor"
                    aria-label="${this._arialabel || label(this.t, "message")}"
                    placeholder="${this.placeholder ?? ""}"
                    enter="${this.enter}"
                    rows="${this.rows}"
                    max-rows="${this.maxRows}"
                    maxlength="${this.maxlength ?? ""}"
                    ${this.disabled && "disabled"}
                    @input="${this.handleinput}"
                    @send="${this.handlesend}"
                    @focusout="${this.handleblur}"
                >
                    ${this.formatting && this.has("format") ? html`<pap-text-editor-toolbar slot="toolbar" tools="${this.tools}"></pap-text-editor-toolbar>` : null}
                    ${this.files.length ? html`
                        <ul part="files" slot="toolbar" role="list" aria-label="${label(this.t, "attachments")}">
                            ${this.files.map((file, i) => html`
                                <li>
                                    ${file.type.startsWith("image/") ? html`<img src="${this.preview(file)}" alt="">` : html`<pap-icon name="chat-input-file" aria-hidden="true"></pap-icon>`}
                                    <span class="name">${file.name}</span>
                                    <span class="size">${size(file.size)}</span>
                                    <button type="button" data-index="${i}" aria-label="${label(this.t, "remove", { name: file.name })}" @click="${this.handleremove}"><pap-icon name="chat-input-remove" aria-hidden="true"></pap-icon></button>
                                </li>
                            `)}
                        </ul>
                    ` : null}
                    ${actions.length ? html`<div part="actions" slot="footer" @mousedown="${this.handlemousedown}">${actions.map(name => this.action(name))}</div>` : null}
                </pap-text-editor>
            </div>
            <p class="refused" role="alert">${this.refused}</p>
            <p class="status" role="status"></p>
            <pap-popover id="suggestions" placement="top-left">
                <ul role="listbox" aria-label="${label(this.t, "suggestions")}" @mousedown="${this.handlemousedown}">
                    ${this.found.map(({ emoji, name }, i) => html`
                        <li key="${emoji}" role="option" aria-selected="${i === this.chosen ? "true" : "false"}" data-index="${i}" @click="${this.handlesuggestion}">
                            <span class="emoji" aria-hidden="true">${emoji}</span>
                            <span>${name}</span>
                        </li>
                    `)}
                </ul>
            </pap-popover>
            <pap-popover id="picker" placement="top-right" role="dialog" aria-label="${this.picking ? label(this.t, this.picking) : ""}" @keydown="${this.handlepickerkey}" @focusout="${this.handlepickerblur}">
                ${this.picking === "emoji" ? html`<pap-emoji-picker @emoji="${this.handleemoji}"></pap-emoji-picker>` : null}
                ${this.picking === "gif" ? html`<pap-gif-picker @gif="${this.handlegif}"></pap-gif-picker>` : null}
            </pap-popover>
            <input type="file" multiple hidden accept="${this.accept}" @change="${this.handlechosen}">
        `;
    }
}

function accepts(file: File, accept: string): boolean {
    const types = accept.toLowerCase().split(",").map(type => type.trim()).filter(Boolean);
    return !types.length || types.some(type => {
        if (type.startsWith(".")) return file.name.toLowerCase().endsWith(type);
        return type.endsWith("/*") ? file.type.startsWith(type.slice(0, -1)) : file.type === type;
    });
}

const names = (files: File[]) => files.map(file => file.name).join(", ");

function size(bytes: number): string {
    const [unit, amount] = bytes < 1e6 ? ["kilobyte", Math.max(1, bytes / 1e3)] as const : ["megabyte", bytes / 1e6] as const;
    return new Intl.NumberFormat(undefined, { style: "unit", unit, maximumFractionDigits: unit === "megabyte" ? 1 : 0 }).format(amount);
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-chat-input": ChatInput;
    }
}
