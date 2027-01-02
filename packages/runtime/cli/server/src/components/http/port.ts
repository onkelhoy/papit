import net from "node:net";
import { Terminal } from "@papit/terminal";

function isPortFree(port: number, host?: string): Promise<boolean> {
    return new Promise(resolve => {
        const tester = net
            .createServer()
            .once("error", () => resolve(false))
            .once("listening", () => {
                tester.close(() => resolve(true));
            })
            .listen(port, host);
    });
}

/** The first free port from `start`. It has to be free on every interface too, or another server would answer some requests. */
export async function getPort(
    start: number,
    host?: string,
    maxAttempts = 20
): Promise<number> {
    for (let i = 0; i < maxAttempts; i++)
    {
        const port = start + i;
        if (await isPortFree(port, "0.0.0.0") && await isPortFree(port, host)) return port;
    }

    Terminal.error(`No free ports found in range [${start}, ${start + maxAttempts}]`);
    process.exit(1);
}
