import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { atSpeed, findFfmpeg, save, tempoFilter, wav } from "../src/audio.ts";

const RATE = 24_000;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "vieneu-test-"));
after(() => fs.rmSync(folder, { recursive: true, force: true }));
const ffmpeg = findFfmpeg();
const skip = ffmpeg ? false : "ffmpeg isn't installed";

/** Two seconds of a tone, in pieces. */
async function* tone(): AsyncGenerator<Buffer> {
    for (let part = 0; part < 20; part++) {
        const samples = Buffer.alloc((RATE / 10) * 2);
        for (let i = 0; i < samples.length / 2; i++) samples.writeInt16LE(Math.round(Math.sin(i / 10) * 8000), i * 2);
        yield samples;
    }
}

test("tempo steps stay in ffmpeg's range", () => {
    assert.equal(tempoFilter(1.5), "atempo=1.5");
    assert.equal(tempoFilter(0.25), "atempo=0.5,atempo=0.5");
    assert.equal(tempoFilter(0.4), "atempo=0.5,atempo=0.8");
});

test("a WAV states its real length", () => {
    const file = wav(Buffer.alloc(10), RATE);
    assert.equal(file.length, 54);
    assert.equal(file.readUInt32LE(40), 10);
    assert.equal(file.readUInt32LE(24), RATE);
});

test("without ffmpeg, saves a WAV and explains a speed change", async () => {
    const saved = await save(tone(), RATE, 1, path.join(folder, "plain.mp3"), "");
    assert.equal(saved, path.join(folder, "plain.wav"));
    assert.equal(fs.statSync(saved).size, 44 + RATE * 2 * 2);
    await assert.rejects(save(tone(), RATE, 1.5, path.join(folder, "fast.mp3"), ""), /needs ffmpeg/);
});

test("saves an MP3", { skip }, async () => {
    const saved = await save(tone(), RATE, 1, path.join(folder, "tone.mp3"));
    assert.equal(path.extname(saved), ".mp3");
    assert.ok(fs.statSync(saved).size > 10_000);
});

test("double speed halves the audio", { skip }, async () => {
    let bytes = 0;
    for await (const chunk of atSpeed(tone(), RATE, 2)) bytes += chunk.length;
    const seconds = bytes / 2 / RATE;
    assert.ok(Math.abs(seconds - 1) < 0.1, `${seconds} s`);
});

test("a failure in the speech reaches the listener through ffmpeg", { skip }, async () => {
    async function* broken(): AsyncGenerator<Buffer> {
        yield Buffer.alloc(4_800);
        throw new Error("server stopped");
    }
    await assert.rejects(async () => {
        for await (const _ of atSpeed(broken(), RATE, 1.5));
    }, /server stopped/);
});
