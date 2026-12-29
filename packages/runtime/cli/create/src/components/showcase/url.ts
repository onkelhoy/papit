import type { ShowcaseEntry } from "./types";

/**
 * Shortens a package path with the prefix map: `web/design-system/atoms/switch` with
 * `{ "web/design-system/*": "ui" }` is `ui/switch`. `*` matches one folder, the longest prefix wins,
 * and the package's own folder is always kept.
 */
export function packageUrl(packagePath: string, urls: Record<string, string> = {}) {
    const segments = packagePath.split("/");
    let best: { length: number; score: number; url: string } | null = null;

    for (const prefix in urls)
    {
        const pattern = prefix.split("/").filter(Boolean);
        // longer wins, then the one with fewer wildcards
        const score = pattern.length * 2 - (pattern.includes("*") ? 1 : 0);
        if (pattern.length >= segments.length || (best && best.score >= score)) continue;
        if (!pattern.every((part, i) => part === "*" || part === segments[i])) continue;
        best = { length: pattern.length, score, url: urls[prefix] };
    }

    if (!best) return packagePath;
    return [...best.url.split("/").filter(Boolean), ...segments.slice(best.length)].join("/");
}

/** The sidebar folder of a package: that of the longest prefix in `groups` it's in. */
export function packageGroup(packagePath: string, groups: Record<string, string> = {}) {
    const prefix = Object.keys(groups)
        .filter(prefix => packagePath.startsWith(prefix + "/"))
        .sort((a, b) => b.length - a.length)[0];
    return prefix && groups[prefix];
}

/** @throws Error when two packages end up on the same url */
export function checkUrls(entries: Pick<ShowcaseEntry, "name" | "url">[]) {
    const taken = new Map<string, string>();
    for (const { name, url } of entries)
    {
        const other = taken.get(url);
        if (other) throw new Error(`showcase: ${other} and ${name} share the url "${url}", change papit.showcase.urls in the root package.json`);
        taken.set(url, name);
    }
}
