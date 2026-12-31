/** What the user can set, turned into what the server and the player need. */

export interface PluginOptions {
    server_url?: unknown;
    api_key?: unknown;
    voice?: unknown;
    speed?: unknown;
    file_sample_rate?: unknown;
    [key: string]: unknown;
}

/** Sampling fields of the VieNeu API, with the ranges it accepts (others get a 400). */
const TUNING = [
    { name: "temperature", title: "Temperature", min: 0, max: 2, integer: false },
    { name: "top_p", title: "Top P", min: 0.01, max: 1, integer: false },
    { name: "top_k", title: "Top K", min: 1, max: 1024, integer: true },
    { name: "repetition_penalty", title: "Repetition Penalty", min: 1, max: 2, integer: false },
    { name: "max_chars", title: "Characters per Chunk", min: 64, max: 512, integer: true },
] as const;

const DEFAULT_URL = "http://127.0.0.1:8000";

/** A dropdown's setting arrives as the whole item, `{ title, value }`. */
export function plain(setting: unknown): unknown {
    return setting && typeof setting === "object" && "value" in setting ? (setting as { value: unknown }).value : setting;
}

export function serverUrl(options: PluginOptions): string {
    let url = String(plain(options.server_url) ?? "").trim() || DEFAULT_URL;
    if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
    return url.replace(/\/+$/, "").replace(/\/v1$/, "");
}

export function apiKey(options: PluginOptions): string {
    return String(plain(options.api_key) ?? "").trim();
}

/** The sampling fields to send. An empty setting is left out, so the server's own default applies. */
export function tuning(options: PluginOptions): Record<string, number> {
    const fields: Record<string, number> = {};
    for (const { name, title, min, max, integer } of TUNING) {
        const raw = plain(options[name]);
        if (raw === undefined || raw === null || String(raw).trim() === "") continue;
        const value = Number(raw);
        if (!(value >= min && value <= max) || (integer && !Number.isInteger(value))) {
            throw new Error(`${title} in the VieNeu TTS settings has to be a ${integer ? "whole " : ""}number from ${min} to ${max}.`);
        }
        fields[name] = value;
    }
    return fields;
}

export function readingSpeed(options: PluginOptions, speed?: number): number {
    const value = Number(speed ?? plain(options.speed));
    return value > 0 ? value : 1;
}
