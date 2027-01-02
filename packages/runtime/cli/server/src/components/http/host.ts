import net from "node:net";
import { Arguments } from "@papit/arguments";

/** Where to listen: this machine only, `--host` for every interface or `--host=<address>` for one. */
export function getHost() {
    return Arguments.has("host") ? Arguments.string("host") : "localhost";
}

/**
 * True when a `Host` header names this server. A page elsewhere can point its own domain at
 * this machine (DNS rebinding), and only the name gives that away: an IP address can't be rebound.
 */
export function isAllowedHost(header: string | undefined) {
    if (!header) return true; // browsers always send one

    let hostname: string;
    try { hostname = new URL("http://" + header).hostname.replace(/^\[|\]$/g, "") }
    catch { return false }

    if (hostname === "localhost" || hostname.endsWith(".localhost") || net.isIP(hostname)) return true;
    return [Arguments.string("host"), ...(Arguments.get("allow-host") ?? [])].includes(hostname);
}
