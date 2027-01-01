import * as ts from "typescript/ast";
import { SymbolFlags, type Checker, type Program, type Symbol } from "typescript/sync";
import path from "node:path";
import { getDocText } from "@papit/bundle-js";

/** What a name in the sources points at, once every import and re-export between local files is followed. */
type Target = { typeOnly: boolean } & (
    | { kind: "local", declarations: ts.Declaration[], value: boolean }
    | { kind: "external", module: string, name: string } // name is "default" or "*" for those imports
    | { kind: "namespace", file: ts.SourceFile } // `* as x` of a local file
);

/** One thing in the rollup: a declaration, an import or a namespace. It has one name, whatever the files called it. */
type Entity = {
    target: Target;
    name: string;
    written: Set<string>; // the names it goes by in the sources
    exports: Map<string, { typeOnly: boolean }>;
    members: Map<string, Entity>; // namespace only
};

type ModuleExports = {
    names: Map<string, { symbol: Symbol, typeOnly: boolean }>;
    stars: Map<string, { specifier: ts.Expression, typeOnly: boolean }>; // `export * from` an external module
};

type Edit = { start: number, end: number, entity: Entity, as?: string };

const DROPPED_MODIFIERS = new Set([ts.SyntaxKind.ExportKeyword, ts.SyntaxKind.DefaultKeyword, ts.SyntaxKind.DeclareKeyword]);

/** Where an entry finds the declarations it shares with the others, and what each of them is called there. */
type Shared = { module: string, names: Map<string, string> };

/** One file to roll up. `common` is how its output imports the shared file. */
export type RollupEntry = { program: Program, file: string, common: string };

/**
 * Rolls every entry, and each local file it reaches, up into one declaration file per entry.
 * Only what the exports need ends up in them, and packages stay imports. What two or more entries
 * need is declared once, in `common`, and imported from there.
 *
 * @param isLocal - tells the package's own declaration files from external ones
 * @param getCommonProgram - a program that holds every entry, only asked for when something is shared
 * @returns `outputs` in the order of `entries`, with the error for those that can't be rolled up
 */
export function rollup(entries: RollupEntry[], isLocal: (fileName: string) => boolean, getCommonProgram: () => Program) {
    const alone = entries.map(entry => attempt(() => Rollup.entry(entry, isLocal)));
    const working = alone.filter(result => result instanceof Rollup);

    const shared = findShared(working);
    if (shared.length === 0) return { outputs: alone.map(print), common: undefined };

    const common = Rollup.common(getCommonProgram(), isLocal, shared);
    const names = common.names();
    const results = entries.map((entry, index) => alone[index] instanceof Error
        ? alone[index]
        : attempt(() => Rollup.entry(entry, isLocal, { module: entry.common, names })));

    common.exportOnly(new Set(results.flatMap(result => result instanceof Rollup ? result.keys() : [])));
    return { outputs: results.map(print), common: common.print() };
}

function attempt<T>(run: () => T) {
    try { return run(); }
    catch (error) { return error instanceof Error ? error : new Error(String(error)); }
}

function print(result: Rollup | Error) {
    return result instanceof Rollup ? result.print() : result;
}

/** The entities more than one rollup holds, with every name they are exported as. */
function findShared(rollups: Rollup[]) {
    const found = new Map<string, { target: Target, exports: Set<string>, count: number }>();
    for (const [key, { target, exports }] of rollups.flatMap(rollup => rollup.own()))
    {
        const item = found.get(key) ?? { target, exports: new Set<string>(), count: 0 };
        item.count++;
        for (const name of exports.keys()) item.exports.add(name);
        found.set(key, item);
    }
    return [...found.values()].filter(item => item.count > 1);
}

class Rollup {
    private entities = new Map<string, Entity>();
    private edits = new Map<ts.SourceFile, Edit[]>();
    private files = new Set<ts.SourceFile>();
    private augmentations: ts.Statement[] = [];
    private stars: ModuleExports["stars"] = new Map();
    private checker: Checker;

    // names a rolled up declaration can't take without changing what another one means
    private globals = new Set<string>();
    private scoped = new Set<string>();

