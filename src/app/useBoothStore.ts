import { nanoid } from 'nanoid';
import { create } from 'zustand';
import { soundEngine } from '../lib/sound';
import {
  DEFAULT_SETTINGS,
  loadCustomReferencesFromDb,
  loadPresetsFromDb,
  loadSavedDuetInvitesFromDb,
  loadSessionsFromDb,
  loadSettingsFromDb,
  saveCustomReferencesToDb,
  savePresetsToDb,
  saveSavedDuetInvitesToDb,
  saveSessionsToDb,
  saveSettingsToDb,
} from '../lib/storage';
import type { AppSettings, BoothStage, Preset, ReferencePose, SavedDuetInvite, Session } from '../lib/types';
import { BUILT_IN_PRESETS, clonePreset, mergeBuiltInAndCustomPresets } from '../features/presets/defaults';

export interface DuetPair {
  left: Blob;
  right: Blob;
}

interface BoothStore {
  hydrated: boolean;
  stage: BoothStage;
  presets: Preset[];
  activePresetId: string;
  activeTimer: number;
  shots: Blob[];
  duetPairs: DuetPair[] | null;
  recordedVideo: Blob | null;
  sessions: Session[];
  savedDuetInvites: SavedDuetInvite[];
  customReferences: ReferencePose[];
  settings: AppSettings;

  hydrate: () => Promise<void>;
  setStage: (stage: BoothStage) => void;
  selectPreset: (id: string) => void;
  setActiveTimer: (sec: number) => void;
  addCustomTimer: (sec: number) => void;
  removeTimer: (sec: number) => void;
  resetTimers: () => void;

  updatePreset: (preset: Preset) => void;
  duplicatePreset: (id: string) => Preset;
  deletePreset: (id: string) => void;
  resetPresetToDefault: (id: string) => void;
  importPreset: (preset: Preset) => void;

  setShots: (shots: Blob[]) => void;
  setDuetPairs: (pairs: DuetPair[] | null) => void;
  replaceShot: (index: number, blob: Blob) => void;
  setRecordedVideo: (video: Blob | null) => void;
  resetSessionCapture: () => void;

  addSession: (session: Session) => void;
  updateSession: (sessionId: string, patch: Partial<Session>) => void;
  clearSessions: () => void;
  addSavedDuetInvite: (invite: SavedDuetInvite) => void;
  markDuetSubmissionCollected: (inviteId: string, submissionId: string) => void;
  removeSavedDuetInvite: (inviteId: string) => void;
  clearSavedDuetInvites: () => void;
  loadSessionForEdit: (session: Session) => void;
  addCustomReference: (ref: ReferencePose) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
}

