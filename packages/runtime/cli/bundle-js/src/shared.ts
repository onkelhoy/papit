import fs from "node:fs";
import path from "node:path";
import esbuild, { type BuildOptions, type BuildResult, type Plugin } from "esbuild";

/** An entry that is already built on its own, with the options that were used. */
export type BuiltEntry = { input: string, output: string, name: string, options: BuildOptions, result: BuildResult };

const CHUNK = /^common-[A-Z0-9]{8}\.js(\.map)?$/;

/**
 * Entries built one by one each hold a copy of the source they share, so a class or a module-level
 * variable would exist twice. Those entries are built again together, with that source in a
 * `common-<hash>.js` they all import. Entries that share nothing, or run on different platforms, stay as they are.
 */
export async function shareCode(entries: BuiltEntry[], outdir: string, packageName: string | undefined) {
    const chunks = new Set<string>();
    const platforms = new Set(entries.map(entry => entry.options.platform));

    for (const platform of platforms)
    {
        const group = withSharedSource(entries.filter(entry => entry.options.platform === platform));
        if (group.length === 0) continue;

        const main = group.find(entry => entry.name === "bundle");
        const { outfile, ...options } = group[0].options;
        const { metafile } = await esbuild.build({
            ...options,
            entryPoints: group.map(({ input, output }) => ({ in: input, out: path.relative(outdir, output).replace(/\.js$/, "") })),
            outdir,
            splitting: true,
            chunkNames: "common-[hash]",
            metafile: true,
            plugins: [...packageName ? [ownName(packageName, main?.input)] : [], ...options.plugins ?? []],
        });
        for (const file of Object.keys(metafile!.outputs)) chunks.add(path.basename(file));
    }

    // the hash follows the content, so an older build leaves other names behind
    if (!fs.existsSync(outdir)) return;
    for (const file of fs.readdirSync(outdir))
    {
        if (CHUNK.test(file) && !chunks.has(file)) fs.rmSync(path.join(outdir, file));
    }
}

/** The entries that have a source file in common with another one. */
function withSharedSource(entries: BuiltEntry[]) {
    const sources = entries.map(({ result }) => new Set(Object.values(result.metafile?.outputs ?? {})
        .flatMap(output => Object.entries(output.inputs))
        .filter(([, { bytesInOutput }]) => bytesInOutput > 0)
        .map(([file]) => file)));

    return entries.filter((_, index) => sources.some((other, at) => at !== index && [...sources[index]].some(file => other.has(file))));
}

/** The package's own name is the main entry when that's built here too, and external otherwise. */
function ownName(packageName: string, main: string | undefined): Plugin {
    return {
        name: "own-name",
        setup(build) {
            build.onResolve({ filter: /^[^./]/ }, ({ path: name }) => {
                if (name !== packageName) return;
                return main ? { path: main } : { path: name, external: true };
            });
        },
    };
}
