import type { State } from "./model/types";

export type EditorMode = "auto" | "fixed";
export type EditorView = "rich" | "markdown";
/** What Enter does. With `send` it's Shift+Enter that makes a new line. */
export type EditorEnter = "newline" | "send";
/** `""` is a bare `scalable` attribute and means `true`. */
export type EditorScalable = boolean | "x" | "y" | "true" | "false" | "";

/** Something the editor can do, called with `editor.run(name, ...args)`. */
export type Command = {
    /** Gets the document and returns the next one. Return nothing when there's nothing to change. */
    run: (state: State, ...args: any[]) => State | null | void;
    /** Whether it applies to the selection, shown as a pressed button. */
    active?: (state: State) => boolean;
    /** Whether it can run now, always by default. */
    can?: (state: State) => boolean;
    /** Shortcut like `Mod+Shift+X`. Mod is Cmd on Apple devices and Ctrl elsewhere. */
    key?: string;
};

/** `detail` of the `send` event. */
export type SendEvent = { value: string };
