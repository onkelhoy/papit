import os from "node:os";

import { Terminal } from "@papit/terminal";

import type { ShowcaseSource } from "./types";

/**
 * Runs `npm run analyse` in every package that has the script, a few at a time.
 * A failing package is reported and skipped, never thrown. Returns the names that failed.
 */
export async function runAnalyse(sources: ShowcaseSource[], log = true) {
    const failed: string[] = [];
    const queue = sources.filter(source => source.packageJSON.scripts?.analyse);
    const total = queue.length;
    let started = 0;

    const worker = async () => {
        for (let source = queue.shift(); source; source = queue.shift())
        {
            if (log) Terminal.write(Terminal.dim(`analyse ${++started}/${total}`), source.name);

            try
            {
                await Terminal.execute("npm run analyse --silent", source.location);
            }
            catch (error)
            {
                failed.push(source.name);
                if (log) Terminal.warn("analyse failed for", source.name, "-", error instanceof Error ? error.message.split("\n")[0] : String(error));
            }
        }
    };

    await Promise.all(Array.from({ length: Math.min(6, os.availableParallelism()) }, worker));
    return failed;
}
