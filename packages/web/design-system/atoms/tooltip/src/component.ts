// import statements 
// system 
import { bind, debounce, html, property } from "@papit/web-component";
import { Popover } from "@papit/popover";
// local 
import sheet from "./style.css" with { type: "css" };

/**
 * Hint bubble shown on hover or focus of any element whose `popovertarget`
 * matches its `id`, after `delay` ms. Only one tooltip is open at a time.
 * Pressing the trigger or Escape hides it. Touch has no hover, so a tap never shows it.
 *
 * @element pap-tooltip
 * @slot - the tooltip content
 * @csspart container - the bubble around the content
 * @cssprop [--max-tooltip-width=30rem] - maximum bubble width
 * @cssprop --bg - bubble and marker colour
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/
 * @example
 * ```html
 * <button popovertarget="tooltip">Save</button>
 * <pap-tooltip id="tooltip">Save your changes (Ctrl+S)</pap-tooltip>
 * ```
 */
export class Tooltip extends Popover {
    static sheets = [Popover.sheet, sheet];

    private timer: NodeJS.Timeout | null = null;
    private static CURRENT: Tooltip | null = null;
    /** The pointer over the trigger is a finger. */
    private touch = false;
    /** The trigger was pressed, and the pointer hasn't left it since. */
    private pressed = false;

    @property variant: "primary" | "secondary" = "primary";
    /** Milliseconds before the tooltip shows. */
    @property({ type: Number, attribute: "delay" }) delay = 1000;
    /** Show without the delay. */
    @property({ type: Boolean }) instant = false;
    /** Show an arrow pointing at the trigger. */
    @property({ type: Boolean, removeAttribute: false }) marker = false;

    // @property({ reflect: false, rerender: true }) private state: "hidden" | "closing" | "open" = "hidden";
    /** Never show; setting it hides an open tooltip. */
    @property({
        type: Boolean,
        after(this: Tooltip, value: boolean) {
            if (value) this.hide();
        }
    }) disabled = false;

    connectedCallback(): void {
        super.connectedCallback();

        // Remove click handlers since tooltips use hover/focus
        this.refs.forEach(ref => {
            ref.removeEventListener("click", this.handlerefclick);
            ref.setAttribute("popovertargetaction", "hover");
            ref.addEventListener("focus", this.handlereffocus);
            ref.addEventListener("focusout", this.handlereffocusout);
            ref.addEventListener("pointerover", this.handlerefover);
            ref.addEventListener("pointerleave", this.handlerefleave);
            ref.addEventListener("click", this.handlerefpress);
        });
        document.addEventListener("keydown", this.handleescape);
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();

        this.refs.forEach(ref => {
            ref.removeEventListener("focus", this.handlereffocus);
            ref.removeEventListener("focusout", this.handlereffocusout);
            ref.removeEventListener("pointerover", this.handlerefover);
            ref.removeEventListener("pointerleave", this.handlerefleave);
            ref.removeEventListener("click", this.handlerefpress);
        });
        document.removeEventListener("keydown", this.handleescape);

        if (this.timer) clearTimeout(this.timer);

        if (Tooltip.CURRENT === this)
        {
            Tooltip.CURRENT = null;
        }
    }

    // Pointer handlers
    /** Comes before the mouse events a browser makes up for a tap. Safari sends `pointerenter` after them. */
    @bind
    private handlerefover(e: PointerEvent) {
        this.touch = e.pointerType === "touch";
    }

    @bind
    private handlerefleave() {
        this.pressed = false;
    }

    @bind
    private handlerefpress(e: Event) {
        const button = e.currentTarget as HTMLElement;
        // a press from the keyboard has no pointer that will leave
        this.pressed = !this.touch && button.matches(":hover");
        this.hide();

        // a native button would toggle its popovertarget after this, one that submits or resets its form doesn't
        if (button instanceof HTMLButtonElement && (!button.form || button.type === "button")) e.preventDefault();
    }

    protected override onRefMouseOver(element: HTMLElement) {
        // also fires for every child of the trigger the pointer moves over
        if (!this.touch && !this.pressed) super.onRefMouseOver(element);
    }

    /** WCAG 1.4.13: dismissable without moving the pointer or the focus. */
    @bind
    private handleescape(e: KeyboardEvent) {
        if (e.key === "Escape") this.hide();
    }

    // Focus handlers
    @bind
    private handlereffocus(e: FocusEvent) {
        if (this.disabled) return;
        const target = e.currentTarget as HTMLElement;
        // a press focuses the trigger too
        if (!target.matches(":focus-visible")) return;
        this.show(target);
    }

    @bind
    private handlereffocusout(e: FocusEvent) {
        // if (this.enterMode !== "focus") return;

        // Check where focus is going
        requestAnimationFrame(() => {
            const activeElement = document.activeElement;
            const isOnTrigger = this.refs.some(ref =>
                ref === activeElement || ref.contains(activeElement)
            );
            const isInsideTooltip = this.contains(activeElement);

            if (!isOnTrigger && !isInsideTooltip)
            {
                this.hide();
            }
        });
    }

    override show(element?: HTMLElement) {
        if (this.timer)
        {
            clearTimeout(this.timer);
            this.timer = null;
        }
        if (this.disabled) return;

        // Close any other open tooltip before setting ourselves as current
        const previous = Tooltip.CURRENT;
        if (previous && previous !== this)
        {
            previous.hide();
        }

        const doShow = () => {
            super.show(element);
            this.timer = null;
            Tooltip.CURRENT = this;
        };

        // Show instantly if there was another tooltip or instant mode
        if (this.instant || previous)
        {
            doShow();
        } else
        {
            this.timer = setTimeout(doShow, this.delay);
        }

    }

    override hide() {
        if (this.timer)
        {
            clearTimeout(this.timer);
            this.timer = null;
        }

        if (!this.open) return;

        super.hide();

        // Only clear current if we're still the current one
        if (Tooltip.CURRENT === this)
        {
            Tooltip.CURRENT = null;
        }
    }

    // TODO replace container with before ? 
    render() {
        return html`
            <div part="container">
                <slot></slot>
            </div>
        `
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-tooltip": Tooltip;
    }
}