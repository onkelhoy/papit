// import statements 
// system 
import { CustomElement, html, property, query } from "@papit/web-component";

// foundstions 
import "@papit/icon";
import "@papit/button";
import { Button } from "@papit/button";

// atoms 
import "@papit/menu";
import "@papit/tooltip";
import { Tooltip } from "@papit/tooltip";

// local 
import sheet from "./style.css" with { type: "css" };

/**
 * Icon button and menu for choosing light, dark or system. Applies the choice
 * as `data-theme` on `target` and keeps `value` in sync if the target changes.
 *
 * @element pap-theme-picker
 * @fires change - whenever the theme is applied
 * @csspart trigger - the icon button
 */
export class ThemePicker extends CustomElement {
    static sheet = sheet;

    private targetElement: HTMLElement | null = null;
    private targetElementObserver: MutationObserver | null = null;
    private internal = false;
    private animated = false;
    // "system" shows the theme in effect, so follow the OS preference
    private darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

    @query("pap-tooltip") private tooltipElement!: Tooltip;
    @query("pap-button") private buttonElement!: Button;

    // properties 
    /** CSS selector of the element that gets the theme. */
    @property({
        after(this: ThemePicker) {
            const element = document.querySelector<HTMLElement>(this.target);

            if (this.targetElementObserver)
            {
                this.targetElementObserver.disconnect();
            }

            if (element)
            {
                this.targetElement = element;
                this.targetElementObserver = new MutationObserver((records) => {
                    if (this.internal) 
                    {
                        return;
                    }
                    // we check all records ? 
                    // or we simply check the element ? 
                    const themeAttr = element.getAttribute("data-theme");
                    const isLight = element.classList.contains("theme-light") || themeAttr === "light";
                    const isDark = element.classList.contains("theme-dark") || themeAttr === "dark";

                    if (isDark)
                    {
                        this.value = "dark";
                    }
                    else if (isLight)
                    {
                        this.value = "light";
                    }
                    else 
                    {
                        this.value = "system";
                    }
                });

                this.targetElementObserver.observe(element, { attributes: true, attributeFilter: ["class", "data-theme"] });
            }

            this.setValue();
        }
    }) target = "html";

    /** Persist the choice under the `pap-theme` key and restore it on connect. */
    @property({
        after(this: ThemePicker, _value, old, initial) {
            if (initial) return;

            if (old === "local")
            {
                window.localStorage.removeItem("pap-theme");
            }

            if (old === "session")
            {
                window.sessionStorage.removeItem("pap-theme");
            }

            this.setValue();
        }
    }) storage?: "local" | "session";

    /** Current choice; `system` removes `data-theme` from the target. */
    @property({
        after(this: ThemePicker) {
            this.setValue();
        }
    }) value: "dark" | "light" | "system" = "system";

    connectedCallback() {
        super.connectedCallback();
        this.darkQuery.addEventListener("change", this.handleschemechange);

        const stored = this.storage === "local"
            ? localStorage.getItem("pap-theme")
            : this.storage === "session"
                ? sessionStorage.getItem("pap-theme")
                : null;

        if (stored === "dark" || stored === "light" || stored === "system")
        {
            this.value = stored;
        }
        this.animated = true;
    }

    disconnectedCallback() {
        super.disconnectedCallback?.();
        this.animated = false;
        this.darkQuery.removeEventListener("change", this.handleschemechange);
    }

    private handleschemechange = () => {
        if (this.value === "system") this.requestUpdate();
    }

    private setValue() {
        if (this.storage === "local")
        {
            window.localStorage.setItem("pap-theme", this.value);
        }

        if (this.storage === "session")
        {
            window.sessionStorage.setItem("pap-theme", this.value);
        }

        // only a change made by someone animates, not setting up the element
        if (!document.startViewTransition || !this.animated)
        {
            this.toggleTheme();
        }
        else 
        {
            const transition = document.startViewTransition(() => {
                this.toggleTheme();
            });
            // rejects when a newer transition replaces it
            transition.ready.catch(() => { });
        }

        this.dispatchEvent(new Event("change"));
        this.requestUpdate();
    }

