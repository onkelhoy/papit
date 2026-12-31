import { HtmlToken } from "@papit/lexer";

import Node from "./node";
import { DOMTokenList } from "./utility";
import type Document from "./document";
import type DocumentType from "./document-type";

import { Builder } from "../util";
import { Query } from "../query";
import type { Query as SelectorPart } from "../query/parser";

const VOID_ELEMENTS = new Set(['meta', 'link', 'br', 'hr', 'img', 'input', 'area', 'base', 'col', 'embed', 'param', 'source', 'track', 'wbr'])
export default class Element extends Node {
    public constructor(ownerDocument?: Document, tagName = "") {
        super(ownerDocument);
        this.nodeType = Node.ELEMENT_NODE;
        this._tagName = tagName;
    }

    private _children: Element[] | null = null;
    get children() {
        if (this._children === null || this._dirty.has("children"))
        {
            this._dirty.delete("children");
            this._children = Array.from(this._childNodes).filter(node => node instanceof Element)
        }

        return this._children;
    }

    get previousElementSibling(): Element | null {
        if (!this.parentElement) return null;
        const children = this.parentElement.children;
        return children[children.indexOf(this) - 1] ?? null;
    }
    get nextElementSibling(): Element | null {
        if (!this.parentElement) return null;
        const children = this.parentElement.children;
        return children[children.indexOf(this) + 1] ?? null;
    }

    get firstElementChild(): Element | null { return this.children[0] ?? null }
    get lastElementChild(): Element | null { return this.children[this.children.length - 1] ?? null }

    get className() {
        const value = this._attributes.get("class");
        if (typeof value === "string") return value;
        return "";
    }
    set className(value: string) {
        this.setAttribute("class", value)
        this._classList = null;
    }

    private _classList: DOMTokenList | null = null;
    get classList() {
        if (!this._classList) 
        {
            this._classList = new DOMTokenList(this.className.split(" "));
            this._classList.addEventListener("change", () => {
                this.setAttribute("class", Array.from(this._classList ?? []).join(" "));
            });
        }
        return this._classList;
    }

    get tagName() { return this._tagName ?? "" }
    private _tagName: string | null = null;
    set tagName(value: string) { this._tagName = value }

    get innerHTML() {
        if (!this._innerHTML || this._dirty.has("innerHTML"))
        {
            this._innerHTML = this._childNodes.length === 0 ? this.textContent : this._childNodes.map(child => {
                if (child instanceof Element) return child.outerHTML;
                if (child.nodeType === Node.COMMENT_NODE) return `<!-- ${child.textContent} -->`
                if (child.nodeType === Node.DOCUMENT_TYPE_NODE) return `<!DOCTYPE ${(child as DocumentType).name}>`

                return child.textContent
            }).join("");

            this._dirty.delete("innerHTML");
        }
        return this._innerHTML;
    }
    private _innerHTML: string | null = null;
    set innerHTML(value: string) {
        this._innerHTML = value;
        this._dirty.delete("innerHTML");
        this.dirty("innerHTML");
        this.setHTML(value);
    }

    get outerHTML(): string {
        if (!this._outerHTML || this._dirty.has("outerHTML"))
        {
            const attributes = Array
                .from(this._attributes.keys())
                .sort((a, b) => {
                    if (a === "id") return -1;  // id comes first
                    if (b === "id") return 1;   // id comes first
                    if (a === "class") return -1;  // class comes second
                    if (b === "class") return 1;   // class comes second
                    return 0;  // keep original order for other attributes
                })
                .map(key => this._attributes.get(key) === true ? key : `${key}="${this._attributes.get(key)}"`);
            this._outerHTML = `<${this.tagName}${attributes.length ? " " + attributes.join(" ") : ""}`;
            this._dirty.delete("outerHTML");
        }


        return `${this._outerHTML}${(!VOID_ELEMENTS.has(this.tagName) || this.innerHTML || this.tagName === "script" || this.tagName.includes("-")) ? `>${this.innerHTML ?? ""}</${this.tagName}>` : " />"}`;
        // return `${this._outerHTML}${(this.innerHTML || this.tagName === "script" || this.tagName.includes("-")) ? `>${this.innerHTML ?? ""}</${this.tagName}>` : " />"}`;
    }
    private _outerHTML: string | null = null;

