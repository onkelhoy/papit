import fs from "node:fs";
import path from "node:path";

const TEMPLATE = "packages/runtime/cli/create/asset/project-template";
const FILES = [
    ".github/workflows/pages.yml",
    ".github/workflows/publish.yml",
    ".github/workflows/pull-request.yml",
    ".github/workflows/update-playwright-cache.yml",
    ".github/workflows/update-snapshots.yml",
    "bin/build.mjs",
    "bin/changed.mjs",
    "bin/clean.mjs",
    "bin/publish.mjs",
    "bin/report.mjs",
    "bin/showcase.mjs",
    "bin/spawn-command.mjs",
    "bin/test.mjs",
];

// the repo installs with `npm install` for its esbuild problem, a new project uses `npm ci`
function read(file) {
    return fs.readFileSync(file, "utf-8").replace(/run: npm (install|ci).*/g, "run: npm install");
}

const different = FILES.filter(file => read(file) !== read(path.join(TEMPLATE, file)));

// a game project deploys more than the showcase, the rest of its workflow is the same
const GAME = "packages/runtime/cli/create/asset/game-project-template/.github/workflows/pages.yml";
const pages = read(".github/workflows/pages.yml")
    .replace("Builds the showcase site (npm run showcase)", "Builds the game and its showcase (npm run site)")
    .replace("name: Build the showcase", "name: Build the site")
    .replace("run: npm run showcase --", "run: npm run site --")
    .replace("path: showcase", "path: packages/app/dist");
if (pages !== read(GAME)) different.push(GAME);

if (different.length > 0)
{
    console.error(`the create templates are out of sync:\n${different.join("\n")}`);
    process.exit(1);
}
