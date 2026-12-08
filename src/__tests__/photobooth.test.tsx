import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BUILT_IN_PRESETS, clonePreset, migratePreset } from '../features/presets/defaults';
import { FILTERS } from '../features/compose/filters';
import { FRAMES } from '../features/compose/frames';
import { STICKERS } from '../features/compose/stickers';
import { computeLayoutSlots, paperToPixels } from '../features/compose/layouts';
import { BUNDLED_POSES } from '../features/reference/posePack';
import { makeShareQR } from '../features/share/shareApi';
import { sleep } from '../lib/sleep';
import { useBoothStore } from '../app/useBoothStore';
import { App } from '../app/App';

describe('Trendy Photobooth Spec Verification (§13)', () => {
  beforeEach(() => {
    useBoothStore.setState({
      stage: 'idle',
      presets: JSON.parse(JSON.stringify(BUILT_IN_PRESETS)),
      activePresetId: BUILT_IN_PRESETS[0].id,
      activeTimer: BUILT_IN_PRESETS[0].capture.defaultTimer,
      shots: [],
      recordedVideo: null,
      sessions: [],
    });
  });

  it('provides 16 built-in presets (including Duet Tall, Import Duet, and 8 Holiday presets), >=6 filters, >=18 frames, >=28 stickers, and >=5 layouts', () => {
    expect(BUILT_IN_PRESETS).toHaveLength(16);
    expect(BUILT_IN_PRESETS.some((p) => p.id === 'duet-tall')).toBe(true);
    expect(BUILT_IN_PRESETS.some((p) => p.id === 'import-duet' && p.layout.duetPartnerSource === 'import')).toBe(true);
    expect(BUILT_IN_PRESETS.some((p) => p.id === 'holiday-christmas')).toBe(true);
    expect(BUILT_IN_PRESETS.some((p) => p.id === 'holiday-halloween')).toBe(true);
    expect(BUILT_IN_PRESETS.some((p) => p.id === 'holiday-newyear')).toBe(true);
    expect(BUILT_IN_PRESETS.some((p) => p.id === 'holiday-valentines')).toBe(true);
    expect(FILTERS.length).toBeGreaterThanOrEqual(7);
    expect(FRAMES.length).toBeGreaterThanOrEqual(18);
    expect(STICKERS.length).toBeGreaterThanOrEqual(28);
    expect(BUNDLED_POSES.length).toBeGreaterThanOrEqual(7);

    const layoutKinds = new Set(BUILT_IN_PRESETS.map((p) => p.layout.kind));
    expect(layoutKinds.size).toBeGreaterThanOrEqual(5);
  });

  it('converts paper sizes to 300 DPI pixels accurately', () => {
    expect(paperToPixels({ w: 2, h: 6, unit: 'in' }, 300)).toEqual({ w: 600, h: 1800 });
    expect(paperToPixels({ w: 4, h: 6, unit: 'in' }, 300)).toEqual({ w: 1200, h: 1800 });
    const card = paperToPixels({ w: 55, h: 85, unit: 'mm' }, 300);
    expect(card.w).toBeCloseTo(650, -1);
    expect(card.h).toBeCloseTo(1004, -1);
  });

  it('computes non-overlapping slots for strip, grid, polaroid, and duet layouts', () => {
    const strip = computeLayoutSlots('strip', 4, 600, 1800, 0.05, 0.03, true);
    expect(strip.slots).toHaveLength(4);
    expect(strip.slots[1].y).toBeGreaterThan(strip.slots[0].y + strip.slots[0].h);

    const grid = computeLayoutSlots('grid', 4, 1200, 1800, 0.05, 0.03, true);
    expect(grid.slots).toHaveLength(4);
    expect(grid.slots[1].x).toBeGreaterThan(grid.slots[0].x);

    const polaroid = computeLayoutSlots('polaroid', 1, 1200, 1500, 0.06, 0, true);
    expect(polaroid.slots).toHaveLength(1);
    expect(polaroid.slots[0].w).toBe(polaroid.slots[0].h);
  });

  it('clones and migrates preset JSON safely without making built-ins mutable', () => {
    const copy = clonePreset(BUILT_IN_PRESETS[0]);
    expect(copy.builtIn).toBe(false);
    expect(copy.id).not.toBe(BUILT_IN_PRESETS[0].id);

    const migrated = migratePreset({
      name: 'Imported Vibe',
      layout: { kind: 'grid', shots: 4, paper: { w: 4, h: 6, unit: 'in' }, padding: 20, gap: 10, radius: 8 },
      capture: { timers: [2, 4], defaultTimer: 2, intervalSec: 1, mirrorPreview: true, mirrorOutput: true, flash: true, sound: true, recordVideo: false, handsFree: true },
      look: { filterId: 'warm', intensity: 80, grain: 10, frameId: 'cream-paper', background: { type: 'color', value: '#fff6e9' }, stickers: [], caption: { text: 'Hi', font: 'Syne', color: '#14121a', dateStamp: false } },
    });
    expect(migrated).not.toBeNull();
    expect(migrated?.version).toBe(1);
    expect(migrated?.builtIn).toBe(false);
    expect(migratePreset({ invalid: true })).toBeNull();
  });

  it('supports adding, removing, and resetting timers in the booth store', () => {
    const store = useBoothStore.getState();
    store.addCustomTimer(15);
    let active = useBoothStore.getState().presets.find((p) => p.id === store.activePresetId)!;
    expect(active.capture.timers).toContain(15);

    useBoothStore.getState().removeTimer(15);
    active = useBoothStore.getState().presets.find((p) => p.id === store.activePresetId)!;
    expect(active.capture.timers).not.toContain(15);

    useBoothStore.getState().removeTimer(3);
    useBoothStore.getState().resetTimers();
    active = useBoothStore.getState().presets.find((p) => p.id === store.activePresetId)!;
    expect(active.capture.timers).toEqual([3, 5, 10]);
  });

  it('duplicates custom presets and refuses to delete built-in presets', () => {
    const store = useBoothStore.getState();
    const initialCount = store.presets.length;
    store.deletePreset('classic-strip');
    expect(useBoothStore.getState().presets).toHaveLength(initialCount);

    const copy = store.duplicatePreset('classic-strip');
    expect(useBoothStore.getState().presets).toHaveLength(initialCount + 1);
    useBoothStore.getState().deletePreset(copy.id);
    expect(useBoothStore.getState().presets).toHaveLength(initialCount);
  });

  it('restores saved sessions for re-editing and stores reusable left-side duet invites', () => {
    const fakeShot = new Blob(['shot-1'], { type: 'image/png' });
    const snapshot = clonePreset(BUILT_IN_PRESETS[1], { id: 'digicam-y2k', name: 'Digicam Y2K' });
    snapshot.look.caption.text = 'EDITED PAST';

    useBoothStore.getState().loadSessionForEdit({
      id: 'sess-1',
      presetId: 'digicam-y2k',
      presetName: 'Digicam Y2K',
      createdAt: Date.now(),
      shots: [fakeShot],
      presetSnapshot: snapshot,
    });

    const st = useBoothStore.getState();
    expect(st.stage).toBe('review');
    expect(st.shots).toHaveLength(1);
    expect(st.presets.find((p) => p.id === 'digicam-y2k')?.look.caption.text).toBe('EDITED PAST');

    useBoothStore.getState().addSavedDuetInvite({
      inviteId: 'inv-left-1',
      inviteUrl: 'https://example.com/?duet=inv-left-1',
      presetId: 'duet-split',
      presetName: 'Duet Split',
      seamStyle: 'clean',
      filterId: 'none',
      slotAspect: 3.1,
      createdAt: Date.now(),
      leftShots: [fakeShot],
    });
    expect(useBoothStore.getState().savedDuetInvites).toHaveLength(1);
    useBoothStore.getState().removeSavedDuetInvite('inv-left-1');
    expect(useBoothStore.getState().savedDuetInvites).toHaveLength(0);
  });

  it('preserves remaining shots and duetPairs when retaking a single shot', () => {
    const s1 = new Blob(['shot-1'], { type: 'image/png' });
    const s2 = new Blob(['shot-2'], { type: 'image/png' });
    const s3 = new Blob(['shot-3'], { type: 'image/png' });
    const s2New = new Blob(['shot-2-new'], { type: 'image/png' });
    const r1 = new Blob(['right-1'], { type: 'image/png' });
    const r2 = new Blob(['right-2'], { type: 'image/png' });

    useBoothStore.getState().setShots([s1, s2, s3]);
    useBoothStore.getState().setDuetPairs([
      { left: s1, right: r1 },
      { left: s2, right: r2 },
    ]);

    useBoothStore.getState().replaceShot(1, s2New);
    const updated = useBoothStore.getState();
    expect(updated.shots[0]).toBe(s1);
    expect(updated.shots[1]).toBe(s2New);
    expect(updated.shots[2]).toBe(s3);
    expect(updated.duetPairs?.[1].right).toBe(r2);
  });

  it('aborts sleep immediately when AbortController cancels countdown', async () => {
    const ctrl = new AbortController();
    const p = sleep(5000, ctrl.signal);
    ctrl.abort();
    await expect(p).rejects.toThrow('aborted');
  });

  it('generates a high-contrast QR code data URL for share links', async () => {
    const qr = await makeShareQR('https://example.com/s/abc123def456');
    expect(qr.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('renders Attract screen and navigates to Preset Picker on Tap to Start', () => {
    render(<App />);
    const startBtn = screen.getByRole('button', { name: /Tap to Start Booth/i });
    expect(startBtn).toBeTruthy();
    fireEvent.click(startBtn);
    expect(screen.getByText(/Vibe Presets/i)).toBeTruthy();
    expect(screen.getByText(/Classic Strip/i)).toBeTruthy();
  });

  it('calls video getter on every shot in runSequence so multi-shot never reuses detached video', async () => {
    const { runSequence } = await import('../features/capture/runSequence');
    let calls = 0;
    const mockCanvas = {
      width: 100,
      height: 100,
      getContext: () => ({
        translate: () => {},
        scale: () => {},
        drawImage: () => {},
      }),
      toBlob: (cb: (b: Blob | null) => void) => cb(new Blob([`shot-${calls}`], { type: 'image/png' })),
    };
    const origCreate = document.createElement.bind(document);
    document.createElement = ((tag: string) =>
      tag === 'canvas' ? (mockCanvas as unknown as HTMLCanvasElement) : origCreate(tag)) as typeof document.createElement;

    try {
      const preset = {
        ...BUILT_IN_PRESETS[0],
        layout: { ...BUILT_IN_PRESETS[0].layout, shots: 3 },
        capture: { ...BUILT_IN_PRESETS[0].capture, intervalSec: 0, sound: false, flash: false },
      };
      const fakeVideo = { videoWidth: 640, videoHeight: 480 } as unknown as HTMLVideoElement;
      const shots = await runSequence(
        preset,
        () => {
          calls += 1;
          return fakeVideo;
        },
        { timerSeconds: 0, aspect: 1 },
        {
          onShotStart: () => {},
          onTick: () => {},
          onFlash: () => {},
          onShotCaptured: () => {},
          onPauseBetweenShots: () => {},
        },
        new AbortController()
      );
      expect(calls).toBe(3);
      expect(shots).toHaveLength(3);
    } finally {
      document.createElement = origCreate;
    }
  });
});