    private constructor(
        private program: Program,
        private isLocal: (fileName: string) => boolean,
        private shared?: Shared,
    ) {
        this.checker = program.getProject().checker;
    }

    /** Everything the exports of one entry file need, apart from what it gets from `shared`. */
    static entry({ program, file: fileName }: RollupEntry, isLocal: (fileName: string) => boolean, shared?: Shared) {
        const file = program.getSourceFile(fileName);
        if (!file) throw new Error(`no declarations were emitted for ${path.basename(fileName)}`);

        const rollup = new Rollup(program, isLocal, shared);
        rollup.files.add(file);
        const { names, stars } = rollup.exportsOf(file);
        rollup.stars = stars;

        for (const [name, { symbol, typeOnly }] of names)
        {
            const target = rollup.resolve(symbol, typeOnly);
            if (!target) throw new Error(`can't find the declaration of the export "${name}"`);
            rollup.entity(target).exports.set(name, { typeOnly: target.typeOnly });
        }

        rollup.augmentations = file.statements.filter(statement =>
            ts.isModuleDeclaration(statement) && (ts.isStringLiteral(statement.name) || statement.name.text === "global"));
        rollup.augmentations.forEach(statement => rollup.visit(statement));

        rollup.pickNames();
        return rollup;
    }

    /** The shared targets and everything they need. The targets may come from another program. */
    static common(program: Program, isLocal: (fileName: string) => boolean, shared: { target: Target, exports: Set<string> }[]) {
        const rollup = new Rollup(program, isLocal);
        for (const { target, exports } of shared)
        {
            const entity = rollup.entity(rollup.translate(target));
            // only so the public names are picked first, `exportOnly` has the last word
            for (const name of exports) entity.exports.set(name, { typeOnly: false });
        }

        rollup.pickNames();
        return rollup;
    }

    // sharing
    /** The entities declared in this file, leaving out the imported ones. */
    own() {
        return [...this.entities].filter(([, { target }]) => target.kind !== "external");
    }

    keys() {
        return [...this.entities.keys()];
    }

    names() {
        return new Map(this.own().map(([key, { name }]) => [key, name]));
    }

    /** Exports the entities in `keys` under the name they have here, and nothing else. */
    exportOnly(keys: Set<string>) {
        for (const [key, entity] of this.entities)
        {
            entity.exports = new Map(keys.has(key) && entity.target.kind !== "external" ? [[entity.name, { typeOnly: false }]] : []);
        }
    }

    /** The same target in this rollup's program. Both read the same files, so the positions match. */
    private translate(target: Target): Target {
        const find = (fileName: string) => {
            const file = this.program.getSourceFile(fileName);
            if (!file) throw new Error(`${path.basename(fileName)} is shared, but not part of the common program`);
            return file;
        };

        if (target.kind === "external") return target;
        if (target.kind === "namespace") return { ...target, file: find(target.file.fileName), typeOnly: false };

        const declarations = target.declarations.map(declaration => {
            const found = find(declaration.getSourceFile().fileName).statements
                .flatMap((statement): ts.Node[] => ts.isVariableStatement(statement) ? [...statement.declarationList.declarations] : [statement])
                .find(node => node.pos === declaration.pos);
            return found as ts.Declaration;
        });
        return { ...target, declarations, typeOnly: false };
    }

    // resolving
    /** The local file behind a module specifier, `undefined` when it's external. */
    private localModule(specifier: ts.Expression) {
        const file = this.localDeclarations(this.checker.getSymbolAtLocation(specifier)).find(ts.isSourceFile);
        if (file) return file;

        const name = (specifier as ts.StringLiteral).text;
        if (name.startsWith(".")) throw new Error(`"${name}" in ${path.basename(specifier.getSourceFile().fileName)} is not a file under src`);
    }

    /** The declarations in the package's own files. Those elsewhere are never read, `HTMLElement` alone would load all of lib.dom. */
    private localDeclarations(symbol: Symbol | undefined): ts.Node[] {
        return (symbol?.declarations ?? [])
            .filter(({ path }) => this.isLocal(path))
            .map(declaration => declaration.resolve(this.program.getProject()))
            .filter(declaration => declaration !== undefined);
    }

