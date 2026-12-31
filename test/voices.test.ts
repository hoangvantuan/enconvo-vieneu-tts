import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, mock, test } from "node:test";
import { CommandManageUtils } from "@enconvo/api";
import voices from "../src/api/voices.ts";

const server = http.createServer((_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ data: [{ id: "Mai Anh", description: "Nữ" }] }));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
after(() => server.close());

test("listing voices never loads the voice setting, which would call the route again", async () => {
    const load = mock.method(CommandManageUtils, "loadCommandConfig", async () => ({
        server_url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    }));
    const response = await voices(new Request("http://enconvo/vieneu_tts/voices", { method: "POST", body: "{}" }));
    assert.deepEqual(await response.json(), [{ title: "Mai Anh (Nữ)", value: "Mai Anh" }]);
    assert.equal(load.mock.callCount(), 1);
    const [params] = load.mock.calls[0].arguments as [{ includes?: string[] }];
    assert.deepEqual(params.includes, ["server_url", "api_key"]);
});
