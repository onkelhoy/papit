// npm run site [-- --base=/<repo>/]: builds everything GitHub Pages gets, in packages/app/dist
//   /           the game
//   /showcase   every package of the project
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const APP = "packages/app";
const OUTPUT = `${APP}/dist`;

const base = process.argv.find(arg => arg.startsWith("--base="))?.slice("--base=".length) || "/";

function run(command, cwd) {
    const result = spawnSync(command, { stdio: "inherit", shell: true, cwd });
    if (result.status !== 0) process.exit(result.status ?? 1);
}

fs.rmSync(OUTPUT, { recursive: true, force: true });

// first, so it can't pick up files from the game's output
run(`node bin/showcase.mjs --base=${base}showcase/`);
run(`npx @papit/static --target=app --output=dist --base=${base} --info`, APP);
fs.renameSync("showcase", `${OUTPUT}/showcase`);

console.log(`\nsite ready: cd ${OUTPUT} && python3 -m http.server 8000`);
