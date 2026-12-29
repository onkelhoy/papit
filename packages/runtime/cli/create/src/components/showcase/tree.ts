import type { TreeNode } from "./types";

/**
 * Groups packages into a folder tree by their path (`web/design-system/atoms/button`).
 * A `group` is the folder to use instead; the package keeps its own path.
 * Folders come before packages, first those in `order`, then by name.
 */
export function buildTree(packages: { name: string; path: string; group?: string }[], order: string[] = []): TreeNode[] {
    const root: TreeNode = { name: "", path: "", children: [] };

    for (const pkg of packages)
    {
        const own = pkg.path.split("/").filter(Boolean);
        if (own.length === 0) continue;
        const segments = pkg.group ? [...pkg.group.split("/").filter(Boolean), own[own.length - 1]] : own;

        let parent = root;
        for (let i = 0; i < segments.length; i++)
        {
            const name = segments[i];
            let child = parent.children.find(node => node.name === name);
            if (!child)
            {
                child = { name, path: segments.slice(0, i + 1).join("/"), children: [] };
                parent.children.push(child);
            }
            parent = child;
        }
        parent.package = pkg.name;
        parent.path = own.join("/");
    }

    sort(root, order);
    return root.children;
}

function sort(node: TreeNode, order: string[]) {
    const rank = ({ path }: TreeNode) => {
        const index = order.indexOf(path);
        return index === -1 ? order.length : index;
    };
    node.children.sort((a, b) => {
        const aFolder = a.package ? 1 : 0;
        const bFolder = b.package ? 1 : 0;
        if (aFolder !== bFolder) return aFolder - bFolder;
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
    });
    node.children.forEach(child => sort(child, order));
}
