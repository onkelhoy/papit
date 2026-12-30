import path from "node:path";
import fs from "node:fs";
import { Information, PackageGraph, type LocalPackage } from "@papit/information";

const FIELDS = ["dependencies", "devDependencies", "peerDependencies"] as const;

/** The package.json files of `papit.skip` packages, which the package graph leaves out. */
function skippedFiles() {
    const packages = path.join(Information.root.location, "packages");
    return fs.readdirSync(packages, { recursive: true, encoding: "utf-8" })
        .filter(file => path.basename(file) === "package.json" && !/(^|[/\\])(node_modules|dist|asset|\.temp)[/\\]/i.test(file))
        .map(file => path.join(packages, file));
}

/**
 * Points skipped packages at the current workspace versions, their own version stays. They are still npm
 * workspaces: an old version there makes npm install that one from the registry, into the lockfile.
 * Returns the names of the packages it changed.
 */
export function syncSkipped() {
    const versions = new Map(PackageGraph.nodes.map(node => [node.name, node.packageJSON.version]));
    const changed: string[] = [];

    for (const file of skippedFiles())
    {
        const packageJSON: LocalPackage = JSON.parse(fs.readFileSync(file, { encoding: "utf-8" }));
        if (!packageJSON.papit?.skip) continue;

        let dirty = false;
        for (const field of FIELDS)
        {
            const dependencies = packageJSON[field];
            for (const name in dependencies)
            {
                const version = versions.get(name);
                if (!version || dependencies[name] === "*" || dependencies[name] === version) continue;
                dependencies[name] = version;
                dirty = true;
            }
        }
        if (!dirty) continue;

        fs.writeFileSync(file, JSON.stringify(packageJSON, null, 4), { encoding: "utf-8" });
        changed.push(packageJSON.name);
    }

    return changed;
}
