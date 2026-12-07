import { nanoid } from 'nanoid';
import type { Preset } from '../../lib/types';

export const BUILT_IN_PRESETS: Preset[] = [
  {
    id: 'classic-strip',
    name: 'Classic Strip',
    tagline: '4-cut vertical booth strip',
    version: 1,
    builtIn: true,
    pinned: true,
    layout: {
      kind: 'strip',
      shots: 4,
      paper: { w: 2, h: 6, unit: 'in' },
      padding: 22,
      gap: 14,
      radius: 4,
      duplicateForCutting: true,
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 3,
      intervalSec: 1.5,
      mirrorPreview: true,
      mirrorOutput: false,
      flash: true,
      sound: true,
      recordVideo: false,
      handsFree: true,
    },
    look: {
      filterId: 'none',
      intensity: 100,
      grain: 0,
      frameId: 'classic-white',
      background: { type: 'color', value: '#ffffff' },
      stickers: [],
      caption: {
        text: 'PHOTO BOOTH',
        font: 'Syne',
        color: '#14121a',
        dateStamp: false,
      },
    },
    poses: {
      mode: 'off',
      referenceIds: [],
      perShot: {},
      onlyDuringCountdown: true,
      ghostOpacity: 0.35,
    },
    share: { qr: true, ttlHours: 24, includeVideo: false },
  },
  {
    id: 'digicam-y2k',
    name: 'Digicam Y2K',
    tagline: '2×2 CCD flash + date stamp',
    version: 1,
    builtIn: true,
    pinned: true,
    layout: {
      kind: 'grid',
      shots: 4,
      paper: { w: 4, h: 6, unit: 'in' },
      padding: 24,
      gap: 14,
      radius: 10,
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 3,
      intervalSec: 1.5,
      mirrorPreview: true,
      mirrorOutput: true,
      flash: true,
      sound: true,
      recordVideo: true,
      handsFree: true,
    },
    look: {
      filterId: 'y2k',
      intensity: 95,
      grain: 28,
      frameId: 'y2k-chrome',
      background: {
        type: 'gradient',
        value: 'linear-gradient(135deg, #f4f4f8 0%, #b9bccb 45%, #f9f9fc 62%, #9a9db0 100%)',
      },
      stickers: [
        { uid: 'y2k-st-1', id: 'sparkle-lime', x: 0.12, y: 0.08, scale: 0.85, rotate: -12 },
        { uid: 'y2k-st-2', id: 'cd-disc', x: 0.89, y: 0.9, scale: 0.9, rotate: 14 },
      ],
      caption: {
        text: 'CYBER 2000s CLUB',
        font: 'DotGothic16',
        color: '#14121a',
        dateStamp: true,
      },
    },
    poses: {
      mode: 'pip',
      referenceIds: ['pose-peace', 'pose-shades'],
      perShot: { 0: 'pose-peace', 1: 'pose-shades' },
      onlyDuringCountdown: false,
      ghostOpacity: 0.35,
    },
    share: { qr: true, ttlHours: 24, includeVideo: true },
  },
  {
    id: 'film-roll',
    name: 'Film Roll',
    tagline: '3-cut warm 35mm sprocket',
    version: 1,
    builtIn: true,
    pinned: false,
    layout: {
      kind: 'strip',
      shots: 3,
      paper: { w: 2, h: 6, unit: 'in' },
      padding: 28,
      gap: 16,
      radius: 4,
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 5,
      intervalSec: 2,
      mirrorPreview: true,
      mirrorOutput: false,
      flash: true,
      sound: true,
      recordVideo: false,
      handsFree: true,
    },
    look: {
      filterId: 'film',
      intensity: 100,
      grain: 38,
      frameId: 'film-sprocket',
      background: { type: 'color', value: '#19171e' },
      stickers: [],
      caption: {
        text: 'KODAK-STYLE 400',
        font: 'DotGothic16',
        color: '#ff9638',
        dateStamp: true,
      },
    },
    poses: {
      mode: 'off',
      referenceIds: [],
      perShot: {},
      onlyDuringCountdown: true,
      ghostOpacity: 0.35,
    },
    share: { qr: true, ttlHours: 24, includeVideo: false },
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    tagline: 'Cream instant frame + note',
    version: 1,
    builtIn: true,
    pinned: false,
    layout: {
      kind: 'polaroid',
      shots: 1,
      paper: { w: 4, h: 5, unit: 'in' },
      padding: 28,
      gap: 0,
      radius: 4,
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 3,
      intervalSec: 1.5,
      mirrorPreview: true,
      mirrorOutput: false,
      flash: true,
      sound: true,
      recordVideo: false,
      handsFree: true,
    },
    look: {
      filterId: 'warm',
      intensity: 85,
      grain: 20,
      frameId: 'cream-paper',
      background: { type: 'color', value: '#fff6e9' },
      stickers: [{ uid: 'pol-st-1', id: 'heart-pink', x: 0.86, y: 0.88, scale: 0.75, rotate: 10 }],
      caption: {
        text: 'sunny memory ☆',
        font: 'Caveat',
        color: '#14121a',
        dateStamp: false,
      },
    },
    poses: {
      mode: 'off',
      referenceIds: [],
      perShot: {},
      onlyDuringCountdown: true,
      ghostOpacity: 0.35,
    },
    share: { qr: true, ttlHours: 24, includeVideo: false },
  },
  {
    id: 'photocard',
    name: 'Photocard',
    tagline: '55×85 mm holo idol card',
    version: 1,
    builtIn: true,
    pinned: true,
    layout: {
      kind: 'photocard',
      shots: 1,
      paper: { w: 55, h: 85, unit: 'mm' },
      padding: 20,
      gap: 0,
      radius: 14,
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 3,
      intervalSec: 1.5,
      mirrorPreview: true,
      mirrorOutput: true,
      flash: true,
      sound: true,
      recordVideo: true,
      handsFree: true,
    },
    look: {
      filterId: 'softglow',
      intensity: 90,
      grain: 8,
      frameId: 'holo-dream',
      background: {
        type: 'gradient',
        value: 'linear-gradient(135deg, #ff9ce3 0%, #b8f2ff 48%, #c6ff3d 100%)',
      },
      stickers: [
        { uid: 'pc-st-1', id: 'bow-ribbon', x: 0.14, y: 0.11, scale: 0.8, rotate: -15 },
        { uid: 'pc-st-2', id: 'sparkle-pink', x: 0.86, y: 0.16, scale: 0.72, rotate: 8 },
      ],
      caption: {
        text: 'LIMITED EDITION ★',
        font: 'Syne',
        color: '#14121a',
        dateStamp: false,
      },
    },
    poses: {
      mode: 'pip',
      referenceIds: ['pose-cheek-heart'],
      perShot: { 0: 'pose-cheek-heart' },
      onlyDuringCountdown: false,
      ghostOpacity: 0.35,
    },
    share: { qr: true, ttlHours: 24, includeVideo: true },
  },
  {
    id: 'duet-split',
    name: 'Duet Split',
    tagline: '4-pose left + right friend strip',
    version: 1,
    builtIn: true,
    pinned: true,
    layout: {
      kind: 'duet',
      shots: 4,
      paper: { w: 4, h: 6, unit: 'in' },
      padding: 18,
      gap: 10,
      radius: 2,
      duetSeam: 'clean',
      duetNames: ['', ''],
      duetPartnerSource: 'camera',
      imageFit: 'contain',
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 3,
      intervalSec: 1.5,
      mirrorPreview: true,
      mirrorOutput: true,
      flash: true,
      sound: true,
      recordVideo: false,
      handsFree: true,
    },
    look: {
      filterId: 'none',
      intensity: 100,
      grain: 0,
      frameId: 'classic-white',
      background: { type: 'color', value: '#ffffff' },
      stickers: [],
      caption: {
        text: '',
        font: 'Syne',
        color: '#111111',
        dateStamp: false,
      },
    },
    poses: {
      mode: 'ghost',
      referenceIds: ['pose-half-heart'],
      perShot: { 0: 'pose-half-heart' },
      onlyDuringCountdown: false,
      ghostOpacity: 0.28,
    },
    share: { qr: true, ttlHours: 24, includeVideo: false },
  },
  {
    id: 'import-duet',
    name: 'Import Duet',
    tagline: 'Your photo left · imported image right',
    version: 1,
    builtIn: true,
    pinned: true,
    layout: {
      kind: 'duet',
      shots: 4,
      paper: { w: 4, h: 6, unit: 'in' },
      padding: 18,
      gap: 10,
      radius: 2,
      duetSeam: 'clean',
      duetNames: ['', ''],
      duetPartnerSource: 'import',
      imageFit: 'contain',
    },
    capture: {
      timers: [3, 5, 10],
      defaultTimer: 3,
      intervalSec: 1.5,
      mirrorPreview: true,
      mirrorOutput: true,
      flash: true,
      sound: true,
      recordVideo: false,
      handsFree: true,
    },
    look: {
      filterId: 'none',
      intensity: 100,
      grain: 0,
      frameId: 'classic-white',
      background: { type: 'color', value: '#ffffff' },
      stickers: [],
      caption: {
        text: '',
        font: 'Syne',
        color: '#111111',
        dateStamp: false,
      },
    },
    poses: {
      mode: 'off',
      referenceIds: [],
      perShot: {},
      onlyDuringCountdown: false,
      ghostOpacity: 0.28,
    },
    share: { qr: true, ttlHours: 24, includeVideo: false },
  },
];

