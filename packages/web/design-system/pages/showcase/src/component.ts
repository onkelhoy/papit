// system
import { CustomElement, html, property, bind, query } from "@papit/web-component";

// foundations
import "@papit/treeview";

// molecules
import "@papit/language-picker";
import "@papit/markdown";
import "@papit/theme-picker";
import "@papit/sidebar";
import type { Sidebar } from "@papit/sidebar";

// tools
import "@papit/router";
import type { Router } from "@papit/router";
import { translate, translator, useTranslator } from "@papit/translator";

// local
import sheet from "./style.css" with { type: "css" };
import { DOCS, TABS, demosOf, hashPath, href, repositoryRoute, resolveRoute, viewOf } from "./route";
import "./components";
import type { ShowcaseEntry, ShowcaseManifest, ShowcaseRoute, ShowcaseTreeNode } from "./types";

/** A page the template can't hand objects to: it has no property bindings. */
type Page = HTMLElement & { entry?: ShowcaseEntry; packages?: ShowcaseEntry[]; nodes?: ShowcaseTreeNode[] };

/**
 * Showcase site shell: a sidebar tree of every package from a `manifest.json` and a floating
 * pill with the package's tabs, routed by the url hash (`#/<package url>/<tab>`).
 *
 * @element pap-showcase
 * @fires load - when the manifest has loaded
 * @fires route - when the hash resolves to a new route; `detail` is the route
 * @slot theme - replaces the theme picker in the pill
 * @slot language - replaces the language picker in the pill
 * @slot footer - footer content
 */
export class Showcase extends CustomElement {
    static sheet = sheet;

    @translate t = useTranslator("showcase");

    @query({
        selector: "pap-router",
        load(this: Showcase) {
            this.syncRouter();
        }
    }) private routerElement?: Router;
    @query("pap-sidebar") private sidebarElement?: Sidebar;
    private routed = new Set<string>();
    private wide = window.matchMedia("(min-width: 60rem)");
    private startopen = this.wide.matches;

    /** URL of the manifest; package files resolve against it. */
    @property({
        rerender: false,
        after(this: Showcase) {
            this.load();
        }
    }) manifest = "manifest.json";

    /** The loaded manifest, can also be set directly. */
    @property({
        type: Object,
        attribute: false,
        rerender: true,
        after(this: Showcase) {
            this.handlehashchange();
        }
    }) data?: ShowcaseManifest;

    /** The route the hash resolves to. */
    @property({ type: Object, attribute: false, rerender: true }) route: ShowcaseRoute = {};

    /** The pill is pinned open, for touch; hover and focus open it too. */
    @property({ type: Boolean, attribute: false, rerender: true }) pillopen = false;

    // an embedded view is a page of its own, so it's told about the theme
    private themeObserver = new MutationObserver(() => this.syncFrame());