    private exportsOf(file: ts.SourceFile, seen = new Set<ts.SourceFile>()): ModuleExports {
        const names: ModuleExports["names"] = new Map();
        const stars: ModuleExports["stars"] = new Map();
        if (seen.has(file)) return { names, stars };
        seen.add(file);

        // they come in any order, the index is the place in the file
        const exported = [...this.checker.getSymbolAtLocation(file)?.getExports() ?? []]
            .sort(([, a], [, b]) => (a.declarations[0]?.index ?? 0) - (b.declarations[0]?.index ?? 0));

        for (const [key, symbol] of exported)
        {
            if (key === ts.InternalSymbolName.ExportStar) continue;
            if (key === ts.InternalSymbolName.ExportEquals) throw new Error(`"export =" in ${path.basename(file.fileName)} is not supported`);
            names.set(ts.unescapeLeadingUnderscores(key), { symbol, typeOnly: false });
        }

        for (const statement of file.statements)
        {
            if (!ts.isExportDeclaration(statement) || statement.exportClause || !statement.moduleSpecifier) continue;

            const specifier = statement.moduleSpecifier;
            const typeOnly = statement.isTypeOnly;
            const local = this.localModule(specifier);
            if (!local)
            {
                const module = (specifier as ts.StringLiteral).text;
                stars.set(module, { specifier, typeOnly: typeOnly && (stars.get(module)?.typeOnly ?? true) });
                continue;
            }

            const nested = this.exportsOf(local, seen);
            for (const [name, value] of nested.names)
            {
                if (name !== "default" && !names.has(name)) names.set(name, { ...value, typeOnly: typeOnly || value.typeOnly });
            }
            for (const [module, value] of nested.stars)
            {
                if (!stars.has(module)) stars.set(module, { ...value, typeOnly: typeOnly || value.typeOnly });
            }
        }

        return { names, stars };
    }

    /** Follows imports and re-exports until something is declared or comes from a package. `undefined` for globals and nested names. */
    private resolve(symbol: Symbol | undefined, typeOnly = false): Target | undefined {
        const declared = this.localDeclarations(symbol);
        if (!symbol || declared.length === 0) return;

        // `export function Query` next to a private or imported `type Query`: that one shares a symbol with the export
        const exported = this.checker.getExportSymbolOfSymbol(symbol);
        const shared = this.localDeclarations(exported);
        const own = declared.filter(declaration => !shared.includes(declaration));
        if (own.length === 0) symbol = exported;
        const all = own.length > 0 ? own : shared;

        if (!(symbol.flags & SymbolFlags.Alias))
        {
            const declarations = all.filter(declaration => this.isTopLevel(declaration));
            if (declarations.length === 0) return;
            return { kind: "local", declarations, value: !!(symbol.flags & SymbolFlags.Value), typeOnly };
        }

        const [node] = all;
        if (!node) return;
        if (ts.isExportAssignment(node)) return this.resolve(this.checker.getSymbolAtLocation(node.expression), typeOnly);

        typeOnly ||= ts.isTypeOnlyImportOrExportDeclaration(node);
        const specifier = moduleOf(node);
        if (ts.isExportSpecifier(node) && !specifier)
        {
            return this.resolve(this.checker.getExportSpecifierLocalTargetSymbol(node), typeOnly);
        }
        if (specifier)
        {
            if (ts.isExportSpecifier(node) || ts.isImportSpecifier(node)) return this.lookup(specifier, (node.propertyName ?? node.name).text, typeOnly);
            if (ts.isImportClause(node)) return this.lookup(specifier, "default", typeOnly);
            if (ts.isNamespaceImport(node) || ts.isNamespaceExport(node)) return this.lookup(specifier, "*", typeOnly);
        }

        throw new Error(`"${node.getText()}" is not supported`);
    }

