import fs from "node:fs";

import { getTypeScript } from "@papit/bundle-js";
import { ScriptKind } from "typescript/ast";

/** Parses one file on its own, without a program. */
export function parseFile(file: string) {
    return getTypeScript().createSourceFile(file, fs.readFileSync(file, "utf8"), { scriptKind: ScriptKind.TS }).sourceFile;
}
