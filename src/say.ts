import { TTSProvider } from "@enconvo/api";
import { atSpeed, save } from "./audio.ts";
import { speak } from "./server.ts";
import { plain, readingSpeed, type PluginOptions } from "./settings.ts";

/** Enconvo's player reads streamed speech as 16-bit mono at this rate. */
const STREAM_SAMPLE_RATE = 24_000;

/** Newer Enconvo versions also pass a signal that fires when the user stops the reading. */
type Cancellable = { signal?: AbortSignal };

export default function main(options: any) {
    return new VieNeuVoice({ options });
}

class VieNeuVoice extends TTSProvider {
    private settings(): PluginOptions {
        return this.options as unknown as PluginOptions;
    }

    private voice(voice?: string): string | undefined {
        return voice || (plain(this.options.voice) as string | undefined) || undefined;
    }

    protected async _toFile({ text, audioFilePath, voice, speed, signal }: TTSProvider._ToFileTTSParams & Cancellable): Promise<TTSProvider.TTSItem> {
        const settings = this.settings();
        const sampleRate = Number(plain(settings.file_sample_rate)) || 48_000;
        const audio = speak(settings, { text, voice: this.voice(voice), sampleRate, signal });
        return { path: await save(audio, sampleRate, readingSpeed(settings, speed), audioFilePath), text };
    }

    /**
     * Speech while it is being made, so a sentence starts playing before it is finished.
     * Enconvo looks for this method on a voice provider; one without it is read from files.
     */
    speechStream({ text, voice, speed, signal }: { text: string; voice?: string; speed?: number } & Cancellable): AsyncGenerator<Buffer> {
        const settings = this.settings();
        const audio = speak(settings, { text, voice: this.voice(voice), sampleRate: STREAM_SAMPLE_RATE, signal });
        return atSpeed(audio, STREAM_SAMPLE_RATE, readingSpeed(settings, speed));
    }
}
