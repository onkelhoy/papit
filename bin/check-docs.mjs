import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CATALOG = ".claude/CATALOG.md";
const REPO = /^https:\/\/github\.com\/onkelhoy\/papit\/(?:tree|blob)\/main\//;
// projects the scaffolder and the tests copy, not packages of this repo
const IGNORE = /(^|\/)(tests|asset|views)\//;

const files = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf-8" })
    .split("\n")
    .filter(file => file && !IGNORE.test(file) && fs.existsSync(file));

const problems = [];

function read(file) {
    return fs.readFileSync(file, "utf-8");
}

function withoutCode(markdown) {
    return markdown.replace(/^( *)(```|~~~)[\s\S]*?^\1\2/gm, "").replace(/`[^`\n]*`/g, "");
}

// the ids GitHub gives headings
function anchors(file) {
    const seen = new Map();
    const body = read(file).replace(/^( *)(```|~~~)[\s\S]*?^\1\2/gm, "");

    return new Set([...body.matchAll(/^#{1,6} +(.+?) *#*$/gm)].map(([, text]) => {
        const slug = text
            .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\p{M} _-]/gu, "")
            .replace(/ /g, "-");
        const count = seen.get(slug) ?? 0;
        seen.set(slug, count + 1);
        return count === 0 ? slug : `${slug}-${count}`;
    }));
}

function checkLinks(file) {
    const body = withoutCode(read(file));
    const links = [...body.matchAll(/\]\(<?([^)\s>]+)>?(?: +"[^"]*")?\)/g), ...body.matchAll(/^\[[^\]]+\]: +(\S+)/gm)];

    for (const [, link] of links)
    {
        const inRepo = REPO.test(link);
        if (!inRepo && /^([a-z][a-z+.-]*:|\/\/)/i.test(link)) continue;

        const [location, anchor] = decodeURIComponent(link.replace(REPO, "")).split("#");
        const target = location === "" && !inRepo ? file : path.join(inRepo ? "." : path.dirname(file), location);

        if (!fs.existsSync(target)) problems.push(`${file}: dead link ${link}`);
        else if (anchor && target.endsWith(".md") && !anchors(target).has(anchor)) problems.push(`${file}: no heading for ${link}`);
    }
}

function checkPackage(file, catalog) {
    const { name, description } = JSON.parse(read(file));
    const readme = path.join(path.dirname(file), "README.md");

    if (!description) problems.push(`${file}: no description`);
    if (!catalog.includes(`\`${name.replace("@papit/", "")}\``)) problems.push(`${CATALOG}: ${name} is missing`);
    if (!fs.existsSync(readme)) return problems.push(`${readme}: missing`);

    const [title, intro] = read(readme).split("\n").filter(line => line.trim() !== "");
    if (title !== `# ${name}`) problems.push(`${readme}: the title should be "# ${name}"`);
    if (description && intro !== description) problems.push(`${readme}: the first paragraph differs from the package.json description`);
}

const catalog = read(CATALOG);
const markdown = files.filter(file => file.endsWith(".md"));
const packages = files.filter(file => /^packages\/.*package\.json$/.test(file));

markdown.forEach(checkLinks);
packages.forEach(file => checkPackage(file, catalog));

if (problems.length > 0)
{
    console.error(`${problems.length} problems in the docs:\n${problems.join("\n")}`);
    process.exit(1);
}

console.log(`docs are fine: ${markdown.length} files, ${packages.length} packages`);
