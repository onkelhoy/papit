import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage } from "node:http";

import { markdown, type MarkdownBlock, type MarkdownInline } from "@papit/lexer";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (text: string) => text.replace(/[&<>"]/g, char => ESCAPES[char]);

export function isMarkdown(file: string) {
    return /\.(md|markdown)$/i.test(file);
}

/** A page opened in the browser gets the preview, a script fetching the file gets the file. */
export function wantsPreview(request: Pick<IncomingMessage, "headers">) {
    const destination = request.headers["sec-fetch-dest"];
    if (destination) return destination === "document" || destination === "iframe";
    return request.headers.accept?.includes("text/html") ?? false;
}

/** The page showing a markdown file, with a link to the raw text. `location` is shown on top. */
export function createMarkdown(text: string, location: string, serverPackageLocation: string) {
    const template = fs.readFileSync(path.join(serverPackageLocation, "asset/templates/markdown/index.html"), { encoding: "utf-8" });
    const slugs = new Map<string, number>();
    const values: Record<string, string> = {
        LOCATION: escape(location),
        CONTENT: markdown(text).map(block => renderBlock(block, slugs)).join("\n"),
    };
    return template.replace(/VARIABLE_(LOCATION|CONTENT)/g, (_, name) => values[name]);
}

function renderBlock(block: MarkdownBlock, slugs: Map<string, number>, tight = false): string {
    switch (block.type)
    {
        case "heading":
            return `<h${block.level} id="${escape(slug(textOf(block.children), slugs))}">${renderInlines(block.children)}</h${block.level}>`;
        case "paragraph":
            // a tight list item holds its text without a <p>
            return tight ? renderInlines(block.children) : `<p>${renderInlines(block.children)}</p>`;
        case "code":
            return `<pre><code${block.lang ? ` class="language-${escape(block.lang)}"` : ""}>${escape(block.text)}</code></pre>`;
        case "quote":
            return `<blockquote>${block.children.map(child => renderBlock(child, slugs)).join("")}</blockquote>`;
        case "list":
        {
            const tag = block.ordered ? "ol" : "ul";
            const items = block.items.map(item => {
                const box = item.checked === undefined ? "" : `<input type="checkbox" disabled${item.checked ? " checked" : ""}>`;
                return `<li${box ? ' class="task"' : ""}>${box}${item.children.map(child => renderBlock(child, slugs, !block.loose)).join("")}</li>`;
            });
            return `<${tag}${block.ordered && block.start !== 1 ? ` start="${block.start}"` : ""}>${items.join("")}</${tag}>`;
        }
        case "table":
        {
            const row = (cells: MarkdownInline[][], tag: "th" | "td") => `<tr>${cells.map((cell, index) =>
                `<${tag}${block.align[index] ? ` style="text-align: ${block.align[index]}"` : ""}>${renderInlines(cell)}</${tag}>`
            ).join("")}</tr>`;
            return `<div class="table"><table><thead>${row(block.head, "th")}</thead><tbody>${block.rows.map(cells => row(cells, "td")).join("")}</tbody></table></div>`;
        }
        case "rule":
            return "<hr>";
    }
}

function renderInlines(nodes: MarkdownInline[]): string {
    return nodes.map(renderInline).join("");
}

function renderInline(node: MarkdownInline): string {
    switch (node.type)
    {
        case "text":
            return escape(node.text);
        case "break":
            return "<br>";
        case "code":
            return `<code>${escape(node.text)}</code>`;
        case "image":
            if (!isAllowed(node.src)) return escape(node.alt);
            return `<img src="${escape(node.src)}" alt="${escape(node.alt)}"${titleOf(node.title)} loading="lazy">`;
        case "link":
            if (!isAllowed(node.href)) return renderInlines(node.children);
            return `<a href="${escape(node.href)}"${titleOf(node.title)}>${renderInlines(node.children)}</a>`;
        default:
            return `<${node.type}>${renderInlines(node.children)}</${node.type}>`;
    }
}

function titleOf(title?: string) {
    return title ? ` title="${escape(title)}"` : "";
}

/** http(s), mailto and relative urls, so no `javascript:`. */
function isAllowed(url: string) {
    try { return ["http:", "https:", "mailto:"].includes(new URL(url, "http://localhost").protocol) }
    catch { return false }
}

function textOf(nodes: MarkdownInline[]): string {
    return nodes.map(node => "text" in node ? node.text : "children" in node ? textOf(node.children) : "").join("");
}

// GitHub style heading ids: lowercase, spaces to dashes, repeats get -1, -2…
function slug(text: string, slugs: Map<string, number>) {
    const base = text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, "-");
    const count = slugs.get(base) ?? 0;
    slugs.set(base, count + 1);
    return count ? `${base}-${count}` : base;
}
