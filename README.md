<div align="center">
  <img src="assets/icon.png" width="96" alt="">
  <h1>VieNeu TTS for Enconvo</h1>
  <p>Natural Vietnamese voices in <a href="https://enconvo.com">Enconvo</a>, from your own <a href="https://github.com/pnnbao97/VieNeu-TTS">VieNeu-TTS</a> server.</p>
  <p>
    <a href="https://github.com/hoangvantuan/enconvo-vieneu-tts/releases/latest"><img src="https://img.shields.io/github/v/release/hoangvantuan/enconvo-vieneu-tts" alt="Latest release"></a>
    <a href="https://github.com/hoangvantuan/enconvo-vieneu-tts/actions/workflows/release.yml"><img src="https://github.com/hoangvantuan/enconvo-vieneu-tts/actions/workflows/release.yml/badge.svg" alt="Release status"></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/hoangvantuan/enconvo-vieneu-tts" alt="MIT License"></a>
  </p>
  <p><b>English</b> · <a href="README.vi.md">Tiếng Việt</a></p>
</div>

- **Your server, your text**: speech is made on your own computer, with no cloud service or usage fee.
- **Starts quickly**: a sentence plays while the rest of it is still being made.
- **Every voice on your server**, including voices you cloned there.
- **Fits your hardware**: requests follow how many the server can handle at once, on CPU or GPU.

## Requirements

- Enconvo 2.5.6 or later on macOS.
- A VieNeu-TTS v3 Turbo server your Mac can reach: the same Mac, or another computer on your network or VPN.
- Optional: [ffmpeg](https://ffmpeg.org) (`brew install ffmpeg`) to change the speech speed and save MP3 files. Without it, files are saved as WAV.

## Set up

### 1. Start the VieNeu speech API

On the computer that makes the speech:

```sh
git clone https://github.com/pnnbao97/VieNeu-TTS.git
cd VieNeu-TTS
uv sync                 # NVIDIA GPU: uv sync --extra cuda
uv run python -m apps.openai_speech
```

This serves `http://127.0.0.1:8000` to that computer only. To use it from another one, listen on the network and set a key:

```sh
HOST=0.0.0.0 VIENEU_API_KEY=choose-a-key uv run python -m apps.openai_speech
```

> [!NOTE]
> The web UI on port 7860 (`vieneu-web`) is a different program. This plugin needs the speech API on port 8000.

### 2. Install the plugin

```sh
enconvo plugin install hoangvantuan/enconvo-vieneu-tts@dist
```

Or in Enconvo, open **Plugins → Add** and give the same address. Keep `@dist`: that branch holds the built plugin and moves forward with every release.

### 3. Choose a voice

1. Open **Settings → Text-to-Speech → VieNeu TTS**.
2. Set **Server Address**, and **API Key** if the server has one.
3. Pick a **Voice** and press ▶ to hear it.
4. Press **Set as Default** to use it wherever Enconvo speaks.

## Updates

Enconvo checks the `dist` branch by itself every few hours and installs new releases. To update at once:

```sh
enconvo plugin update vieneu_tts
```

What changed is on the [Releases](https://github.com/hoangvantuan/enconvo-vieneu-tts/releases) page.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Server Address | `http://127.0.0.1:8000` | Where the speech API runs. |
| API Key | empty | The server's `VIENEU_API_KEY`, if it has one. |
| Voice | Hải Đăng | Read from the server. Press refresh after adding a voice there. |
| Speech Speed | 1x | Keeps the pitch. Needs ffmpeg for any speed but 1x. |
| Temperature | 0.8 | 0 to 2. Lower is steadier, higher is livelier but less predictable. |
| Top P | 0.95 | 0.01 to 1. Lower keeps to the likeliest sounds. |
| Top K | 25 | 1 to 1024. How many candidate sounds are considered at each step. |
| Repetition Penalty | 1.2 | 1 to 2. Raise it a little if a voice stutters or drags. |
| Characters per Chunk | 256 | 64 to 512. How long text is split, at sentence ends. |
| File Quality | 48 kHz | Sample rate of saved files. Live reading always uses 24 kHz. |

The defaults are VieNeu's own. Change one at a time and listen; most people never need to. VieNeu also reads the cues `[cười]`, `[thở dài]` and `[hắng giọng]` in the text (experimental).

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `Couldn't reach the VieNeu server` | Check that the computer is on and the API runs: open `http://<address>:8000/health` in a browser. From another computer, the server needs `HOST=0.0.0.0` and an open firewall port. |
| `has no VieNeu speech API` | The address is probably the web UI (7860). Use the API's port, 8000. |
| `refused the API key` | Enter the server's `VIENEU_API_KEY` in **API Key**. |
| `unknown voice` | Press refresh beside **Voice** and pick another one. Voices added through the API last until the server restarts. |
| Pauses between sentences | The server makes speech slower than it plays. See below. |

**A faster server.** VieNeu's [measurements](https://github.com/pnnbao97/VieNeu-TTS/blob/main/docs/streaming.md) put a 6-core CPU at about 0.6 seconds of work per second of speech. An NVIDIA GPU does better with several sentences at once. On a CPU with VNNI, `VIENEU_PRECISION=int8` is faster too; on CPUs without it, the audio can come out garbled.

## Privacy

The text to be read goes to the server address you set, and nowhere else from this plugin. Over plain `http`, anyone on the network path can read it: use a network you trust, a VPN such as Tailscale, or HTTPS. Enconvo stores the API key encrypted.

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as [SECURITY.md](SECURITY.md) describes.

## License

[MIT](LICENSE). VieNeu-TTS is a separate project by Phạm Nguyễn Ngọc Bảo under the Apache License 2.0; this plugin contains none of its code or models and is not affiliated with it or with Enconvo. Clone a voice only with its owner's permission.
