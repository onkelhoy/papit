import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import { getEntryPoints, getTSconfig, hasChanged, type PackageJson } from "@papit/bundle-js";
import { rollup } from "./rollup";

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

/** Tests if a file is under `folder`, also when `folder` is reached through a symlink. */
function isInside(folder: string) {
    const roots = [folder, fs.realpathSync(folder)].map(root => root.replaceAll("\\", "/") + "/");
    return (fileName: string) => roots.some(root => fileName.startsWith(root));
}

/**
 * Emits declarations for `src/` and rolls each package.json `types` entry up into one .d.ts file.
 * Every entry but the main one (`bundle`) keeps the package's own name external, so e.g. `./react`
 * importing `@papit/x` gets `import { X } from "@papit/x"` instead of a copy of the class.
 * The entry file's own `declare module "x"` and `declare global` blocks are kept in its rollup.
 *
 * @param args - flags: `force`/`f` rebuilds regardless of changes, `dev` adds declaration maps, `prod`
 * @returns `"skipped"` when nothing changed, the entries that failed, or `undefined` on success.
 * A TypeScript emit error prints the diagnostics and returns every entry with them as `logs`.
 */
export async function tsBundle(
    args: { has(key: string): boolean },
    location: string,
    options?: Partial<{
        tsconfig: ts.ParsedCommandLine;
        entryPoints: ReturnType<typeof getEntryPoints>;
        entryPointsArray: { input: string, output: string, name?: string }[];
        packageJSON: PackageJson;
    }>
) {
    timestamp(args);
    const tsconfig = options?.tsconfig ?? getTSconfig(args, location);
    const packageJSON = options?.packageJSON ?? JSON.parse(fs.readFileSync(path.join(location, "package.json"), { encoding: "utf-8" }));

    let entryPointsArray: { input: string, output: string, name?: string }[] = [];
    if (options?.entryPointsArray)
    {
        entryPointsArray = options.entryPointsArray;
    } else
    {
        const entryPoints = options?.entryPoints ?? getEntryPoints(location, packageJSON, tsconfig);
        entryPointsArray = Object.values(entryPoints.entries).map(value => value.types).filter(v => v !== undefined);
    }

    const tempOutDir = path.join(location, ".temp", "ts-bundle");
    if (!fs.existsSync(tempOutDir)) fs.mkdirSync(tempOutDir, { recursive: true });
    timestamp(args, "before has-changed");

    if (
        !(args.has("force") || args.has("f"))
        && !hasChanged(location, tsconfig?.fileNames, { tempSuffix: "papit-bundle-ts" })
        && !entryPointsArray.some(entry => !fs.existsSync(entry.output))) 
    {
        return "skipped";
    }

    // lets clear the output folder
    fs.rmSync(path.join(location, "lib", "ts-output"), { recursive: true, force: true });
    // a declaration left by a deleted source would otherwise win over the new one, utils.d.ts over utils/index.d.ts
    fs.rmSync(tempOutDir, { recursive: true, force: true });

    // if (!fs.existsSync(path.join(location, "reports"))) {
    //     fs.mkdirSync(path.join(location, "reports"), { recursive: true });
    // }
    timestamp(args, "before fileNames filter");

    // const isBundleTS = /cli\/bundle-ts/.test(location);
    const fileNames = tsconfig?.fileNames?.filter(f => {
        // if (!isBundleTS && f.includes('/tests/')) return false; // without custom build this is not needed for running tests 
        if (!/[/\\]src[/\\]/.test(f)) return false;
        return true;
    });

    const program = ts.createProgram(fileNames ?? [], {
        ...(tsconfig?.options ?? {}),
        declaration: true,
        declarationMap: args.has("dev"),
        emitDeclarationOnly: true,
        declarationDir: tempOutDir,
    });

    const res = program.emit();
    if (res.emitSkipped)
    {
        const logs = new Array<string>();
        for (const diag of res.diagnostics)
        {
            const message = `Error: ${ts.flattenDiagnosticMessageText(diag.messageText, '\n')}`;
            if (diag.file)
            {
                const { line, character } = diag.file.getLineAndCharacterOfPosition(diag.start!);
                console.error(`\nFile: ${diag.file.fileName}`);
                console.error(`Line ${line + 1}, Column ${character + 1}`);
                console.error(`${message}\n`);
                logs.push(`${diag.file.fileName}:${line + 1}:${character + 1} ${message}`);
            }
            else
            {
                logs.push(message);
            }
        }
        // nothing was emitted, so every entry failed
        return entryPointsArray.map(entry => ({ input: entry.input, logs }));
    }
    timestamp(args, "before entryPointsArray loop");

    const rootDir = tsconfig?.options.rootDir ?? path.join(location, "src");
    const entries = entryPointsArray.map(entry => ({
        ...entry,
        declarations: path.join(tempOutDir, path.relative(rootDir, entry.input).replace(/\.tsx?$/, ".d.ts")),
        // the main entry maps its own name to src, the others resolve it as the external package
        external: entry.name !== undefined && entry.name !== "bundle",
    }));

    const errors = new Array<{ input: string, logs: string[] }>();
    for (const external of [false, true])
    {
        const group = entries.filter(entry => entry.external === external);
        if (group.length === 0) continue;

        const paths = { ...tsconfig?.options.paths };
        if (external && packageJSON.name) delete paths[packageJSON.name];

        const declarations = ts.createProgram(group.map(entry => entry.declarations), {
            ...(tsconfig?.options ?? {}),
            baseUrl: tempOutDir,
            paths,
            noEmit: true,
            rootDir: undefined,
        });

        for (const entry of group)
        {
            timestamp(args, `at entry "${path.relative(location, entry.input)}"`);
            try
            {
                const content = rollup(declarations, entry.declarations, isInside(tempOutDir));
                fs.mkdirSync(path.dirname(entry.output), { recursive: true });
                fs.writeFileSync(entry.output, content);
            }
            catch (error)
            {
                errors.push({ input: entry.input, logs: [error instanceof Error ? error.message : String(error)] });
            }
        }
    }
    timestamp(args, "final");

    if (errors.length > 0)
    {
        return errors;
    }
}