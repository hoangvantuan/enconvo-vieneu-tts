/** Client for the VieNeu-TTS speech API (`apps/openai_speech.py` in the VieNeu-TTS repository). */
import { setTimeout as sleep } from "node:timers/promises";
import { apiKey, serverUrl, tuning, type PluginOptions } from "./settings.ts";

const REPLY_TIMEOUT_MS = 10_000;
/** Longest silence while audio is being made; a slow CPU still sends some every second or so. */
const AUDIO_TIMEOUT_MS = 60_000;
const BUSY_LIMIT_MS = 120_000;
const CAPACITY_TTL_MS = 5 * 60_000;

export interface Voice {
    id: string;
    description?: string;
}

export interface SpeechRequest {
    text: string;
    voice?: string;
    sampleRate: number;
    signal?: AbortSignal;
}

/** Sends one request. A failure becomes an error that tells the user what to do; 429 is left to the caller. */
async function send(options: PluginOptions, path: string, signal: AbortSignal, body?: unknown): Promise<Response> {
    const url = serverUrl(options);
    const key = apiKey(options);
    const response = await fetch(`${url}${path}`, {
        method: body ? "POST" : "GET",
        headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(key ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal,
    }).catch((error) => {
        throw connectionError(url, error, signal);
    });
    if (response.ok || response.status === 429) return response;

    const text = await response.text().catch(() => "");
    if (response.status === 401 || response.status === 403) {
        throw new Error("The VieNeu server refused the API key. Check API Key in the VieNeu TTS settings.");
    }
    if (response.status === 404) {
        throw new Error(
            `${url} has no VieNeu speech API. Check Server Address in the VieNeu TTS settings: the API is usually on port 8000, not the web UI's 7860.`,
        );
    }
    let reason = "";
    try {
        reason = String(JSON.parse(text)?.error?.message ?? "").slice(0, 300);
    } catch {
        // Not JSON: the status alone is reported.
    }
    throw new Error(`The VieNeu server failed (${response.status})${reason ? `: ${reason}` : "."}`);
}

function connectionError(url: string, error: unknown, signal: AbortSignal): unknown {
    if (signal.aborted && signal.reason?.name !== "TimeoutError") return signal.reason;
    if (signal.aborted) return new Error(`The VieNeu server at ${url} didn't answer in time. Check that it's running and not overloaded.`);
    return new Error(`Couldn't reach the VieNeu server at ${url}, or it stopped mid-answer. Check that the computer is on and the speech API is running.`, {
        cause: error,
    });
}

async function list<T>(options: PluginOptions, path: string): Promise<T[]> {
    const response = await send(options, path, AbortSignal.timeout(REPLY_TIMEOUT_MS));
    const body = (await response.json().catch(() => null)) as { data?: T[] } | null;
    if (!Array.isArray(body?.data)) throw new Error("The VieNeu server sent a reply this plugin can't read.");
    return body.data;
}

export function fetchVoices(options: PluginOptions): Promise<Voice[]> {
    return list<Voice>(options, "/v1/voices");
}

/**
 * Requests to one server, held to what it can do at once. Enconvo asks for several
 * sentences together; a CPU server makes one at a time and turns the rest away with 429,
 * a GPU server makes 16 or more.
 */
class Gate {
    private limit = 1;
    private checkedAt = -Infinity;
    private active = 0;
    private waiting: (() => void)[] = [];

    async enter(options: PluginOptions, signal?: AbortSignal): Promise<void> {
        if (Date.now() - this.checkedAt > CAPACITY_TTL_MS) {
            this.checkedAt = Date.now();
            // Not awaited: the first sentence shouldn't wait for this.
            list<{ max_streams?: number }>(options, "/v1/models").then(
                ([model]) => {
                    this.limit = Math.max(1, Math.floor(Number(model?.max_streams)) || 1);
                    this.wake();
                },
                () => undefined, // The speech request itself reports what's wrong.
            );
        }
        signal?.throwIfAborted();
        if (this.active < this.limit) {
            this.active++;
            return;
        }
        await new Promise<void>((resolve, reject) => {
            const turn = () => {
                signal?.removeEventListener("abort", giveUp);
                resolve();
            };
            const giveUp = () => {
                this.waiting = this.waiting.filter((other) => other !== turn);
                reject(signal?.reason);
            };
            signal?.addEventListener("abort", giveUp, { once: true });
            this.waiting.push(turn);
        });
    }

    leave(): void {
        this.active--;
        this.wake();
    }

    private wake(): void {
        while (this.active < this.limit && this.waiting.length > 0) {
            this.active++;
            this.waiting.shift()!();
        }
    }
}

const gates = new Map<string, Gate>();

function gateFor(options: PluginOptions): Gate {
    const url = serverUrl(options);
    let gate = gates.get(url);
    if (!gate) gates.set(url, (gate = new Gate()));
    return gate;
}

/** Speech as raw audio (16-bit little-endian, mono), in pieces as the server makes them. */
export async function* speak(options: PluginOptions, { text, voice, sampleRate, signal }: SpeechRequest): AsyncGenerator<Buffer> {
    // An emoji or a row of dashes has nothing to say: the server answers those with no audio at all.
    if (!/[\p{L}\p{N}]/u.test(text)) {
        yield Buffer.alloc(Math.round(sampleRate / 10) * 2);
        return;
    }
    const body = {
        model: "vieneu-v3-turbo",
        input: text,
        ...(voice ? { voice } : {}),
        response_format: "pcm",
        sample_rate: sampleRate,
        ...tuning(options),
    };
    const gate = gateFor(options);
    await gate.enter(options, signal);
    const request = new AbortController();
    const stop = () => request.abort(signal?.reason);
    signal?.addEventListener("abort", stop, { once: true });
    let timer: NodeJS.Timeout | undefined;
    const expectMore = () => {
        clearTimeout(timer);
        timer = setTimeout(() => request.abort(new DOMException("No audio arrived in time", "TimeoutError")), AUDIO_TIMEOUT_MS);
    };
    try {
        signal?.throwIfAborted();
        const response = await whenFree(options, body, request.signal, expectMore);
        yield* wholeSamples(response, serverUrl(options), request.signal, expectMore);
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        request.abort(); // Frees the server's slot when the listener stopped early.
        gate.leave();
    }
}

/** Other programs may use the server too: while it answers "busy", wait and ask again. */
async function whenFree(options: PluginOptions, body: unknown, signal: AbortSignal, expectMore: () => void): Promise<Response> {
    const giveUpAt = Date.now() + BUSY_LIMIT_MS;
    for (;;) {
        expectMore();
        const response = await send(options, "/v1/audio/speech", signal, body);
        if (response.status !== 429) return response;
        await response.body?.cancel();
        const waitMs = Math.min(Math.max(Number(response.headers.get("retry-after")) || 1, 0.2), 10) * 1000;
        if (Date.now() + waitMs > giveUpAt) throw new Error("The VieNeu server is busy with other requests. Try again in a moment.");
        await sleep(waitMs, undefined, { signal });
    }
}

/** The network cuts anywhere, also between a sample's two bytes: pass on whole samples only. */
async function* wholeSamples(response: Response, url: string, signal: AbortSignal, expectMore: () => void): AsyncGenerator<Buffer> {
    let rest: Buffer = Buffer.alloc(0);
    let empty = true;
    const reader = response.body!.getReader();
    for (;;) {
        expectMore();
        const { done, value } = await reader.read().catch((error) => {
            throw connectionError(url, error, signal);
        });
        if (done) break;
        const bytes = Buffer.concat([rest, value]);
        const whole = bytes.length - (bytes.length % 2);
        rest = bytes.subarray(whole);
        if (whole > 0) {
            empty = false;
            yield bytes.subarray(0, whole);
        }
    }
    if (empty) throw new Error("The VieNeu server returned no audio for this text.");
}
