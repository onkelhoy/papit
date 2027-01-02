// npm run bench [-- <filter>]
// Measures the built packages, so run `npm run build` first. Every case gets its own process:
// in a shared one the engine optimises a method for whatever ran before it.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cases } from "./cases.mjs";

const ROUNDS = 7;
/** milliseconds per round */
const ROUND_TIME = 40;

const time = (run, n) => {
    const start = performance.now();
    const result = run(n);
    return { ms: performance.now() - start, result };
};

async function measure(name) {
    const run = await cases[name]();

    // warm up, and find how many operations fill a round
    let n = 1;
    while (time(run, n).ms < ROUND_TIME) n *= 2;

    let best = Infinity;
    for (let i = 0; i < ROUNDS; i++) best = Math.min(best, time(run, n).ms);
    console.log((best * 1e6 / n).toFixed(1));
}

const [flag, value] = process.argv.slice(2);
if (flag === "--case")
{
    await measure(value);
}
else
{
    const file = fileURLToPath(import.meta.url);
    console.log("time per operation, lower is better\n");
    for (const name of Object.keys(cases).filter(name => name.includes(flag ?? "")))
    {
        const ns = Number(execFileSync(process.execPath, [file, "--case", name], { encoding: "utf8" }));
        const [value, unit] = ns < 1e5 ? [ns, "ns"] : [ns / 1e6, "ms"];
        console.log(name.padEnd(30), value.toFixed(1).padStart(8), unit);
    }
}