    /** What `import { name } from specifier` gives. */
    private lookup(specifier: ts.Expression, name: string, typeOnly: boolean): Target | undefined {
        const file = this.localModule(specifier);
        if (!file) return { kind: "external", module: (specifier as ts.StringLiteral).text, name, typeOnly };
        if (name === "*") return { kind: "namespace", file, typeOnly };

        const { names, stars } = this.exportsOf(file);
        const found = names.get(name);
        if (found) return this.resolve(found.symbol, typeOnly || found.typeOnly);

        for (const [module, star] of stars)
        {
            const symbol = this.checker.getSymbolAtLocation(star.specifier);
            // the only star is the only place it can come from, also when that package isn't built
            if (stars.size > 1 && !(symbol && this.checker.getMemberInModuleExports(symbol, name))) continue;
            return { kind: "external", module, name, typeOnly: typeOnly || star.typeOnly };
        }

        throw new Error(`"${name}" is not exported by "${(specifier as ts.StringLiteral).text}"`);
    }

    private isTopLevel(declaration: ts.Node): declaration is ts.Declaration {
        const statement = ts.isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
        return !!statement.parent
            && ts.isSourceFile(statement.parent)
            && ts.isExternalModule(statement.parent)
            && this.isLocal(statement.parent.fileName);
    }

    // collecting
    private entity(target: Target, written?: string): Entity {
        const key = keyOf(target);
        const sharedName = this.shared?.names.get(key);
        if (sharedName) target = { kind: "external", module: this.shared!.module, name: sharedName, typeOnly: target.typeOnly };

        const existing = this.entities.get(key);
        if (existing)
        {
            if (written) existing.written.add(written);
            // one real import is enough to need the value
            if (!target.typeOnly && existing.target.typeOnly) existing.target = target;
            return existing;
        }

        const entity: Entity = { target, name: "", written: new Set(written ? [written] : []), exports: new Map(), members: new Map() };
        this.entities.set(key, entity);

        if (target.kind === "local")
        {
            for (const declaration of target.declarations)
            {
                const name = ts.getNameOfDeclaration(declaration);
                if (name && ts.isIdentifier(name))
                {
                    entity.written.add(name.text);
                    this.edit(name, name.getStart(), name.end, entity);
                }
                this.files.add(declaration.getSourceFile());
                this.visit(declaration);
            }
        }
        else if (target.kind === "namespace")
        {
            this.collectMembers(entity, target.file);
        }

        return entity;
    }

    private collectMembers(entity: Entity, file: ts.SourceFile) {
        const { names, stars } = this.exportsOf(file);
        for (const [name, { symbol, typeOnly }] of names)
        {
            const target = this.resolve(symbol, typeOnly);
            if (target) entity.members.set(name, this.entity(target));
        }

        // a namespace can't hold `export *`, so those are listed one by one
        for (const [module, { specifier, typeOnly }] of stars)
        {
            const symbol = this.checker.getSymbolAtLocation(specifier);
            if (!symbol) throw new Error(`can't list the exports of "${module}", is it installed and built?`);
            for (const { name } of this.checker.getExportsOfModule(symbol))
            {
                if (name === "default" || entity.members.has(name)) continue;
                entity.members.set(name, this.entity({ kind: "external", module, name, typeOnly }));
            }
        }
    }

    private edit(node: ts.Node, start: number, end: number, entity: Entity, as?: string) {
        const file = node.getSourceFile();
        const edits = this.edits.get(file) ?? [];
        edits.push({ start, end, entity, as });
        this.edits.set(file, edits);
    }

    /** Finds what `node` refers to, and marks where those names are written. */
    private visit(node: ts.Node): void {
        if (ts.isIdentifier(node)) return this.visitIdentifier(node);
        // only the start of a.b.c is a name of its own
        if (ts.isQualifiedName(node)) return this.visit(node.left);
        if (ts.isPropertyAccessExpression(node)) return this.visit(node.expression);

        if (ts.isImportTypeNode(node))
        {
            this.visitImportType(node);
            node.typeArguments?.forEach(argument => this.visit(argument));
            return;
        }

        if (ts.isExportSpecifier(node))
        {
            const name = node.propertyName ?? node.name;
            const target = this.resolve(this.checker.getExportSpecifierLocalTargetSymbol(node));
            if (target) this.edit(node, node.getStart(), node.end, this.entity(target, name.text), node.name.text);
            return;
        }

        node.forEachChild(child => this.visit(child));
    }