    /** Base URL of the site, the folder holding the manifest. */
    get base() {
        return new URL(".", new URL(this.manifest, document.baseURI)).href;
    }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener("hashchange", this.handlehashchange);
        document.addEventListener("pointerdown", this.handleoutside);
        this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener("hashchange", this.handlehashchange);
        document.removeEventListener("pointerdown", this.handleoutside);
        this.themeObserver.disconnect();
    }

    private async load() {
        try
        {
            const response = await fetch(new URL(this.manifest, document.baseURI));
            if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
            const data: ShowcaseManifest = await response.json();
            for (const id of data.languages ?? []) translator.add({ id, url: `/${id}.json` });
            this.data = data;
            this.dispatchEvent(new Event("load"));
        }
        catch (error)
        {
            console.error("[pap-showcase] could not load manifest", this.manifest, error);
        }
    }

    // event handlers
    @bind
    private handlehashchange() {
        if (!this.data) return;
        // "#installation" is a heading on the page, not a route
        if (window.location.hash && !window.location.hash.startsWith("#/")) return;

        const route = resolveRoute(window.location.hash, this.data);
        const keys = ["entry", "group", "page", "doc", "unknown"] as const;
        if (keys.every(key => route[key] === this.route[key])) return;

        this.route = route;
        this.pillopen = false;
        // the open sidebar covers the page on a small screen
        if (!this.wide.matches && this.sidebarElement) this.sidebarElement.open = false;
        this.syncRouter();
        window.scrollTo(0, 0);
        document.title = [this.subject, this.data.name].filter(Boolean).join(" | ");
        this.dispatchEvent(new CustomEvent("route", { detail: route }));
    }
    @bind
    private handleoutside(e: Event) {
        const pill = this.shadowRoot?.querySelector("[part=pill]");
        if (this.pillopen && pill && !e.composedPath().includes(pill)) this.pillopen = false;
    }
    /** Links to a package in the repository stay in the showcase. */
    @bind
    private handlemainclick(e: MouseEvent) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        const link = e.composedPath().find((target): target is HTMLAnchorElement => target instanceof HTMLAnchorElement);
        const route = link && repositoryRoute(link.href, this.data);
        if (!route) return;
        e.preventDefault();
        window.location.hash = route;
    }

    /** Renders, then hands the current package to the page. */
    update() {
        super.update();
        const page = this.shadowRoot?.querySelector<Page>("[data-page]");
        if (page && this.data)
        {
            const { entry, group } = this.route;
            if (page.packages !== this.data.packages) page.packages = this.data.packages;
            if (entry && page.entry !== entry) page.entry = entry;
            if (group !== undefined)
            {
                const nodes = this.nodesOf(group);
                if (page.nodes !== nodes) page.nodes = nodes;
            }
        }
        return undefined;
    }

    private nodesOf(group: string, nodes = this.data?.tree ?? []): ShowcaseTreeNode[] {
        if (group === "") return nodes;
        const node = nodes.find(node => node.path === group || group.startsWith(node.path + "/"));
        if (!node) return [];
        return node.path === group ? node.children : this.nodesOf(group, node.children);
    }

    // views
    private get view() {
        return viewOf(this.route);
    }
    private get isframe() {
        return !!this.view && !!this.route.entry?.frames.includes(this.view);
    }
    /** Registers each package's views route once, then points the router at the current view. */
    private syncRouter() {
        const router = this.routerElement;
        if (!router || !this.data) return;

        for (const entry of this.data.packages)
        {
            if (this.routed.has(entry.path) || entry.views.length === 0) continue;
            this.routed.add(entry.path);
            router.addRoute({ url: entry.path + "/:view", reroute: [`packages/${entry.path}/view/:view`] });
        }

        if (this.view && !this.isframe)
        {
            const url = `${this.route.entry!.path}/${this.view}`;
            if (router.url !== url) router.url = url;
        }
    }
    @bind
    private syncFrame() {
        const root = this.shadowRoot?.querySelector("iframe")?.contentDocument?.documentElement;
        if (!root) return;
        const theme = document.documentElement.getAttribute("data-theme");
        if (theme) root.setAttribute("data-theme", theme);
        else root.removeAttribute("data-theme");
        root.style.colorScheme = theme ?? "";
    }

    // sidebar
    @bind
    private handleenter(e: Event) {
        if (!(e.target instanceof HTMLElement)) return;
        const link = e.target.querySelector(":scope > a");
        if (link) window.location.hash = link.getAttribute("href") ?? "";
    }

    /** The sidebar path of the current route: `docs/<path>` for docs, the package url otherwise. */
    private get currentpath() {
        if (this.route.doc) return DOCS + "/" + this.route.doc.replace(/\.md$/, "");
        return this.route.entry?.url ?? this.route.group;
    }
    private isopen(node: ShowcaseTreeNode, prefix: string) {
        const current = this.currentpath;
        return !!current && (current + "/").startsWith(prefix + node.path + "/");
    }
    /** Tree items for packages (`prefix` "") or docs (`prefix` "docs/"). */
    private renderTree(nodes: ShowcaseTreeNode[], prefix = ""): any {
        return nodes.map(node => {
            if (node.package)
            {
                const selected = this.currentpath === prefix + node.path;
                return html`
                    <pap-treeitem @enter="${this.handleenter}" aria-selected="${selected ? "true" : ""}">
                        <a tabindex="-1" href="${href(prefix + node.path)}" aria-current="${selected ? "page" : ""}">${node.name.replace(/\.md$/, "")}</a>
                    </pap-treeitem>
                `;
            }

            return html`
                <pap-treeitem aria-expanded="${this.isopen(node, prefix) ? "true" : "false"}">
                    ${node.name}
                    ${this.renderTree(node.children, prefix)}
                </pap-treeitem>
            `;
        });
    }

    // main
    private renderHeading(entry: ShowcaseEntry) {
        return html`
            <header part="heading">
                <h1>${entry.name.replace(/^@[^/]+\//, "")}</h1>
                <p>${entry.description}</p>
                <p part="package-meta">
                    <code>${entry.name}</code>
                    <span>v${entry.version}</span>
                    ${entry.type.map(type => html`<span part="tag">${type}</span>`)}
                </p>
            </header>
        `;
    }
    private renderDemos(entry: ShowcaseEntry) {
        const demos = demosOf(entry);
        if (demos.length === 0) return null;
        return html`
            <nav part="demos" aria-label="${this.t("demos")}">
                <strong aria-hidden="true">${this.t("demos")}</strong>
                ${demos.map(view => html`<a href="${href(entry.url, view)}">${view}</a>`)}
            </nav>
        `;
    }
    private renderPage(entry: ShowcaseEntry, page?: string) {
        const label = `${entry.name} ${page}`;

        if (page === "docs") return html`
            <section part="package" aria-label="${label}">
                ${entry.readme
                    ? html`<pap-markdown part="readme" src="${new URL(`packages/${entry.path}/README.md`, this.base).href}"></pap-markdown>`
                    : this.renderHeading(entry)}
            </section>
        `;
        if (page === "interactive") return html`
            <section part="package" aria-label="${label}">
                ${this.renderHeading(entry)}
                <pap-showcase-interactive data-page base="${this.base}"></pap-showcase-interactive>
            </section>
        `;
        if (page === "assets") return html`
            <section part="package" aria-label="${label}">
                ${this.renderHeading(entry)}
                <pap-showcase-assets data-page base="${this.base}"></pap-showcase-assets>
            </section>
        `;
        if (page === "showcase") return html`
            <section part="package" aria-label="${label}">
                ${this.renderHeading(entry)}
                ${this.renderDemos(entry)}
                ${entry.variations ? html`<pap-showcase-variations data-page base="${this.base}"></pap-showcase-variations>` : ""}
            </section>
        `;
        return null;
    }
    private renderMain() {
        const { entry, group, page, doc, unknown } = this.route;

        if (!this.data) return null;
        if (unknown) return html`<p part="not-found">${this.t("notfound")} <code>${unknown}</code></p>`;
        if (doc) return html`<pap-markdown part="readme doc" src="${new URL(`${DOCS}/${doc}`, this.base).href}"></pap-markdown>`;
        if (entry) return this.renderPage(entry, page);
        if (page === "docs") return html`<pap-markdown part="readme" src="${new URL("README.md", this.base).href}"></pap-markdown>`;

        return html`
            <section part="package" aria-label="${group || this.data.name}">
                <header part="heading">
                    <h1>${group ? group.split("/").at(-1) : this.data.name}</h1>
                    ${!group && this.data.description ? html`<p>${this.data.description}</p>` : ""}
                </header>
                <pap-showcase-overview data-page></pap-showcase-overview>
            </section>
        `;
    }
    private renderFrame() {
        const entry = this.route.entry;
        if (!entry || !this.isframe) return null;
        return html`
            <iframe
                part="frame"
                title="${entry.name} ${this.view}"
                src="${new URL(`packages/${entry.path}/view/${this.view}/`, this.base).href}"
                allow="autoplay; fullscreen; gamepad"
                @load="${this.syncFrame}"
            ></iframe>
        `;
    }

    // pill
    /** What the current page is about: the package, group or document. */
    private get subject() {
        const { entry, group, doc } = this.route;
        return entry?.name.replace(/^@[^/]+\//, "") ?? (doc ? doc.replace(/^.*\/|\.md$/g, "") : group?.split("/").at(-1));
    }
    /** The tabs of the current page, as `[url, page]`. A view without a tab gets one while it's open. */
    private get tabs(): { url: string; page: string; current: boolean }[] {
        const { entry, group, page, doc } = this.route;
        const tab = (url: string, name: string, current: boolean) => ({ url, page: name, current });

        if (entry)
        {
            const names = page && !entry.tabs.includes(page) ? [...entry.tabs, page] : entry.tabs;
            return names.map((name, index) => tab(href(entry.url, index === 0 ? undefined : name), name, name === page));
        }
        if (group || !this.data) return [tab(href(group ?? ""), "showcase", true)];
        const overview = tab("#/", "showcase", page === "showcase");
        return this.data.readme || doc ? [overview, tab(href(DOCS), DOCS, page === DOCS || !!doc)] : [overview];
    }
    private label(page: string) {
        return TABS.includes(page as never) ? this.t(`tabs.${page}`) : page;
    }

    @bind
    private handlepillkeydown(e: KeyboardEvent) {
        if (e.key !== "Escape") return;
        this.pillopen = false;
        // focus holds it open too
        (this.shadowRoot?.activeElement as HTMLElement | null)?.blur();
    }
    /** The current tab goes nowhere, so tapping it opens the others on touch screens. */
    @bind
    private handlecurrent(e: Event) {
        const link = e.currentTarget as HTMLAnchorElement;
        if (hashPath(link.hash) === hashPath(window.location.hash) || link.getAttribute("aria-current")) e.preventDefault();
        if (link.getAttribute("aria-current")) this.pillopen = !this.pillopen;
    }

    private renderFooter() {
        const data = this.data;
        if (!data) return null;
        return html`
            <span>${data.name} v${data.version}</span>
            ${data.repository ? html`<a href="${data.repository}" rel="noopener noreferrer" target="_blank">${this.t("footer.repository")}</a>` : ""}
            ${data.license ? html`<span>${this.t("footer.license")} ${data.license.replace(/^LicenseRef-/, "")}</span>` : ""}
        `;
    }

    render() {
        const isrouted = !!this.view && !this.isframe;

        return html`
            <pap-sidebar part="sidebar" open="${this.startopen ? "true" : ""}">
                <a slot="header" part="home" href="#/"><strong>${this.data?.name ?? ""}</strong></a>
                <pap-treeview part="packages" aria-label="${this.t("sidebar.packages")}">
                    ${this.renderTree(this.data?.tree ?? [])}
                </pap-treeview>
                ${this.data?.docs?.length ? html`
                    <h2 part="section-title" id="docs-title">${this.t("sidebar.docs")}</h2>
                    <pap-treeview part="docs" aria-labelledby="docs-title">
                        ${this.renderTree(this.data.docs, DOCS + "/")}
                    </pap-treeview>
                ` : ""}
            </pap-sidebar>
            <div part="header">
                <div part="pill" class="${this.pillopen ? "open" : ""}" @keydown="${this.handlepillkeydown}">
                    <nav aria-label="${this.t("tabs.label", { name: this.subject || this.data?.name })}">
                        <ul part="tabs">
                            ${this.tabs.map(({ url, page, current }) => html`
                                <li class="${current ? "current" : ""}"><a
                                    href="${url}"
                                    aria-current="${current ? "page" : ""}"
                                    @click="${this.handlecurrent}"
                                >${this.label(page)}</a></li>
                            `)}
                        </ul>
                    </nav>
                    <span part="separator" aria-hidden="true"></span>
                    <slot name="theme"><pap-theme-picker storage="local"></pap-theme-picker></slot>
                    <slot name="language"><pap-language-picker></pap-language-picker></slot>
                </div>
            </div>
            <main part="main" @click="${this.handlemainclick}">
                ${this.renderMain()}
                ${this.renderFrame()}
                <pap-router part="view" update-url="false" update-title="false" hidden="${isrouted ? "" : "true"}"></pap-router>
            </main>
            <footer part="footer">
                <slot name="footer">${this.renderFooter()}</slot>
            </footer>
        `
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase": Showcase;
    }
}
