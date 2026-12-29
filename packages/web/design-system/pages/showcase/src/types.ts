/** A folder (group) or package (leaf) in the sidebar tree. */
export type ShowcaseTreeNode = {
    name: string;
    /** The route: a package's `url`, or the url prefix of a group. */
    path: string;
    /** Package name on package leaves; the markdown file on doc leaves. */
    package?: string;
    children: ShowcaseTreeNode[];
};

/** One package in the manifest. */
export type ShowcaseEntry = {
    name: string;
    version: string;
    description: string;
    type: string[];
    /** Path relative to `packages/`; also its folder in the site. */
    path: string;
    /** The route, e.g. `ui/button`. */
    url: string;
    /** Tabs with something to show, in order: built-in ones and `views/` folders. */
    tabs: string[];
    /** View folder names, `showcase` first. */
    views: string[];
    /** Views shown in an iframe instead of through the router. */
    frames: string[];
    /** The showcase tab is generated from `analyse.json`: a sample per option, or only the example. */
    variations: boolean | "example";
    /** `views/showcase.md` has texts and samples for the showcase tab. */
    story?: boolean;
    /** Sidebar folder, when it isn't the url's. */
    group?: string;
    readme: boolean;
    analyse: boolean;
    assets: string[];
    translations: string[];
    dependencies: string[];
};

/** The `manifest.json` written by `npm create @papit -- --showcase`. */
export type ShowcaseManifest = {
    name: string;
    version: string;
    /** Line below the name on the overview. */
    slogan?: string;
    /** `pages/introduction.md` exists: the home page, with the overview as its second tab. */
    introduction?: boolean;
    /** `pages/about.md` exists: who's behind it. */
    about?: boolean;
    /** The root package.json's description, shown on the overview. */
    description?: string;
    /** Repository web URL, shown in the footer. */
    repository?: string;
    license?: string;
    /** Brand color, `--primary` without one. */
    color?: string;
    /** Logo file, relative to the manifest. */
    logo?: string;
    /** Top folders with a sidebar section of their own, first. */
    featured?: string[];
    readme: boolean;
    /** Every language id a package ships. */
    languages?: string[];
    /** The docs folder's markdown files as a tree; leaf `package` is the file. */
    docs?: ShowcaseTreeNode[];
    tree: ShowcaseTreeNode[];
    packages: ShowcaseEntry[];
};

/** Where the hash points. */
export type ShowcaseRoute = {
    /** The package, absent on overview, documentation and unknown pages. */
    entry?: ShowcaseEntry;
    /** A folder of packages, `""` for the whole site. */
    group?: string;
    /** The tab or view shown. */
    page?: string;
    /** A documentation file (relative to `docs/`) when the hash is `#/docs/<path>`. */
    doc?: string;
    /** The hash path that didn't match anything. */
    unknown?: string;
};