    private visitIdentifier(node: ts.Identifier) {
        const parent = node.parent as ts.Node & { name?: ts.Node, propertyName?: ts.Node };
        if (parent.propertyName === node) return;
        if (parent.name === node)
        {
            const opensScope = ts.isTypeParameterDeclaration(parent) || ts.isParameterDeclaration(parent) || ts.isBindingElement(parent);
            const inNamespace = ts.isModuleBlock(parent.parent) || (ts.isVariableDeclaration(parent) && !this.isTopLevel(parent));
            if (opensScope || inNamespace) this.scoped.add(node.text);
            return;
        }

        const symbol = this.checker.getSymbolAtLocation(node);
        const target = this.resolve(symbol);
        if (target) this.edit(node, node.getStart(), node.end, this.entity(target, node.text));
        else if (!symbol?.declarations.some(declaration => this.isLocal(declaration.path))) this.globals.add(node.text);
    }

    /** `import("./file").Name` becomes `Name`, one from a package stays as it is. */
    private visitImportType(node: ts.ImportTypeNode) {
        if (!ts.isLiteralTypeNode(node.argument)) return;
        const specifier = node.argument.literal as ts.StringLiteral;
        if (!this.localModule(specifier)) return;

        let first = node.qualifier;
        while (first && ts.isQualifiedName(first)) first = first.left;

        const target = this.lookup(specifier, first?.text ?? "*", !node.isTypeOf);
        if (!target) return;

        const { text } = node.getSourceFile();
        const start = text.indexOf("import", node.getStart());
        const end = first?.end ?? text.indexOf(")", node.argument.end) + 1;
        this.edit(node, start, end, this.entity(target, first?.text));
    }

    // naming
    private pickNames() {
        const used = new Set<string>();
        const entities = [...this.entities.values()];

        // exports first, so they are the ones that keep their name
        for (const entity of [...entities.filter(e => e.exports.size > 0), ...entities.filter(e => e.exports.size === 0)])
        {
            const own = this.ownName(entity);
            const exported = [...entity.exports.keys()].filter(name => name !== "default");
            const wanted = exported.length === 0 || exported.includes(own) ? own : exported[0];

            const clashes = (name: string) => used.has(name)
                || this.globals.has(name)
                || (this.scoped.has(name) && [...entity.written].some(written => written !== name));

            entity.name = wanted;
            for (let i = 2; clashes(entity.name); i++) entity.name = `${wanted}_${i}`;
            used.add(entity.name);
        }
    }

    private ownName({ target, written }: Entity) {
        if (target.kind === "external" && target.name !== "default" && target.name !== "*") return target.name;

        const declared = target.kind === "local" && ts.getNameOfDeclaration(target.declarations[0]);
        if (declared && ts.isIdentifier(declared)) return declared.text;

        const [first] = written;
        if (first) return first;
        if (target.kind === "local") return "_default";

        const source = target.kind === "external" ? target.module : path.basename(target.file.fileName, ".d.ts");
        return source.replace(/^[^A-Za-z_$]+/, "").replace(/[^\w$]+/g, "_") || "_module";
    }

    // printing
    print() {
        const entities = [...this.entities.values()].sort((a, b) => compare(a.name.toLowerCase(), b.name.toLowerCase()) || compare(a.name, b.name));
        const references = new Set([...this.files].flatMap(file => [
            ...file.typeReferenceDirectives.map(reference => `/// <reference types="${reference.fileName}" />`),
            ...file.libReferenceDirectives.map(reference => `/// <reference lib="${reference.fileName}" />`),
        ]));

        const imports = entities.flatMap(({ target, name }) => target.kind === "external" ? [{ module: target.module, line: printImport(target, name) }] : [])
            .sort((a, b) => compare(a.module, b.module))
            .map(({ line }) => line);

        const blocks = [
            [...references].join("\n"),
            imports.join("\n"),
            ...entities.flatMap(entity => this.printEntity(entity)),
            [...this.stars].map(([module, { typeOnly }]) => `export ${typeOnly ? "type " : ""}* from '${module}';`).join("\n"),
            ...this.augmentations.map(statement => this.text(statement, statement.getStart())),
            "export { }",
        ];

        return blocks.filter(block => block !== "").join("\n\n").replace(/\r\n/g, "\n") + "\n";
    }

