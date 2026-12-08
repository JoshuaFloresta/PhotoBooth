import { get, set, del } from 'idb-keyval';
import type { AppSettings, Preset, ReferencePose, SavedDuetInvite, Session } from './types';

const KEYS = {
  presets: 'pb:presets:v1',
  sessions: 'pb:sessions:v1',
  savedDuetInvites: 'pb:saved-duet-invites:v1',
  blobs: 'pb:blob:',
  refs: 'pb:refs:v1',
  settings: 'pb:settings:v1',
  shareSession: 'pb:local-share:',
  duetInvite: 'pb:local-duet:',
} as const;

const memoryFallback = new Map<string, unknown>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

async function safeGet<T>(key: string): Promise<T | undefined> {
  if (!hasIndexedDb()) return memoryFallback.get(key) as T | undefined;
  try {
    return await get<T>(key);
  } catch {
    return memoryFallback.get(key) as T | undefined;
  }
}

async function safeSet(key: string, value: unknown): Promise<void> {
  memoryFallback.set(key, value);
  if (!hasIndexedDb()) return;
  try {
    await set(key, value);
  } catch {
    // Keep memory fallback if storage quota or private mode rejects IndexedDB
  }
}

async function safeDel(key: string): Promise<void> {
  memoryFallback.delete(key);
  if (!hasIndexedDb()) return;
  try {
    await del(key);
  } catch {
    // Ignore
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  kioskMode: false,
  kioskAutoResetSec: 60,
  adminPin: '1234',
  muted: false,
  shareApiBaseUrl: import.meta.env.VITE_SHARE_API_URL || '',
  eventTitle: 'Photobooth',
  language: 'en',
  recordMicAudio: false,
  videoSource: 'camera',
};

export async function loadPresetsFromDb(): Promise<Preset[] | undefined> {
  return safeGet<Preset[]>(KEYS.presets);
}

export async function savePresetsToDb(presets: Preset[]): Promise<void> {
  await safeSet(KEYS.presets, presets);
}

export async function saveBlobToDb(id: string, blob: Blob): Promise<void> {
  await safeSet(`${KEYS.blobs}${id}`, blob);
}

export async function loadBlobFromDb(id: string): Promise<Blob | undefined> {
  return safeGet<Blob>(`${KEYS.blobs}${id}`);
}

export async function deleteBlobFromDb(id: string): Promise<void> {
  await safeDel(`${KEYS.blobs}${id}`);
}

export async function loadSessionsFromDb(): Promise<Session[]> {
  const list = (await safeGet<Session[]>(KEYS.sessions)) ?? [];
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const cutoff = Date.now() - sevenDaysMs;
  const fresh = list.filter((s) => s.createdAt >= cutoff);
  if (fresh.length !== list.length) {
    await safeSet(KEYS.sessions, fresh);
  }
  return fresh;
}

export async function saveSessionsToDb(sessions: Session[]): Promise<void> {
  await safeSet(KEYS.sessions, sessions);
}

export async function loadCustomReferencesFromDb(): Promise<ReferencePose[]> {
  return (await safeGet<ReferencePose[]>(KEYS.refs)) ?? [];
}

export async function saveCustomReferencesToDb(refs: ReferencePose[]): Promise<void> {
  await safeSet(KEYS.refs, refs);
}

export async function loadSettingsFromDb(): Promise<AppSettings> {
  const saved = await safeGet<Partial<AppSettings>>(KEYS.settings);
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveSettingsToDb(settings: AppSettings): Promise<void> {
  await safeSet(KEYS.settings, settings);
}

export interface LocalShareRecord {
  id: string;
  createdAt: number;
  expiresAt: number;
  deleteToken: string;
  eventTitle?: string;
  sheetBlob: Blob;
  videoBlob?: Blob;
}

export async function saveLocalShareRecord(record: LocalShareRecord): Promise<void> {
  await safeSet(`${KEYS.shareSession}${record.id}`, record);
}

export async function loadLocalShareRecord(id: string): Promise<LocalShareRecord | undefined> {
  const rec = await safeGet<LocalShareRecord>(`${KEYS.shareSession}${id}`);
  if (rec && rec.expiresAt < Date.now()) {
    await safeDel(`${KEYS.shareSession}${id}`);
    return undefined;
  }
  return rec;
}

export async function deleteLocalShareRecord(id: string): Promise<void> {
  await safeDel(`${KEYS.shareSession}${id}`);
}

export interface LocalDuetRecord {
  inviteId: string;
  createdAt: number;
  expiresAt: number;
  presetId: string;
  seamStyle: string;
  filterId?: string;
  slotAspect?: number;
  lyricCues?: string[];
  hostShots: Blob[];
  mergedShots?: Blob[];
  completed: boolean;
}

export async function saveLocalDuetRecord(record: LocalDuetRecord): Promise<void> {
  await safeSet(`${KEYS.duetInvite}${record.inviteId}`, record);
}

export async function loadLocalDuetRecord(inviteId: string): Promise<LocalDuetRecord | undefined> {
  const rec = await safeGet<LocalDuetRecord>(`${KEYS.duetInvite}${inviteId}`);
  if (rec && rec.expiresAt < Date.now()) {
    await safeDel(`${KEYS.duetInvite}${inviteId}`);
    return undefined;
  }
  return rec;
}

export async function loadSavedDuetInvitesFromDb(): Promise<SavedDuetInvite[]> {
  return (await safeGet<SavedDuetInvite[]>(KEYS.savedDuetInvites)) ?? [];
}

export async function saveSavedDuetInvitesToDb(invites: SavedDuetInvite[]): Promise<void> {
  await safeSet(KEYS.savedDuetInvites, invites);
}
