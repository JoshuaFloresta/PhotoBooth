import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  Film,
  QrCode,
  RefreshCw,
  Save,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, Preset, SavedDuetInvite, Session } from '../lib/types';
import { canvasToBlob, composeSheet } from '../features/compose/composeSheet';
import { getCaptureAspect } from '../features/compose/layouts';
import {
  createDuetInvite,
  DUET_TTL_OPTIONS,
  extractLeftHalvesFromShots,
  formatRemainingTime,
} from '../features/duet/duetApi';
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
  onSyncDuetReplies?: () => Promise<number>;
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

function isDuetSession(session: Session): boolean {
  if (session.duetPairs?.length) return true;
  if (session.presetSnapshot?.layout.kind === 'duet') return true;
  if (session.presetId.includes('duet') || session.presetName.toLowerCase().includes('duet')) {
    return true;
  }
  return Boolean(session.duet);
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
  onSyncDuetReplies,
  onClose,
}) => {
  const [tab, setTab] = useState<'photos' | 'duets'>(initialTab);
  const [previews, setPreviews] = useState<Array<{ id: string; url: string; session: Session }>>([]);
  const [duetThumbs, setDuetThumbs] = useState<Record<string, string[]>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ttlByInviteId, setTtlByInviteId] = useState<Record<string, number>>({});
  const [syncNotice, setSyncNotice] = useState<string>('');
  const [qrView, setQrView] = useState<{
    title: string;
    url: string;
    qrDataUrl: string;
    expiresAt?: number;
  } | null>(null);

  const [shareSessionPrompt, setShareSessionPrompt] = useState<{
    session: Session;
    ttlHours: number;
  } | null>(null);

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
    if (tab === 'duets' && onSyncDuetReplies) {
      void onSyncDuetReplies();
    }
  }, [tab, onSyncDuetReplies]);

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
    setQrView({
      title: inv.presetName,
      url: inv.inviteUrl,
      qrDataUrl: qr.dataUrl,
      expiresAt: inv.expiresAt,
    });
  };

  const handleRegenerateInvite = async (inv: SavedDuetInvite, overrideHours?: number) => {
    setBusyId(inv.inviteId);
    const ttlHours = overrideHours ?? ttlByInviteId[inv.inviteId] ?? inv.ttlHours ?? 24;
    try {
      const created = await createDuetInvite({
        presetId: inv.presetId,
        seamStyle: inv.seamStyle,
        filterId: inv.filterId,
        slotAspect: inv.slotAspect,
        lyricCues: inv.lyricCues,
        ttlHours,
        hostShots: inv.leftShots,
        shareApiBaseUrl: shareApiBaseUrl || undefined,
      });
      const updated: SavedDuetInvite = {
        ...inv,
        inviteId: created.inviteId,
        inviteUrl: created.inviteUrl,
        createdAt: Date.now(),
        ttlHours,
        expiresAt: created.expiresAt,
        collectedSubmissionIds: [],
      };
      onSaveDuetInvite(updated);
      const qr = await makeShareQR(updated.inviteUrl);
      setQrView({
        title: `${updated.presetName} (Active ${DUET_TTL_OPTIONS.find((o) => o.hours === ttlHours)?.label ?? `${ttlHours}h`})`,
        url: updated.inviteUrl,
        qrDataUrl: qr.dataUrl,
        expiresAt: created.expiresAt,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSharePreviousSessionAsDuet = async (session: Session, ttlHours: number) => {
    setBusyId(session.id);
    try {
      const editablePreset = buildEditablePreset(session, presets);
      const leftShots = session.duetPairs?.length
        ? session.duetPairs.map((p) => p.left)
        : await extractLeftHalvesFromShots(session.shots);
      if (!leftShots.length) return;
      const slotAspect = getCaptureAspect(editablePreset);
      const seamStyle = editablePreset.layout.duetSeam ?? 'clean';
      const lyricCues = editablePreset.lyrics?.cues.map((c) => c.text);
      const created = await createDuetInvite({
        presetId: editablePreset.id,
        seamStyle,
        filterId: editablePreset.look.filterId,
        slotAspect,
        lyricCues,
        ttlHours,
        hostShots: leftShots,
        shareApiBaseUrl: shareApiBaseUrl || undefined,
      });
      const invite: SavedDuetInvite = {
        inviteId: created.inviteId,
        inviteUrl: created.inviteUrl,
        presetId: editablePreset.id,
        presetName: editablePreset.name,
        seamStyle,
        filterId: editablePreset.look.filterId,
        slotAspect,
        lyricCues,
        createdAt: Date.now(),
        ttlHours,
        expiresAt: created.expiresAt,
        collectedSubmissionIds: [],
        leftShots,
      };
      onSaveDuetInvite(invite);
      setShareSessionPrompt(null);
      setTab('duets');
      const qr = await makeShareQR(invite.inviteUrl);
      setQrView({
        title: `Share ${editablePreset.name} with Friend`,
        url: invite.inviteUrl,
        qrDataUrl: qr.dataUrl,
        expiresAt: created.expiresAt,
      });
    } finally {
      setBusyId(null);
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
          width: editing ? 'min(1060px, 100%)' : 'min(860px, 100%)',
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

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {tab === 'duets' && onSyncDuetReplies && savedDuetInvites.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-lime"
                    style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.8rem' }}
                    onClick={async () => {
                      const added = await onSyncDuetReplies();
                      setSyncNotice(
                        added > 0
                          ? `Saved ${added} new friend duet${added > 1 ? 's' : ''} to Gallery!`
                          : 'Up to date with all friend duets'
                      );
                      window.setTimeout(() => setSyncNotice(''), 3000);
                    }}
                  >
                    <RefreshCw size={14} />
                    Sync Friend Duets
                  </button>
                ) : null}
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

        {syncNotice ? (
          <div style={{ background: '#c6ff3d', color: '#111', fontSize: '0.8rem', fontWeight: 700, padding: '6px 16px', borderBottom: '1.5px solid var(--ink)' }}>
            {syncNotice}
          </div>
        ) : null}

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
                onRetakeSingle={(idx) =>
                  onRetakeSession(
                    {
                      ...editing.session,
                      shots: editing.shots,
                      duetPairs: editing.duetPairs ?? undefined,
                      presetSnapshot: editing.preset,
                    },
                    idx
                  )
                }
                onRetakeAll={() =>
                  onRetakeSession(
                    {
                      ...editing.session,
                      shots: editing.shots,
                      duetPairs: editing.duetPairs ?? undefined,
                      presetSnapshot: editing.preset,
                    },
                    null
                  )
                }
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
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 12,
                }}
              >
                {previews.map(({ id, url, session }) => {
                  const canEdit = session.shots.length > 0 || Boolean(session.sheet);
                  const showShareDuet = isDuetSession(session) && session.shots.length > 0;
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
                        {showShareDuet ? (
                          <button
                            type="button"
                            disabled={busyId === session.id}
                            className="btn btn-primary"
                            style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                            title="Re-share left side with another friend for a chosen active duration"
                            onClick={() => setShareSessionPrompt({ session, ttlHours: 24 })}
                          >
                            <Share2 size={13} />
                            Share Duet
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
              No saved left-side duet links yet. Capture your left side in Duet mode or click Share Duet on a previous Duet photo in Saved Photos.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                gap: 12,
              }}
            >
              {savedDuetInvites.map((inv) => {
                const thumbs = duetThumbs[inv.inviteId] ?? [];
                const isBusy = busyId === inv.inviteId;
                const statusText = formatRemainingTime(inv.expiresAt);
                const expired = statusText === 'Expired';
                const selectedHrs = ttlByInviteId[inv.inviteId] ?? inv.ttlHours ?? 24;
                const collectedCount = inv.collectedSubmissionIds?.length ?? 0;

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

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                        {inv.presetName} · {inv.leftShots.length} poses
                      </div>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: expired ? '#ffe4e6' : '#ecfccb',
                          color: expired ? '#be123c' : '#365314',
                          border: `1px solid ${expired ? '#fda4af' : '#bef264'}`,
                        }}
                      >
                        {statusText}
                      </span>
                    </div>

                    {collectedCount > 0 ? (
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-soft)', fontWeight: 600 }}>
                        {collectedCount} friend duet{collectedCount > 1 ? 's' : ''} saved to Gallery
                      </div>
                    ) : null}

                    {/* Active time period selector for creating a fresh link or extending an expired one */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={13} />
                      <select
                        aria-label="Select active time period"
                        value={selectedHrs}
                        onChange={(e) =>
                          setTtlByInviteId((prev) => ({
                            ...prev,
                            [inv.inviteId]: Number(e.target.value),
                          }))
                        }
                        style={{
                          flex: 1,
                          padding: '4px 8px',
                          borderRadius: 8,
                          border: '1.5px solid var(--ink)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          background: '#fff',
                        }}
                      >
                        {DUET_TTL_OPTIONS.map((opt) => (
                          <option key={opt.hours} value={opt.hours}>
                            Active {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isBusy}
                        className="btn btn-lime"
                        style={{ minHeight: 32, padding: '3px 9px', fontSize: '0.74rem' }}
                        title="Create a new active link with this duration"
                        onClick={() => void handleRegenerateInvite(inv, selectedHrs)}
                      >
                        <RefreshCw size={12} />
                        {isBusy ? '...' : expired ? 'Renew Link' : 'New Link'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={expired}
                        className="btn btn-primary"
                        style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        onClick={() => handleCopy(inv.inviteId, inv.inviteUrl)}
                      >
                        {copiedId === inv.inviteId ? <Check size={13} /> : <Copy size={13} />}
                        {copiedId === inv.inviteId ? 'Copied!' : 'Copy Link'}
                      </button>
                      <button
                        type="button"
                        disabled={expired}
                        className="btn"
                        style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        onClick={() => void handleShowQr(inv)}
                      >
                        <QrCode size={13} />
                        QR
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

      {/* Choose Active Duration When Sharing Previous Duet */}
      {shareSessionPrompt ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share Duet With Another Friend"
          onClick={() => setShareSessionPrompt(null)}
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
            style={{ maxWidth: 380, width: '100%', padding: 18, background: '#ffffff' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontFamily: 'var(--font-display)' }}>Share Duet With Another Friend</strong>
              <button type="button" className="btn btn-icon" onClick={() => setShareSessionPrompt(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', margin: '0 0 12px', lineHeight: 1.45 }}>
              Keep this link active for your selected time period. Each friend who takes their half will automatically save as a separate photo in your Session Gallery.
            </p>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700, fontSize: '0.84rem' }}>
              Active Time Period
              <select
                value={shareSessionPrompt.ttlHours}
                onChange={(e) =>
                  setShareSessionPrompt({
                    ...shareSessionPrompt,
                    ttlHours: Number(e.target.value),
                  })
                }
                style={{ padding: 8, borderRadius: 10, border: '1.5px solid var(--ink)' }}
              >
                {DUET_TTL_OPTIONS.map((opt) => (
                  <option key={opt.hours} value={opt.hours}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setShareSessionPrompt(null)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === shareSessionPrompt.session.id}
                className="btn btn-primary"
                onClick={() =>
                  void handleSharePreviousSessionAsDuet(
                    shareSessionPrompt.session,
                    shareSessionPrompt.ttlHours
                  )
                }
              >
                <QrCode size={14} />
                {busyId === shareSessionPrompt.session.id ? 'Creating...' : 'Create Active Link & QR'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontFamily: 'var(--font-display)' }}>{qrView.title}</strong>
              <button type="button" className="btn btn-icon" onClick={() => setQrView(null)}>
                <X size={16} />
              </button>
            </div>
            {qrView.expiresAt ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', marginBottom: 10 }}>
                Active until {new Date(qrView.expiresAt).toLocaleString()}
              </div>
            ) : null}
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
