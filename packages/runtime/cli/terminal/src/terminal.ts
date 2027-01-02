// import statements 
import { spawn } from "node:child_process";

import type { SpawnOptions } from "./types";
import { prompt } from "./methods/prompt";
import { option } from "./methods/option";
import { Colors } from "./color";

const originalStdoutWrite = process.stdout.write.bind(process.stdout);
// const originalStderrWrite = process.stderr.write.bind(process.stderr);

process.stdout.write = (chunk: any, encoding?: any, cb?: any) => {
    Terminal.track(chunk.toString());
    return originalStdoutWrite(chunk, encoding, cb);
};

process.stdout.write = (chunk: any, encoding?: any, cb?: any) => {
    Terminal.track(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk));
    return originalStdoutWrite(chunk, encoding, cb);
};

process.on("unhandledRejection", (reason) => {
    Terminal.error("unhandled rejection:", reason);
    process.exit(1);
});

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/**
 * Static toolbox for CLI output: semantic logging, colours (from `Colors`), spinners,
 * prompts and shell commands. Importing it wraps `process.stdout.write` to count lines
 * and installs an `unhandledRejection` handler that exits with code 1.
 */
export class Terminal extends Colors {

    /** Newlines written to stdout so far; drives `clear` and sessions. */
    static lines: number = 0;
    static session: number | null = null;

    /**
     * Spinner on the current line, redrawn every `duration` ms.
     * Without a TTY nothing is printed and `close`/`update` are no-ops.
     */
    static loading(text = "Loading", duration = 80, callback?: (frame: number) => void) {

        if (!process.stdout.isTTY)
        {
            return {
                close: () => null,
                update: () => null,
            }
        }

        let frame = 0;
        let active = true;
        let interval: NodeJS.Timeout | undefined;
        let label = text;

        const close = () => {
            if (!active) return;
            active = false;

            clearInterval(interval);

            // Clear spinner line completely
            process.stdout.write("\x1b[2K\r");
        }
        const update = (text: string) => {
            label = text;
        }
        const render = () => {
            const icon = SPINNER_FRAMES[frame % SPINNER_FRAMES.length];
            frame++;

            callback?.(frame);

            // Clear line + carriage return
            process.stdout.write("\x1b[2K\r");
            process.stdout.write(`${icon} ${label}`);
        };

        if (!process.stdout.isTTY)
        {
            this.printLine(`${label}...`);
        }
        else 
        {
            interval = setInterval(render, duration);
            render();
        }

        return { close, update };
    }

    static write(...values: any[]) {
        this.printLine(this.getString(" ", values));
    }

    /** Prints `● success` and the values to stderr. `info`, `warn` and `error` work the same way. */
    static success(...values: any[]) {
        this.semantic(this.green("● success "), values);
    }

    static info(...values: any[]) {
        this.semantic(this.blue("● info "), values);
    }

    static warn(...values: any[]) {
        this.semantic(this.yellow("● warn "), values);
    }

    static error(...values: any[]) {
        this.semantic(this.red("● error "), values);
    }

    private static semantic(prefix: string, values: any[]) {
        let value = this.getString(" ", values);
        const match = value.match(/^(\n)*/);

        let leading = "";
        if (match)
        {
            leading = match[0];
            value = value.slice(Math.max(0, leading.length * 2 - 1));
        }

        this.printLine(`${leading}${prefix}${value}`, "error");
    }
    /** Writes `value` as is to stdout, or to stderr when `type` is `"error"`. */
    static print(value: string, type: "info" | "error" = "info") {
        if (type === "error")
        {
            process.stderr.write(value);
        }
        else 
        {
            process.stdout.write(value);
        }
    }

    static track(value: string) {
        // Count newlines in the string
        const newlineCount = (value.match(/\n/g) || []).length;
        this.lines += newlineCount;
    }

    static printLine(value: string = "", type: "info" | "error" = "info") {
        this.print(value + "\n", type);
    }

    /** Erases stdout lines from `end` (default: `lines`) back up to `start`. */
    static clear(start: number = 0, end?: number) {
        const e = end ?? this.lines;
        this.lines = start;

        for (let i = start; i < e; i++)
        {
            process.stdout.write('\x1b[2K'); // clear entire line
            process.stdout.write('\x1b[1A'); // move cursor up one line
        }

        process.stdout.write('\x1b[2K');
        process.stdout.write('\r');
    }