export const useBoothStore = create<BoothStore>((set, get) => ({
  hydrated: false,
  stage: 'idle',
  presets: BUILT_IN_PRESETS,
  activePresetId: BUILT_IN_PRESETS[0].id,
  activeTimer: BUILT_IN_PRESETS[0].capture.defaultTimer,
  shots: [],
  duetPairs: null,
  recordedVideo: null,
  sessions: [],
  savedDuetInvites: [],
  customReferences: [],
  settings: DEFAULT_SETTINGS,

  hydrate: async () => {
    const [storedPresets, sessions, savedDuetInvites, customReferences, settings] = await Promise.all([
      loadPresetsFromDb(),
      loadSessionsFromDb(),
      loadSavedDuetInvitesFromDb(),
      loadCustomReferencesFromDb(),
      loadSettingsFromDb(),
    ]);
    const presets = mergeBuiltInAndCustomPresets(storedPresets);
    soundEngine.setMuted(settings.muted);
    const first = presets.find((p) => p.pinned) ?? presets[0];
    set({
      hydrated: true,
      presets,
      activePresetId: first.id,
      activeTimer: first.capture.defaultTimer,
      sessions,
      savedDuetInvites,
      customReferences,
      settings,
    });
  },

  setStage: (stage) => set({ stage }),

  selectPreset: (id) => {
    const preset = get().presets.find((p) => p.id === id);
    if (!preset) return;
    set({
      activePresetId: id,
      activeTimer: preset.capture.defaultTimer,
    });
  },

  setActiveTimer: (sec) => set({ activeTimer: Math.max(0, Math.min(60, sec)) }),

  addCustomTimer: (sec) => {
    const clean = Math.max(1, Math.min(60, Math.round(sec)));
    const { presets, activePresetId } = get();
    const current = presets.find((p) => p.id === activePresetId);
    if (!current) return;
    const nextTimers = Array.from(new Set([...current.capture.timers, clean])).sort((a, b) => a - b);
    const updated: Preset = {
      ...current,
      capture: { ...current.capture, timers: nextTimers },
    };
    get().updatePreset(updated);
    set({ activeTimer: clean });
  },

  removeTimer: (sec) => {
    const { presets, activePresetId, activeTimer } = get();
    const current = presets.find((p) => p.id === activePresetId);
    if (!current) return;
    const nextTimers = current.capture.timers.filter((t) => t !== sec);
    const updated: Preset = {
      ...current,
      capture: {
        ...current.capture,
        timers: nextTimers,
        defaultTimer: current.capture.defaultTimer === sec ? 0 : current.capture.defaultTimer,
      },
    };
    get().updatePreset(updated);
    if (activeTimer === sec) {
      set({ activeTimer: nextTimers[0] ?? 0 });
    }
  },

  resetTimers: () => {
    const { presets, activePresetId } = get();
    const current = presets.find((p) => p.id === activePresetId);
    if (!current) return;
    const updated: Preset = {
      ...current,
      capture: { ...current.capture, timers: [3, 5, 10], defaultTimer: 3 },
    };
    get().updatePreset(updated);
    set({ activeTimer: 3 });
  },

  updatePreset: (preset) => {
    const next = get().presets.map((p) => (p.id === preset.id ? preset : p));
    set({ presets: next });
    void savePresetsToDb(next);
  },

  duplicatePreset: (id) => {
    const source = get().presets.find((p) => p.id === id) ?? get().presets[0];
    const copy = clonePreset(source, { id: `custom-${nanoid(8)}` });
    const next = [...get().presets, copy];
    set({
      presets: next,
      activePresetId: copy.id,
      activeTimer: copy.capture.defaultTimer,
    });
    void savePresetsToDb(next);
    return copy;
  },

  deletePreset: (id) => {
    const target = get().presets.find((p) => p.id === id);
    if (!target || target.builtIn) return;
    const next = get().presets.filter((p) => p.id !== id);
    const fallback = next[0];
    set({
      presets: next,
      activePresetId: get().activePresetId === id ? fallback.id : get().activePresetId,
    });
    void savePresetsToDb(next);
  },

  resetPresetToDefault: (id) => {
    const builtIn = BUILT_IN_PRESETS.find((b) => b.id === id);
    if (!builtIn) return;
    const restored = JSON.parse(JSON.stringify(builtIn)) as Preset;
    const next = get().presets.map((p) => (p.id === id ? restored : p));
    set({
      presets: next,
      activeTimer: get().activePresetId === id ? restored.capture.defaultTimer : get().activeTimer,
    });
    void savePresetsToDb(next);
  },

  importPreset: (preset) => {
    const copy = clonePreset(preset, { id: `import-${nanoid(8)}`, name: preset.name });
    const next = [...get().presets, copy];
    set({ presets: next, activePresetId: copy.id, activeTimer: copy.capture.defaultTimer });
    void savePresetsToDb(next);
  },

  setShots: (shots) => set({ shots }),

  setDuetPairs: (duetPairs) => set({ duetPairs }),

  replaceShot: (index, blob) => {
    const next = [...get().shots];
    next[index] = blob;
    set({ shots: next });
  },

  setRecordedVideo: (recordedVideo) => set({ recordedVideo }),

  resetSessionCapture: () => set({ shots: [], duetPairs: null, recordedVideo: null }),

  addSession: (session) => {
    const existing = get().sessions;
    if (session.submissionId && session.duet?.inviteId) {
      const match = existing.find(
        (s) => s.submissionId === session.submissionId && s.duet?.inviteId === session.duet?.inviteId
      );
      if (match) {
        const next = existing.map((s) => (s.id === match.id ? { ...s, ...session, id: match.id } : s));
        set({ sessions: next });
        void saveSessionsToDb(next);
        return;
      }
    }
    const next = [session, ...existing].slice(0, 30);
    set({ sessions: next });
    void saveSessionsToDb(next);
  },

  updateSession: (sessionId, patch) => {
    const next = get().sessions.map((s) => (s.id === sessionId ? { ...s, ...patch } : s));
    set({ sessions: next });
    void saveSessionsToDb(next);
  },

  clearSessions: () => {
    set({ sessions: [] });
    void saveSessionsToDb([]);
  },

  addSavedDuetInvite: (invite) => {
    const deduped = get().savedDuetInvites.filter((i) => i.inviteId !== invite.inviteId);
    const next = [invite, ...deduped].slice(0, 20);
    set({ savedDuetInvites: next });
    void saveSavedDuetInvitesToDb(next);
  },

  markDuetSubmissionCollected: (inviteId, submissionId) => {
    const next = get().savedDuetInvites.map((inv) => {
      if (inv.inviteId !== inviteId) return inv;
      const existing = inv.collectedSubmissionIds ?? [];
      if (existing.includes(submissionId)) return inv;
      return { ...inv, collectedSubmissionIds: [...existing, submissionId] };
    });
    set({ savedDuetInvites: next });
    void saveSavedDuetInvitesToDb(next);
  },

  removeSavedDuetInvite: (inviteId) => {
    const next = get().savedDuetInvites.filter((i) => i.inviteId !== inviteId);
    set({ savedDuetInvites: next });
    void saveSavedDuetInvitesToDb(next);
  },

  clearSavedDuetInvites: () => {
    set({ savedDuetInvites: [] });
    void saveSavedDuetInvitesToDb([]);
  },

  loadSessionForEdit: (session) => {
    const presets = get().presets;
    const existing = presets.find((p) => p.id === session.presetId);
    if (session.presetSnapshot && existing) {
      const restored: Preset = {
        ...(JSON.parse(JSON.stringify(session.presetSnapshot)) as Preset),
        id: existing.id,
        builtIn: existing.builtIn,
      };
      const updated = presets.map((p) => (p.id === existing.id ? restored : p));
      set({
        presets: updated,
        activePresetId: existing.id,
        shots: session.shots,
        duetPairs: session.duetPairs ?? null,
        recordedVideo: session.video ?? null,
        stage: 'review',
      });
      void savePresetsToDb(updated);
      return;
    }
    set({
      activePresetId: existing ? existing.id : presets[0].id,
      shots: session.shots,
      duetPairs: session.duetPairs ?? null,
      recordedVideo: session.video ?? null,
      stage: 'review',
    });
  },

  addCustomReference: (ref) => {
    const next = [ref, ...get().customReferences];
    set({ customReferences: next });
    void saveCustomReferencesToDb(next);
  },

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    soundEngine.setMuted(next.muted);
    set({ settings: next });
    void saveSettingsToDb(next);
  },
}));
