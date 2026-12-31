import { ListCache, type RequestOptions } from "@enconvo/api";
import { fetchVoices } from "../server.ts";

/**
 * The voices the VieNeu-TTS server offers, for the voice picker.
 * @private
 */
export default async function main(request: Request) {
    const options = (await request.json().catch(() => ({}))) as RequestOptions;
    // ListCache answers a failed fetch with the last list, or an empty one that it may
    // keep: remember why it failed, and ask the server again rather than show no voices.
    let failure: unknown;
    const cache = new ListCache(async (current: RequestOptions) => {
        try {
            const voices = await fetchVoices(current);
            return voices.map(({ id, description }) => ({ title: description ? `${id} (${description})` : id, value: id }));
        } catch (error) {
            failure = error;
            throw error;
        }
    });
    try {
        let voices = await cache.getList(options);
        if (voices.length === 0 && !failure) voices = await cache.getList({ ...options, forceRefresh: true });
        if (voices.length === 0) throw failure ?? new Error("The VieNeu server offers no voices.");
        return Response.json(voices);
    } catch (error) {
        const reason = failure ?? error;
        return Response.json({ success: false, error: reason instanceof Error ? reason.message : String(reason) }, { status: 502 });
    }
}
