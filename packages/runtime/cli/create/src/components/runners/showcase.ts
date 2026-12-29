import path from "node:path";

import { Arguments } from "@papit/arguments";
import { Information, PackageGraph } from "@papit/information";
import { Terminal } from "@papit/terminal";

import { runAnalyse } from "components/showcase/analyse";
import { describePackage } from "components/showcase/describe";
import { packageTypes, selectPackages } from "components/showcase/select";
import { writeSite } from "components/showcase/site";
import type { RootShowcase, ShowcaseSource } from "components/showcase/types";

/** Comma separated and repeated flag values as one list: `--type=a,b --type=c`. */
function list(key: string) {
    return (Arguments.get(key) ?? []).flatMap(value => value.split(",")).map(value => value.trim()).filter(Boolean);
}

/** `git+https://github.com/acc/repo.git` or `git@github.com:acc/repo.git` → `https://github.com/acc/repo`. */
function repositoryURL(url?: string) {
    if (!url) return undefined;
    return url
        .replace(/^git\+/, "")
        .replace(/^git@([^:]+):/, "https://$1/")
        .replace(/\.git$/, "");
}

export async function showcaseRunner(createPackageLocation: string) {
    const root = Information.root.location;
    const output = path.resolve(root, Arguments.string("output") ?? "showcase");

    const sources = PackageGraph.nodes
        .filter(node => node.name.startsWith(Information.scope + "/"))
        .map(node => node as unknown as ShowcaseSource);

    const selected = selectPackages(root, sources, {
        types: list("type"),
        viewsOnly: Arguments.true("views-only"),
        include: list("include"),
        exclude: list("exclude"),
    });

    if (!Arguments.has("no-analyse"))
    {
        await runAnalyse(selected);
    }

    const workspace = new Map(sources.map(source => [source.name, packageTypes(source)]));
    const rootJSON = Information.root.packageJSON as typeof Information.root.packageJSON & { description?: string; papit?: { showcase?: RootShowcase } };
    const config = rootJSON.papit?.showcase;
    const entries = selected.map(source => describePackage(root, source, { workspace, viewFilter: list("view-filter"), urls: config?.urls, groups: config?.groups }));

    const manifest = writeSite({
        root,
        name: Information.scope.replace(/^@/, ""),
        version: Information.root.packageJSON.version,
        description: rootJSON.description,
        repository: repositoryURL(Information.root.packageJSON.repository?.url),
        license: Information.root.packageJSON.license,
        config,
        sources: selected,
        entries,
        docs: Arguments.has("no-docs") ? undefined : path.resolve(root, Arguments.string("docs") ?? "docs"),
        template: path.join(createPackageLocation, "asset", "showcase-templates", "global"),
        output,
    });

    Terminal.success("showcase:", Terminal.blue(manifest.packages.length), "package(s) →", path.relative(root, output) || ".");
}
