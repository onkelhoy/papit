/** `detail` of `send`: the text as markdown, and the files that go with it. One of them can be empty. */
export type ChatSendEvent = { value: string; files: File[] };
/** `detail` of `attach`, before the files are added. */
export type AttachEvent = { files: File[] };
export type EmojiEvent = { emoji: string };
export type GifEvent = { gif: Gif };

export type Gif = {
    id: string;
    url: string;
    /** A picture that doesn't move, shown while GIFs are paused. */
    still?: string;
    width: number;
    height: number;
    /** What's on it, used as its name. */
    title: string;
};

/** Where GIFs come from. `giphy(key)` makes one, or ask your own server. */
export type GifSource = {
    /** Gets what was typed, an empty text asks for what's popular. */
    search: (query: string, signal: AbortSignal) => Promise<Gif[]>;
    /** Shown under the results, most services require it. */
    credit?: { text: string; href: string };
};
