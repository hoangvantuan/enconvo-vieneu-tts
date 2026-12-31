/** Raw audio in, a playable file or a changed pace out. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { once } from "node:events";
import path from "node:path";

/** Enconvo starts without the shell's PATH, so the usual install folders are searched too. */
export function findFfmpeg(folders = [...(process.env.PATH ?? "").split(path.delimiter), "/opt/homebrew/bin", "/usr/local/bin", "/opt/local/bin"]): string | undefined {
    return folders.filter(Boolean).map((folder) => path.join(folder, "ffmpeg")).find((file) => fs.existsSync(file));
}

export function wav(pcm: Buffer, sampleRate: number): Buffer {
    const header = Buffer.alloc(44);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + pcm.length, 4);
    header.write("WAVEfmt ", 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20); // PCM
    header.writeUInt16LE(1, 22); // mono
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write("data", 36);
    header.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([header, pcm]);
}

/** ffmpeg's tempo filter keeps the pitch; one step goes no lower than half speed. */
export function tempoFilter(speed: number): string {
    const steps: number[] = [];
    let left = speed;
    while (left < 0.5) {
        steps.push(0.5);
        left /= 0.5;
    }
    return [...steps, left].map((step) => `atempo=${Number(step.toFixed(4))}`).join(",");
}

/** Pipes raw audio through ffmpeg and yields what comes out, while it is still going in. */
async function* throughFfmpeg(ffmpeg: string, audio: AsyncIterable<Buffer> | Iterable<Buffer>, sampleRate: number, output: string[]): AsyncGenerator<Buffer> {
    const raw = ["-f", "s16le", "-ar", String(sampleRate), "-ac", "1"];
    const child = spawn(ffmpeg, ["-v", "error", "-y", "-probesize", "32", ...raw, "-i", "pipe:0", ...output], { stdio: ["pipe", "pipe", "pipe"] });
    let problem = "";
    child.stderr.on("data", (chunk) => (problem += chunk));
    child.stdin.on("error", () => undefined); // ffmpeg quitting early shows in its exit code.
    const closed = new Promise<number | null>((resolve, reject) => {
        child.once("error", reject);
        child.once("close", resolve);
    });
    closed.catch(() => undefined);
    const feeding = (async () => {
        try {
            for await (const chunk of audio) {
                if (!child.stdin.writable) break;
                if (!child.stdin.write(chunk)) await Promise.race([once(child.stdin, "drain"), closed]);
            }
            child.stdin.end();
        } catch (error) {
            child.kill();
            throw error;
        }
    })();
    feeding.catch(() => undefined);
    try {
        for await (const chunk of child.stdout) yield chunk as Buffer;
        await feeding;
        if ((await closed) !== 0) throw new Error(`ffmpeg couldn't make the audio: ${problem.trim().split("\n")[0]}`);
    } finally {
        child.kill();
    }
}

const NEEDS_FFMPEG = "Changing the speech speed needs ffmpeg. Install it with `brew install ffmpeg`, or set Speech Speed to 1x in the VieNeu TTS settings.";

/** The same speech, faster or slower, still in pieces. */
export async function* atSpeed(audio: AsyncIterable<Buffer>, sampleRate: number, speed: number, ffmpeg = findFfmpeg()): AsyncGenerator<Buffer> {
    if (speed === 1) return yield* audio;
    if (!ffmpeg) throw new Error(NEEDS_FFMPEG);
    let rest: Buffer = Buffer.alloc(0);
    for await (const chunk of throughFfmpeg(ffmpeg, audio, sampleRate, ["-af", tempoFilter(speed), "-flush_packets", "1", "-f", "s16le", "pipe:1"])) {
        const bytes = Buffer.concat([rest, chunk]);
        const whole = bytes.length - (bytes.length % 2);
        rest = bytes.subarray(whole);
        if (whole > 0) yield bytes.subarray(0, whole);
    }
}

/**
 * Writes the speech to a file and returns its path. The server only makes raw audio, so any
 * format but WAV takes ffmpeg; without it the file is a WAV beside the one asked for.
 */
export async function save(audio: AsyncIterable<Buffer>, sampleRate: number, speed: number, filePath: string, ffmpeg = findFfmpeg()): Promise<string> {
    const parts: Buffer[] = [];
    for await (const chunk of atSpeed(audio, sampleRate, speed, ffmpeg)) parts.push(chunk);
    const { dir, name, ext } = path.parse(filePath);
    if (ext.toLowerCase() === ".wav" || !ffmpeg) {
        const wavPath = path.join(dir, `${name}.wav`);
        await fs.promises.writeFile(wavPath, wav(Buffer.concat(parts), sampleRate));
        return wavPath;
    }
    const quality = ext.toLowerCase() === ".mp3" ? ["-b:a", "128k"] : [];
    for await (const _ of throughFfmpeg(ffmpeg, parts, sampleRate, [...quality, filePath])) {
        // The output goes to the file; nothing arrives here.
    }
    return filePath;
}
