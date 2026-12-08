export type LayoutKind = 'strip' | 'grid' | 'single' | 'polaroid' | 'photocard' | 'duet';

export type SeamStyle = 'clean' | 'line' | 'zigzag' | 'torn' | 'heart';

export type BoothStage =
  | 'idle'
  | 'pickPreset'
  | 'cameraReady'
  | 'countdown'
  | 'capturing'
  | 'review'
  | 'edit'
  | 'output';

export interface LyricCue {
  id: string;
  text: string;
  poseHint?: string;
  referenceId?: string;
  startMs?: number;
}

export interface LyricTrack {
  title?: string;
  artist?: string;
  bpm?: number;
  audioBlobId?: string;
  cues: LyricCue[];
}

export interface StickerPlacement {
  uid: string;
  id: string;
  x: number; // normalized 0..1 relative to sheet width
  y: number; // normalized 0..1 relative to sheet height
  scale: number; // 0.3..3
  rotate: number; // degrees
}

export interface Preset {
  id: string;
  name: string;
  tagline?: string;
  version: 1;
  builtIn: boolean;
  pinned?: boolean;

  layout: {
    kind: LayoutKind;
    shots: number; // 1..6
    paper: { w: number; h: number; unit: 'in' | 'mm' };
    padding: number;
    gap: number;
    radius: number;
    duplicateForCutting?: boolean;
    duetSeam?: SeamStyle;
    duetNames?: [string, string];
    duetPartnerSource?: 'camera' | 'import';
    imageFit?: 'contain' | 'cover';
  };

  capture: {
    timers: number[]; // e.g. [3, 5, 10]
    defaultTimer: number; // 0 = off
    intervalSec: number; // pause between shots
    mirrorPreview: boolean;
    mirrorOutput: boolean;
    flash: boolean;
    sound: boolean;
    recordVideo: boolean;
    handsFree: boolean;
  };

  look: {
    filterId: string;
    intensity: number; // 0..100
    grain: number; // 0..100
    frameId: string;
    background: {
      type: 'color' | 'gradient' | 'image';
      value: string;
    };
    stickers: StickerPlacement[];
    caption: {
      text: string;
      font: 'Syne' | 'DM Sans' | 'Caveat' | 'DotGothic16';
      color: string;
      dateStamp: boolean;
    };
  };

  poses: {
    mode: 'off' | 'pip' | 'ghost';
    referenceIds: string[];
    perShot: Record<number, string>;
    onlyDuringCountdown?: boolean;
    ghostOpacity?: number;
  };

  lyrics?: LyricTrack;

  share: {
    qr: boolean;
    ttlHours: number;
    includeVideo: boolean;
  };
}

export interface ReferencePose {
  id: string;
  label: string;
  source: 'upload' | 'pack' | 'camera';
  blobId?: string;
  svgMarkup?: string;
  flip?: boolean;
}

export interface DuetState {
  mode: 'same-device' | 'remote';
  activeSide: 'left' | 'right';
  swapSides: boolean;
  inviteId?: string;
  inviteUrl?: string;
  hostReady: boolean;
  guestReady: boolean;
  leftShots: Blob[];
  rightShots: Blob[];
}

export interface SavedDuetInvite {
  inviteId: string;
  inviteUrl: string;
  presetId: string;
  presetName: string;
  seamStyle: SeamStyle;
  filterId: string;
  slotAspect: number;
  lyricCues?: string[];
  createdAt: number;
  ttlHours?: number;
  expiresAt?: number;
  collectedSubmissionIds?: string[];
  leftShots: Blob[];
}

export interface Session {
  id: string;
  presetId: string;
  presetName: string;
  createdAt: number;
  shots: Blob[];
  presetSnapshot?: Preset;
  duetPairs?: Array<{ left: Blob; right: Blob }>;
  sheet?: Blob;
  video?: Blob;
  submissionId?: string;
  share?: {
    id: string;
    url: string;
    deleteToken: string;
    expiresAt: number;
  };
  duet?: {
    inviteId?: string;
    role: 'host' | 'guest';
    leftBlob?: Blob;
    rightBlob?: Blob;
  };
}

export interface AppSettings {
  kioskMode: boolean;
  kioskAutoResetSec: number;
  adminPin: string;
  muted: boolean;
  shareApiBaseUrl: string;
  eventTitle: string;
  language: 'en';
  recordMicAudio: boolean;
  videoSource: 'camera' | 'composite';
}
