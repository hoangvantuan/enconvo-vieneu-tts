import assert from "node:assert/strict";
import http from "node:http";
import { after, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fetchVoices, speak } from "../src/server.ts";

/** A stand-in for the VieNeu server; each test sets how it answers a speech request. */
let answer: (body: any, res: http.ServerResponse) => void | Promise<void>;
let maxStreams = 1;
let lastBody: any;
let lastKey: string | undefined;

async function start(): Promise<{ server: http.Server; url: string }> {
    const server = http.createServer(async (req, res) => {
        lastKey = req.headers.authorization;
        if (req.url === "/v1/models") return void res.end(JSON.stringify({ data: [{ id: "m", max_streams: maxStreams }] }));
        if (req.url === "/v1/voices") return void res.end(JSON.stringify({ data: [{ id: "Mai Anh", description: "Nữ" }] }));
        if (req.url !== "/v1/audio/speech") return void res.writeHead(404).end("{}");
        let text = "";
        for await (const chunk of req) text += chunk;
        lastBody = JSON.parse(text);
        await answer(lastBody, res);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { server, url: `http://127.0.0.1:${(server.address() as any).port}` };
}

// A new address per test, so none inherits another's request limit.
let running: { server: http.Server; url: string }[] = [];
let url = "";
beforeEach(async () => {
    const next = await start();
    running.push(next);
    url = next.url;
    maxStreams = 1;
    answer = (_body, res) => void res.end(Buffer.from([1, 2, 3, 4]));
});
after(() => running.forEach(({ server }) => (server.closeAllConnections(), server.close())));

async function all(audio: AsyncIterable<Buffer>): Promise<Buffer> {
    const parts: Buffer[] = [];
    for await (const chunk of audio) parts.push(chunk);
    return Buffer.concat(parts);
}
const say = (text = "Xin chào", more: object = {}, options: object = {}) => speak({ server_url: url, ...options }, { text, sampleRate: 24_000, ...more });

test("sends the voice, the key and the tuning, and leaves empty settings to the server", async () => {
    await all(say("Xin chào", { voice: "Mai Anh" }, { api_key: "k", temperature: "0.5", top_k: 30, top_p: "", max_chars: null }));
    assert.equal(lastKey, "Bearer k");
    assert.deepEqual(lastBody, {
        model: "vieneu-v3-turbo", input: "Xin chào", voice: "Mai Anh", response_format: "pcm", sample_rate: 24_000, temperature: 0.5, top_k: 30,
    });
});

test("yields audio before the server has finished, in whole samples", async () => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    answer = async (_body, res) => {
        res.write(Buffer.from([1, 2, 3]));
        await finished;
        res.end(Buffer.from([4, 5, 6]));
    };
    const audio = say();
    const first = await audio.next();
    assert.deepEqual([...(first.value as Buffer)], [1, 2]);
    finish();
    assert.deepEqual([...(await all(audio))], [3, 4, 5, 6]);
});

test("asks a one-stream server for one sentence at a time", async () => {
    let active = 0, most = 0;
    answer = async (_body, res) => {
        most = Math.max(most, ++active);
        await sleep(30);
        active--;
        res.end(Buffer.alloc(2));
    };
    await Promise.all([1, 2, 3, 4].map((n) => all(say(`Câu ${n}`))));
    assert.equal(most, 1);
});

test("uses every stream a bigger server has", async () => {
    maxStreams = 3;
    let active = 0, most = 0;
    answer = async (_body, res) => {
        most = Math.max(most, ++active);
        await sleep(80);
        active--;
        res.end(Buffer.alloc(2));
    };
    await Promise.all([1, 2, 3, 4, 5, 6].map((n) => all(say(`Câu ${n}`))));
    assert.equal(most, 3);
});

test("waits and asks again while the server is busy", async () => {
    let asked = 0;
    answer = (_body, res) => void (++asked < 3 ? res.writeHead(429, { "Retry-After": "0.2" }).end("{}") : res.end(Buffer.alloc(4)));
    assert.equal((await all(say())).length, 4);
    assert.equal(asked, 3);
});

test("stopping closes the request and lets the next sentence through", async () => {
    let closed = false;
    answer = (_body, res) => {
        res.write(Buffer.alloc(2));
        res.on("close", () => (closed = true));
    };
    const stop = new AbortController();
    const audio = say("Một", { signal: stop.signal });
    await audio.next();
    const waiting = all(say("Hai", { signal: stop.signal }));
    stop.abort(new Error("stopped"));
    await assert.rejects(all(audio), /stopped/);
    await assert.rejects(waiting, /stopped/);
    answer = (_body, res) => void res.end(Buffer.alloc(6));
    assert.equal((await all(say("Ba"))).length, 6);
    assert.equal(closed, true);
});

test("text with nothing to say is a short silence, without asking the server", async () => {
    lastBody = undefined;
    const audio = await all(say("🎉 …"));
    assert.equal(audio.length, 4_800);
    assert.ok(audio.every((byte) => byte === 0));
    assert.equal(lastBody, undefined);
});

test("failures say what to do", async () => {
    answer = (_body, res) => void res.writeHead(401).end("{}");
    await assert.rejects(all(say()), /refused the API key/);
    answer = (_body, res) => void res.writeHead(400).end(JSON.stringify({ error: { message: "unknown voice 'X'" } }));
    await assert.rejects(all(say()), /\(400\): unknown voice 'X'/);
    answer = (_body, res) => void res.end();
    await assert.rejects(all(say()), /returned no audio/);
    answer = (_body, res) => (res.write(Buffer.alloc(2)), setTimeout(() => res.destroy(), 20), undefined);
    await assert.rejects(all(say()), /stopped mid-answer/);
    await assert.rejects(all(say("Chào", {}, { server_url: `${url}/other` })), /has no VieNeu speech API/);
    await assert.rejects(all(say("Chào", {}, { server_url: "http://127.0.0.1:1" })), /Couldn't reach/);
    await assert.rejects(all(say("Chào", {}, { temperature: 3 })), /Temperature .* from 0 to 2/);
});

test("lists the server's voices", async () => {
    assert.deepEqual(await fetchVoices({ server_url: url.replace("http://", "") + "/v1/" }), [{ id: "Mai Anh", description: "Nữ" }]);
});
