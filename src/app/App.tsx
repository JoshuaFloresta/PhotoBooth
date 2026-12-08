import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  Layers,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Preset, Session } from '../lib/types';
import { nanoid } from 'nanoid';
import { CameraStage } from '../features/camera/CameraStage';
import { canvasToBlob, composeSheet } from '../features/compose/composeSheet';
import { getCaptureAspect } from '../features/compose/layouts';
import { checkDuetInviteSubmissions, mergeDuet } from '../features/duet/duetApi';
import { DuetGuestPage } from '../features/duet/DuetGuestPage';
import { BUILT_IN_PRESETS } from '../features/presets/defaults';
import { PresetEditor } from '../features/presets/PresetEditor';
import { PresetPicker } from '../features/presets/PresetPicker';
import { SharePage } from '../features/share/SharePage';
import { AttractScreen } from './AttractScreen';
import { GalleryModal } from './GalleryModal';
import { OutputStage } from './OutputStage';
import { ReviewEditStage } from './ReviewEditStage';
import { SettingsModal } from './SettingsModal';
import { useBoothStore } from './useBoothStore';

export const App: React.FC = () => {
  const store = useBoothStore();
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null);
  const [showGallery, setShowGallery] = useState(false);
  const [galleryTab, setGalleryTab] = useState<'photos' | 'duets'>('photos');
  const [showSettings, setShowSettings] = useState(false);
  const [showMobilePresets, setShowMobilePresets] = useState(false);
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    void store.hydrate();
  }, []);

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('resize', onResize);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  // Route shortcuts (/booth, /admin)
  useEffect(() => {
    if (pathname === '/booth' && store.stage === 'idle') {
      store.setStage('cameraReady');
    } else if (pathname === '/admin') {
      setShowSettings(true);
    }
  }, [pathname]);

  // Kiosk inactivity auto-reset (§5.1, §10)
  useEffect(() => {
    if (!store.settings.kioskMode || store.stage === 'idle') return;
    let timer = 0;
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        store.resetSessionCapture();
        store.clearSessions();
        store.setStage('idle');
      }, store.settings.kioskAutoResetSec * 1000);
    };
    resetTimer();
    const events = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [store.settings.kioskMode, store.settings.kioskAutoResetSec, store.stage]);

  const navigateHome = useCallback(() => {
    window.history.pushState({}, '', '/');
    setPathname('/');
    store.resetSessionCapture();
    store.setStage('cameraReady');
  }, [store]);

  const activePreset =
    store.presets.find((p) => p.id === store.activePresetId) ?? store.presets[0];

  const searchParams = new URLSearchParams(window.location.search);
  const hashRoute = window.location.hash.replace(/^#/, '');

  const shareId = pathname.startsWith('/s/')
    ? pathname.slice(3).split('/')[0]
    : hashRoute.startsWith('/s/')
      ? hashRoute.slice(3).split('/')[0]
      : searchParams.get('s');

  // Dedicated share page (/s/:id or /?s=:id)
  if (shareId) {
    if (!store.hydrated) {
      return (
        <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--paper)' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Loading...</span>
        </div>
      );
    }
    return (
      <SharePage
        shareId={shareId}
        shareApiBaseUrl={store.settings.shareApiBaseUrl || undefined}
        onBackToBooth={navigateHome}
      />
    );
  }

  const duetInviteId = pathname.startsWith('/duet/')
    ? pathname.slice(6).split('/')[0]
    : hashRoute.startsWith('/duet/')
      ? hashRoute.slice(6).split('/')[0]
      : searchParams.get('duet');

  // Dedicated remote duet guest page (/duet/:inviteId or /?duet=:inviteId) — minimal execution-only UI
  if (duetInviteId) {
    if (!store.hydrated) {
      return (
        <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--paper)' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Loading your half...</span>
        </div>
      );
    }
    return (
      <DuetGuestPage
        inviteId={duetInviteId}
        shareApiBaseUrl={store.settings.shareApiBaseUrl || undefined}
        settings={store.settings}
      />
    );
  }

  const handleSessionSaved = (session: Session) => {
    if (!store.settings.kioskMode) {
      store.addSession(session);
    }
  };

  const syncSavedDuetReplies = useCallback(async (): Promise<number> => {
    if (store.settings.kioskMode || !store.savedDuetInvites.length) return 0;
    let addedCount = 0;
    for (const inv of store.savedDuetInvites) {
      if (inv.expiresAt && inv.expiresAt < Date.now()) continue;
      const submissions = await checkDuetInviteSubmissions(
        inv.inviteId,
        store.settings.shareApiBaseUrl || undefined
      );
      if (!submissions.length) continue;

      const basePreset =
        store.presets.find((p) => p.id === inv.presetId) ??
        BUILT_IN_PRESETS.find((p) => p.id === inv.presetId) ??
        store.presets[0];
      const invPreset: Preset = {
        ...(JSON.parse(JSON.stringify(basePreset)) as Preset),
        layout: {
          ...basePreset.layout,
          duetSeam: inv.seamStyle,
          shots: submissions[0].mergedShots.length || basePreset.layout.shots,
        },
        look: {
          ...basePreset.look,
          filterId: inv.filterId || basePreset.look.filterId,
        },
      };

      for (const sub of submissions) {
        if (inv.collectedSubmissionIds?.includes(sub.submissionId)) continue;
        // Skip duplicating if this invite's first completion was just saved via CameraStage -> OutputStage
        const alreadySavedManually =
          submissions.length === 1 &&
          store.sessions.some(
            (s) =>
              !s.submissionId &&
              Math.abs(s.createdAt - sub.completedAt) < 120_000 &&
              s.presetId === inv.presetId
          );
        if (!alreadySavedManually) {
          try {
            const canvas = await composeSheet(invPreset, sub.mergedShots, { scale: 1, dpi: 300 });
            const sheetBlob = await canvasToBlob(canvas, 'image/png');
            store.addSession({
              id: nanoid(10),
              presetId: invPreset.id,
              presetName: `${invPreset.name} (Friend)`,
              createdAt: sub.completedAt || Date.now(),
              shots: sub.mergedShots,
              presetSnapshot: invPreset,
              sheet: sheetBlob,
              submissionId: sub.submissionId,
              duet: { inviteId: inv.inviteId, role: 'host' },
            });
            addedCount += 1;
          } catch {
            // Ignore transient render failure
          }
        }
        store.markDuetSubmissionCollected(inv.inviteId, sub.submissionId);
      }
    }
    return addedCount;
  }, [store]);

  useEffect(() => {
    if (!store.hydrated || store.settings.kioskMode || !store.savedDuetInvites.length) return;
    if (shareId || duetInviteId) return;
    void syncSavedDuetReplies();
    const timer = window.setInterval(() => {
      void syncSavedDuetReplies();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [
    duetInviteId,
    shareId,
    store.hydrated,
    store.savedDuetInvites.length,
    store.settings.kioskMode,
    syncSavedDuetReplies,
  ]);

  return (
    <div className="booth-shell">
      {/* Top Navigation Bar */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 14px',
          borderBottom: '1.5px solid var(--ink)',
          background: '#ffffff',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={() => {
              store.resetSessionCapture();
              store.setStage('idle');
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: '1.05rem',
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: '#111111',
                display: 'grid',
                placeItems: 'center',
                color: '#ffffff',
              }}
            >
              <Camera size={15} />
            </span>
            <span>{store.settings.eventTitle || 'Photobooth'}</span>
          </button>
        </div>

        {/* Stage Breadcrumb */}
        {store.stage !== 'idle' ? (
          <nav aria-label="Booth steps" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['pickPreset', '1. Vibe'],
                ['cameraReady', '2. Snap'],
                ['review', '3. Edit'],
                ['output', '4. Print'],
              ] as const
            ).map(([st, label]) => {
              const current =
                store.stage === st ||
                (st === 'cameraReady' &&
                  (store.stage === 'countdown' || store.stage === 'capturing')) ||
                (st === 'review' && store.stage === 'edit');
              const disabled =
                (st === 'review' || st === 'output') && store.shots.length === 0;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={disabled}
                  className={`btn ${current ? 'btn-dark' : ''}`}
                  style={{ minHeight: 34, padding: '4px 11px', fontSize: '0.78rem' }}
                  onClick={() => {
                    if (st === 'cameraReady') setRetakeIndex(null);
                    store.setStage(st);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        ) : null}

        {/* Right Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!isDesktop && store.stage === 'cameraReady' ? (
            <button
              type="button"
              className="btn"
              style={{ minHeight: 38, padding: '4px 10px', fontSize: '0.8rem' }}
              onClick={() => setShowMobilePresets(true)}
            >
              <Layers size={15} />
              Presets
            </button>
          ) : null}

          <button
            type="button"
            className="btn btn-icon"
            style={{ minWidth: 38, minHeight: 38 }}
            aria-label={store.settings.muted ? 'Unmute sounds' : 'Mute sounds'}
            onClick={() => store.updateSettings({ muted: !store.settings.muted })}
          >
            {store.settings.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>

          {!store.settings.kioskMode ? (
            <button
              type="button"
              className="btn"
              style={{ minHeight: 38, padding: '4px 12px', fontSize: '0.8rem' }}
              onClick={() => {
                setGalleryTab('photos');
                setShowGallery(true);
              }}
            >
              <ImageIcon size={15} />
              <span>Gallery ({store.sessions.length})</span>
            </button>
          ) : null}

          <button
            type="button"
            className="btn btn-icon"
            style={{ minWidth: 38, minHeight: 38 }}
            aria-label="Open booth settings"
            onClick={() => setShowSettings(true)}
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main style={{ minHeight: 0, overflow: 'hidden', padding: isDesktop ? 0 : 10 }}>
        {store.stage === 'idle' && (
          <AttractScreen
            eventTitle={store.settings.eventTitle}
            presets={store.presets}
            onStart={() => store.setStage('pickPreset')}
          />
        )}

        {store.stage === 'pickPreset' && (
          <div style={{ height: '100%', padding: isDesktop ? 16 : 2, maxWidth: 1100, marginInline: 'auto' }}>
            <PresetPicker
              presets={store.presets}
              activePresetId={store.activePresetId}
              onSelect={(id) => store.selectPreset(id)}
              onEdit={(p) => setEditingPreset(p)}
              onDuplicate={(id) => {
                const copy = store.duplicatePreset(id);
                setEditingPreset(copy);
              }}
              onTogglePin={(p) => store.updatePreset({ ...p, pinned: !p.pinned })}
              onImport={(p) => store.importPreset(p)}
              onStartBooth={() => {
                setRetakeIndex(null);
                store.setStage('cameraReady');
              }}
            />
          </div>
        )}

        {(store.stage === 'cameraReady' ||
          store.stage === 'countdown' ||
          store.stage === 'capturing') && (
          <div className={isDesktop ? 'booth-desktop-grid' : undefined} style={{ height: '100%' }}>
            {/* Desktop Left Column: Preset Picker */}
            {isDesktop ? (
              <aside
                className="card-retro"
                style={{ padding: 12, minHeight: 0, overflow: 'hidden', background: '#fff6e9' }}
              >
                <PresetPicker
                  compact
                  presets={store.presets}
                  activePresetId={store.activePresetId}
                  onSelect={(id) => store.selectPreset(id)}
                  onEdit={(p) => setEditingPreset(p)}
                  onDuplicate={(id) => {
                    const copy = store.duplicatePreset(id);
                    setEditingPreset(copy);
                  }}
                  onTogglePin={(p) => store.updatePreset({ ...p, pinned: !p.pinned })}
                  onImport={(p) => store.importPreset(p)}
                />
              </aside>
            ) : null}

            {/* Center: Camera Stage */}
            <section style={{ minHeight: 0, height: '100%' }}>
              <CameraStage
                preset={activePreset}
                activeTimer={store.activeTimer}
                customReferences={store.customReferences}
                settings={store.settings}
                retakeIndex={retakeIndex}
                savedDuetCount={store.savedDuetInvites.length}
                onSelectTimer={(sec) => store.setActiveTimer(sec)}
                onAddTimer={(sec) => store.addCustomTimer(sec)}
                onRemoveTimer={(sec) => store.removeTimer(sec)}
                onResetTimers={() => store.resetTimers()}
                onUpdatePreset={(p) => store.updatePreset(p)}
                onAddCustomReference={(ref) => store.addCustomReference(ref)}
                onCountdownChange={(active) =>
                  store.setStage(active ? 'countdown' : 'cameraReady')
                }
                onCompleteSequence={(shots, video, pairs) => {
                  store.setShots(shots);
                  store.setDuetPairs(pairs ?? null);
                  store.setRecordedVideo(video);
                  setRetakeIndex(null);
                  store.setStage('review');
                }}
                onRetakeCaptured={async (idx, blob) => {
                  const existingPair = store.duetPairs?.[idx];
                  if (existingPair && store.duetPairs) {
                    const baseAspect = getCaptureAspect(activePreset);
                    const duetOut = { w: 1200, h: Math.max(360, Math.round(1200 / baseAspect)) };
                    const seam = activePreset.layout.duetSeam ?? 'clean';
                    const fit = activePreset.layout.imageFit ?? 'cover';
                    const merged = await mergeDuet(blob, existingPair.right, duetOut, seam, fit);
                    const nextPairs = [...store.duetPairs];
                    nextPairs[idx] = { left: blob, right: existingPair.right };
                    store.setDuetPairs(nextPairs);
                    store.replaceShot(idx, merged);
                  } else {
                    store.replaceShot(idx, blob);
                  }
                  setRetakeIndex(null);
                  store.setStage('review');
                }}
                onCancelRetake={() => {
                  setRetakeIndex(null);
                  store.setStage('review');
                }}
                onSaveDuetInvite={(inv) => store.addSavedDuetInvite(inv)}
                onOpenSavedDuets={() => {
                  setGalleryTab('duets');
                  setShowGallery(true);
                }}
              />
            </section>

            {/* Desktop Right Column: Active Vibe Inspector & Shortcuts */}
            {isDesktop ? (
              <aside
                className="card-retro"
                style={{
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  background: '#ffffff',
                  overflowY: 'auto',
                }}
              >
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>
                  Active Vibe
                </h2>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    border: '2px solid var(--ink)',
                    background: '#fff6e9',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem' }}>
                    {activePreset.name}
                  </strong>
                  <span style={{ fontSize: '0.84rem' }}>
                    Layout: <strong>{activePreset.layout.kind}</strong> ({activePreset.layout.shots} shots)
                  </span>
                  <span style={{ fontSize: '0.84rem' }}>
                    Filter: <strong>{activePreset.look.filterId}</strong> · Grain {activePreset.look.grain}%
                  </span>
                  <span style={{ fontSize: '0.84rem' }}>
                    Paper: <strong>{activePreset.layout.paper.w}×{activePreset.layout.paper.h} {activePreset.layout.paper.unit}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-lime"
                    style={{ marginTop: 6, minHeight: 36, fontSize: '0.82rem' }}
                    onClick={() => setEditingPreset(activePreset)}
                  >
                    Customize This Preset
                  </button>
                </div>

                <div style={{ fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--ink-soft)' }}>
                  <strong>Shortcuts</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    <li><code>Space</code> — Start / Snap</li>
                    <li><code>T</code> — Cycle timer</li>
                    <li><code>Esc</code> — Cancel countdown</li>
                  </ul>
                </div>

                {activePreset.layout.kind === 'duet' ? (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      background: 'var(--paper)',
                      border: '1.5px solid var(--ink)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <strong>Duet Mode Active</strong> — All {activePreset.layout.shots} snaps appear
                    in the strip so you can check every pose before sharing.
                  </div>
                ) : null}

                {activePreset.lyrics ? (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      background: 'var(--paper)',
                      border: '1.5px dashed var(--ink)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <strong>Lyric Pose Active</strong> — {activePreset.lyrics.cues.length} custom
                    cues shown during countdown.
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
        )}

        {(store.stage === 'review' || store.stage === 'edit') && (
          <div style={{ height: '100%', padding: isDesktop ? 14 : 2 }}>
            <ReviewEditStage
              preset={activePreset}
              shots={store.shots}
              duetPairs={store.duetPairs}
              recordedVideo={store.recordedVideo}
              onUpdatePreset={(p) => store.updatePreset(p)}
              onRecomposeDuetShots={(remerged, nextPreset) => {
                store.setShots(remerged);
                store.updatePreset(nextPreset);
              }}
              onRetakeSingle={(idx) => {
                setRetakeIndex(idx);
                store.setStage('cameraReady');
              }}
              onRetakeAll={() => {
                setRetakeIndex(null);
                store.resetSessionCapture();
                store.setStage('cameraReady');
              }}
              onFinishToOutput={() => store.setStage('output')}
            />
          </div>
        )}

        {store.stage === 'output' && (
          <div style={{ height: '100%', padding: isDesktop ? 14 : 2 }}>
            <OutputStage
              preset={activePreset}
              shots={store.shots}
              duetPairs={store.duetPairs}
              recordedVideo={store.recordedVideo}
              settings={store.settings}
              onSessionSaved={handleSessionSaved}
              onBackToEdit={() => store.setStage('review')}
              onDoneReset={() => {
                store.resetSessionCapture();
                if (store.settings.kioskMode) {
                  store.clearSessions();
                  store.setStage('idle');
                } else {
                  store.setStage('cameraReady');
                }
              }}
            />
          </div>
        )}
      </main>

      {/* Mobile Presets Bottom Sheet */}
      {showMobilePresets ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose Preset"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 55,
            background: 'rgba(20,18,26,0.6)',
            display: 'flex',
            alignItems: 'flex-end',
          }}
          onClick={() => setShowMobilePresets(false)}
        >
          <div
            className="card-retro"
            style={{
              width: '100%',
              maxHeight: '78dvh',
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              padding: 16,
              background: 'var(--paper)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <PresetPicker
              compact
              presets={store.presets}
              activePresetId={store.activePresetId}
              onSelect={(id) => {
                store.selectPreset(id);
                setShowMobilePresets(false);
              }}
              onEdit={(p) => {
                setShowMobilePresets(false);
                setEditingPreset(p);
              }}
              onDuplicate={(id) => {
                const copy = store.duplicatePreset(id);
                setShowMobilePresets(false);
                setEditingPreset(copy);
              }}
              onTogglePin={(p) => store.updatePreset({ ...p, pinned: !p.pinned })}
              onImport={(p) => store.importPreset(p)}
            />
          </div>
        </div>
      ) : null}

      {/* Preset Editor Modal */}
      {editingPreset ? (
        <PresetEditor
          preset={editingPreset}
          customReferences={store.customReferences}
          onSave={(updated) => store.updatePreset(updated)}
          onDuplicate={(src) => store.duplicatePreset(src.id)}
          onResetBuiltIn={(id) => store.resetPresetToDefault(id)}
          onDelete={(id) => store.deletePreset(id)}
          onClose={() => setEditingPreset(null)}
        />
      ) : null}

      {/* Session Gallery Modal */}
      {showGallery ? (
        <GalleryModal
          sessions={store.sessions}
          presets={store.presets}
          savedDuetInvites={store.savedDuetInvites}
          settings={store.settings}
          shareApiBaseUrl={store.settings.shareApiBaseUrl || undefined}
          initialTab={galleryTab}
          onUpdateSession={(id, patch) => store.updateSession(id, patch)}
          onRetakeSession={(session, idx) => {
            store.loadSessionForEdit(session);
            setRetakeIndex(idx);
            if (idx === null) store.resetSessionCapture();
            store.setStage('cameraReady');
            setShowGallery(false);
          }}
          onClearAll={() => store.clearSessions()}
          onSaveDuetInvite={(inv) => store.addSavedDuetInvite(inv)}
          onRemoveDuetInvite={(id) => store.removeSavedDuetInvite(id)}
          onClearDuetInvites={() => store.clearSavedDuetInvites()}
          onSyncDuetReplies={syncSavedDuetReplies}
          onClose={() => setShowGallery(false)}
        />
      ) : null}

      {/* Settings / Admin PIN Modal */}
      {showSettings ? (
        <SettingsModal
          settings={store.settings}
          onSave={(patch) => store.updateSettings(patch)}
          onClose={() => setShowSettings(false)}
        />
      ) : null}
    </div>
  );
};
export default App;
