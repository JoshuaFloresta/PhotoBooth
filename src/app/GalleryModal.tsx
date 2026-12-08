import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Edit3,
  Film,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, Preset, SavedDuetInvite, Session } from '../lib/types';
import { canvasToBlob, composeSheet } from '../features/compose/composeSheet';
import { createDuetInvite } from '../features/duet/duetApi';
import { downloadBlob } from '../features/export/exportUtils';
import { BUILT_IN_PRESETS } from '../features/presets/defaults';
import { makeShareQR } from '../features/share/shareApi';
import { OutputStage } from './OutputStage';
import { ReviewEditStage } from './ReviewEditStage';
import type { DuetPair } from './useBoothStore';

interface GalleryModalProps {
  sessions: Session[];
  presets: Preset[];
  savedDuetInvites: SavedDuetInvite[];
  settings: AppSettings;
  shareApiBaseUrl?: string;
  initialTab?: 'photos' | 'duets';
  onUpdateSession: (sessionId: string, patch: Partial<Session>) => void;
  onRetakeSession: (session: Session, retakeIndex: number | null) => void;
  onClearAll: () => void;
  onSaveDuetInvite: (invite: SavedDuetInvite) => void;
  onRemoveDuetInvite: (inviteId: string) => void;
  onClearDuetInvites: () => void;
  onClose: () => void;
}