    /** Runs `callback` with stdout swallowed and returns its result. */
    static async surpress<T = any>(callback: () => Promise<T>): Promise<T> {
        const originalWrite = process.stdout.write;
        process.stdout.write = () => true; // swallow all stdout

        let ans: T;
        try
        {
            ans = await callback();
        }
        finally
        {
            process.stdout.write = originalWrite;
            return ans!;
        }
    }

    /** Runs `callback`, then erases everything it printed to stdout. */
    static async sessionBlock<T = any>(callback: (session: number) => Promise<T>): Promise<T> {
        const previousSession = this.session;
        const session = this.createSession();
        const ans = await callback(session);
        this.clearSession();
        this.session = previousSession;

        return ans;
    }

    static createSession() {
        this.session = this.lines;

        return this.session;
    }

    static closeSession() {
        this.session = null;
    }

    static clearSession(session?: number) {
        const index = session ?? this.session;
        if (index === null) return;

        this.clear(index);
        this.closeSession();

        this.createSession();
    }

    /**
     * Free text input with Tab path completion relative to `cwd`.
     * Resolves to `{ input, path }`, where `path` is `input` resolved against `process.cwd()`.
     * Ctrl+C / Ctrl+D exits the process.
     */
    static prompt(promptText: string, inline?: boolean, cwd?: string) {
        return prompt(Terminal, promptText, inline, cwd);
    }

    /**
     * Single choice from a list (↑/↓ or Tab to move, Enter or Space to pick).
     * A `string[][]` is rendered as groups; `index` counts across the flattened list.
     */
    static async option(options: string[] | string[][], promptText = "↑↓ select • Enter confirm", currentMarker = "●", defaultMarker = "◯") {
        return this.sessionBlock(async () => await option(Terminal, options, promptText, currentMarker, defaultMarker));
    }

    /** Yes/no choice; `defaultValue` decides which answer is listed first. */
    static async confirm(question: string, defaultValue = false) {
        const options = defaultValue ? ["yes", "no"] : ["no", "yes"];

        const answer = await this.option(options, question);

        return defaultValue ? answer.index === 0 : answer.index === 1;
    }

    /**
     * Runs a shell command, or a program when `args` is given; resolves on exit code 0, rejects with stderr (or stdout) otherwise.
     * @throws {Error} on a non-zero exit
     */
    static execute(command: string, cwd: string): Promise<void>;
    static execute(command: string, cwd: string, args: string[]): Promise<void>;
    static execute(command: string, options: Partial<SpawnOptions>): Promise<void>;
    static execute(command: string, something: Partial<SpawnOptions> | string, args?: string[]) {

        let options: Partial<SpawnOptions> = {};
        if (typeof something === "string")
        {
            options.cwd = something;
            if (args) options.args = args;
        }
        else 
        {
            options = something;
        }

        return new Promise<void>((res, rej) => {
            this.spawn(command, {
                ...options,
                onClose(code, stdout, stderr) {
                    if (code === 0)
                    {
                        options.onClose?.(0, stdout, stderr);
                        return res();
                    }

                    rej(new Error(stderr || stdout || `Process exited with code ${code}`));
                },
                onError(error, stdout, stderr) {
                    rej({ error, stdout, stderr });
                },
            });
        });
    }

    /**
     * Runs `command` in a shell, or with `args` as a program that gets them as they are, and collects stdout/stderr.
     * Anything that comes from a user belongs in `args`.
     * With `CI` set, stdio is inherited, so nothing is collected and `onData` never fires.
     */
    static spawn(command: string, options: Partial<SpawnOptions>) {
        let stdout = "";
        let stderr = "";

        const child = spawn(command, options.args ?? [], {
            cwd: options.cwd,
            stdio: process.env.CI ? "inherit" : "pipe",
            // with args there is no shell, so nothing in them can become a command
            shell: !options.args,
            env: { ...process.env, ...options.env },
        });

        if (child.stdout)
        {
            child.stdout.on("data", chunk => {
                const text = chunk.toString("utf8");
                stdout += text;
                options.onData?.(text);
            });
        }

        if (child.stderr)
        {
            child.stderr.on("data", chunk => {
                const text = chunk.toString("utf8");
                stderr += text;
            });
        }

        child.on("error", error => options.onError?.(error, stdout, stderr));
        child.on("close", code => options.onClose?.(code, stdout, stderr));

        return child;
    }
}
