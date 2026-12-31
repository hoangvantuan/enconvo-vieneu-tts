# Contributing

Issues and pull requests are welcome, in English or Vietnamese. For a larger change, open an issue first.

## Develop

You need Node.js 22.18 or later (24 recommended), and ffmpeg for all the tests.

```sh
npm ci
npm run typecheck
npm test                              # uses a stand-in server, no VieNeu needed
scripts/build-dist.sh 0.0.0-dev out   # builds and validates without touching your Enconvo
npm run build                         # installs into your running Enconvo
```

`npm run build` replaces an installed copy of the plugin. To return to the released one, run `enconvo plugin uninstall vieneu_tts` and install it from `@dist` again; uninstalling also removes the plugin's settings.

| File | What it does |
| --- | --- |
| `src/say.ts` | The voice provider Enconvo calls: `_toFile` for files, `speechStream` for live reading. |
| `src/server.ts` | Client for the VieNeu speech API: request limit, busy retries, errors. |
| `src/audio.ts` | Speed changes and file formats, through ffmpeg. |
| `src/settings.ts` | Reads and checks the user's settings. |
| `src/api/voices.ts` | The voice list for the settings page. |

`speechStream` is not in Enconvo's plugin documentation. Enconvo 2.5.23 looks for it on a provider and expects raw 16-bit mono audio at 24 kHz. If a later version stops calling it, reading falls back to `_toFile`.

## Pull requests and releases

Branch from `main` and open a pull request; CI runs the checks above. Write commits as [Conventional Commits](https://www.conventionalcommits.org), because they set the next version:

| Commit | Next version |
| --- | --- |
| `fix: …` or anything else | 1.2.3 → 1.2.4 |
| `feat: …` | 1.2.3 → 1.3.0 |
| `feat!: …` or `BREAKING CHANGE:` in the body | 1.2.3 → 2.0.0 |

Merging into `main` releases by itself when the built plugin changed: [`release.yml`](.github/workflows/release.yml) commits the build to branch `dist` and creates the GitHub release. Never edit `dist` or the `version` in `package.json` by hand.

Leave server addresses, keys and private text out of commits, issues and logs. By contributing, you agree that your work is under the [MIT License](LICENSE).
