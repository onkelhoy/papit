import type { State } from "./model/types";

const LIMIT = 200;
const PAUSE = 1000;

/** Undo and redo. Typing in one go is one step. */
export class History {
    private past: State[] = [];
    private future: State[] = [];
    private kind = "";
    private time = 0;

    /** Call before a change, with the state it starts from. Changes of the same `kind` in a row are one step. */
    push(state: State, kind = "") {
        const now = Date.now();
        const joins = kind !== "" && kind === this.kind && now - this.time < PAUSE;
        this.kind = kind;
        this.time = now;
        this.future = [];
        if (joins) return;
        this.past.push(state);
        if (this.past.length > LIMIT) this.past.shift();
    }

    /** The next change starts a new step, after moving the caret for example. */
    cut() {
        this.kind = "";
    }

    undo(state: State): State | null {
        return this.move(this.past, this.future, state);
    }

    redo(state: State): State | null {
        return this.move(this.future, this.past, state);
    }

    get canUndo() { return this.past.length > 0; }
    get canRedo() { return this.future.length > 0; }

    clear() {
        this.past = [];
        this.future = [];
        this.cut();
    }

    private move(from: State[], to: State[], state: State) {
        const next = from.pop();
        if (!next) return null;
        to.push(state);
        this.cut();
        return next;
    }
}
