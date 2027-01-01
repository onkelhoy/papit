import type { Gif, GifSource } from "./types";

type Picture = { url?: string; webp?: string; width?: string; height?: string };
type Answer = { data?: { id: string; title?: string; images?: { fixed_width?: Picture; fixed_width_still?: Picture } }[] };

/**
 * GIFs from GIPHY, for `chatInput.gifs`. The browser calls GIPHY itself, so anyone can read the key:
 * use one made for that. What people search for is sent to GIPHY.
 *
 * @see https://developers.giphy.com/docs/api/endpoint
 */
export function giphy(key: string, { rating = "pg-13", limit = 24 }: { rating?: "g" | "pg" | "pg-13" | "r", limit?: number } = {}): GifSource {
    return {
        credit: { text: "Powered by GIPHY", href: "https://support.giphy.com/hc/en-us/articles/360020027752-GIPHY-Terms-of-Service" },
        async search(query, signal) {
            const params = new URLSearchParams({ api_key: key, limit: String(limit), rating });
            if (query) params.set("q", query);
            const response = await fetch(`https://api.giphy.com/v1/gifs/${query ? "search" : "trending"}?${params}`, { signal });
            if (!response.ok) throw new Error(`GIPHY answered ${response.status}`);

            const { data = [] } = await response.json() as Answer;
            return data.flatMap((gif): Gif[] => {
                const image = gif.images?.fixed_width;
                const url = image?.webp || image?.url;
                if (!url?.startsWith("https://")) return [];
                return [{ id: gif.id, url, still: gif.images?.fixed_width_still?.url, width: Number(image?.width) || 200, height: Number(image?.height) || 200, title: gif.title ?? "" }];
            });
        },
    };
}
