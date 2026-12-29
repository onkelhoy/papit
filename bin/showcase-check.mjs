// npm run showcase:check: opens every page of ./showcase the way GitHub Pages serves it
// (below /<base>/, html with a charset) and fails on empty pages, script errors and missing files
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve("showcase");
const TABS = ["showcase", "docs", "interactive", "assets", "translations"];
const TYPES = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".md": "text/markdown",
    ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".wasm": "application/wasm",
};
const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.split("=")[1];
const base = `/${(arg("base") ?? "/").replace(/^\/|\/$/g, "")}/`.replace("//", "/");
const only = arg("only");

const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    let file = path.join(ROOT, decodeURIComponent(pathname).slice(base.length));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!pathname.startsWith(base) || !file.startsWith(ROOT) || !fs.existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf-8"));
const queue = ["", ...(manifest.introduction ? ["overview"] : []), ...(manifest.about ? ["about"] : []), "docs", "translations", ...manifest.packages.flatMap(entry => [...new Set([...entry.tabs, ...entry.views])].map(page => `${entry.url}/${page}`))]
    .filter(url => !only || url.includes(only));
const total = queue.length;
const failed = [];

// runs in the page: whether the current page has content yet
function hasContent(isTab) {
    const main = document.querySelector("pap-showcase")?.shadowRoot?.querySelector("main");
    if (!main || main.querySelector("[part=not-found]")) return false;
    const frame = main.querySelector("iframe");
    if (frame) return !!frame.contentDocument?.body?.innerHTML.trim();
    const router = main.querySelector("pap-router");
    if (!router.hidden) return !!router.body?.childElementCount;
    const page = main.querySelector("[data-page], pap-markdown");
    return page ? !!page.shadowRoot?.querySelector("h1, h2, li, section, td") : isTab;
}

async function check(browser, url) {
    const page = await browser.newPage();
    const problems = new Set();
    page.on("pageerror", error => problems.add(error.message.split("\n")[0]));
    page.on("response", response => {
        if (response.status() >= 400 && response.url().startsWith(origin)) problems.add(`${response.status()} ${response.url().slice(origin.length)}`);
    });

    try
    {
        await page.goto(`${origin}${base}#/${url}`);
        await page.waitForFunction(hasContent, TABS.includes(url.split("/").at(-1)), { timeout: 10_000 });
        await page.waitForTimeout(400); // scripts of the page itself
    }
    catch { problems.add("empty page") }

    await page.close();
    if (problems.size > 0) failed.push({ url, problems: [...problems] });
}

const browser = await chromium.launch();
await Promise.all(Array.from({ length: 8 }, async () => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) await check(browser, url);
}));
await browser.close();
server.closeAllConnections();
server.close();

for (const { url, problems } of failed) console.error(`✘ #/${url}\n    ${problems.join("\n    ")}`);
console.log(`showcase: ${total - failed.length} of ${total} pages ok`);
process.exitCode = failed.length > 0 ? 1 : 0;
