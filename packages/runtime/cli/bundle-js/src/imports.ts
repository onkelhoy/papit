import * as esbuild from "esbuild";

/** What a built module imports as soon as it loads, as written in it. Dynamic imports are left out. */
export async function staticImports(file: string) {
    const { metafile } = await esbuild.build({
        entryPoints: [file],
        bundle: true,
        write: false,
        metafile: true,
        format: "esm",
        logLevel: "silent",
        plugins: [{
            name: "keep-imports",
            setup(build) {
                build.onResolve({ filter: /.*/ }, ({ kind, path }) => kind === "entry-point" ? undefined : { path, external: true });
            },
        }],
    });

    const imports = Object.values(metafile.outputs).flatMap(output => output.imports);
    return [...new Set(imports.filter(({ kind }) => kind === "import-statement").map(({ path }) => path))];
}
