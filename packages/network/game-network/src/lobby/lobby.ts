import { Client, ParentBootstrap, type Network as PeerNetwork } from "@papit/webrtc";

import { wait, type Config } from "../settings";
import type { Trace } from "../trace";
import type { LobbyStatus } from "../types";

/** A network as `GET /networks` and `network.invite()` give it. */
export type Info = NonNullable<ReturnType<PeerNetwork["invite"]>>;

/** One peer keeps a socket to the signal server so newcomers find the lobby; everyone else closes theirs. */
const ANCHORS = 1;
const byId = (a: Info, b: Info) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
/** Every field of `want` is the same in `info.meta`, so an older version's lobby is left alone. */
const metaMatches = (info: Info, want: Record<string, unknown> = {}) =>
    Object.entries(want).every(([key, value]) => (info.meta as Record<string, unknown> | undefined)?.[key] === value);

/**
 * The one public chord network of an app, the only thing the signal server sees. Knows nothing about games.
 *
 * - Found with `GET /networks`, the lowest id that answers wins. None: create one.
 * - A listed lobby can be asleep (its anchor is a phone that's put away): it's skipped for a while.
 * - A drifted part re-anchors after missing three beacons, so two lobbies get listed. The anchor of each
 *   looks now and then and merges into the lower id.
 * - Games are networks carried by this one (`create`/`join`), the server never sees them, and they
 *   outlive it: a lost lobby only stops newcomers until we're in one again.
 *
 * Dispatches `"status"` (`CustomEvent<LobbyStatus>`).
 */
export class Lobby extends EventTarget {
    readonly client: Client;
    network: PeerNetwork | null = null;
    status: LobbyStatus = "connecting";
    private closed = false;
    private merging = false;
    /** Out of the lobby on purpose (a guest in a game doesn't need it), `start` brings us back. */
    private parked = false;
    private starting: Promise<PeerNetwork> | null = null;
    private timer: ReturnType<typeof setInterval> | undefined;
    /** The games made or joined through us, carried again by each new lobby. */
    private carried = new Set<ParentBootstrap>();
    private watchers: ((network: PeerNetwork) => void)[] = [];
    private mergers: (() => void)[] = [];
    private early: ReturnType<typeof setTimeout>[] = [];
    /** Lobbies that didn't answer, and until when they're skipped. */
    private asleep = new Map<string, number>();

    constructor(private config: Config, private trace: Trace) {
        super();
        this.client = new Client({ url: config.signal, rtc: config.rtc, handshakeTimeout: config.timing.handshake });
    }

    /** The lobby's id now. It changes when this lobby merges into another. */
    get id() {
        return this.network?.info?.id ?? null;
    }

    get ready() {
        return !!this.network && !this.network.closed;
    }

    /** True when we keep the socket to the signal server: others find the lobby through us. */
    get anchored() {
        return !!this.network?.anchored;
    }

    /** Called with each lobby we get into, the first one and every one after a loss or a park. */
    onNetwork(watch: (network: PeerNetwork) => void) {
        this.watchers.push(watch);
        if (this.ready) watch(this.network!);
        return () => { this.watchers = this.watchers.filter(other => other !== watch); };
    }

    /** Called after our lobby merged into another: keys have new owners. */
    onMerged(merged: () => void) {
        this.mergers.push(merged);
    }

    /** Resolves once we're in a lobby. `prefer` is tried first when it's listed. */
    start(prefer?: string): Promise<PeerNetwork> {
        this.parked = false;
        if (this.ready) return Promise.resolve(this.network!);
        this.starting ??= this.run(prefer).finally(() => { this.starting = null; });
        return this.starting;
    }

    /** Leaves the lobby with a goodbye, games made through it play on. `start` comes back. */
    park() {
        if (this.closed || this.parked) return;
        this.parked = true;
        clearInterval(this.timer);
        const network = this.network;
        this.network = null;
        this.setStatus("connecting");
        network?.leave();
    }

    /** Back from the background: a lobby that died while we were frozen is found again. */
    check() {
        if (this.closed || this.parked || this.starting) return;
        if (!this.ready) void this.start().catch(() => undefined);
        // others may have met without us meanwhile: look for them now, not at the next rescan
        else void this.keepListed().then(() => this.mergeCheck());
    }

    /** A network carried by the lobby, made here. The same `id` again makes old invites work again. */
    create(draft: Parameters<Client["create"]>[0], setup: Omit<NonNullable<Parameters<Client["create"]>[1]>, "bootstrap"> = {}, id: string = crypto.randomUUID()) {
        return this.track(new ParentBootstrap(this.need(), id, this.config.timing.entry), bootstrap => this.client.create(draft, { ...setup, bootstrap }));
    }

