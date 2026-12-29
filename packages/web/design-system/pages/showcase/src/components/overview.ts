// system
import { CustomElement, html, property } from "@papit/web-component";

// local
import sheet from "./overview.css" with { type: "css" };
import "@papit/icon";
import { iconOf, nameOf, titleOf } from "../label";
import { href } from "../route";
import type { ShowcaseEntry, ShowcaseTreeNode } from "../types";

/** Packages below a node, however deep. */
function leaves(node: ShowcaseTreeNode): ShowcaseTreeNode[] {
    return node.package ? [node] : node.children.flatMap(leaves);
}

/**
 * Cards for every package below a group, one section per folder.
 *
 * @element pap-showcase-overview
 */
export class ShowcaseOverview extends CustomElement {
    static sheet = sheet;

    /** The folders to list. */
    @property({ type: Array, attribute: false, rerender: true }) nodes: ShowcaseTreeNode[] = [];
    @property({ type: Array, attribute: false, rerender: true }) packages: ShowcaseEntry[] = [];

    private renderCard(node: ShowcaseTreeNode) {
        const entry = this.packages.find(entry => entry.name === node.package);
        if (!entry) return null;
        return html`
            <li><a href="${href(entry.url)}">
                <strong>${nameOf(entry)}</strong>
                <span>${entry.description}</span>
            </a></li>
        `;
    }

    render() {
        // packages directly in the group come without a heading of their own
        const direct = this.nodes.filter(node => node.package);
        // a folder of nothing but folders is shown as those
        const folders = this.nodes
            .filter(node => !node.package)
            .flatMap(node => node.children.every(child => !child.package) ? node.children : [node]);

        return html`
            ${direct.length > 0 ? html`<ul>${direct.map(node => this.renderCard(node))}</ul>` : ""}
            ${folders.map(folder => html`
                <section aria-labelledby="${folder.path}">
                    <h2 id="${folder.path}"><pap-icon aria-hidden="true" name="${iconOf(folder.name)}"></pap-icon><a href="${href(folder.path)}">${titleOf(folder.name)}</a></h2>
                    <ul>${leaves(folder).map(node => this.renderCard(node))}</ul>
                </section>
            `)}
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "pap-showcase-overview": ShowcaseOverview;
    }
}
