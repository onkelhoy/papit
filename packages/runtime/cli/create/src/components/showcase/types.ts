/** The slice of a workspace package the showcase generator reads. */
export type ShowcaseSource = {
    name: string;
    /** Absolute folder of the package. */
    location: string;
    packageJSON: {
        version?: string;
        description?: string;
        scripts?: Record<string, string>;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        papit?: { type?: string | Record<string, string>; skip?: boolean; showcase?: PackageShowcase };
    };
};

/** `papit.showcase` in a package's package.json. */
export type PackageShowcase = {
    /** Tabs in order. `showcase`, `docs`, `interactive`, `assets` and `translations` are built in, any other name is a `views/` folder. */
    tabs?: string[];
    /** Views shown in an iframe instead of through the router: all, or by name. Default: every view of a game package. */
    frame?: boolean | string[];
    /** What the showcase tab generates: a sample per option, only the `"example"`, or `false` for the first view. */
    variations?: boolean | "example";
};

/** `papit.showcase` in the root package.json. */
export type RootShowcase = {
    /** Path prefix (relative to `packages/`, `*` is one folder) → url prefix, e.g. `{ "web/design-system/*": "ui" }`. */
    urls?: Record<string, string>;
    /** Path prefix → sidebar folder, in the order they're listed, e.g. `{ "web/design-system/atoms": "ui/atoms" }`. Urls stay as they are. */
    groups?: Record<string, string>;
    /** Top folders that come first, each as a sidebar section of its own. */
    featured?: string[];
    /** Brand color of the banners and the active sidebar row. */
    color?: string;
    /** Logo image, relative to the root. */
    logo?: string;
    /** Name shown in the site, the root package's without one. */
    title?: string;
    /** What search engines show, the root package's description without one. */
    description?: string;
    /** Line below the name on the home page. */
    slogan?: string;
    /** Markdown file (written like a `views/showcase.md`) for the home page, relative to the root; the overview becomes its second tab. */
    introduction?: string;
    /** Markdown file for a page about who's behind it, linked in the sidebar and footer. */
    about?: string;
};

/** Which packages end up in the showcase. */
export type SelectOptions = {
    /** Keep only these `papit.type`s. Empty keeps every type. */
    types?: string[];
    /** Skip packages without a `views/` folder. */
    viewsOnly?: boolean;
    /** Path globs relative to `packages/`; a package must match one. Empty keeps all. */
    include?: string[];
    /** Path globs relative to `packages/`; a matching package is dropped. */
    exclude?: string[];
};

/** A folder (group) or package (leaf) in the sidebar tree. */
export type TreeNode = {
    /** Folder or package folder name. */
    name: string;
    /** The route: a package's `url`, or the url prefix of a group. */
    path: string;
    /** Package name on package leaves; the markdown file (relative to the docs folder) on doc leaves. */
    package?: string;
    children: TreeNode[];
};

/** Everything the showcase page knows about one package. */
export type ShowcaseEntry = {
    name: string;
    version: string;
    description: string;
    type: string[];
    /** Path relative to `packages/`; also the folder in the site output. */
    path: string;
    /** The route, `path` shortened by the root's `papit.showcase.urls`. */
    url: string;
    /** Tabs with something to show, in order. */
    tabs: string[];
    /** View folder names, ordered by the view filter. */
    views: string[];
    /** The views shown in an iframe. */
    frames: string[];
    /** The showcase tab is generated from `analyse.json`: a sample per option, or only the example. */
    variations: boolean | "example";
    /** `views/showcase.md` exists: texts and samples for the showcase tab. */
    story: boolean;
    /** Sidebar folder, when it isn't the url's. */
    group?: string;
    readme: boolean;
    /** `analyse.json` exists and describes at least one element. */
    analyse: boolean;
    /** Files under `asset/`, relative to it. */
    assets: string[];
    /** Language ids from `asset/translations/*.json`. */
    translations: string[];
    /** Workspace package names this package depends on. */
    dependencies: string[];
};

/** The `manifest.json` written next to the site's index.html. */
export type ShowcaseManifest = {
    name: string;
    version: string;
    /** From the root's `papit.showcase`. */
    slogan?: string;
    /** `pages/introduction.md` and `pages/about.md` exist. */
    introduction?: boolean;
    about?: boolean;
    /** The root package.json's description. */
    description?: string;
    /** Repository web URL, e.g. `https://github.com/acc/repo`. */
    repository?: string;
    license?: string;
    /** From the root's `papit.showcase`. */
    color?: string;
    /** The logo's file name in the site. */
    logo?: string;
    featured: string[];
    readme: boolean;
    /** Every language id a package ships, `en` first. */
    languages: string[];
    /** Markdown files from the docs folder, as a tree; paths drop `.md`. */
    docs: TreeNode[];
    tree: TreeNode[];
    packages: ShowcaseEntry[];
};
