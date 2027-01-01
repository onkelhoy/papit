import path from "node:path";
import fs from "node:fs";

import { getTSconfig, getTypeScript } from "@papit/bundle-js";
import * as ts from "typescript/ast";
import { ModuleKind, ModuleResolutionKind, ScriptTarget, SymbolFlags, TypeFormatFlags, type Checker, type CompilerOptions, type Program } from "typescript/sync";

/**
 * The checker's type text for a node from our own parse of a file, `undefined` when unknown.
 * With `expand`, a type alias at the top is written out instead of named (`"a" | "b"`, not `Alias`).
 */
export type TypeOf = (node: ts.Node, expand?: boolean) => string | undefined;

const DEFAULTS: CompilerOptions = {
    target: ScriptTarget.ES2022,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    experimentalDecorators: true,
    skipLibCheck: true,
    strict: true,
    types: [],
};

/**
 * A `TypeOf` backed by one `Program`, built lazily on first use, so files that never need
 * the checker don't pay for it. Uses `<location>/tsconfig.json` when there is one.
 */
export function createTypeOf(rootNames: () => string[], location?: string): TypeOf {
    let program: Program | undefined;

    return (node, expand = false) => {
        try
        {
            program ??= getTypeScript().createProgram(rootNames(), { ...options(location), noEmit: true });
            const source = program.getSourceFile(node.getSourceFile().fileName);
            const match = source && find(source, node);
            if (!match) return undefined;

            const checker = program.getProject().checker;
            const flags = TypeFormatFlags.NoTruncation | (expand ? TypeFormatFlags.InTypeAlias : 0);
            const text = checker.typeToString(checker.getTypeAtLocation(match), undefined, flags);
            if (text === "any") return undefined;
            return expand ? inWrittenOrder(text, match, checker) : text;
        }
        catch
        {
            return undefined;
        }
    };
}

/** TypeScript sorts a union by name, this gives `"small" | "large"` back the order it was written in. */
function inWrittenOrder(text: string, name: ts.Node, checker: Checker) {
    const type = ts.isPropertyDeclaration(name.parent) ? name.parent.type : undefined;
    const written = type ? unionMembers(type, checker) : [];
    const members = text.split(" | ");
    // an optional field also has an undefined that isn't written anywhere
    if (!members.every(member => member === "undefined" || written.includes(member))) return text;

    const place = (member: string) => written.includes(member) ? written.indexOf(member) : written.length;
    return members.sort((a, b) => place(a) - place(b)).join(" | ");
}

/** The members of a written union, with the aliases in it followed. */
function unionMembers(type: ts.Node, checker: Checker, seen = new Set<ts.Node>()): string[] {
    if (seen.has(type)) return [];
    seen.add(type);

    if (ts.isUnionTypeNode(type)) return type.types.flatMap(member => unionMembers(member, checker, seen));
    if (ts.isParenthesizedTypeNode(type)) return unionMembers(type.type, checker, seen);
    if (ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal)) return [JSON.stringify(type.literal.text)];

    // `Button["size"]` goes by the type that property is written with
    if (ts.isIndexedAccessTypeNode(type) && ts.isLiteralTypeNode(type.indexType) && ts.isStringLiteral(type.indexType.literal))
    {
        const property = checker.getPropertyOfType(checker.getTypeAtLocation(type.objectType), type.indexType.literal.text)?.declarations[0]?.resolve();
        if (property && (ts.isPropertyDeclaration(property) || ts.isPropertySignatureDeclaration(property)) && property.type) return unionMembers(property.type, checker, seen);
    }
    if (!ts.isTypeReferenceNode(type)) return [type.getText()];

    let symbol = checker.getSymbolAtLocation(type.typeName);
    if (symbol && symbol.flags & SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const alias = symbol && symbol.flags & SymbolFlags.TypeAlias ? symbol.declarations[0]?.resolve() : undefined;
    return alias && ts.isTypeAliasDeclaration(alias) ? unionMembers(alias.type, checker, seen) : [type.getText()];
}

function options(location?: string): CompilerOptions {
    const file = location && path.join(location, "tsconfig.json");
    if (!file || !fs.existsSync(file)) return DEFAULTS;

    try { return { ...DEFAULTS, ...getTSconfig(new Set(), location).options, incremental: false, tsBuildInfoFile: undefined }; }
    catch { return DEFAULTS; }
}

/** The node in `source` with the same span and kind as `target`. */
function find(source: ts.SourceFile, target: ts.Node): ts.Node | undefined {
    const visit = (node: ts.Node): ts.Node | undefined => {
        if (node.pos === target.pos && node.end === target.end && node.kind === target.kind) return node;
        if (node.pos > target.pos || node.end < target.end) return undefined;
        return node.forEachChild(visit);
    };
    return visit(source);
}
