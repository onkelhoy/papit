// import statements 
// system 
import { bind, CustomElement, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";
import type { Group } from "@papit/group";
import type { Input } from "@papit/input";
import type { Popover } from "@papit/popover";

// local 
import sheet from "./style.css" with { type: "css" };
import type { TextEditor } from "../../component";
import { ariaKeys, readable } from "../../keys";
import { label } from "../../labels";
import { hasIcon } from "./icons";

/**
 * Buttons for a `pap-text-editor`. `tools` picks and orders the built-in ones, and any element
 * inside with `data-command="name"` runs that command too.
 *
 * @example
 * ```html
 * <pap-text-editor aria-label="Article">
 *     <pap-text-editor-toolbar slot="toolbar" tools="bold italic | bullets numbers | link"></pap-text-editor-toolbar>
 * </pap-text-editor>
 * ```
 *
 * @element pap-text-editor-toolbar
 *
 * @slot - Your own buttons, after the built-in ones
 *
 * @csspart tools - The row of buttons
 * @csspart tool - A built-in button
 * @csspart link - The form that asks for an address
 */
export class TextEditorToolbar extends CustomElement {
    static sheet = sheet;

    /** Command names to show, `|` starts a new group. */
    @property({ rerender: true }) tools: string = "bold italic strike code | heading-1 heading-2 heading-3 | bullets numbers quote codeblock | link | undo redo";

    @translate t = useTranslator();

    @query("pap-group") private group!: Group;
    @query("pap-popover") private popup?: Popover;
    @query("form") private form?: HTMLFormElement;

    @property({ attribute: false, rerender: true }) private problem: string = "";
    // the link form asks for a text only when there's nothing to put the link on
    @property({ attribute: false, rerender: true }) private asksText: boolean = false;
    @property({ attribute: false, rerender: true }) private hasLink: boolean = false;

    private _editor: TextEditor | null = null;

    /** The editor it works on, the one it's in by default. */
    get editor(): TextEditor | null { return this._editor; }
    set editor(editor: TextEditor | null) {
        this._editor?.removeEventListener("state", this.sync);
        this._editor?.removeEventListener("link", this.handlelink);
        this._editor = editor;
        editor?.addEventListener("state", this.sync);
        editor?.addEventListener("link", this.handlelink);
        if (editor) customElements.whenDefined("pap-text-editor").then(this.sync);
    }

    connectedCallback() {
        super.connectedCallback();
        this.editor ??= this.closest("pap-text-editor");
        this.addEventListener("click", this.handleclick);
        this.addEventListener("mousedown", this.handlemousedown);
        this.addEventListener("keydown", this.handlekeydown);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.editor = null;
        this.hide();
        this.removeEventListener("click", this.handleclick);
        this.removeEventListener("mousedown", this.handlemousedown);
        this.removeEventListener("keydown", this.handlekeydown);
    }

    update() {
        super.update();
        this.sync();
        return undefined;
    }

    /** Focuses the button that had focus last. */
    focus() {
        this.group?.focus();
    }

    // ---------------------------------------------------------------- state

    private get buttons(): HTMLElement[] {
        return [...this.shadowRoot!.querySelectorAll<HTMLElement>("[data-command]"), ...this.querySelectorAll<HTMLElement>("[data-command]")];
    }

    @bind
    private sync() {
        const editor = this.editor;
        if (!editor?.isActive) return; // not upgraded yet

        for (const button of this.buttons)
        {
            const name = button.dataset.command!;
            const command = editor.command(name);
            if (command?.active) button.setAttribute("aria-pressed", String(editor.isActive(name)));
            // stays focusable: a button that vanishes from under the focus loses the user's place
            const can = editor.can(name);
            if (can) button.removeAttribute("aria-disabled");
            else button.setAttribute("aria-disabled", "true");
            if (!button.title && button.ariaLabel) button.title = command?.key ? `${button.ariaLabel} (${readable(command.key)})` : button.ariaLabel;
            if (command?.key) button.setAttribute("aria-keyshortcuts", ariaKeys(command.key));
        }
    }

    // ---------------------------------------------------------------- event handlers

    @bind
    private handleclick(e: MouseEvent) {
        const button = e.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && !!node.dataset.command);
        if (!button || !this.editor || button.ariaDisabled === "true") return;
        this.editor.run(button.dataset.command!);
    }

    // pressing a button leaves the caret, and a phone's keyboard, where they are
    @bind
    private handlemousedown(e: MouseEvent) {
        if (!e.composedPath().some(node => node === this.popup)) e.preventDefault();
    }

    @bind
    private handlekeydown(e: KeyboardEvent) {
        // submitting moves the focus to the text, where this same Enter would make a new line
        if (e.key === "Enter" && e.composedPath()[0] instanceof HTMLInputElement) e.preventDefault();
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        this.close();
    }

    @bind
    private handlelink() {
        if (!this.editor) return;
        const link = this.editor.link;
        this.hasLink = !!link;
        this.asksText = !link && this.editor.collapsed;
        this.problem = "";
        // now, the button can be new and the fields depend on the above
        this.update();
        const button = this.shadowRoot!.querySelector<HTMLElement>("[data-command='link']");
        if (!this.popup || !button) return;

        for (const input of this.form!.querySelectorAll<Input>("pap-input")) input.value = input.name === "href" ? link?.href ?? "" : "";
        button.style.setProperty("anchor-name", "--text-editor-link");
        this.popup.style.setProperty("position-anchor", "--text-editor-link");
        this.popup.show();
        document.addEventListener("pointerdown", this.handleoutside);
        this.form!.querySelector<Input>("pap-input")!.focus();
    }

    // an address being typed isn't an edit of the text
    @bind
    private handlefield(e: Event) {
        e.stopPropagation();
    }

    @bind
    private handlesubmit(e: SubmitEvent) {
        e.preventDefault();
        const field = (name: string) => String(this.form!.querySelector<Input>(`pap-input[name='${name}']`)?.value ?? "").trim();
        const typed = field("href");
        // "papit.dev" is an address to people, to a browser it's a file next to this page
        const href = /^[\w-]+(\.[\w-]+)+([/?#:].*)?$/.test(typed) ? `https://${typed}` : typed;

        if (!href || !this.editor?.run("link", href, field("text") || undefined))
        {
            this.problem = label(this.t, "link-invalid");
            return;
        }
        this.close();
    }

    @bind
    private handleunlink() {
        this.editor?.run("unlink");
        this.close();
    }

    @bind
    private handlefocusout(e: FocusEvent) {
        const next = e.relatedTarget as Node | null;
        if (next && !this.popup?.contains(next)) this.hide();
    }

    @bind
    private handleoutside(e: PointerEvent) {
        if (!e.composedPath().includes(this.popup!)) this.hide();
    }

    private hide() {
        document.removeEventListener("pointerdown", this.handleoutside);
        this.popup?.hide();
    }

    private close() {
        this.hide();
        this.editor?.focus();
    }

    render() {
        const groups = this.tools.split("|").map(names => names.trim().split(/\s+/).filter(hasIcon)).filter(names => names.length);

        return html`
            <pap-group part="tools" aria-label="${label(this.t, "toolbar")}">
                ${groups.flatMap((names, i) => names.map((name, at) => html`
                    <pap-button
                        key="${name}"
                        part="tool"
                        type="button"
                        variant="clear"
                        size="icon"
                        class="${i < groups.length - 1 && at === names.length - 1 ? "ends" : ""}"
                        data-command="${name}"
                        aria-label="${label(this.t, name)}"
                    ><pap-icon name="${`text-editor-${name}`}" aria-hidden="true"></pap-icon></pap-button>
                `))}
                <slot></slot>
            </pap-group>
            <pap-popover placement="bottom" @focusout="${this.handlefocusout}">
                <form part="link" novalidate aria-label="${label(this.t, "link")}" @submit="${this.handlesubmit}" @input="${this.handlefield}" @change="${this.handlefield}">
                    <label>
                        <span>${label(this.t, "link-address")}</span>
                        <pap-input name="href" type="text" autocomplete="off" aria-label="${label(this.t, "link-address")}"></pap-input>
                    </label>
                    ${this.asksText ? html`
                        <label>
                            <span>${label(this.t, "link-text")}</span>
                            <pap-input name="text" type="text" autocomplete="off" aria-label="${label(this.t, "link-text")}"></pap-input>
                        </label>
                    ` : null}
                    <p role="alert">${this.problem}</p>
                    <div class="actions">
                        ${this.hasLink ? html`<pap-button type="button" variant="clear" size="medium" @click="${this.handleunlink}">${label(this.t, "unlink")}</pap-button>` : null}
                        <pap-button type="submit" size="medium">${label(this.t, "link-save")}</pap-button>
                    </div>
                </form>
            </pap-popover>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-text-editor-toolbar": TextEditorToolbar;
    }
}
