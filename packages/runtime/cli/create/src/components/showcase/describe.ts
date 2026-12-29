import fs from "node:fs";
import path from "node:path";

import { packagePath, packageTypes } from "./select";
import { packageUrl } from "./url";
import type { ShowcaseEntry, ShowcaseSource } from "./types";

export const TABS = ["showcase", "docs", "interactive", "assets"];

/** Files worth listing on the assets tab; packages can also ship templates and tooling in `asset/`. */
const ASSET = /^translations\/[^/]+\.json$|\.(svg|png|jpe?g|gif|webp|avif|ico|mp3|wav|ogg|m4a|flac|mp4|webm|mov|glb|gltf|woff2?|ttf|otf|pdf)$/i;

/**
 * View folder names (folders in `views/` with an index.html).
 * With a filter only those views are kept, in filter order; without one all are kept, `showcase` first.
 */
export function listViews(location: string, filter?: string[]) {
    const folder = path.join(location, "views");
    if (!fs.existsSync(folder)) return [];

    const views = fs
        .readdirSync(folder, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && fs.existsSync(path.join(folder, entry.name, "index.html")))
        .map(entry => entry.name)
        .sort((a, b) => a.localeCompare(b));

    const order = filter && filter.length > 0 ? filter : ["showcase"];
    const rank = (view: string) => {
        const index = order.indexOf(view);
        return index === -1 ? order.length : index;
    };

    return views
        .filter(view => !filter || filter.length === 0 || filter.includes(view))
        .sort((a, b) => rank(a) - rank(b));
}

/** Every file under `folder`, relative to it, with forward slashes. */
export function listFiles(folder: string): string[] {
    if (!fs.existsSync(folder)) return [];

    const files: string[] = [];
    const walk = (current: string) => {
        for (const entry of fs.readdirSync(current, { withFileTypes: true }))
        {
            if (entry.name.startsWith(".")) continue;
            const full = path.join(current, entry.name);
            if (entry.isDirectory()) walk(full);
            else files.push(path.relative(folder, full).split(path.sep).join("/"));
        }
    };
    walk(folder);
    return files.sort();
}

/** A scaffolded translation file says nothing: no keys, or a key that only repeats itself (`"button": "button"`). */
function isScaffold(file: string) {
    const { meta, ...keys } = readJSON(file) ?? {};
    return Object.keys(keys).every(key => keys[key] === key);
}

function readJSON(file: string): Record<string, any> | null {
    try { return JSON.parse(fs.readFileSync(file, "utf-8")) }
    catch { return null }
}

export type DescribeOptions = {
    /** Every workspace package, with its `papit.type`s. */
    workspace: Map<string, string[]>;
    viewFilter?: string[];
    /** The root's `papit.showcase.urls`. */
    urls?: Record<string, string>;
};

/** The manifest entry for one package. */
export function describePackage(root: string, source: ShowcaseSource, { workspace, viewFilter, urls }: DescribeOptions): ShowcaseEntry {
    const json = source.packageJSON;
    const config = json.papit?.showcase ?? {};
    const type = packageTypes(source);
    const views = listViews(source.location, viewFilter);
    const assets = listFiles(path.join(source.location, "asset"))
        .filter(file => ASSET.test(file))
        .filter(file => !file.startsWith("translations/") || !isScaffold(path.join(source.location, "asset", file)));

    const elements: any[] = readJSON(path.join(source.location, "analyse.json"))?.elements ?? [];
    const analyse = elements.some(element => element.tagName);

    // game code looks elements up on the real document, so it needs a page of its own
    const isgame = type.includes("game")
        || Object.keys({ ...json.dependencies, ...json.devDependencies }).some(name => workspace.get(name)?.includes("game"));
    const frame = config.frame ?? isgame;

    const available: Record<string, boolean> = {
        showcase: views.length > 0 || (analyse && config.variations !== false),
        docs: true,
        interactive: analyse,
        assets: assets.length > 0,
    };
    const packagepath = packagePath(root, source.location);

    return {
        name: source.name,
        version: json.version ?? "0.0.0",
        description: json.description ?? "",
        type,
        path: packagepath,
        url: packageUrl(packagepath, urls),
        tabs: (config.tabs ?? TABS).filter(tab => available[tab] ?? views.includes(tab)),
        views,
        frames: Array.isArray(frame) ? views.filter(view => frame.includes(view)) : frame ? views : [],
        variations: analyse && !views.includes("showcase") && config.variations !== false,
        readme: fs.existsSync(path.join(source.location, "README.md")),
        analyse,
        assets,
        translations: assets
            .filter(file => /^translations\/[^/]+\.json$/.test(file))
            .map(file => path.basename(file, ".json")),
        dependencies: Object.keys(json.dependencies ?? {}).filter(name => workspace.has(name)),
    };
}
