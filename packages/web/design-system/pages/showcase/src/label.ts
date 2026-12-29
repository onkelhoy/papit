import type { ShowcaseEntry } from "./types";

/** Icon per folder name; other folders get `folder`. */
const ICONS: Record<string, string> = {
    ui: "grid", foundations: "foundation", atoms: "atom", molecules: "molecule", organisms: "molecule", pages: "page", themes: "palette",
    algorithms: "algorithm", cli: "terminal", game: "gamepad", math: "math", collision: "math", network: "network", runtime: "cpu", tools: "wrench",
};
export function iconOf(folder: string) {
    return ICONS[folder] ?? "folder";
}

/** `file-input` and `closeOutsideClick` as a title: "File input", "Close outside click"; short names like `ui` are abbreviations. */
export function titleOf(name: string) {
    if (name.length <= 3 && !/[A-Z]/.test(name) && ICONS[name]) return name.toUpperCase();
    const words = name.replace(/^@[^/]+\//, "").replace(/\.md$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What a package is called on its page: components and themes get a title, libraries keep the name you import. */
export function nameOf(entry: ShowcaseEntry) {
    const name = entry.name.replace(/^@[^/]+\//, "");
    return entry.analyse || entry.type.includes("theme") ? titleOf(name) : name;
}
