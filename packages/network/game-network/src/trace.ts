import type { Trying } from "./types";

/** How long looking up my own routes may take. */
const PROBE = 2500;

const SERVER = ["not tried", "ok", "this device is offline", "no answer", "answers, but the connection to it fails"];
const OTHERS = ["not tried", "ok", "nobody else is there", "someone is there, but can't be reached", "only players with another version are there"];
const GAME = ["not tried", "ok", "nobody knows the code", "the lookup got no answer", "found, but can't be reached", "connected, but the host doesn't answer"];
const ROUTES = ["local", "public", "strict (another public port for everyone it talks to)"];
const PUBLIC = 2, STRICT = 4;

/**
 * How far connecting got, as a code of four digits a player can read out: server, others, game, routes.
 * `1` is fine for the first three and `0` not tried. The last one adds up what this device can offer the
 * others: 1 local, 2 public, 4 strict, so 3 is local + public and 0 not looked up (or nothing at all).
 * Strict is a symmetric NAT (many mobile networks): others are told a port that only works for the STUN server.
 */
export class Trace {
    server: 0 | 1 | 2 | 3 | 4 = 0;
    others: 0 | 1 | 2 | 3 | 4 = 0;
    game: 0 | 1 | 2 | 3 | 4 | 5 = 0;
    routes = 0;
    private probing: Promise<void> | null = null;

    constructor(private rtc: RTCConfiguration) { }

    get code() {
        return `${this.server}${this.others}${this.game}${this.routes}`;
    }

    /** What a try heard about the game. */
    heard(what: Trying["heard"]) {
        this.game = what === "unknown" ? 2 : what === "silent" ? 3 : 4;
        void this.probe();
    }

    /** Which routes this device has, looked up once, when something failed. Never rejects. */
    probe(): Promise<void> {
        return this.probing ??= this.gather().catch(() => undefined);
    }

    private async gather() {
        if (typeof RTCPeerConnection === "undefined") return;
        const connection = new RTCPeerConnection(this.rtc);
        try
        {
            connection.createDataChannel("probe");
            const ports = new Map<string, number>();
            // told when it's complete: halfway it looks like a network that lets nobody in
            let routes = 0;
            await new Promise<void>((resolve, reject) => {
                setTimeout(resolve, PROBE);
                connection.addEventListener("icecandidate", ({ candidate }) => {
                    if (!candidate) return resolve();
                    if (!candidate.candidate) return;
                    if (candidate.type === "host") routes |= 1;
                    if (candidate.type !== "srflx") return;
                    routes |= PUBLIC;
                    // one socket, two STUN servers: they should have seen the same port
                    const { address, port } = candidate;
                    if (!address || !port) return;
                    if ((ports.get(address) ?? port) !== port) routes |= STRICT;
                    ports.set(address, port);
                });
                connection.setLocalDescription().catch(reject);
            });
            this.routes = routes;
        }
        finally
        {
            connection.close();
        }
    }
}

/** True when a code says this device's own network doesn't let others in easily, whoever they are. To warn a waiting host. */
export function strictNetwork(code: string) {
    const routes = Number(code[3]);
    return !!(routes & STRICT) || routes === 1;
}

/**
 * True when a code says the direct way between the players is the trouble: someone is there but can't be
 * reached, or this network doesn't let others in. The same Wi-Fi or one's hotspot gets around it, and a VPN can cause it.
 */
export function directTrouble(code: string) {
    return code[1] === "3" || code[2] === "4" || strictNetwork(code);
}

/** What a code says, a line per digit. For whoever gets it read out. */
export function explainCode(code: string): string[] {
    const [server, others, game, routes] = [...code].map(Number);
    const mine = ROUTES.filter((_, i) => routes & (1 << i));
    return [
        `server: ${SERVER[server] ?? "?"}`,
        `others: ${OTHERS[others] ?? "?"}`,
        `game: ${GAME[game] ?? "?"}`,
        `routes: ${mine.join(" + ") || "none found"}`,
    ];
}
