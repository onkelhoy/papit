export type Emoji = {
    emoji: string;
    /** Its Unicode name, like "grinning face". */
    name: string;
    /** Other words for it, separated by spaces. */
    keywords: string;
};
export type EmojiGroup = { id: string; emojis: Emoji[] };

let loading: Promise<EmojiGroup[]> | undefined;

/** All emoji by group. They're loaded once, the first time someone asks. */
export function loadEmoji(): Promise<EmojiGroup[]> {
    // its own entry in package.json, that's what makes it a file of its own
    loading ??= import("../../emoji")
        .then(({ default: groups }) => groups.map(([id, emojis]) => ({ id, emojis: emojis.map(([emoji, name, keywords = ""]) => ({ emoji, name, keywords })) })));
    // so it can be tried again
    loading.catch(() => { loading = undefined; });
    return loading;
}

/** Best match first: the name starts with it, a word in the name does, a keyword does, or it's anywhere. */
export function searchEmoji(groups: EmojiGroup[], query: string, limit = Infinity): Emoji[] {
    const wanted = query.trim().toLowerCase().replace(/_/g, " ");
    if (!wanted) return [];

    const ranked: Emoji[][] = [[], [], [], []];
    for (const entry of groups.flatMap(group => group.emojis))
    {
        const name = entry.name.toLowerCase();
        if (name.startsWith(wanted)) ranked[0].push(entry);
        else if (name.includes(` ${wanted}`)) ranked[1].push(entry);
        else if (` ${entry.keywords}`.includes(` ${wanted}`)) ranked[2].push(entry);
        else if (name.includes(wanted) || entry.keywords.includes(wanted)) ranked[3].push(entry);
    }
    return ranked.flat().slice(0, limit);
}
