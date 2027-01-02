// import statements 
// system 
import { bind, CustomElement, html, property, query } from "@papit/web-component";
import { translate, useTranslator } from "@papit/translator";

// foundations 
import "@papit/icon";
import "@papit/button";
import type { Button } from "@papit/button";

// atoms 
import "@papit/tooltip";

// local 
import sheet from "./style.css" with { type: "css" };

/**
 * Icon button that switches between light and dark. It starts at `system`, which follows the OS,
 * until the first press picks the opposite. Applies the choice as `data-theme` on `target` and
 * keeps `value` in sync if the target changes.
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

    @translate t = useTranslator();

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

    /** The theme in effect. */
    private get resolved() {
        if (this.value !== "system") return this.value;
        return this.darkQuery.matches ? "dark" : "light";
    }

    private handleschemechange = () => {
        if (this.value === "system") this.requestUpdate();
    }

    @bind
    private handleclick() {
        this.value = this.resolved === "dark" ? "light" : "dark";
    }

    /** The new theme grows out of the button, see `@papit/theme`. Transitions belong to the document, whatever the target is. */
    private placeReveal() {
        const { x, y, width, height } = this.buttonElement.getBoundingClientRect();
        document.documentElement.style.setProperty("--theme-transition-location", `${x + width / 2}px ${y + height / 2}px`);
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
            this.placeReveal();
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

    // translated label, English until a loaded language has the key
    private label(key: string, fallback: string) {
        const text = this.t(key);
        return text === key ? fallback : text;
    }

    render() {
        const isdark = this.resolved === "dark";
        const label = isdark ? this.label("theme-picker.light", "Switch to light") : this.label("theme-picker.dark", "Switch to dark");

        return html`
            <pap-button
                part="trigger"
                size="icon"
                variant="clear"
                color="secondary"
                popovertarget="tooltip"
                aria-label="${label}"
                @click="${this.handleclick}"
            >
                <pap-icon aria-hidden="true" name="${isdark ? "/icons/moon.svg" : "/icons/sun.svg"}"></pap-icon>
            </pap-button>
            <pap-tooltip id="tooltip" placement="bottom">${label}</pap-tooltip>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-theme-picker": ThemePicker;
    }
}