    /** A network carried by the lobby, joined by its invite. */
    join(invite: Info, request: Parameters<Client["join"]>[1] = {}, setup: Omit<NonNullable<Parameters<Client["join"]>[2]>, "bootstrap"> = {}) {
        return this.track(new ParentBootstrap(this.need(), invite.id, this.config.timing.entry), bootstrap => this.client.join(invite, request, { ...setup, bootstrap }));
    }

    /** True when newcomers can reach this network through a lobby now. */
    carries(network: PeerNetwork) {
        return [...this.carried].some(game => game.id === network.info?.id && game.carried);
    }

    /** Is our lobby still listed? If not, become its anchor now, so a code naming it still works. */
    async keepListed() {
        const network = this.network;
        if (!network || network.anchored || this.closed) return;
        const listed = await this.list().catch(() => null);
        if (!listed || listed.some(info => info.id === network.info?.id)) return;
        // the Client opens a socket for it, and it resumes our peer id
        await network.anchor().catch(error => console.warn("lobby: couldn't anchor", error));
    }

    close() {
        this.closed = true;
        clearInterval(this.timer);
        for (const timer of this.early) clearTimeout(timer);
        this.network?.leave();
        this.client.close();
    }

    /** A lobby of this app and version. */
    private ours(info: Info) {
        return info.name === this.config.app && metaMatches(info, this.config.meta);
    }

    private setStatus(status: LobbyStatus) {
        if (status === this.status) return;
        this.status = status;
        this.dispatchEvent(new CustomEvent("status", { detail: status }));
    }

    private async run(prefer?: string) {
        const { timing } = this.config;
        let delay = timing.retryMin;
        while (!this.closed && !this.parked)
        {
            try
            {
                const network = await this.enter(prefer);
                if (this.closed || this.parked)
                {
                    network.leave();
                    break;
                }
                this.use(network);
                return network;
            }
            catch (error)
            {
                if (this.closed || this.parked) break;
                console.warn("lobby: trying again", error);
                if (this.trace.server === 1) this.trace.server = 4;
                this.setStatus("failed");
                await wait(delay);
                delay = Math.min(delay * 2, timing.retryMax);
            }
        }
        throw new Error("closed");
    }

    /** This is our lobby from now on: games are carried by it, watchers hear of it. */
    private use(network: PeerNetwork) {
        const { timing } = this.config;
        this.network = network;
        this.trace.server = 1;
        // whoever finds us counts too
        network.addEventListener("link", event => { if ((event as CustomEvent).detail.open) this.trace.others = 1; });
        this.setStatus("ready");
        network.addEventListener("close", () => this.lost(network));
        clearInterval(this.timer);
        this.timer = setInterval(() => void this.mergeCheck(), timing.rescan);
        // a few of us lost the same lobby at once (its anchor reloaded), each made one: meet soon
        for (const timer of this.early) clearTimeout(timer);
        this.early = network.anchored ? timing.earlyMerge.map(ms => setTimeout(() => void this.mergeCheck(), ms)) : [];
        for (const game of [...this.carried]) game.carry(network);
        for (const watch of [...this.watchers]) watch(network);
    }

    private async track(bootstrap: ParentBootstrap, make: (bootstrap: ParentBootstrap) => Promise<PeerNetwork>) {
        this.carried.add(bootstrap);
        try
        {
            const network = await make(bootstrap);
            network.addEventListener("close", () => {
                bootstrap.close();
                this.carried.delete(bootstrap);
            });
            return network;
        }
        catch (error)
        {
            bootstrap.close();
            this.carried.delete(bootstrap);
            throw error;
        }
    }

    private need() {
        if (!this.network || this.network.closed) throw new Error("not in the lobby");
        return this.network;
    }

    private async enter(prefer?: string) {
        await this.wake();
        const { app: name, meta, timing } = this.config;

        const listed = (await this.candidates()).sort((a, b) => Number(b.id === prefer) - Number(a.id === prefer) || byId(a, b));
        const joined = await this.joinFirst(listed);
        if (joined)
        {
            this.trace.others = 1;
            return joined;
        }
        // others are there and none of them answers: what do I have to offer?
        if (this.trace.others === 3) void this.trace.probe();
        return this.client.create({ name, topology: "chord", meta, anchors: ANCHORS, beacon: timing.beacon }, { acceptMerge: this.acceptMerge });
    }

    private acceptMerge = (info: Info) => this.ours(info);

    /** Our app's lobbies, without the ones that didn't answer a moment ago. */
    private async candidates() {
        const now = Date.now();
        for (const [id, until] of this.asleep) if (until <= now) this.asleep.delete(id);
        const all = (await this.list()).filter(info => info.name === this.config.app && info.id !== this.id);
        const ours = all.filter(info => this.ours(info));
        if (!this.network?.linked.size) this.trace.others = ours.length ? 3 : all.length ? 4 : 2;
        return ours.filter(info => !this.asleep.has(info.id)).sort(byId);
    }

