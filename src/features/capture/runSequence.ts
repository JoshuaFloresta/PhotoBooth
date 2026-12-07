import { sleep } from '../../lib/sleep';
import { soundEngine, triggerHaptic } from '../../lib/sound';
import type { Preset } from '../../lib/types';
import { grabFrame } from './grabFrame';

export interface SequenceCallbacks {
  onShotStart: (shotIndex: number) => void;
  onTick: (secondsLeft: number, shotIndex: number) => void;
  onFlash: () => void;
  onShotCaptured: (shotIndex: number, blob: Blob, canvas: HTMLCanvasElement) => void;
  onPauseBetweenShots: (secondsLeft: number) => void;
}

export async function countdown(
  seconds: number,
  bpm: number | undefined,
  onTick: (n: number) => void,
  signal: AbortSignal,
  soundEnabled: boolean
) {
  const beatMs = bpm && bpm >= 40 && bpm <= 220 ? Math.round(60_000 / bpm) : 1000;
  for (let n = seconds; n > 0; n--) {
    onTick(n);
    if (soundEnabled) {
      soundEngine.playTick(n === 1);
    }
    await sleep(beatMs, signal);
  }
}

export async function runSequence(
  preset: Preset,
  videoElOrGetter: HTMLVideoElement | (() => HTMLVideoElement | null),
  options: {
    timerSeconds: number;
    aspect: number;
    startAtShot?: number;
    singleShotOnly?: boolean;
  },
  callbacks: SequenceCallbacks,
  ctrl: AbortController
): Promise<Blob[]> {
  const total = options.singleShotOnly ? 1 : preset.layout.shots;
  const startIdx = options.startAtShot ?? 0;
  const results: Blob[] = [];

  for (let offset = 0; offset < total; offset++) {
    const shotIndex = startIdx + offset;
    callbacks.onShotStart(shotIndex);

    if (options.timerSeconds > 0) {
      await countdown(
        options.timerSeconds,
        preset.lyrics?.bpm,
        (n) => callbacks.onTick(n, shotIndex),
        ctrl.signal,
        preset.capture.sound
      );
    }

    if (preset.capture.flash) {
      callbacks.onFlash();
    }
    if (preset.capture.sound) {
      soundEngine.playShutter();
    }
    triggerHaptic(35);

    const videoEl =
      typeof videoElOrGetter === 'function' ? videoElOrGetter() : videoElOrGetter;
    if (!videoEl) {
      throw new Error('Camera video element unavailable');
    }

    const frameCanvas = grabFrame(videoEl, {
      aspect: options.aspect,
      mirror: preset.capture.mirrorOutput,
    });
    const blob = await new Promise<Blob>((resolve, reject) => {
      frameCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode frame'))), 'image/png');
    });

    results.push(blob);
    callbacks.onShotCaptured(shotIndex, blob, frameCanvas);

    if (offset < total - 1 && preset.capture.intervalSec > 0) {
      const pauseSec = Math.max(1, Math.round(preset.capture.intervalSec));
      for (let p = pauseSec; p > 0; p--) {
        callbacks.onPauseBetweenShots(p);
        await sleep(1000, ctrl.signal);
      }
    }
  }

  return results;
}
