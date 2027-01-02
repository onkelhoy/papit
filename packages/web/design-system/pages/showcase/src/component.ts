// system
import { CustomElement, html, property, bind, query } from "@papit/web-component";

// foundations
import "@papit/button";
import "@papit/icon";
import "@papit/input";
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
import { iconOf, nameOf, titleOf } from "./label";
import { ABOUT, DOCS, EXPERIMENT, INTRODUCTION, OVERVIEW, TABS, TRANSLATIONS, demosOf, documentLink, hashPath, href, resolveRoute, viewOf } from "./route";
import "./components";
import { TURN_DISTANCE, turnIn, turnOut } from "./turn";
import type { ShowcaseEntry, ShowcaseManifest, ShowcaseRoute, ShowcaseTreeNode } from "./types";

// how long a page gets to fetch its content before it's shown anyway, in ms
const TURN_WAIT = 120;
// px, see handledocument
const LOGO_HEIGHT = 141;
const BADGE_HEIGHT = 20;

/** A page the template can't hand objects to: it has no property bindings. */
type Page = HTMLElement & { entry?: ShowcaseEntry; packages?: ShowcaseEntry[]; nodes?: ShowcaseTreeNode[] };

/**
 * Showcase site shell: a sidebar with every package from a `manifest.json` and a floating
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
    private lasthash = "";
    private turned = false; // the first page is just there
    private turning?: AbortController;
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

    /** The pill is pinned open, for touch; hovering or focusing the tabs opens it too. */
    @property({ type: Boolean, attribute: false, rerender: true }) pillopen = false;

    /** The pointer is on the pill and has been on its tabs. */
    @property({ type: Boolean, attribute: false, rerender: true }) private pillhover = false;

    // the pill rests below the page's banner, which can be in a page with a shadow root of its own
    private pillObserver = new ResizeObserver(() => this.placePill());

    // an embedded view is a page of its own, so it's told about the theme
    private frameObserver?: ResizeObserver;
    private themeObserver = new MutationObserver(() => this.syncFrame());

    /** Base URL of the site, the folder holding the manifest. */
    get base() {
        return new URL(".", new URL(this.manifest, document.baseURI)).href;
    }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener("hashchange", this.handlehashchange);
        document.addEventListener("pointerdown", this.handleoutside);
        document.addEventListener("keydown", this.handleescape);
        this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener("hashchange", this.handlehashchange);
        document.removeEventListener("pointerdown", this.handleoutside);
        document.removeEventListener("keydown", this.handleescape);
        this.turning?.abort();
        this.themeObserver.disconnect();
        this.frameObserver?.disconnect();
        this.pillObserver.disconnect();
    }

    private async load() {
        try
        {
            const response = await fetch(new URL(this.manifest, document.baseURI));
            if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
            const data: ShowcaseManifest = await response.json();
            for (const id of data.languages ?? []) translator.add({ id, url: `/${id}.json` });
            if (data.color) this.style.setProperty("--showcase-color", data.color);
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

        const from = { tabs: this.tabs, place: this.placeOf(this.lasthash) };
        this.lasthash = window.location.hash;
        this.route = route;
        this.pillopen = false;
        // the open sidebar covers the page on a small screen
        if (!this.wide.matches && this.sidebarElement) this.sidebarElement.open = false;
        this.syncRouter();
        this.turnPage(from);
        document.title = [this.subject, this.data.name].filter(Boolean).join(" | ");
        this.dispatchEvent(new CustomEvent("route", { detail: route }));
    }
    /** Where a page is in the sidebar, by the link that leads closest to it. */
    private placeOf(hash: string) {
        const path = hashPath(hash);
        const links = Array.from(this.shadowRoot?.querySelectorAll<HTMLAnchorElement>("[part=navigation] a[href^='#/']") ?? []);
        let place = -1;
        let length = -1;
        links.forEach((link, index) => {
            const target = hashPath(link.hash);
            if (target.length <= length || (target && path !== target && !path.startsWith(target + "/"))) return;
            place = index;
            length = target.length;
        });
        return place;
    }
    /**
     * Fades to the new page, which comes from where it lies: a tab from the left or right, a page in the
     * sidebar from above or below. An animation and not a view transition, that one would freeze the page
     * and ignore presses while it runs.
     */
    private turnPage(from: { tabs: { url: string; current: boolean }[]; place: number }) {
        this.turning?.abort();
        const main = this.shadowRoot?.querySelector("main");
        if (!main || !main.childElementCount || !this.turned || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        {
            this.turned = true;
            window.scrollTo(0, 0);
            return;
        }

        const url = this.tabs.find(tab => tab.current)?.url;
        const tab = from.tabs.findIndex(tab => tab.url === url);
        const x = tab === -1 ? 0 : Math.sign(tab - from.tabs.findIndex(tab => tab.current)) * TURN_DISTANCE;
        const y = tab === -1 ? Math.sign(this.placeOf(window.location.hash) - from.place) * TURN_DISTANCE : 0;

        const turning = this.turning = new AbortController();
        // from package to package the banner stays where it is, the page turns what's in it and below it
        const landing = this.route.page === "showcase" && this.route.entry && main.querySelector("pap-showcase-landing");
        if (landing) landing.turn = y;
        const turned = landing ? Array.from(main.children).filter(child => !child.contains(landing)) : [main];
        const out = turned.map(turnOut);
        const show = () => {
            if (turning.signal.aborted) return;
            turning.abort();
            window.scrollTo(0, 0);
            turned.forEach(element => turnIn(element, x, y));
        };

        // a page that fetches its content says when it's there, the others don't need longer than this
        const timer = setTimeout(show, TURN_WAIT);
        main.addEventListener("load", e => {
            if ((e.target as Element).matches("[data-page], pap-markdown")) show();
        }, { capture: true, signal: turning.signal });
        turning.signal.addEventListener("abort", () => {
            clearTimeout(timer);
            out.forEach(animation => animation.cancel());
        });
    }
    @bind
    private handleoutside(e: Event) {
        const pill = this.shadowRoot?.querySelector("[part=pill]");
        if (this.pillopen && pill && !e.composedPath().includes(pill)) this.pillopen = false;
    }
    /** Points the links of a loaded markdown page at the pages of this site, and keeps room for the images on top of a README. */
    @bind
    private handledocument(e: Event) {
        const page = (e.currentTarget as HTMLElement).shadowRoot!;
        // markdown has no image sizes, so without this the text moves down once they're there
        for (const image of page.querySelectorAll("img"))
        {
            const height = image.alt === "Logo" ? LOGO_HEIGHT : /img\.shields\.io|\/badge\.svg/.test(image.src) ? BADGE_HEIGHT : undefined;
            if (height) Object.assign(image.style, { display: "inline-block", height: `${height}px` });
        }

        for (const link of page.querySelectorAll<HTMLAnchorElement>("a[href]"))
        {
            // a heading on the same page
            if (link.getAttribute("href")!.startsWith("#")) continue;
            const target = documentLink(link.href, this.data!, this.base);
            if (!target) continue;

            link.setAttribute("href", target);
            link.target = target.startsWith("#") ? "" : "_blank";
        }
    }
    /** The tabs unfold from the tabs, and stay until the pointer leaves the pill: opening moves the buttons next to them. */
    @bind
    private handletabsenter(e: PointerEvent) {
        if (e.pointerType === "mouse") this.pillhover = true;
    }
    @bind
    private handlepillleave() {
        this.pillhover = false;
    }

    /** Renders, then hands the current package to the page. */
    update() {
        super.update();
        // set here, an iframe in a template would first load the template's placeholder
        const frame = this.shadowRoot?.querySelector("iframe");
        if (frame && this.route.entry)
        {
            const src = new URL(`packages/${this.route.entry.path}/view/${this.view}/`, this.base).href;
            if (frame.src !== src) frame.src = src;
        }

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

        this.pillObserver.disconnect();
        for (const element of this.shadowRoot?.querySelectorAll("main [part~=heading], main [data-page]") ?? []) this.pillObserver.observe(element);
        this.placePill();
        return undefined;
    }
    /** Tells the styles where the banner ends; without one the pill floats at the top. */
    private placePill() {
        const main = this.shadowRoot?.querySelector("main");
        if (!main || !this.data) return;
        const page = main.querySelector("pap-showcase-landing, pap-showcase-story");
        const banner = main.querySelector("[part~=heading]") ?? page?.shadowRoot?.querySelector("[part=hero]");
        // still loading: stay where it was, or out of sight on the first page
        if (page && !banner) return;
        this.shadowRoot!.querySelector("[part=header]")!.classList.add("placed");

        if (banner) this.style.setProperty("--banner-end", banner.getBoundingClientRect().bottom - main.getBoundingClientRect().top + "px");
        else this.style.removeProperty("--banner-end");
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
    private handleframeload(e: Event) {
        this.syncFrame();

        // the page scrolls, not the frame: it grows with its content
        const frame = e.currentTarget as HTMLIFrameElement;
        this.frameObserver?.disconnect();
        frame.style.height = "";
        const body = frame.contentDocument?.body;
        if (!body) return;
        this.frameObserver = new ResizeObserver(() => this.fitFrame(frame));
        this.frameObserver.observe(body);
    }
    private fitFrame(frame: HTMLIFrameElement) {
        const root = frame.contentDocument?.documentElement;
        if (!root || root.scrollHeight <= frame.clientHeight) return;

        frame.style.height = root.scrollHeight + "px";
        // sized by the frame itself (100vh and a bit more), it would grow forever
        if (root.scrollHeight <= frame.clientHeight) return;
        this.frameObserver?.disconnect();
        frame.style.height = "";
        // a full window canvas is a few pixels taller than the window, being inline
        if (root.scrollHeight - frame.clientHeight < 8) root.style.overflow = "hidden";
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
    /** Filters the sidebar to packages with this in their name or description. */
    @property({ attribute: false, rerender: true }) query = "";

    @bind
    private handlesearch(e: Event) {
        this.query = String((e.currentTarget as HTMLInputElement).value ?? "").trim().toLowerCase();
    }
    /** The collapsed sidebar only has room for icons, so picking a folder opens it. */
    @bind
    private handlerail(e: Event) {
        const folder = (e.target as Element).closest("pap-treeitem");
        if (!folder || !this.sidebarElement || this.sidebarElement.open) return;
        this.sidebarElement.open = true;
        // the tree toggled it, which closes the folder of the current package
        folder.setAttribute("aria-expanded", "true");
    }
    @bind
    private handleenter(e: Event) {
        const link = (e.target as Element).querySelector<HTMLAnchorElement>(":scope > a");
        if (link) window.location.hash = link.getAttribute("href") ?? "";
    }

    /** The sidebar path of the current route: `docs/<path>` for docs, the package url otherwise. */
    private get currentpath() {
        if (this.route.doc) return DOCS + "/" + this.route.doc.replace(/\.md$/, "");
        return this.route.entry?.url ?? this.route.group;
    }
    private holds(node: ShowcaseTreeNode, prefix: string): boolean {
        return prefix + node.path === this.currentpath || node.children.some(child => this.holds(child, prefix));
    }

    private renderLink(url: string, label: string, icon: string, current = false) {
        return html`
            <li><a href="${url}" title="${label}" aria-current="${current ? "page" : ""}">
                <pap-icon aria-hidden="true" name="${icon}"></pap-icon>
                <span>${label}</span>
            </a></li>
        `;
    }
    private renderLeaf(url: string, label: string, current: boolean) {
        return html`
            <pap-treeitem class="${current ? "leaf current" : "leaf"}" @enter="${this.handleenter}" aria-selected="${current ? "true" : ""}">
                <a tabindex="-1" href="${url}" aria-current="${current ? "page" : ""}">${label}</a>
            </pap-treeitem>
        `;
    }
    /** Tree items for packages (`prefix` "") or docs (`prefix` "docs/"). */
    private renderItems(nodes: ShowcaseTreeNode[], prefix = ""): any {
        return nodes.map(node => {
            const path = prefix + node.path;
            if (node.package)
            {
                const entry = prefix ? undefined : this.data?.packages.find(entry => entry.name === node.package);
                return this.renderLeaf(href(path), entry ? nameOf(entry) : titleOf(node.name), this.currentpath === path);
            }

            const holds = this.holds(node, prefix);
            return html`
                <pap-treeitem class="${holds ? "holds" : ""}" title="${titleOf(node.name)}" aria-expanded="${holds ? "true" : "false"}">
                    <pap-icon aria-hidden="true" name="${prefix ? "file" : iconOf(node.name)}"></pap-icon>
                    <span>${titleOf(node.name)}</span>
                    ${this.renderItems(node.children, prefix)}
                </pap-treeitem>
            `;
        });
    }
    private renderSection(title: string, items: any) {
        return html`
            <section part="section">
                <h2 aria-hidden="true">${title}</h2>
                <pap-treeview aria-label="${title}">${items}</pap-treeview>
            </section>
        `;
    }
    private renderResults(packages: ShowcaseEntry[]) {
        const found = packages.filter(({ name, description }) => name.includes(this.query) || description.toLowerCase().includes(this.query));
        // a match in the name is what was meant
        found.sort((a, b) => Number(b.name.includes(this.query)) - Number(a.name.includes(this.query)));
        if (found.length === 0) return html`<p part="empty">${this.t("sidebar.empty")}</p>`;
        return this.renderSection(this.t("sidebar.results"), found.map(entry => this.renderLeaf(href(entry.url), nameOf(entry), entry === this.route.entry)));
    }
    private renderSidebar(data: ShowcaseManifest) {
        const featured = data.tree.filter(node => data.featured?.includes(node.name));
        const others = data.tree.filter(node => !featured.includes(node));
        const { group, page } = this.route;

        return html`
            <div part="navigation" @click="${this.handlerail}">
                ${data.logo ? html`<a part="rail-logo" href="#/" tabindex="-1" aria-hidden="true"><img alt="" src="${new URL(data.logo, this.base).href}"></a>` : ""}
                <pap-input part="search" type="search" aria-label="${this.t("sidebar.search")}" placeholder="${this.t("sidebar.search")}" @input="${this.handlesearch}">
                    <pap-icon slot="prefix" aria-hidden="true" name="search"></pap-icon>
                </pap-input>
                ${this.query ? this.renderResults(data.packages) : html`
                    <ul part="quick">
                        ${this.renderLink("#/", this.t("sidebar.home"), "home", group === "" && (page === "showcase" || page === INTRODUCTION))}
                        ${data.readme ? this.renderLink(href(DOCS), this.t("sidebar.docs"), "book", group === "" && page === DOCS) : ""}
                        ${data.languages?.length ? this.renderLink(href(TRANSLATIONS), this.t("sidebar.translations"), "globe", group === "" && page === TRANSLATIONS) : ""}
                        ${data.about ? this.renderLink(href(ABOUT), this.t("sidebar.about"), "user", group === "" && page === ABOUT) : ""}
                        ${data.repository ? this.renderLink(data.repository, this.t("footer.repository"), "code") : ""}
                    </ul>
                    ${featured.map(node => this.renderSection(titleOf(node.name), this.renderItems(node.children)))}
                    ${others.length > 0 ? this.renderSection(this.t("sidebar.packages"), this.renderItems(others)) : ""}
                    ${data.docs?.length ? this.renderSection(this.t("sidebar.guides"), this.renderItems(data.docs, DOCS + "/")) : ""}
                `}
            </div>
        `;
    }

    // main
    private renderHeading(entry: ShowcaseEntry) {
        return html`
            <header part="heading">
                <h1>${nameOf(entry)}</h1>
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

        if (page === "docs") return entry.readme
            ? html`<pap-markdown @load="${this.handledocument}" part="readme" src="${new URL(`packages/${entry.path}/README.md`, this.base).href}"></pap-markdown>`
            : this.renderHeading(entry);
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
        if (page === "translations") return html`
            <section part="package" aria-label="${label}">
                ${this.renderHeading(entry)}
                <pap-showcase-translations data-page base="${this.base}"></pap-showcase-translations>
            </section>
        `;
        if (page === "showcase") return html`
            <section part="package" aria-label="${label}">
                <pap-showcase-landing data-page base="${this.base}">${this.renderDemos(entry)}</pap-showcase-landing>
            </section>
        `;
        return null;
    }
    private renderMain() {
        const { entry, group, page, doc, unknown } = this.route;

        if (!this.data) return null;
        if (unknown) return html`<p part="not-found">${this.t("notfound")} <code>${unknown}</code></p>`;
        if (doc) return html`<pap-markdown @load="${this.handledocument}" part="readme doc" src="${new URL(`${DOCS}/${doc}`, this.base).href}"></pap-markdown>`;
        if (entry) return this.renderPage(entry, page);
        if (page === TRANSLATIONS) return html`
            <section part="package" aria-label="${this.t("sidebar.translations")}">
                <header part="heading">
                    <h1>${this.t("sidebar.translations")}</h1>
                    <p>${this.t("translate")}</p>
                </header>
                <pap-showcase-translations data-page all="true" base="${this.base}"></pap-showcase-translations>
            </section>
        `;
        if (page === INTRODUCTION || page === ABOUT) return html`
            <section part="package" aria-label="${this.t(`tabs.${page}`)}">
                <pap-showcase-story data-page src="${new URL(`pages/${page}.md`, this.base).href}"></pap-showcase-story>
            </section>
        `;
        if (page === "docs") return html`<pap-markdown @load="${this.handledocument}" part="readme" src="${new URL("README.md", this.base).href}"></pap-markdown>`;

        return html`
            <section part="package" aria-label="${group || this.data.name}">
                <header part="${group ? "heading" : "heading welcome"}">
                    <div>
                        <h1>${group ? titleOf(group.split("/").at(-1)!) : this.data.name}</h1>
                        ${!group && this.data.slogan ? html`<p part="slogan">${this.data.slogan}</p>` : ""}
                        ${!group && this.data.description ? html`<p>${this.data.description}</p>` : ""}
                        ${group ? "" : html`<p part="count"><strong>${this.data.packages.length}</strong> ${this.t("sidebar.packages").toLowerCase()}</p>`}
                    </div>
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
                allow="autoplay; fullscreen; gamepad"
                @load="${this.handleframeload}"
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
        const overview = tab(this.data.introduction ? href(OVERVIEW) : "#/", this.t("tabs.overview"), page === "showcase");
        if (page === "showcase" || page === INTRODUCTION) return this.data.introduction
            ? [tab("#/", this.t("tabs.introduction"), page === INTRODUCTION), overview]
            : [overview];
        if (page === TRANSLATIONS || page === ABOUT) return [overview, tab(href(page), this.t(`tabs.${page}`), true)];
        return this.data.readme || doc ? [overview, tab(href(DOCS), DOCS, page === DOCS || !!doc)] : [overview];
    }
    private label(page: string) {
        return TABS.includes(page as never) || page === EXPERIMENT ? this.t(`tabs.${page}`) : page;
    }

    /** On the document: Safari doesn't focus a link that's tapped, so the pill wouldn't get the key. */
    @bind
    private handleescape(e: KeyboardEvent) {
        if (e.key !== "Escape") return;
        this.pillopen = false;
        // focus holds it open too
        const active = this.shadowRoot?.activeElement as HTMLElement | null;
        if (active?.closest("[part=pill]")) active.blur();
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
            ${data.about ? html`<a href="${href(ABOUT)}">${this.t("sidebar.about")}</a>` : ""}
            ${data.repository ? html`<a href="${data.repository}" rel="noopener noreferrer" target="_blank">${this.t("footer.repository")}</a>` : ""}
            ${data.license ? html`<span>${this.t("footer.license")} ${data.license.replace(/^LicenseRef-/, "")}</span>` : ""}
        `;
    }

    render() {
        const isrouted = !!this.view && !this.isframe;
        // a demo without a banner, whose own controls shouldn't lie below the pill
        const isbare = !!this.view && this.route.page !== "showcase";

        return html`
            <pap-sidebar part="sidebar" open="${this.startopen ? "true" : ""}">
                <a slot="header" part="home" href="#/">
                    ${this.data?.logo ? html`<img alt="" src="${new URL(this.data.logo, this.base).href}">` : ""}
                    <strong>${this.data?.name ?? ""}</strong>
                </a>
                ${this.data ? this.renderSidebar(this.data) : ""}
            </pap-sidebar>
            <div part="header">
                <div part="pill" class="${this.pillopen || this.pillhover ? "open" : ""}" @pointerleave="${this.handlepillleave}">
                    <nav @pointerenter="${this.handletabsenter}" aria-label="${this.t("tabs.label", { name: this.subject || this.data?.name })}">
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
            <main part="main" class="${isbare ? "bare" : ""}">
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