    private printEntity(entity: Entity) {
        const { target, name } = entity;
        const isTypeExport = (typeOnly: boolean) => typeOnly && !(target.kind === "local" && !target.value);

        const own = entity.exports.get(name);
        const inline = target.kind !== "external" && !!own && !isTypeExport(own.typeOnly);
        const head = inline ? "export declare " : "declare ";

        const blocks = new Array<string>();
        if (target.kind === "local")
        {
            blocks.push(...target.declarations.map(declaration => this.printDeclaration(declaration, head, name)));
        }
        else if (target.kind === "namespace")
        {
            const members = [...entity.members].map(([as, member]) => `        ${rename(member.name, as)}`);
            blocks.push(members.length === 0
                ? `${head}namespace ${name} { }`
                : `${head}namespace ${name} {\n    export {\n${members.join(",\n")}\n    }\n}`);
        }

        for (const [as, { typeOnly }] of entity.exports)
        {
            if (inline && as === name) continue;
            blocks.push(`export ${isTypeExport(typeOnly) ? "type " : ""}{ ${rename(name, as)} }`);
        }

        return blocks;
    }

    private printDeclaration(declaration: ts.Declaration, head: string, name: string) {
        const doc = ts.getJSDocCommentsAndTags(declaration).filter(ts.isJSDoc).at(-1);
        const comment = doc ? getDocText(doc) + "\n" : "";

        if (ts.isVariableDeclaration(declaration))
        {
            const { flags } = declaration.parent;
            const keyword = flags & ts.NodeFlags.Const ? "const" : flags & ts.NodeFlags.Let ? "let" : "var";
            return `${comment}${head}${keyword} ${this.text(declaration, declaration.getStart())};`;
        }

        const modifiers = declaration.getModifiers() ?? [];
        const kept = modifiers.filter(modifier => !DROPPED_MODIFIERS.has(modifier.kind)).map(modifier => modifier.getText() + " ").join("");
        let body = this.text(declaration, modifiers.at(-1)?.end ?? declaration.getStart()).trimStart();

        // `export default function (): void`
        if (!ts.getNameOfDeclaration(declaration)) body = body.replace(/^(function|class)\s*/, (_, keyword) => `${keyword} ${name}${keyword === "class" ? " " : ""}`);

        return `${comment}${head}${kept}${body}`;
    }

    /** Source text of `node` from `start`, with every marked name replaced by the one its entity got. */
    private text(node: ts.Node, start: number) {
        const file = node.getSourceFile();
        const edits = (this.edits.get(file) ?? [])
            .filter(edit => edit.start >= start && edit.end <= node.end)
            .sort((a, b) => a.start - b.start);

        let text = "";
        let at = start;
        for (const { start, end, entity, as } of edits)
        {
            text += file.text.slice(at, start) + (as ? rename(entity.name, as) : entity.name);
            at = end;
        }
        return text + file.text.slice(at, node.end);
    }
}

/** What is after `from` in the import or export `node` is part of. */
function moduleOf(node: ts.Node) {
    for (let parent = node.parent; parent; parent = parent.parent)
    {
        if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) return parent.moduleSpecifier;
    }
}

/** The same for a target in every program that reads the same files. */
function keyOf(target: Target) {
    if (target.kind === "external") return `external ${target.module} ${target.name}`;
    if (target.kind === "namespace") return `namespace ${target.file.fileName}`;
    const [declaration] = target.declarations;
    return `local ${declaration.getSourceFile().fileName} ${declaration.pos}`;
}

function compare(a: string, b: string) {
    return a < b ? -1 : a > b ? 1 : 0;
}

function rename(name: string, as: string) {
    return name === as ? name : `${name} as ${as}`;
}

function printImport(target: Target & { kind: "external" }, name: string) {
    const what = target.name === "default" ? name
        : target.name === "*" ? `* as ${name}`
            : `{ ${rename(target.name, name)} }`;
    return `import ${target.typeOnly ? "type " : ""}${what} from '${target.module}';`;
}