function buildEditablePreset(session: Session, presets: Preset[]): Preset {
  const source =
    session.presetSnapshot ??
    presets.find((p) => p.id === session.presetId) ??
    BUILT_IN_PRESETS.find((p) => p.id === session.presetId) ??
    presets[0] ??
    BUILT_IN_PRESETS[0];
  const cloned = JSON.parse(JSON.stringify(source)) as Preset;
  if (session.shots.length > 0 && cloned.layout.shots !== session.shots.length) {
    cloned.layout = { ...cloned.layout, shots: session.shots.length };
  }
  return cloned;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  sessions,
  presets,
  savedDuetInvites,
  settings,
  shareApiBaseUrl,
  initialTab = 'photos',
  onUpdateSession,
  onRetakeSession,
  onClearAll,
  onSaveDuetInvite,
  onRemoveDuetInvite,
  onClearDuetInvites,
  onClose,
}) => {
  const [tab, setTab] = useState<'photos' | 'duets'>(initialTab);
  const [previews, setPreviews] = useState<Array<{ id: string; url: string; session: Session }>>([]);
  const [duetThumbs, setDuetThumbs] = useState<Record<string, string[]>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [qrView, setQrView] = useState<{ title: string; url: string; qrDataUrl: string } | null>(null);

  const [editing, setEditing] = useState<{
    session: Session;
    preset: Preset;
    shots: Blob[];
    duetPairs: DuetPair[] | null;
    mode: 'edit' | 'output';
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const items = sessions.map((s) => {
      const blob = s.sheet ?? s.shots[0];
      return {
        id: s.id,
        url: blob ? URL.createObjectURL(blob) : '',
        session: s,
      };
    });
    setPreviews(items);
    return () => {
      items.forEach((it) => it.url && URL.revokeObjectURL(it.url));
    };
  }, [sessions]);

  useEffect(() => {
    const map: Record<string, string[]> = {};
    const allUrls: string[] = [];
    for (const inv of savedDuetInvites) {
      const urls = inv.leftShots.map((b) => {
        const u = URL.createObjectURL(b);
        allUrls.push(u);
        return u;
      });
      map[inv.inviteId] = urls;
    }
    setDuetThumbs(map);
    return () => {
      allUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [savedDuetInvites]);

  const handleCopy = (id: string, url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleShowQr = async (inv: SavedDuetInvite) => {
    const qr = await makeShareQR(inv.inviteUrl);
    setQrView({ title: inv.presetName, url: inv.inviteUrl, qrDataUrl: qr.dataUrl });
  };

  const handleRegenerateInvite = async (inv: SavedDuetInvite) => {
    setBusyInviteId(inv.inviteId);
    try {
      const created = await createDuetInvite({
        presetId: inv.presetId,
        seamStyle: inv.seamStyle,
        filterId: inv.filterId,
        slotAspect: inv.slotAspect,
        lyricCues: inv.lyricCues,
        hostShots: inv.leftShots,
        shareApiBaseUrl: shareApiBaseUrl || undefined,
      });
      const updated: SavedDuetInvite = {
        ...inv,
        inviteId: created.inviteId,
        inviteUrl: created.inviteUrl,
        createdAt: Date.now(),
      };
      onSaveDuetInvite(updated);
      const qr = await makeShareQR(updated.inviteUrl);
      setQrView({ title: updated.presetName, url: updated.inviteUrl, qrDataUrl: qr.dataUrl });
    } finally {
      setBusyInviteId(null);
    }
  };

  const openSessionEditor = (session: Session) => {
    const shots = session.shots.length > 0 ? session.shots : session.sheet ? [session.sheet] : [];
    if (!shots.length) return;
    setEditing({
      session,
      preset: buildEditablePreset(session, presets),
      shots,
      duetPairs: session.duetPairs ?? null,
      mode: 'edit',
    });
  };

  const persistEditedSession = async (returnToGrid: boolean) => {
    if (!editing) return;
    setSavingEdit(true);
    try {
      const canvas = await composeSheet(editing.preset, editing.shots, { scale: 1, dpi: 300 });
      const sheetBlob = await canvasToBlob(canvas, 'image/png');
      onUpdateSession(editing.session.id, {
        shots: editing.shots,
        duetPairs: editing.duetPairs ?? undefined,
        presetSnapshot: JSON.parse(JSON.stringify(editing.preset)) as Preset,
        sheet: sheetBlob,
      });
      if (returnToGrid) {
        setEditing(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Session Gallery"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(20,18,26,0.72)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
    >
      <div
        className="card-retro"
        style={{
          width: editing ? 'min(1060px, 100%)' : 'min(820px, 100%)',
          maxHeight: '90dvh',
          height: editing ? '88dvh' : undefined,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--paper)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '2.5px solid var(--ink)',
            background: '#ffffff',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          {editing ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  style={{ minHeight: 36, padding: '4px 12px', fontSize: '0.84rem' }}
                  onClick={() => setEditing(null)}
                >
                  <ArrowLeft size={15} />
                  Back to Gallery
                </button>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.96rem' }}>
                  {editing.mode === 'output' ? 'Print & Export · ' : 'Editing · '}
                  {editing.session.presetName}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {editing.mode === 'edit' ? (
                  <button
                    type="button"
                    disabled={savingEdit}
                    className="btn btn-lime"
                    style={{ minHeight: 36, padding: '4px 14px', fontSize: '0.84rem' }}
                    onClick={() => void persistEditedSession(true)}
                  >
                    <Save size={15} />
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                ) : null}
                <button type="button" className="btn btn-icon" aria-label="Close gallery" onClick={onClose}>
                  <X size={18} />
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn ${tab === 'photos' ? 'btn-dark' : ''}`}
                  style={{ minHeight: 36, padding: '4px 12px', fontSize: '0.84rem' }}
                  onClick={() => setTab('photos')}
                >
                  Saved Photos ({sessions.length})
                </button>
                <button
                  type="button"
                  className={`btn ${tab === 'duets' ? 'btn-dark' : ''}`}
                  style={{ minHeight: 36, padding: '4px 12px', fontSize: '0.84rem' }}
                  onClick={() => setTab('duets')}
                >
                  Duet Left Links ({savedDuetInvites.length})
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {tab === 'photos' && sessions.length > 0 ? (
                  <button type="button" className="btn btn-danger" onClick={onClearAll}>
                    <Trash2 size={15} />
                    Clear Photos
                  </button>
                ) : null}
                {tab === 'duets' && savedDuetInvites.length > 0 ? (
                  <button type="button" className="btn btn-danger" onClick={onClearDuetInvites}>
                    <Trash2 size={15} />
                    Clear Links
                  </button>
                ) : null}
                <button type="button" className="btn btn-icon" aria-label="Close gallery" onClick={onClose}>
                  <X size={18} />
                </button>
              </div>
            </>
          )}
        </div>

        <div style={{ padding: 16, overflowY: 'auto', flex: 1, minHeight: 0 }}>
          {editing ? (
            editing.mode === 'edit' ? (
              <ReviewEditStage
                preset={editing.preset}
                shots={editing.shots}
                duetPairs={editing.duetPairs}
                recordedVideo={editing.session.video ?? null}
                onUpdatePreset={(next) =>
                  setEditing((prev) => (prev ? { ...prev, preset: next } : prev))
                }
                onRecomposeDuetShots={(remerged, nextPreset) =>
                  setEditing((prev) =>
                    prev ? { ...prev, shots: remerged, preset: nextPreset } : prev
                  )
                }
                onRetakeSingle={(idx) => onRetakeSession(editing.session, idx)}
                onRetakeAll={() => onRetakeSession(editing.session, null)}
                onFinishToOutput={() => {
                  void persistEditedSession(false);
                  setEditing((prev) => (prev ? { ...prev, mode: 'output' } : prev));
                }}
              />
            ) : (
              <OutputStage
                preset={editing.preset}
                shots={editing.shots}
                duetPairs={editing.duetPairs}
                recordedVideo={editing.session.video ?? null}
                settings={settings}
                onSessionSaved={(updated) => {
                  onUpdateSession(editing.session.id, {
                    sheet: updated.sheet,
                    shots: updated.shots,
                    duetPairs: updated.duetPairs,
                    presetSnapshot: updated.presetSnapshot,
                  });
                }}
                onBackToEdit={() =>
                  setEditing((prev) => (prev ? { ...prev, mode: 'edit' } : prev))
                }
                onDoneReset={() => setEditing(null)}
              />
            )
          ) : tab === 'photos' ? (
            previews.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 36, fontWeight: 600 }}>
                No photos captured yet in this session.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                  gap: 12,
                }}
              >
                {previews.map(({ id, url, session }) => {
                  const canEdit = session.shots.length > 0 || Boolean(session.sheet);
                  return (
                    <div
                      key={id}
                      className="card-retro"
                      style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, background: '#ffffff' }}
                    >
                      {url ? (
                        <button
                          type="button"
                          onClick={() => openSessionEditor(session)}
                          title="Click to edit photo"
                          style={{ padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                        >
                          <img
                            src={url}
                            alt={session.presetName}
                            style={{
                              width: '100%',
                              height: 200,
                              objectFit: 'contain',
                              background: '#14121a',
                              borderRadius: 8,
                              display: 'block',
                            }}
                          />
                        </button>
                      ) : null}
                      <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                        {session.presetName} · {new Date(session.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {canEdit ? (
                          <button
                            type="button"
                            className="btn btn-dark"
                            style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                            onClick={() => openSessionEditor(session)}
                          >
                            <Edit3 size={13} />
                            Edit
                          </button>
                        ) : null}
                        {session.sheet ? (
                          <button
                            type="button"
                            className="btn btn-lime"
                            style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                            onClick={() => downloadBlob(session.sheet!, `photobooth-${session.id}.png`)}
                          >
                            <Download size={13} />
                            PNG
                          </button>
                        ) : null}
                        {session.video ? (
                          <button
                            type="button"
                            className="btn"
                            style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                            onClick={() => downloadBlob(session.video!, `photobooth-${session.id}.webm`)}
                          >
                            <Film size={13} />
                            Clip
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : savedDuetInvites.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 36, fontWeight: 600 }}>
              No saved left-side duet links yet. Capture your left side in Duet mode and click Save Left Link or Send Link / QR.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: 12,
              }}
            >
              {savedDuetInvites.map((inv) => {
                const thumbs = duetThumbs[inv.inviteId] ?? [];
                const isBusy = busyInviteId === inv.inviteId;
                return (
                  <div
                    key={inv.inviteId}
                    className="card-retro"
                    style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, background: '#ffffff' }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, thumbs.length))}, 1fr)`,
                        gap: 4,
                        background: '#14121a',
                        padding: 6,
                        borderRadius: 8,
                      }}
                    >
                      {thumbs.map((u, idx) => (
                        <img
                          key={idx}
                          src={u}
                          alt={`Saved left pose ${idx + 1}`}
                          style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 4 }}
                        />
                      ))}
                    </div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      {inv.presetName} · {inv.leftShots.length} poses ·{' '}
                      {new Date(inv.createdAt).toLocaleDateString()}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        onClick={() => handleCopy(inv.inviteId, inv.inviteUrl)}
                      >
                        {copiedId === inv.inviteId ? <Check size={13} /> : <Copy size={13} />}
                        {copiedId === inv.inviteId ? 'Copied!' : 'Copy Link'}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        onClick={() => void handleShowQr(inv)}
                      >
                        <QrCode size={13} />
                        QR
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        className="btn btn-lime"
                        style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        title="Create a fresh share link from your saved left-side photos"
                        onClick={() => void handleRegenerateInvite(inv)}
                      >
                        <RefreshCw size={13} />
                        {isBusy ? '...' : 'New Link'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon"
                        aria-label="Delete saved link"
                        style={{ minWidth: 34, minHeight: 34 }}
                        onClick={() => onRemoveDuetInvite(inv.inviteId)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {qrView ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Saved Duet Invite QR"
          onClick={() => setQrView(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(17,17,17,0.72)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div
            className="card-retro"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 360, width: '100%', padding: 18, textAlign: 'center', background: '#ffffff' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontFamily: 'var(--font-display)' }}>{qrView.title}</strong>
              <button type="button" className="btn btn-icon" onClick={() => setQrView(null)}>
                <X size={16} />
              </button>
            </div>
            <img
              src={qrView.qrDataUrl}
              alt="Saved duet QR code"
              style={{ width: 210, height: 210, border: '1.5px solid var(--ink)', borderRadius: 12 }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input
                type="text"
                readOnly
                value={qrView.url}
                style={{ flex: 1, padding: 8, borderRadius: 8, border: '1.5px solid var(--ink)', fontSize: '0.78rem' }}
              />
              <button type="button" className="btn btn-primary" onClick={() => handleCopy('qr-modal', qrView.url)}>
                {copiedId === 'qr-modal' ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