    /**
     * Into the first of these that answers, null when none does. The next one is tried when the one before
     * failed or takes longer than `timing.lobbyNext`: one that's asleep doesn't hold us up.
     */
    private async joinFirst(lobbies: Info[]): Promise<PeerNetwork | null> {
        const tries: Promise<PeerNetwork>[] = [];
        let found = false;
        for (const { id } of lobbies)
        {
            tries.push(this.joinQuick(id).then(network => {
                if (!found)
                {
                    found = true;
                    return network;
                }
                // two answered, we're in the other already
                network.leave();
                throw new Error("not needed");
            }));
            const network = await Promise.race([Promise.any(tries).catch(() => null), wait(this.config.timing.lobbyNext).then(() => null)]);
            if (network) return network;
        }
        return Promise.any(tries).catch(() => null);
    }

    /** papit gives a join 15 s. A lobby that doesn't answer sooner is asleep: skipped for `timing.lobbySkip`, and left when it answers after all. */
    private async joinQuick(id: string) {
        const { lobbyJoin, lobbySkip } = this.config.timing;
        let late = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
                late = true;
                reject(new Error("join timed out"));
            }, lobbyJoin);
        });
        const join = this.client.join(id, {}, { acceptMerge: this.acceptMerge });
        join.then(network => { if (late) network.leave(); }, () => undefined);
        try
        {
            return await Promise.race([join, timeout]);
        }
        catch (error)
        {
            this.asleep.set(id, Date.now() + lobbySkip);
            console.warn("lobby: no answer, skipping it for a while", id, error);
            throw error;
        }
        finally
        {
            clearTimeout(timer);
        }
    }

    /** A sleeping free server boots on any request, `/health` is the cheap one. */
    private async wake() {
        for (let i = 0; !this.closed; i++)
        {
            try
            {
                const response = await fetch(`${this.config.http}/health`, { signal: AbortSignal.timeout(10_000) });
                if (response.ok)
                {
                    this.trace.server = 1;
                    return;
                }
            }
            catch { /* asleep, or not there */ }
            this.trace.server = navigator.onLine === false ? 2 : 3;
            this.setStatus("waking");
            await wait(Math.min(2000 * (i + 1), 10_000));
        }
    }

    private async list(): Promise<Info[]> {
        const response = await fetch(`${this.config.http}/networks`, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`/networks answered ${response.status}`);
        const all = await response.json();
        return Array.isArray(all) ? all : [];
    }

    /** Only an anchor can merge. Two lobbies of this app: the higher id goes into the lowest that answers. */
    private async mergeCheck() {
        const network = this.network;
        if (this.merging || this.closed || !network?.anchored || !network.info) return;
        this.merging = true;

        try
        {
            const mine = network.info.id;
            const lower = (await this.candidates()).filter(info => info.id < mine);
            for (const { id } of lower)
            {
                if (this.network !== network || network.closed) return;
                if (await this.mergeInto(network, id)) return;
            }
        }
        catch (error)
        {
            console.warn("lobby: merge failed", error);
        }
        finally
        {
            this.merging = false;
        }
    }

    /** False when the other lobby doesn't answer, ours is as it was then. */
    private async mergeInto(network: PeerNetwork, to: string) {
        // alone in ours: joining theirs is simpler and surer than a merge
        if (!network.linked.size) return this.move(network, to);

        try
        {
            await network.merge(to);
        }
        catch (error)
        {
            this.asleep.set(to, Date.now() + this.config.timing.lobbySkip);
            console.warn("lobby: merge failed", to, error);
            return false;
        }
        for (const merged of [...this.mergers]) merged();
        // papit's chord can leave a node out of the ring after a merge (its own successor while
        // linked to others, nobody retries): then it moves over by a plain join
        await wait(4000);
        const ring = network.topology as { successors?: string[] } | undefined;
        if (this.network === network && !network.closed && network.linked.size && ring?.successors?.[0] === network.me)
            await this.move(network, to);
        return true;
    }

    /** Into another lobby by a plain join, and only then out of this one. Games carried by us go along. */
    private async move(network: PeerNetwork, to: string) {
        const other = await this.joinQuick(to).catch(() => null);
        if (!other) return false;
        if (this.closed || this.parked || this.network !== network)
        {
            other.leave();
            return true;
        }
        this.use(other);
        network.leave();
        for (const merged of [...this.mergers]) merged();
        return true;
    }

    /** The lobby closed under us, so find or make one again. */
    private lost(network: PeerNetwork) {
        if (this.closed || this.parked || this.network !== network) return;
        this.network = null;
        this.setStatus("connecting");
        void this.start().catch(() => undefined);
    }
}
