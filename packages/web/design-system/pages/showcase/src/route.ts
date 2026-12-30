import type { ShowcaseEntry, ShowcaseManifest, ShowcaseRoute, ShowcaseTreeNode } from "./types";

/** Hash prefix of documentation pages: `#/docs/<path>`. */
export const DOCS = "docs";

/** Hash of the page with every package's translations. */
export const TRANSLATIONS = "translations";

/** Pages written in the root's own markdown: the home page, and who's behind it. */
export const INTRODUCTION = "introduction";
export const ABOUT = "about";

/** Hash of the overview of every package, the home page of a site without an introduction. */
export const OVERVIEW = "overview";

/** Tabs the showcase renders itself; any other tab is a `views/` folder. */
export const TABS = ["showcase", "docs", "interactive", "assets", "translations"] as const;

/** The scratch view most packages have, a tab like the ones above. */
export const EXPERIMENT = "experiment";

function findNode(nodes: ShowcaseTreeNode[], path: string): ShowcaseTreeNode | undefined {
    for (const node of nodes)
    {
        if (node.path === path) return node;
        if (path.startsWith(node.path + "/")) return findNode(node.children, path);
    }
    return undefined;
}

/** The path in a showcase hash, without `#`, leading or trailing slashes: `#/ui/button/` → `ui/button`. */
export function hashPath(hash: string) {
    return hash.replace(/^#/, "").replace(/^\/+|\/+$/g, "");
}

/** The hash for a page: `href("ui/button", "docs")` → `#/ui/button/docs`. */
export function href(url: string, page?: string) {
    return "#/" + [url, page].filter(Boolean).join("/");
}

/**
 * Resolves a hash against the manifest: the introduction, the overview, the root README (`#/docs`), a documentation
 * file, a group of packages, or a package. The longest package url that prefixes the hash wins;
 * the one segment after it is the page, the first tab without one.
 */
export function resolveRoute(hash: string, manifest?: ShowcaseManifest): ShowcaseRoute {
    const path = hashPath(hash);
    if (!manifest) return {};
    if (!path) return { group: "", page: manifest.introduction ? INTRODUCTION : "showcase" };
    if (path === OVERVIEW) return { group: "", page: "showcase" };

    if ((path === INTRODUCTION || path === ABOUT) && manifest[path]) return { group: "", page: path };
    if (path === TRANSLATIONS && manifest.languages?.length) return { group: "", page: TRANSLATIONS };
    if (path === DOCS && manifest.readme) return { group: "", page: "docs" };
    if (path.startsWith(DOCS + "/") && manifest.docs)
    {
        const doc = findNode(manifest.docs, path.slice(DOCS.length + 1))?.package;
        if (doc) return { doc };
    }

    let best: ShowcaseEntry | undefined;
    for (const entry of manifest.packages)
    {
        if (path !== entry.url && !path.startsWith(entry.url + "/")) continue;
        if (!best || entry.url.length > best.url.length) best = entry;
    }

    if (best)
    {
        const page = path.slice(best.url.length + 1);
        if (!page) return { entry: best, page: best.tabs[0] };
        if (best.tabs.includes(page) || best.views.includes(page)) return { entry: best, page };
    }
    else if (findNode(manifest.tree, path)) return { group: path, page: "showcase" };

    return { unknown: path };
}

/** The view a page shows, if any. The showcase tab falls back to the first view when it isn't generated. */
export function viewOf({ entry, page }: ShowcaseRoute): string | undefined {
    if (!entry || !page) return undefined;
    if (page === "showcase") return entry.variations || entry.story ? undefined : entry.views[0];
    if (entry.tabs.includes(page) && TABS.includes(page as never)) return undefined;
    return entry.views.includes(page) ? page : undefined;
}

/** Views without a tab of their own, linked from the showcase tab. */
export function demosOf(entry: ShowcaseEntry) {
    return entry.views.filter(view => !entry.tabs.includes(view) && view !== viewOf({ entry, page: "showcase" }));
}

/** Asset files that are previewed (translations have their own tab). */
export function previewAssets(entry: ShowcaseEntry) {
    return entry.assets.filter(file => !file.startsWith("translations/"));
}

/**
 * Where a link in a markdown page leads: files the site shows (a package's README, the documentation, the root
 * README) become routes, linked by path or through the repository. Files it doesn't have open in the repository.
 */
export function documentLink(link: string, manifest: ShowcaseManifest, base: string) {
    const { repository } = manifest;
    const local = link.startsWith(base);
    const path = local
        ? link.slice(base.length)
        : repository && link.startsWith(repository + "/")
            ? link.slice(repository.length).match(/^\/(?:tree|blob)\/[^/]+\/(.+)$/)?.[1]
            : undefined;
    const file = path?.replace(/[?#].*$/, "").replace(/\/$/, "");
    if (!file) return undefined;

    if (file === "README.md" && manifest.readme) return href(DOCS);
    if (file.startsWith(DOCS + "/") && manifest.docs)
    {
        const doc = file.slice(DOCS.length + 1).replace(/\.md$/, "");
        if (findNode(manifest.docs, doc)?.package) return href(DOCS, doc);
    }
    const entry = manifest.packages.find(entry => "packages/" + entry.path === file.replace(/\/README\.md$/, ""));
    if (entry) return href(entry.url, "docs");

    return local && repository ? `${repository}/blob/main/${file}` : undefined;
}