    get id(): string {
        const value = this._attributes.get("id");
        if (typeof value === "string") return value;
        return "";
    }
    set id(value: string) { this.setAttribute("id", value) }

    get attributes(): Map<string, string | true> { return new Map(this._attributes) };
    private _attributes = new Map<string, string | true>();
    protected set attributes(attributes: Record<string, string | true>) {
        this._attributes = new Map();
        for (const key in attributes)
        {
            this._attributes.set(key, attributes[key]);
        }
        this.dirty("innerHTML");
    }

    // expose tokens for whatever reason
    private _tokens: HtmlToken[] = [];
    get tokens() { return this._tokens }

    setHTML(value: string) {
        for (const child of [...this._childNodes]) this.removeChild(child);
        this._tokens = Builder(this, value);
        this._outerHTML = null;
    }
    getAttribute(name: string) {
        return this._attributes.get(name);
    }
    hasAttribute(name: string) {
        return this._attributes.has(name);
    }
    setAttribute(name: string, value?: string) {
        this._attributes.set(name, value ? value : true);
        this._outerHTML = null;
        this._outerHTML = null;
        this.dirty("innerHTML");
    }
    toggleAttribute(name: string) {
        if (this._attributes.has(name)) return this._attributes.delete(name);
        this._attributes.set(name, true);
        this._outerHTML = null;
        this.dirty("innerHTML");
        return true;
    }
    removeAttribute(name: string) {
        this._outerHTML = null;
        this.dirty("innerHTML");
        return this._attributes.delete(name);
    }
    matches(selector: string): boolean {
        return Element.matchesAll(this, Element.getQuery("matches", selector));
    }
    querySelector(selector: string): Element | null {
        return Element.find(this, Element.getQuery("querySelector", selector));
    }
    querySelectorAll(selector: string): Element[] {
        const matches: Element[] = [];
        Element.find(this, Element.getQuery("querySelectorAll", selector), matches);
        return matches;
    }
    closest(selector: string): Element | null {
        const queries = Element.getQuery("closest", selector);

        let current: Element | null = this;
        while (current && !Element.matchesAll(current, queries)) current = current.parentElement;

        return current;
    }

    private static getQuery(name: string, selector: string): SelectorPart[] {
        const queries = Query(selector);
        if (queries.length === 0) throw new SyntaxError(`Failed to execute '${name}' on 'Element': The provided selector is empty.`);

        return queries;
    }
    private static matches(elm: Element, query: SelectorPart): boolean {
        if (query.tag && elm.tagName !== query.tag) return false;

        if (query.id && elm.id !== query.id) return false;

        if (query.class && !query.class.every(className => elm.classList.contains(className))) return false;

        if (query.attribute)
        {
            const value = elm.getAttribute(query.attribute.name);
            if (!value) return false;

            const qvalue = query.attribute.value;
            if (qvalue !== true && qvalue !== value) return false;
        }

        if (query.text && !elm.textContent?.startsWith(query.text)) return false;

        return true;
    }

    // the last part has to match the element itself, the parts before it are searched outward from there
    private static matchesAll(element: Element, queries: SelectorPart[], index = queries.length - 1): boolean {
        if (!Element.matches(element, queries[index])) return false;
        if (index === 0) return true;

        const relation = queries[index - 1].relation;
        if (relation === "sibling")
        {
            const previous = element.previousElementSibling;
            return previous !== null && Element.matchesAll(previous, queries, index - 1);
        }

        let parent = element.parentElement;
        if (relation === "child") return parent !== null && Element.matchesAll(parent, queries, index - 1);

        while (parent)
        {
            if (Element.matchesAll(parent, queries, index - 1)) return true;
            parent = parent.parentElement;
        }

        return false;
    }

    // in document order: the first match, or every match when there is a list to collect them in
    private static find(root: Element, queries: SelectorPart[], matches?: Element[]): Element | null {
        for (const child of root.children)
        {
            if (Element.matchesAll(child, queries))
            {
                if (!matches) return child;
                matches.push(child);
            }

            const match = Element.find(child, queries, matches);
            if (match) return match;
        }

        return null;
    }
}