export function clonePreset(source: Preset, overrides?: Partial<Preset>): Preset {
  const copy = JSON.parse(JSON.stringify(source)) as Preset;
  return {
    ...copy,
    id: overrides?.id ?? `custom-${nanoid(8)}`,
    name: overrides?.name ?? `${source.name} Copy`,
    builtIn: false,
    version: 1,
    ...overrides,
  };
}

export function migratePreset(raw: unknown): Preset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.layout || !obj.capture || !obj.look) {
    return null;
  }
  const base = BUILT_IN_PRESETS[0];
  const merged: Preset = {
    ...JSON.parse(JSON.stringify(base)),
    ...(obj as Partial<Preset>),
    id: typeof obj.id === 'string' ? obj.id : `import-${nanoid(8)}`,
    version: 1,
    builtIn: false,
    layout: { ...base.layout, ...(obj.layout as Preset['layout']) },
    capture: { ...base.capture, ...(obj.capture as Preset['capture']) },
    look: { ...base.look, ...(obj.look as Preset['look']) },
    poses: { ...base.poses, ...(obj.poses as Partial<Preset['poses']> | undefined) },
    share: { ...base.share, ...(obj.share as Partial<Preset['share']> | undefined) },
  };
  return merged;
}

export function mergeBuiltInAndCustomPresets(stored: Preset[] | undefined): Preset[] {
  if (!stored || stored.length === 0) {
    return JSON.parse(JSON.stringify(BUILT_IN_PRESETS));
  }
  const custom = stored.filter((p) => !p.builtIn);
  const storedBuiltInMap = new Map(stored.filter((p) => p.builtIn).map((p) => [p.id, p]));
  const builtIns = BUILT_IN_PRESETS.map((b) => {
    const saved = storedBuiltInMap.get(b.id);
    // Preserve pinned status on built-ins, keep built-in definition authoritative
    return saved ? { ...JSON.parse(JSON.stringify(b)), pinned: saved.pinned ?? b.pinned } : JSON.parse(JSON.stringify(b));
  });
  return [...builtIns, ...custom];
}
