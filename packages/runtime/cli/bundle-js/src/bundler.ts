// import statements
import fs from "node:fs";
import path from "node:path";
import esbuild, { type BuildOptions, type BuildResult } from "esbuild";
import { getESOptions, modifyOptions, type Options } from "./options";
import { hasChanged } from "changed";
import { getEntryPoints } from "entrypoints";
import { getTSconfig, outFolder, sourceFolder, type PackageJson } from "helper";
import { shareCode, type BuiltEntry } from "shared";

const timestamp_value = performance.now();
let timestamp_ticker = 0;

function timestamp(args: { has: (key: string) => boolean }, message?: string) {
    if (!args.has("debug")) return;
    const isNpmContext = process.env.npm_package_json?.endsWith("bundle-js/package.json");

    // process.argv[1] contains the resolved script path — works on Windows too
    const isNpxContext = process.env.npm_lifecycle_event === "npx"
        && process.argv[1]?.endsWith("papit-bundle-js");

    if (!isNpmContext && !isNpxContext) return;

    timestamp_ticker++;
    console.log((performance.now() - timestamp_value).toFixed(3).toString() + "ms passed", "#" + timestamp_ticker, message ? "- " + message : "");
}

/** Passed to `jsBundle`'s `onBuild` once per built entry, or once with `skipped`. */
export type OnBuildEvent =
    | { type: "build"; result: esbuild.BuildResult<esbuild.BuildOptions>; entry: { input: string, output: string | undefined } }
    | { type: "skipped" };

type OnBuild = (event: OnBuildEvent) => void;
/**
 * Bundles every import entry point of the package at `location` with esbuild.
 * ESM entries that share source import it from a `common-<hash>.js`, unless `entryPointArray` is given.
 * `options` lets a caller pass values it already has instead of re-reading them from disk.
 *
 * @param args - flags: `force`/`f` rebuilds regardless of changes, `dev`, `prod`, `debug`
 * @returns `"skipped"` when no source changed, otherwise the entries that failed (empty on success)
 * @throws when `location` has no package.json or no entry point
 */
export async function jsBundle(
    args: { has: (key: string) => boolean },
    location: string,
    // entryPoints: Array<{ input: string, output: string | undefined }>,
    options?: Partial<Options>,
    onBuild?: OnBuild,
) {
    timestamp(args);

    const tsconfig = options?.tsconfig ?? getTSconfig(args, location);
    const packageJsonLocation = path.join(location, "package.json");
    if (!fs.existsSync(packageJsonLocation)) throw new Error("[@papit/bundle-js] error no package.json file found");

    const packageJSON: PackageJson = options?.packageJSON ?? JSON.parse(fs.readFileSync(packageJsonLocation, { encoding: "utf-8" }));
    const entryPoints = options?.entryPoints ?? getEntryPoints(location, packageJSON, tsconfig);
    const entrypointsArray = options?.entryPointArray ? options.entryPointArray : Object.entries(entryPoints.entries).map(([name, value]) => value.import?.input ? ({ ...value.import, name }) : undefined).filter(v => v !== undefined);

    const first = entrypointsArray.at(0);
    if (!first) throw new Error("[@papit/bundle-js] no entry-points passed");

    const srcFolder = path.join(location, sourceFolder(location, tsconfig));
    const allFiles = fs.readdirSync(srcFolder, { recursive: true, encoding: "utf-8" }).map(filepath => path.join(srcFolder, filepath));

    if (
        !(args.has("force") || args.has("f"))
        && first.output !== undefined
        && !hasChanged(location, allFiles)
        && fs.existsSync(path.dirname(first.output))
    ) 
    {
        if (onBuild) onBuild({ type: "skipped" });
        return "skipped";
    }

    timestamp(args);
    const esoptions = options?.esoptions ?? getESOptions(args, location, options);

    timestamp(args, "before entryPointsArray loop");
    const errors: Array<{ input: string, result: BuildResult<BuildOptions> }> = [];
    const outdir = path.join(location, outFolder(location, tsconfig));
    const shareable: BuiltEntry[] = [];
    for (const entry of entrypointsArray)
    {
        timestamp(args, `at entry "${path.relative(location, entry.input)}"`);

        const option = { ...modifyOptions(entry, esoptions), metafile: true };
        const result = await esbuild.build(option);
        if (result.errors.length > 0) 
        {
            errors.push({ input: entry.input, result });
        }

        // a bin runs in a process of its own
        const { output, name } = entry;
        if (name && output?.endsWith(".js") && output.startsWith(outdir + path.sep) && !entryPoints.bin.has(output))
        {
            shareable.push({ input: entry.input, output, name, options: option, result });
        }

        if (onBuild) onBuild({ type: "build", result, entry });
    }

    if (!options?.entryPointArray && esoptions.format === "esm" && esoptions.write !== false && errors.length === 0)
    {
        timestamp(args, "before sharing code");
        await shareCode(shareable, outdir, packageJSON.name);
    }

    timestamp(args, "final");
    return errors;
}
