import fs from "node:fs";
import path from "node:path";

import { listFiles } from "./describe";
import { buildTree } from "./tree";
import { checkUrls } from "./url";
import type { RootShowcase, ShowcaseEntry, ShowcaseManifest, ShowcaseSource } from "./types";

export type SiteOptions = {
    /** Workspace root; its README becomes the home page. */
    root: string;
    /** Root package name and version, shown in the shell. */
    name: string;
    version: string;
    description?: string;
    /** Repository web URL and licence, shown in the footer. */
    repository?: string;
    license?: string;
    /** The root's `papit.showcase`. */
    config?: RootShowcase;
    /** Selected packages and their manifest entries, same order. */
    sources: ShowcaseSource[];
    entries: ShowcaseEntry[];
    /** Folder of markdown documentation, copied to `docs/` and listed in the manifest. */
    docs?: string;
    /** Template folder copied as the site shell. */
    template: string;
    /** Site folder, emptied first. */
    output: string;
    /** Replaces VARIABLE_TITLE in template files. */
    title?: string;
};

/**
 * Files and folders copied per package: source name → name in the site.
 * `views` and `asset` are renamed because @papit/static skips folders with those names.
 */
const PACKAGE_FILES: Record<string, string> = {
    "views": "view",
    "asset": "files",
    "README.md": "README.md",
    "analyse.json": "analyse.json",
};

/**
 * Writes the showcase site: the template shell, `manifest.json`, the root README,
 * and per package its views (`view/`), assets (`files/`), README and analyse.json under `packages/<path>/`.
 */
export function writeSite(options: SiteOptions): ShowcaseManifest {
    const output = path.resolve(options.output);
    const root = path.resolve(options.root);
    if (output === root || !path.relative(output, root).startsWith(".."))
    {
        throw new Error(`showcase output "${output}" must not be or contain the workspace root`);
    }

    checkUrls(options.entries);

    fs.rmSync(output, { recursive: true, force: true });
    fs.mkdirSync(output, { recursive: true });

    copyTemplate(options.template, output, options.title ?? options.config?.title ?? options.name);

    const readme = path.join(root, "README.md");
    if (fs.existsSync(readme)) fs.copyFileSync(readme, path.join(output, "README.md"));

    options.sources.forEach((source, index) => {
        const target = path.join(output, "packages", options.entries[index].path);
        for (const file in PACKAGE_FILES)
        {
            const from = path.join(source.location, file);
            if (!fs.existsSync(from)) continue;
            if (file === "asset")
            {
                for (const asset of options.entries[index].assets)
                {
                    fs.cpSync(path.join(from, asset), path.join(target, PACKAGE_FILES[file], asset));
                }
                continue;
            }
            fs.cpSync(from, path.join(target, PACKAGE_FILES[file]), { recursive: true, filter: src => !/[\\/](node_modules|\.temp)([\\/]|$)/.test(src) });
        }
    });

    const { color, featured = [], groups = {} } = options.config ?? {};
    let logo: string | undefined;
    if (options.config?.logo)
    {
        logo = "logo" + path.extname(options.config.logo);
        fs.copyFileSync(path.join(root, options.config.logo), path.join(output, logo));
    }

    const pages: { introduction?: boolean; about?: boolean } = {};
    for (const name of ["introduction", "about"] as const)
    {
        const file = options.config?.[name];
        if (!file) continue;
        fs.cpSync(path.join(root, file), path.join(output, "pages", `${name}.md`));
        pages[name] = true;
    }

    const docs = options.docs && fs.existsSync(options.docs)
        ? listFiles(options.docs).filter(file => file.endsWith(".md"))
        : [];
    if (docs.length > 0)
    {
        fs.cpSync(options.docs!, path.join(output, "docs"), { recursive: true, filter: src => !/[\\/](node_modules|\.temp)([\\/]|$)/.test(src) });
    }

    const manifest: ShowcaseManifest = {
        name: options.config?.title ?? options.name,
        version: options.version,
        slogan: options.config?.slogan,
        ...pages,
        description: options.description,
        repository: options.repository,
        license: options.license,
        color,
        logo,
        featured,
        readme: fs.existsSync(readme),
        docs: buildTree(docs.map(file => ({ name: file, path: file.replace(/\.md$/, "") }))),
        languages: [...new Set(options.entries.flatMap(entry => entry.translations))].sort((a, b) => Number(b === "en") - Number(a === "en") || a.localeCompare(b)),
        tree: buildTree(options.entries.map(({ name, url, group }) => ({ name, path: url, group })), [...featured, ...Object.values(groups)]),
        packages: options.entries,
    };
    fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2));

    return manifest;
}

function copyTemplate(template: string, output: string, title: string) {
    fs.cpSync(template, output, { recursive: true });

    for (const file of ["index.html", "main.js"])
    {
        const target = path.join(output, file);
        if (!fs.existsSync(target)) continue;
        fs.writeFileSync(target, fs.readFileSync(target, "utf-8").replace(/VARIABLE_TITLE/g, title));
    }
}
