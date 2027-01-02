// drawing elements only: no script, no link, no foreignObject or other way back into HTML
const ELEMENTS = new Set([
    "svg", "symbol", "g", "defs", "use", "title", "desc", "style", "switch", "view",
    "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "image",
    "text", "tspan", "textpath",
    "clippath", "mask", "pattern", "marker", "lineargradient", "radialgradient", "stop", "filter",
    "animate", "animatetransform", "animatemotion", "mpath", "set",
]);

function isSafe(element: Element) {
    const name = element.localName.toLowerCase();
    if (!ELEMENTS.has(name) && !/^fe[a-z]+$/.test(name)) return false;
    // an animation can write what the attribute check below removes
    return !/^\s*(on|(xlink:)?href)/i.test(element.getAttribute("attributeName") ?? "");
}

function isSafeAttribute({ name, value }: Attr) {
    if (/^on/i.test(name)) return false;
    if (!/(^|:)(href|src)$/i.test(name)) return true;
    return !/^(javascript:|vbscript:|data:(?!image\/))/i.test(value.replace(/[\u0000-\u0020]/g, ""));
}

/**
 * Removes everything from a parsed SVG that could run script once it's inserted as HTML.
 * Comments and CDATA go too: XML and HTML disagree on where they end.
 */
export function sanitize(root: Element) {
    for (const attribute of Array.from(root.attributes)) if (!isSafeAttribute(attribute)) root.removeAttributeNode(attribute);

    for (const node of Array.from(root.childNodes))
    {
        if (node.nodeType === Node.ELEMENT_NODE)
        {
            if (isSafe(node as Element)) sanitize(node as Element);
            else node.remove();
        }
        else if (node.nodeType === Node.CDATA_SECTION_NODE) node.replaceWith(node.ownerDocument!.createTextNode(node.textContent ?? ""));
        else if (node.nodeType !== Node.TEXT_NODE) node.parentNode!.removeChild(node);
    }
}
