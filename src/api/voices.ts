import { CommandManageUtils } from "@enconvo/api";
import { fetchVoices } from "../server.ts";
import type { PluginOptions } from "../settings.ts";

/**
 * The voices the VieNeu-TTS server offers, for the voice picker. Asked for each time rather
 * than kept: the server is the user's own and quick, and a kept list would show another
 * server's voices after the address changes.
 * @private
 */
export default async function main(request: Request) {
    try {
        // Callers don't always send the plugin's settings along, so start from the saved ones.
        // Only these two: loading the voice setting makes Enconvo call this very route, without end.
        const saved = await CommandManageUtils.loadCommandConfig({
            commandKey: "vieneu_tts|say",
            includes: ["server_url", "api_key"],
            useAsRunParams: true,
        });
        const sent = await request.json().catch(() => ({}));
        const voices = await fetchVoices({ ...saved, ...sent } as PluginOptions);
        if (voices.length === 0) throw new Error("The VieNeu server offers no voices.");
        return Response.json(voices.map(({ id, description }) => ({ title: description ? `${id} (${description})` : id, value: id })));
    } catch (error) {
        return Response.json({ success: false, error: error instanceof Error ? error.message : String(error) }, { status: 502 });
    }
}
