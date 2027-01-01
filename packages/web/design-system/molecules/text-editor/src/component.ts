// import statements 
// system 
import { bind, CustomElementInternals, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";
import { growFromResize } from "@papit/textarea";
import type { Textarea } from "@papit/textarea";

// local 
import sheet from "./style.css" with { type: "css" };
import { COMMANDS } from "./commands";
import { History } from "./history";
import { matches } from "./keys";
import { label } from "./labels";
import { clamp, deleteRange, deleteSelection, insertLines, insertText, joinBackward, joinForward, linkAt, replaceText, select, setLink, splitLine } from "./model/commands";
import { compare, create, isCollapsed, lengthOf, normalize, paragraph, range, selected, textOf } from "./model/document";
import { parse } from "./model/parse";
import { serialize } from "./model/serialize";
import type { State } from "./model/types";
import { afterText, onEnter } from "./rules";
import type { Command, EditorEnter, EditorMode, EditorScalable, EditorView, SendEvent } from "./types";
import { htmlOf, readSelection, safeUrl, View } from "./view";

/**
 * Rich text editor with markdown in and out. Everything it can do is a command, called with
 * `run(name)`, so toolbars and shortcuts are optional.
 *
 * @example
 * ```html
 * <pap-text-editor aria-label="Article" value="Some **bold** text">
 *     <pap-text-editor-toolbar slot="toolbar"></pap-text-editor-toolbar>
 * </pap-text-editor>
 * ```
 *
 * @element pap-text-editor
 *
 * @slot toolbar - Above the text, for `pap-text-editor-toolbar` or your own
 * @slot footer - Below the text, for buttons or a counter
 *
 * @fires input - On every edit by the user or a command
 * @fires change - When the user leaves the editor after editing
 * @fires send - On Enter with `enter="send"`, `detail` is `{ value }`. The text is cleared, unless `preventDefault()` is called
 * @fires state - When the text, selection or formatting at the caret changed, for toolbars
 * @fires link - When a link is asked for without an address (Mod+K), for a toolbar to ask the user
 *
 * @csspart wrapper - The box around it all
 * @csspart canvas - The text being edited
 * @csspart source - The markdown view
 * @csspart error - Validation message
 */
export class TextEditor extends CustomElementInternals {
    static sheet = sheet;

    /** `auto` starts at `rows` and grows with the text, `fixed` stays at `rows` and scrolls. */
    @property({ rerender: true }) mode: EditorMode = "auto";
    /** Lets the user resize the text area: in both directions (`true`), sideways (`x`) or in height (`y`). */
    @property({ rerender: true }) scalable: EditorScalable = false;
    /** Lines shown before the text needs more. */
    @property({ type: Number, rerender: true }) rows: number = 4;
    /** Lines `auto` grows to before it scrolls. */
    @property({ type: Number, rerender: true, attribute: "max-rows" }) maxRows?: number;
    /** What Enter does. With `send` it fires the `send` event and Shift+Enter makes a new line. */
    @property enter: EditorEnter = "newline";
    /** Formatted text, or the markdown behind it. */
    @property({
        rerender: true,
        after(this: TextEditor, value, old, initial) { if (!initial) this.switchView(); }
    }) view: EditorView = "rich";

    /** The text as markdown. It's returned as it was set until someone edits it. */
    @property({
        reflect: false,
        get(this: TextEditor, value) { return this.ready ? this.markdown : value ?? ""; },
        hasChanged: (value, old) => value !== old,
        after(this: TextEditor, value) { if ((value ?? "") !== this.markdown || !this.ready) this.load(value ?? ""); }
    }) value: string = "";

    /** Text to start with, and to go back to on form reset. */
    @property({
        attribute: "defaultvalue",
        reflect: false,
        after(this: TextEditor, value) { if (!this.value) this.value = value ?? ""; }
    }) defaultValue?: string;

    @property name?: string;
    @property({ rerender: true, reflect: false }) placeholder?: string;
    @property({ type: Boolean, rerender: true }) required: boolean = false;
    @property({ type: Boolean, rerender: true }) readonly: boolean = false;
    /** Most characters of markdown a form accepts. */
    @property({ type: Number, rerender: true, reflect: false }) maxlength?: number;

    // the host's naming attributes, applied to the canvas since that's what gets focus
    @property({ attribute: "aria-label", reflect: false, after(this: TextEditor) { this.applyNaming(); } }) private _arialabel?: string;
    @property({ attribute: "aria-labelledby", reflect: false, after(this: TextEditor) { this.applyNaming(); } }) private _arialabelledby?: string;
    @property({ attribute: "aria-describedby", reflect: false, after(this: TextEditor) { this.applyNaming(); } }) private _ariadescribedby?: string;

    @property({ attribute: false, rerender: true }) private errorText: string = "";

    @translate t = useTranslator();

    @query<HTMLElement>({
        selector: "[part='canvas']",
        load(this: TextEditor, element) {
            this.canvas = element;
            this.page = new View(element);
            this.page.draw(this.state.lines);
            this.applyNaming();
        }
    }) private canvas!: HTMLElement;
    @query<Textarea>({
        selector: "pap-textarea",
        load(this: TextEditor, element) { element.value = this.markdown; }
    }) private source?: Textarea;
    @query("[role='status']") private status!: HTMLElement;

    private page?: View;
    private state: State = create();
    private history = new History();
    private commands = new Map<string, Command>(Object.entries(COMMANDS));

    private markdown = "";
    private ready = false;
    private off = false;
    // the value when it got focus, for `change`
    private entered = "";
    // the line the browser is editing by itself while an input method composes
    private dirty: number | null = null;
    private composing = false;
    private stopResize?: () => void;

    constructor() {
        super({ delegatesFocus: true });
        this.register("undo", { run: () => this.history.undo(this.state), can: () => this.history.canUndo, key: "Mod+Z" });
        this.register("redo", { run: () => this.history.redo(this.state), can: () => this.history.canRedo, key: "Mod+Shift+Z" });
        this.register("source", {
            run: () => { this.view = this.view === "markdown" ? "rich" : "markdown"; },
            active: () => this.view === "markdown",
        });
        this.register("link", {
            run: (state, href?: string, text?: string) => {
                if (href) return safeUrl(href, true) ? setLink(state, href, text) : null;
                this.dispatchEvent(new Event("link"));
            },
            active: state => linkAt(state) !== null,
            can: state => state.lines[state.focus.line].kind !== "code",
            key: "Mod+K",
        });
    }

    connectedCallback() {
        super.connectedCallback();
        document.addEventListener("selectionchange", this.handleselectionchange);
        this.addEventListener("invalid", this.handleinvalid);
        this.stopResize = growFromResize(this.canvas, () => this.mode === "auto" && !!this.resizes);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener("selectionchange", this.handleselectionchange);
        this.removeEventListener("invalid", this.handleinvalid);
        this.stopResize?.();
    }

    update() {
        super.update();
        this.syncValidity();
        return undefined;
    }

    // ---------------------------------------------------------------- what you can call

    /**
     * Runs a command: `run("bold")`, `run("heading-2")`, `run("link", "https://…")`.
     * Returns whether it changed something.
     */
    run(name: string, ...args: unknown[]): boolean {
        const command = this.commands.get(name);
        if (!command || !this.can(name)) return false;

        this.syncSelection();
        const next = command.run(this.state, ...args);
        if (!next || next === this.state) return false;
        // undo and redo move through the history, they don't add to it
        const safe = next.lines === this.state.lines ? next : { ...next, lines: normalize(next.lines) };
        this.commit({ ...safe, anchor: clamp(safe, safe.anchor), focus: clamp(safe, safe.focus) }, { record: name !== "undo" && name !== "redo" });
        return true;
    }

    /** Whether a command applies to the selection, like `isActive("bold")` in bold text. */
    isActive(name: string): boolean {
        if (this.view === "markdown" && name !== "source") return false;
        return this.commands.get(name)?.active?.(this.state) ?? false;
    }

    /** Whether a command can run now. */
    can(name: string): boolean {
        const command = this.commands.get(name);
        if (!command || this.off || this.disabled) return false;
        if (name === "source") return true;
        if (this.readonly || this.view === "markdown") return false;
        return command.can?.(this.state) ?? true;
    }

    /** Adds a command or replaces one, with an optional shortcut. */
    register(name: string, command: Command) {
        this.commands.set(name, command);
    }

    /** The command behind a name. */
    command(name: string): Command | undefined {
        return this.commands.get(name);
    }

    /** Puts markdown at the caret, or over the selection. */
    insert(markdown: string) {
        if (!this.editable) return;
        this.syncSelection();
        this.commit(insertLines(this.state, parse(markdown, { breaks: true })));
    }

    /** Puts text at the caret as it is, with `over` characters before the caret replaced by it. */
    insertText(text: string, over = 0) {
        if (!this.editable) return;
        this.syncSelection();
        const { line, offset } = this.state.focus;
        this.commit(over ? replaceText(this.state, line, Math.max(0, offset - over), offset, text) : insertText(this.state, text));
    }

    /**
     * For suggestions while typing: tells screen readers which `option` of `list` is picked,
     * as the focus stays in the text. Call it with nothing when the list closes.
     */
    suggest(list?: HTMLElement, option?: HTMLElement) {
        this.canvas.ariaAutoComplete = list ? "list" : null;
        this.canvas.ariaControlsElements = list ? [list] : null;
        this.canvas.ariaActiveDescendantElement = option ?? null;
    }

    /** Empties the editor and its history. Fires no events. */
    clear() {
        this.value = "";
    }

    /** The text on the caret's line that's before it, for suggestions while typing. */
    get textBefore(): string {
        if (this.view === "markdown") return "";
        const [from] = range(this.state);
        return textOf(this.state.lines[from.line]).slice(0, from.offset);
    }

    /** The text without formatting. */
    get text(): string {
        return this.state.lines.map(textOf).join("\n");
    }

    /** The link at the caret, or null. */
    get link(): { href: string; title?: string } | null {
        const link = linkAt(this.state);
        return link && { href: link.href, title: link.title };
    }

    /** Whether nothing is selected. */
    get collapsed(): boolean {
        return isCollapsed(this.state);
    }

    focus(options?: FocusOptions) {
        if (this.view === "markdown") this.source?.focus(options);
        else this.canvas?.focus(options);
    }

    // ---------------------------------------------------------------- changing

    private get editable() {
        return !this.off && !this.disabled && !this.readonly && this.view === "rich";
    }

    private get focused() {
        return this.shadowRoot?.activeElement === this.canvas;
    }

    private load(value: string) {
        this.ready = true;
        this.markdown = value;
        this.state = create(parse(value));
        const last = this.state.lines.length - 1;
        if (this.focused) this.state = select(this.state, { line: last, offset: Infinity });
        this.history.clear();
        this.dirty = null;
        this.page?.draw(this.state.lines, "all");
        if (this.focused) this.writeSelection();
        if (this.source) this.source.value = value;
        this.syncForm();
        this.dispatchEvent(new Event("state"));
    }

    // `kind` groups changes to one undo step
    private commit(next: State, { kind = "", record = true }: { kind?: string, record?: boolean } = {}) {
        const changed = next.lines !== this.state.lines;
        if (changed && record) this.history.push(this.state, kind);
        this.state = next;

        if (changed)
        {
            this.page?.draw(next.lines, this.dirty ?? undefined);
            this.dirty = null;
            this.syncMarkdown();
        }
        if (this.focused) this.writeSelection();
        if (changed) this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        this.dispatchEvent(new Event("state"));
    }

    private syncMarkdown() {
        this.ready = true;
        this.markdown = serialize(this.state.lines);
        // the stored value follows, or setting it back to what it was would be ignored
        this.value = this.markdown;
        this.syncForm();
    }

    private syncForm() {
        this._internals.setFormValue(this.markdown);
        this.syncValidity();
        if (this.errorText && this._internals.validity.valid) this.errorText = "";
    }

    private switchView() {
        if (this.view === "rich")
        {
            this.state = create(parse(this.markdown));
            this.history.clear();
            this.page?.draw(this.state.lines, "all");
        }
        this.dispatchEvent(new Event("state"));
    }

    /** Fires `send` and clears the text, like Enter does with `enter="send"`. Not when it's empty or invalid. */
    send() {
        const value = this.value;
        if (!value.trim() || !this.reportValidity()) return;
        const event = new CustomEvent<SendEvent>("send", { detail: { value }, bubbles: true, composed: true, cancelable: true });
        if (this.dispatchEvent(event)) this.clear();
    }

    private type(text: string) {
        this.commit(insertText(this.state, text), { kind: "type" });
        // its own step, so undo brings back what was typed
        const formatted = afterText(this.state, text);
        if (formatted) this.commit(formatted);
    }

    private erase(type: string, e: InputEvent) {
        if (!isCollapsed(this.state)) return this.commit(deleteSelection(this.state));

        const at = this.state.focus;
        const text = textOf(this.state.lines[at.line]);
        const forward = type.endsWith("Forward");
        if (!forward && at.offset === 0) return this.commit(joinBackward(this.state));
        if (forward && at.offset >= text.length) return this.commit(joinForward(this.state));

        const side = forward ? text.slice(at.offset) : text.slice(0, at.offset);
        let length = side.length;
        if (/Word/.test(type)) length = wordLength(side, forward);
        else if (/Content/.test(type)) length = characterLength(side, forward);
        else if (/Soft/.test(type))
        {
            // only the browser knows where a line wraps
            const target = this.targetOf(e);
            if (target && target[0].line === at.line && target[1].line === at.line) length = target[1].offset - target[0].offset || length;
        }

        const other = { line: at.line, offset: at.offset + (forward ? length : -length) };
        const [from, to] = forward ? [at, other] : [other, at];
        this.commit(deleteRange(this.state, from, to), { kind: "erase" });
    }

    // ---------------------------------------------------------------- selection

    private syncSelection() {
        if (!this.focused || this.composing || !this.page || this.view !== "rich") return;
        const ends = readSelection(this.shadowRoot!);
        const anchor = ends && this.page.toPoint(...ends.anchor);
        const focus = ends && this.page.toPoint(...ends.focus);
        if (!anchor || !focus) return;
        if (compare(anchor, this.state.anchor) === 0 && compare(focus, this.state.focus) === 0) return;

        this.state = select(this.state, anchor, focus);
        this.history.cut();
        this.dispatchEvent(new Event("state"));
    }

    private writeSelection() {
        if (!this.page) return;
        const anchor = this.page.toDom(this.state.anchor);
        const focus = this.page.toDom(this.state.focus);
        document.getSelection()?.setBaseAndExtent(...anchor, ...focus);

        // keep the caret in view when the text scrolls
        const line = this.page.element(this.state.focus.line);
        if (line && this.canvas.scrollHeight > this.canvas.clientHeight) this.reveal(focus, line);
    }

    private reveal([node, offset]: [Node, number], line: HTMLElement) {
        const caret = document.createRange();
        caret.setStart(node, offset);
        const rect = caret.getClientRects()[0] ?? line.getBoundingClientRect();
        const box = this.canvas.getBoundingClientRect();
        if (rect.bottom > box.bottom) this.canvas.scrollTop += rect.bottom - box.bottom + 8;
        else if (rect.top < box.top) this.canvas.scrollTop -= box.top - rect.top + 8;
    }

    private targetOf(e: InputEvent) {
        const target = e.getTargetRanges?.()[0];
        const from = target && this.page?.toPoint(target.startContainer, target.startOffset);
        const to = target && this.page?.toPoint(target.endContainer, target.endOffset);
        return from && to ? [from, to] as const : null;
    }

    // ---------------------------------------------------------------- event handlers

    @bind
    private handleselectionchange() {
        this.syncSelection();
    }

    @bind
    private handlefocus() {
        this.entered = this.value;
        // the browser starts at the top, go back to where the caret was. A click moves it after this
        if (this.view === "rich") this.writeSelection();
    }

    @bind
    private handleblur() {
        this.history.cut();
        if (this.entered !== this.value) this.dispatchEvent(new Event("change", { bubbles: true }));
        this.entered = this.value;
    }

    @bind
    private handlekeydown(e: KeyboardEvent) {
        // 229: a key an input method is using, Safari sends those after composing ended
        if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;

        if (e.altKey && e.key === "F10")
        {
            const toolbar = this.querySelector<HTMLElement>(":scope > [slot='toolbar']");
            if (!toolbar) return;
            e.preventDefault();
            toolbar.focus();
            return;
        }
        if (!this.editable) return;

        if (e.key === "Enter" && this.enter === "send" && !e.metaKey && !e.ctrlKey && !e.altKey)
        {
            e.preventDefault();
            this.syncSelection();
            if (e.shiftKey) this.commit(onEnter(this.state) ?? splitLine(this.state));
            else this.send();
            return;
        }

        for (const [name, command] of this.commands)
        {
            if (!command.key || !matches(e, command.key)) continue;
            e.preventDefault();
            if (!this.run(name) || !command.active) return;
            const active = this.isActive(name);
            this.announce(label(this.t, active ? "on" : "off", { name: label(this.t, name) }));
            return;
        }
        if (matches(e, "Ctrl+Y"))
        {
            e.preventDefault();
            this.run("redo");
        }
    }

    @bind
    private handlebeforeinput(e: InputEvent) {
        if (!this.editable) return void e.preventDefault();
        // an input method edits the DOM by itself and can't be stopped, `handleinput` follows it
        if (this.composing || e.isComposing || /Composition/.test(e.inputType)) return;

        e.preventDefault();
        this.syncSelection();

        switch (e.inputType)
        {
            case "insertText":
            case "insertReplacementText":
            case "insertFromYank":
            case "insertFromDrop":
            {
                // autocorrect, spellcheck and drops point at other text than the selection
                const target = this.targetOf(e);
                if (target && (e.inputType !== "insertText" || compare(...target) !== 0)) this.state = select(this.state, ...target);
                const text = e.data ?? e.dataTransfer?.getData("text/plain") ?? "";
                if (e.inputType === "insertFromDrop") this.commit(insertLines(this.state, parse(text, { breaks: true })));
                else if (text) this.type(text);
                break;
            }
            case "insertParagraph": this.commit(onEnter(this.state) ?? splitLine(this.state)); break;
            case "insertLineBreak": this.commit(insertText(this.state, "\n")); break;
            case "historyUndo": this.run("undo"); break;
            case "historyRedo": this.run("redo"); break;
            case "formatBold": this.run("bold"); break;
            case "formatItalic": this.run("italic"); break;
            case "formatStrikeThrough": this.run("strike"); break;
            default: if (e.inputType.startsWith("delete")) this.erase(e.inputType, e);
        }
    }

    @bind
    private handlecompositionstart() {
        this.syncSelection();
        // over several lines the browser would join them by itself
        if (this.state.anchor.line !== this.state.focus.line) this.commit(deleteSelection(this.state), { kind: "type" });
        this.composing = true;
    }

    // Only reached when the browser changed the text by itself
    @bind
    private handleinput() {
        if (!this.page) return;
        const index = this.state.focus.line;
        const old = textOf(this.state.lines[index]);
        const text = this.page.textAt(index);
        if (!this.page.intact || old === text) return;

        let start = 0;
        while (start < old.length && old[start] === text[start]) start++;
        let end = 0;
        while (end < old.length - start && end < text.length - start && old[old.length - 1 - end] === text[text.length - 1 - end]) end++;

        this.history.push(this.state, "type");
        this.state = replaceText(this.state, index, start, old.length - end, text.slice(start, text.length - end));
        this.dirty = index;
        this.syncMarkdown();
        this.dispatchEvent(new Event("state"));
        if (!this.composing) this.redraw();
    }

    @bind
    private handlecompositionend() {
        this.handleinput();
        this.composing = false;
        this.redraw();
    }

    // over what the browser made of it
    private redraw() {
        if (!this.page) return;
        this.page.draw(this.state.lines, this.page.intact ? this.dirty ?? this.state.focus.line : "all");
        this.dirty = null;
        if (this.focused) this.writeSelection();
    }

    @bind
    private handlecopy(e: ClipboardEvent) {
        this.syncSelection();
        if (isCollapsed(this.state) || !e.clipboardData) return;
        e.preventDefault();

        const lines = selected(this.state);
        // part of one line is text, without the list or heading it's in
        const part = lines.length === 1 && lengthOf(lines[0]) < lengthOf(this.state.lines[range(this.state)[0].line]);
        const copied = part && lines[0].kind !== "code" ? [paragraph(lines[0].runs)] : lines;
        e.clipboardData.setData("text/plain", lines[0].kind === "code" && lines.length === 1 ? textOf(lines[0]) : serialize(copied));
        e.clipboardData.setData("text/html", htmlOf(copied));
        if (e.type === "cut" && this.editable) this.commit(deleteSelection(this.state));
    }

    @bind
    private handlepaste(e: ClipboardEvent) {
        if (e.defaultPrevented) return;
        e.preventDefault();
        const text = e.clipboardData?.getData("text/markdown") || e.clipboardData?.getData("text/plain");
        if (!text || !this.editable) return;
        this.syncSelection();

        const pasted = text.replace(/\r\n?/g, "\n");
        const code = this.state.lines[this.state.focus.line].kind === "code";
        // an address over selected text links it
        if (!code && !isCollapsed(this.state) && /^https?:\/\/\S+$/.test(pasted.trim())) this.commit(setLink(this.state, pasted.trim()));
        else this.commit(code ? insertText(this.state, pasted) : insertLines(this.state, parse(pasted, { breaks: true })));
    }

    // dragging text inside would be done by the browser, and a dropped file would replace the page
    @bind
    private handledrag(e: DragEvent) {
        if (e.type === "dragstart" || e.dataTransfer?.types.includes("Files")) e.preventDefault();
    }

    @bind
    private handleclick(e: MouseEvent) {
        const anchor = (e.target as Element).closest?.("a");
        if (!anchor) return;
        // Ctrl or Cmd opens a link, a normal click edits it
        e.preventDefault();
        if ((e.metaKey || e.ctrlKey || !this.editable) && anchor.href) window.open(anchor.href, "_blank", "noopener");
    }

    @bind
    private handlesource() {
        this.ready = true;
        this.markdown = this.source!.value;
        this.value = this.markdown;
        this.syncForm();
    }

    @bind
    private handleinvalid(e: Event) {
        e.preventDefault();
        this.errorText = this._internals.validationMessage;
        // a fieldset with something invalid in it matches too
        if (this._internals.form?.querySelector(":invalid:not(fieldset)") === this) this.focus();
    }

    // ---------------------------------------------------------------- form

    // also comes from a <fieldset>
    protected override formDisabledCallback(disabled: boolean) {
        this.off = disabled;
        this.requestUpdate();
        this.dispatchEvent(new Event("state"));
    }

    protected formResetCallback() {
        this.load(this.defaultValue ?? "");
        this.value = this.markdown;
        this.errorText = "";
    }

    protected override formStateRestoreCallback(state: unknown) {
        if (typeof state === "string") this.value = state;
    }

    private syncValidity() {
        if (!this.canvas) return;
        const count = this.markdown.length;
        const anchor = this.view === "markdown" ? this.source : this.canvas;
        if (this.required && !this.markdown.trim()) this.setValidity({ valueMissing: true }, missingMessage(), anchor ?? this.canvas);
        else if (this.maxlength && count > this.maxlength) this.setValidity({ tooLong: true }, label(this.t, "too-long", { max: this.maxlength, count }), anchor ?? this.canvas);
        else this.setValidity({});
    }

    // ---------------------------------------------------------------- render

    private announce(text: string) {
        if (!this.status) return;
        // the same text twice isn't read twice
        this.status.textContent = this.status.textContent === text ? `${text}\u00A0` : text;
    }

    // IDs can't cross the shadow boundary, elements can. Same rules as @papit/field
    private applyNaming() {
        if (!this.canvas) return;
        const root = this.getRootNode() as Document | ShadowRoot;
        const find = (ids?: string) => (ids?.split(/\s+/).filter(Boolean) ?? []).map(id => root.getElementById?.(id)).filter(element => !!element);

        const named = find(this._arialabelledby);
        const labels = named.length ? named : Array.from(this._internals.labels) as HTMLElement[];
        this.canvas.ariaLabel = this._arialabel ?? null;
        this.canvas.ariaLabelledByElements = labels.length ? labels : null;
        const error = this.shadowRoot?.querySelector<HTMLElement>("[part='error']");
        const described = [...find(this._ariadescribedby), ...(error && this.errorText ? [error] : [])];
        this.canvas.ariaDescribedByElements = described.length ? described : null;
    }

    private get resizes(): "x" | "y" | "true" | "" {
        const value = this.scalable === "" ? "true" : String(this.scalable ?? false);
        return value === "x" || value === "y" || value === "true" ? value : "";
    }

    render() {
        const off = this.off || !!this.disabled;
        const markdown = this.view === "markdown";
        const style = `--_rows: ${this.rows}; ${this.maxRows ? `--_max-rows: ${Math.max(this.maxRows, this.rows)}` : ""}`;
        // the description has to exist before it can be pointed at
        queueMicrotask(() => this.applyNaming());

        return html`
            <div part="wrapper" data-mode="${this.mode}" data-scalable="${this.resizes}" data-off="${off ? "true" : ""}" style="${style}">
                <slot name="toolbar"></slot>
                <div
                    part="canvas"
                    role="textbox"
                    aria-multiline="true"
                    contenteditable="${!off && !this.readonly ? "true" : "false"}"
                    tabindex="${off ? "-1" : "0"}"
                    aria-disabled="${off ? "true" : ""}"
                    aria-readonly="${this.readonly ? "true" : ""}"
                    aria-required="${this.required ? "true" : ""}"
                    aria-invalid="${this.errorText ? "true" : ""}"
                    aria-placeholder="${this.placeholder ?? ""}"
                    data-placeholder="${this.placeholder ?? ""}"
                    ${markdown && "hidden"}
                    @beforeinput="${this.handlebeforeinput}"
                    @input="${this.handleinput}"
                    @keydown="${this.handlekeydown}"
                    @focus="${this.handlefocus}"
                    @blur="${this.handleblur}"
                    @compositionstart="${this.handlecompositionstart}"
                    @compositionend="${this.handlecompositionend}"
                    @copy="${this.handlecopy}"
                    @cut="${this.handlecopy}"
                    @paste="${this.handlepaste}"
                    @dragstart="${this.handledrag}"
                    @dragover="${this.handledrag}"
                    @drop="${this.handledrag}"
                    @click="${this.handleclick}"
                ></div>
                ${markdown ? html`
                    <pap-textarea
                        part="source"
                        aria-label="${label(this.t, "source")}"
                        mode="${this.mode}"
                        rows="${this.rows}"
                        max-rows="${this.maxRows ?? ""}"
                        ${this.readonly && "readonly"}
                        ${off && "disabled"}
                        @input="${this.handlesource}"
                        @focusin="${this.handlefocus}"
                        @focusout="${this.handleblur}"
                    ></pap-textarea>
                ` : null}
                <slot name="footer"></slot>
            </div>
            ${this.errorText ? html`<p part="error">${this.errorText}</p>` : null}
            <p class="status" role="status"></p>
        `;
    }
}

// the browser already has this sentence in the user's language
const missingMessage = () => {
    const field = document.createElement("textarea");
    field.required = true;
    return field.validationMessage || "Please fill out this field.";
};

// what people see as one character can be several, like a family emoji
function characterLength(text: string, forward: boolean): number {
    const parts = Array.from(new Intl.Segmenter().segment(text), part => part.segment);
    return (forward ? parts[0] : parts[parts.length - 1])?.length ?? 0;
}

// to the other side of the nearest word, with the spaces on the way
function wordLength(text: string, forward: boolean): number {
    const parts = Array.from(new Intl.Segmenter(undefined, { granularity: "word" }).segment(text));
    if (!forward) parts.reverse();
    let length = 0;
    for (const part of parts)
    {
        length += part.segment.length;
        if (part.segment.trim()) break;
    }
    return length;
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-text-editor": TextEditor;
    }
    // declared by @papit/field too
    interface ARIAMixin {
        ariaLabelledByElements: ReadonlyArray<Element> | null;
        ariaDescribedByElements: ReadonlyArray<Element> | null;
        ariaControlsElements: ReadonlyArray<Element> | null;
        ariaActiveDescendantElement: Element | null;
    }
}
