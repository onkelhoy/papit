import path from "node:path";
import fs from "node:fs";
import { API, type ParsedCommandLine } from "typescript/sync";

/** The package.json fields the bundlers read. */
export type PackageJson = {
    name?: string;
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
    peerDependencies: Record<string, string>;
    papit?: {
        type: string | Record<string, string>,
    }

    bin?: Record<string, string>;
    main?: string;
    types?: string;
    type: "module" | "commonjs";
    entryPoints?: string | Record<string, string>;
    exports?: string | Partial<Record<"." | (string & {}), string | Partial<Record<"import" | "types" | "require" | (string & {}), string>>>>;
}

let typescript: API | undefined;

/** The TypeScript compiler. It's a process of its own, so every tool shares this one. It ends when Node does. */
export function getTypeScript() {
    return typescript ??= new API();
}

/** The text of a JSDoc node. TypeScript counts the comments above it as part of it, those are left out. */
export function getDocText(doc: { getText(): string }) {
    return doc.getText().replace(/^(?:\s+|\/\/.*|\/\*(?!\*)[\s\S]*?\*\/)+/, "");
}

/** `process.argv` flags as a `Set`, with the leading `--` removed. */
export function getArguments() {
    const args = new Set<string>();
    for (let arg of process.argv.slice(2))
    {
        args.add(arg.replace(/^--/, ""));
    }

    return args;
}

/** Every dependency, devDependency and peerDependency name, to keep out of the bundle. */
export function getExternals(packageJSON: PackageJson) {

    return [
        packageJSON.dependencies,
        packageJSON.devDependencies,
        packageJSON.peerDependencies
    ]
        .filter(dep => dep !== undefined)
        .flatMap(dep => Object.keys(dep));
}

/** Path to tsconfig.json, or tsconfig.prod.json when `prod` is set and the file exists. */
export function getTSlocation(
    args: { has: (key: string) => boolean },
    location: string,
) {
    let tsconfigLocation = path.join(location, "tsconfig.json");

    if (args.has("prod"))
    {
        const prodloc = path.join(location, "tsconfig.prod.json");
        if (fs.existsSync(prodloc)) tsconfigLocation = prodloc;
    }
    // else 
    // {
    //     // we assume dev
    //     const devloc = path.join(location, "tsconfig.dev.json");
    //     if (fs.existsSync(devloc)) tsconfigLocation = devloc;
    // }

    return tsconfigLocation;
}

/** @throws when the tsconfig can't be read */
export function getTSconfig(
    args: { has: (key: string) => boolean },
    location: string,
    tsconfigLocation?: string,
) {
    const url = path.resolve(tsconfigLocation ?? getTSlocation(args, location));
    const { error } = getTypeScript().readConfigFile(url);
    if (error)
    {
        throw new Error(`Error reading tsconfig: ${error.text}`);
    }

    return getTypeScript().parseConfigFile(url);
}

/** The tsconfig out folder, relative to `location`. */
export function outFolder(
    location: string,
    tsconfig: ParsedCommandLine,
) {
    return path.relative(location, tsconfig.options.outDir ?? path.join(location, "lib"))
}

/** The source folder relative to `location`: tsconfig `baseUrl`, else `src`. */
export function sourceFolder(
    location: string,
    tsconfig: ParsedCommandLine,
) {
    // TypeScript 7 has no `baseUrl`, but still reads it
    const { baseUrl } = tsconfig.options as { baseUrl?: string };
    return path.relative(location, baseUrl ?? path.join(location, "src"))
}
