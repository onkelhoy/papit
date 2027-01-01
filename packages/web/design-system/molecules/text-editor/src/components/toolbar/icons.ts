import { Icon } from "@papit/icon";

// Drawn from code, so a page doesn't have to host the files
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" style="fill:none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const heading = (level: string) => svg(`<path d="M4 6v12M12 6v12M4 12h8"/>${level}`);

const ICONS: Record<string, string> = {
    bold: svg(`<path d="M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z"/>`),
    italic: svg(`<path d="M19 4h-9M14 20H5M15 4 9 20"/>`),
    strike: svg(`<path d="M16 4H9a3 3 0 0 0-2.83 4M14 12a4 4 0 0 1 0 8H6M4 12h16"/>`),
    code: svg(`<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>`),
    "heading-1": heading(`<path d="m17 12 3-2v8"/>`),
    "heading-2": heading(`<path d="M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1"/>`),
    "heading-3": heading(`<path d="M17.5 10.5c1.7-1 3.5 0 3.5 1.5a2 2 0 0 1-2 2M17 17.5c2 1.5 4 .3 4-1.5a2 2 0 0 0-2-2"/>`),
    bullets: svg(`<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>`),
    numbers: svg(`<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>`),
    quote: svg(`<path d="M17 6H3M21 12H8M21 18H8M3 12v6"/>`),
    codeblock: svg(`<path d="m10 9-3 3 3 3M14 15l3-3-3-3"/><rect x="3" y="3" width="18" height="18" rx="2"/>`),
    rule: svg(`<path d="M4 12h16"/>`),
    indent: svg(`<path d="M21 6H3M21 12H11M21 18H11M3 10l3 3-3 3"/>`),
    outdent: svg(`<path d="M21 6H3M21 12H11M21 18H11M6 10l-3 3 3 3"/>`),
    undo: svg(`<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>`),
    redo: svg(`<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7L21 13"/>`),
    link: svg(`<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19"/>`),
    source: svg(`<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 15V9l2.5 3L11 9v6M17 9v6M15 13l2 2 2-2"/>`),
};

for (const [name, icon] of Object.entries(ICONS)) Icon.icons.set(`text-editor-${name}`, icon);

export const hasIcon = (name: string) => name in ICONS;
