import path from "node:path";
import fs from "node:fs";
import { Arguments } from "@papit/arguments";
import { Terminal } from "@papit/terminal";
import { Information } from "@papit/information";

import { extractAssets, getAssetFolders, Translations } from "components/asset";
import { close as httpExit, start as httpStart } from "components/http";
import type { Importmap } from "components/importmap/types";
import { extractImportmap } from "components/importmap/import-map";
import { getPackageLocationFromImportMeta } from "components/http/url";

export * from "components/http"

export async function meta() {
    const serverPackageLocation = getPackageLocationFromImportMeta(import.meta.url);

    if (serverPackageLocation == null)
    {
        Terminal.error("script location of @papit/server is missing");
        process.exit(1);
    }

    let packageJSON = Information.package.packageJSON;

    if (!packageJSON)
    {
        Terminal.error("location is not a package, missing package.json");
        process.exit(1);
    }

    const translations: Translations = {
        data: {},
        map: {},
    };
    const assets: Record<string, string[]> = {};
    const assetFolders = getAssetFolders();

    await extractAssets(
        serverPackageLocation,
        translations,
        assets,
        assetFolders,
    );

    const importmap: Importmap = {
        imports: {}
    }

    const themes = new Map<string, string>();

    let importmapFolder: string | null = null;

    if (Information.root.location === Information.package.location)
        importmapFolder = path.join(Information.root.location, "node_modules");
    else
        importmapFolder = path.join(Information.package.location, Arguments.string("import-map") ?? ".temp/dependencies");

    let createdImportMapFolder = false;
    if (importmapFolder && !fs.existsSync(importmapFolder))
    {
        createdImportMapFolder = true;
        fs.mkdirSync(importmapFolder, { recursive: true });
    }

    if (Information.package.location !== Information.root.location)
    {
        Arguments.set("ancestors", true);
    }

    const batches = Information.getBatches();
    const externals = new Set<string>();

    // Workaround: @papit/information's getBatches() excludes any node with
    // type === "root". In a real monorepo that's correct (it's the workspace
    // meta-package). In a standalone project, root === package, so this
    // silently drops the only package there is. Add it back as its own batch.
    const ownIncluded = batches.some(batch =>
        batch.some(node => node.name === Information.package.name)
    );
    if (!ownIncluded)
    {
        batches.push([Information.package]);
    }

    for (const batch of batches)
    {
        for (const node of batch) 
        {
            if (node.packageJSON.papit?.type === "theme")
            {
                const output = node.entrypoints.entries.theme?.import?.output ?? node.entrypoints.entries.bundle?.import?.output;
                if (output)
                {
                    themes.set(node.name, output);
                }
                continue;
            }

            if (importmapFolder)
            {
                extractImportmap(node, importmap, importmapFolder, externals);
            }
        }
    }

    // node_modules packages' asset folders, extracted first so every workspace asset wins over them
    for (const location of externals)
    {
        const packageJSON = JSON.parse(fs.readFileSync(path.join(location, "package.json"), { encoding: "utf-8" }));
        if (!Arguments.has("include-node") && packageJSON.papit?.type === "node") continue;

        await extractAssets(
            location,
            translations,
            assets,
            assetFolders,
        );
    }

    for (const batch of batches)
    {
        for (const node of batch) 
        {
            if (node.packageJSON.papit?.type === "theme") continue;
            if (!Arguments.has("include-node") && node.packageJSON.papit?.type === "node") continue;

            await extractAssets(
                node.location,
                translations,
                assets,
                assetFolders,
            );

        }
    }

    return {
        importmap,
        importmapFolder,
        createdImportMapFolder,
        serverPackageLocation,
        translations,
        assets,
        themes
    }
}

export async function setup() {

    const {
        importmap,
        importmapFolder,
        createdImportMapFolder,
        serverPackageLocation,
        translations,
        assets,
        themes
    } = await meta();

    const shutdown = () => {
        if (importmapFolder && createdImportMapFolder && !Arguments.has("import-map"))
        {
            fs.rmSync(path.join(Information.package.location, ".temp"), { force: true, recursive: true });
        }

        console.log(); // spacing for Ctrl+C
        httpExit();
        process.exit(0);
    };

    process.on("SIGINT", shutdown);   // Ctrl+C
    process.on("SIGTERM", shutdown);  // kill <pid>, Docker stop
    process.on("SIGHUP", shutdown);   // terminal closed

    await httpStart(
        serverPackageLocation,
        translations,
        assets,
        importmap,
        themes,
    );
};

export { decodePath, getURL } from "components/http/url";
export { isAllowedHost } from "components/http/host";

export { createInline } from "components/html/inline";
export { createMarkdown, wantsPreview } from "components/html/markdown";
export { rewriteCssImports } from "components/file/css";