    private toggleTheme() {
        if (!this.targetElement) return;

        this.internal = true;

        // SAFARI BUG, we must first set system...
        this.targetElement.classList.remove("theme-light");
        this.targetElement.classList.remove("theme-dark");
        this.targetElement.removeAttribute("data-theme");
        this.targetElement.style.colorScheme = ""; // SAFARI BUG 

        if (this.value !== "system") 
        {
            if (this.value === "light") this.targetElement.classList.remove("theme-dark");
            if (this.value === "dark") this.targetElement.classList.remove("theme-light");
            this.targetElement.setAttribute("data-theme", this.value);
            this.targetElement.style.colorScheme = this.value; // SAFARI BUG 
        }
        Promise.resolve().then(() => this.internal = false);
    }

    private handlemenuopen = () => {
        if (this.tooltipElement) this.tooltipElement.disabled = true;
        if (this.targetElement) 
        {
            const box = this.tooltipElement.getBoundingClientRect();
            const x = Math.round((box.x + box.width / 2) * 10) / 10;
            const y = Math.round((box.y + box.height / 2) * 10) / 10;
            this.targetElement.style.setProperty('--theme-transition-location', `${x}px ${y}px`);
        }
        // this.value = 'light';
    }
    // the button's popovertarget belongs to the menu, so the tooltip is driven here
    private handletargetenter = () => {
        if (this.tooltipElement) this.tooltipElement.show(this.buttonElement);
    }
    private handletargetleave = () => {
        if (this.tooltipElement) this.tooltipElement.hide();
    }
    private handletargetblur = () => {
        if (this.tooltipElement && this.tooltipElement.disabled) this.tooltipElement.disabled = false;
        this.handletargetleave();
    }
    private handlemenuclose = () => {
        setTimeout(() => {
            if (this.buttonElement === document.activeElement) return;
            this.tooltipElement.disabled = false;
        }, 1);
    }

    render() {
        const t = (key: string) => key; // to be replaced by actual translation later 
        // but I thnk it makes sense to expose it at web-comoponent level since it anyway needs to deal with the effects etc

        const resolved = this.value === "system" ? (this.darkQuery.matches ? "dark" : "light") : this.value;
        const iconName = resolved === "dark" ? "moon" : "sun";

        return html`
            <pap-tooltip placement="top">
                <span id="label">${t("theme picker")}</span>
            </pap-tooltip>
            
            <pap-button 
                part="trigger"
                size="icon" 
                variant="clear" 
                color="secondary" 
                slot="target" 
                popovertarget="menu"
                aria-labelledby="label"
                @focus="${this.handletargetenter}"
                @mouseover="${this.handletargetenter}"
                @mouseleave="${this.handletargetleave}"
                @blur="${this.handletargetblur}" 
            >
                <pap-icon aria-hidden="true" name="${"/icons/" + iconName + ".svg"}"></pap-icon>
                ${this.value === "system" ? html`<span part="auto" aria-hidden="true">A</span>` : ""}
            </pap-button>

            <pap-menu 
                id="menu" 
                placement="bottom-right"
                @open="${this.handlemenuopen}"
                @close="${this.handlemenuclose}"
            >
                <pap-menuitem 
                    aria-expanded="${this.value === "light"}" 
                    @click="${() => this.value = 'light'}"
                >
                    <pap-icon name="/icons/sun.svg"></pap-icon>
                    <span>${t("light")}</span>
                </pap-menuitem>
                <pap-menuitem 
                    aria-expanded="${this.value === "dark"}" 
                    @click="${() => this.value = 'dark'}"
                >
                    <pap-icon name="/icons/moon.svg"></pap-icon>
                    <span>${t("dark")}</span>
                </pap-menuitem>
                <pap-menuitem 
                    aria-expanded="${this.value === "system"}" 
                    @click="${() => this.value = 'system'}"
                >
                    <pap-icon name="/icons/computer.svg"></pap-icon>
                    <span>${t("system")}</span>
                </pap-menuitem>
            </pap-menu>
        `
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-theme-picker": ThemePicker;
    }
}