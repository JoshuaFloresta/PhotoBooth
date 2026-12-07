import React, { useEffect, useState } from 'react';
import { Copy, Download, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { nanoid } from 'nanoid';
import type { LayoutKind, LyricCue, Preset, ReferencePose, SeamStyle } from '../../lib/types';
import { composeSheet } from '../compose/composeSheet';
import { FILTERS } from '../compose/filters';
import { FRAMES } from '../compose/frames';
import { PAPER_SIZES } from '../compose/layouts';
import { getSamplePhotos } from '../compose/samplePhotos';
import { downloadBlob } from '../export/exportUtils';
import { BUNDLED_POSES } from '../reference/posePack';

type EditorTab = 'layout' | 'look' | 'timer' | 'poses' | 'lyrics' | 'share';

interface PresetEditorProps {
  preset: Preset;
  customReferences: ReferencePose[];
  onSave: (updated: Preset) => void;
  onDuplicate: (source: Preset) => Preset;
  onResetBuiltIn: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const PresetEditor: React.FC<PresetEditorProps> = ({
  preset,
  customReferences,
  onSave,
  onDuplicate,
  onResetBuiltIn,
  onDelete,
  onClose,
}) => {
  const [draft, setDraft] = useState<Preset>(() => JSON.parse(JSON.stringify(preset)));
  const [tab, setTab] = useState<EditorTab>('layout');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [newTimerInput, setNewTimerInput] = useState('7');
  const [pasteLyrics, setPasteLyrics] = useState('');
  const [tapTimes, setTapTimes] = useState<number[]>([]);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(preset)));
  }, [preset.id]);

  // Live preview using sample photos (§5.2)
  useEffect(() => {
    let active = true;
    const samples = getSamplePhotos(Math.max(1, draft.layout.shots));
    composeSheet(draft, samples, { scale: 0.35 })
      .then((canvas) => {
        if (!active) return;
        setPreviewUrl(canvas.toDataURL('image/png'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [draft]);

  const allPoses = [...BUNDLED_POSES, ...customReferences];

  const handleSave = () => {
    if (draft.builtIn) {
      // Built-in presets are read-only; saving edits clones into a custom preset
      const copy = onDuplicate(draft);
      onSave({ ...draft, id: copy.id, name: `${draft.name} (Edited)`, builtIn: false });
    } else {
      onSave(draft);
    }
    onClose();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.preset.json`);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = [...tapTimes, now].filter((t) => now - t < 4000).slice(-6);
    setTapTimes(recent);
    if (recent.length >= 2) {
      const intervals = recent.slice(1).map((t, i) => t - recent[i]);
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.max(45, Math.min(200, Math.round(60_000 / avg)));
      setDraft((d) => ({
        ...d,
        lyrics: { cues: d.lyrics?.cues ?? [], ...d.lyrics, bpm },
      }));
    }
  };

  const handleSplitPasteLyrics = () => {
    const lines = pasteLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;
    const cues: LyricCue[] = lines.map((text) => ({
      id: nanoid(6),
      text,
      poseHint: '',
    }));
    setDraft((d) => ({
      ...d,
      layout: { ...d.layout, shots: Math.max(1, Math.min(6, cues.length)) },
      lyrics: { ...(d.lyrics ?? { cues: [] }), cues },
    }));
    setPasteLyrics('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preset Editor"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(20, 18, 26, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        padding: 12,
      }}
    >
      <div
        className="card-retro"
        style={{
          width: 'min(980px, 100%)',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--paper)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '2.5px solid var(--ink)',
            background: '#ffffff',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
            <input
              type="text"
              aria-label="Preset name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: '1.1rem',
                padding: '6px 10px',
                borderRadius: 10,
                border: '2px solid var(--ink)',
                width: 'min(260px, 100%)',
              }}
            />
            {draft.builtIn ? (
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--cobalt)' }}>
                Built-in (saving creates custom copy)
              </span>
            ) : null}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={handleExportJson} title="Export JSON">
              <Download size={15} />
              JSON
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                const copy = onDuplicate(draft);
                setDraft(JSON.parse(JSON.stringify(copy)));
              }}
            >
              <Copy size={15} />
              Duplicate
            </button>
            {draft.builtIn ? (
              <button type="button" className="btn" onClick={() => onResetBuiltIn(draft.id)}>
                <RotateCcw size={15} />
                Reset
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onDelete(draft.id);
                  onClose();
                }}
              >
                <Trash2 size={15} />
                Delete
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              <Save size={15} />
              Save
            </button>
            <button type="button" className="btn btn-icon" aria-label="Close editor" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          style={{
            display: 'flex',
            gap: 6,
            padding: '10px 16px',
            borderBottom: '1.5px solid var(--ink)',
            background: 'var(--paper)',
            overflowX: 'auto',
          }}
        >
          {(
            [
              'layout',
              'look',
              'timer',
              'poses',
              ...(draft.lyrics?.cues?.length || tab === 'lyrics' ? (['lyrics'] as const) : []),
              'share',
            ] as EditorTab[]
          ).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={`btn ${tab === t ? 'btn-dark' : ''}`}
              style={{ minHeight: 36, padding: '6px 14px', textTransform: 'capitalize' }}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Body: Controls + Live Preview */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 16,
            padding: 16,
            overflowY: 'auto',
            flex: 1,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {tab === 'layout' && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Layout Style
                  <select
                    value={draft.layout.kind}
                    onChange={(e) => {
                      const kind = e.target.value as LayoutKind;
                      const shots =
                        kind === 'single' || kind === 'polaroid' || kind === 'photocard'
                          ? 1
                          : draft.layout.shots;
                      setDraft({ ...draft, layout: { ...draft.layout, kind, shots } });
                    }}
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    <option value="strip">Vertical Strip</option>
                    <option value="grid">2×2 / Grid</option>
                    <option value="single">Single Shot</option>
                    <option value="polaroid">Polaroid</option>
                    <option value="photocard">Photocard (55×85 mm)</option>
                    <option value="duet">Duet Split-Frame</option>
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Shots ({draft.layout.shots})
                  <input
                    type="range"
                    min={1}
                    max={6}
                    value={draft.layout.shots}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        layout: { ...draft.layout, shots: Number(e.target.value) },
                      })
                    }
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Paper Size
                  <select
                    value={
                      PAPER_SIZES.find(
                        (p) =>
                          p.w === draft.layout.paper.w &&
                          p.h === draft.layout.paper.h &&
                          p.unit === draft.layout.paper.unit
                      )?.id ?? '2x6'
                    }
                    onChange={(e) => {
                      const found = PAPER_SIZES.find((p) => p.id === e.target.value);
                      if (found) {
                        setDraft({
                          ...draft,
                          layout: { ...draft.layout, paper: { w: found.w, h: found.h, unit: found.unit } },
                        });
                      }
                    }}
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    {PAPER_SIZES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                {draft.layout.kind === 'strip' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(draft.layout.duplicateForCutting)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          layout: { ...draft.layout, duplicateForCutting: e.target.checked },
                        })
                      }
                    />
                    Duplicate 2×6 strip side-by-side on 4×6 for cutting
                  </label>
                )}

                {draft.layout.kind === 'duet' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      Right Side Source
                      <select
                        value={draft.layout.duetPartnerSource ?? 'camera'}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            layout: {
                              ...draft.layout,
                              duetPartnerSource: e.target.value as 'camera' | 'import',
                            },
                          })
                        }
                        style={{ padding: 8, borderRadius: 8, border: '1.5px solid var(--ink)' }}
                      >
                        <option value="camera">Partner Camera / Link</option>
                        <option value="import">Imported Image(s)</option>
                      </select>
                    </label>
                    <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      Seam Style
                      <select
                        value={draft.layout.duetSeam ?? 'clean'}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            layout: { ...draft.layout, duetSeam: e.target.value as SeamStyle },
                          })
                        }
                        style={{ padding: 8, borderRadius: 8, border: '1.5px solid var(--ink)' }}
                      >
                        <option value="clean">Clean Seamless</option>
                        <option value="line">Thin White Line</option>
                        <option value="zigzag">Zig-Zag</option>
                        <option value="torn">Torn Paper</option>
                        <option value="heart">Heart Seam</option>
                      </select>
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <label style={{ fontWeight: 700, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        Left Half Label
                        <input
                          type="text"
                          value={draft.layout.duetNames?.[0] ?? ''}
                          placeholder="e.g. YOU"
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              layout: {
                                ...draft.layout,
                                duetNames: [e.target.value, draft.layout.duetNames?.[1] ?? ''],
                              },
                            })
                          }
                          style={{ padding: 8, borderRadius: 8, border: '1.5px solid var(--ink)' }}
                        />
                      </label>
                      <label style={{ fontWeight: 700, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                        Right Half Label
                        <input
                          type="text"
                          value={draft.layout.duetNames?.[1] ?? ''}
                          placeholder="e.g. HALVES FRAMES"
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              layout: {
                                ...draft.layout,
                                duetNames: [draft.layout.duetNames?.[0] ?? '', e.target.value],
                              },
                            })
                          }
                          style={{ padding: 8, borderRadius: 8, border: '1.5px solid var(--ink)' }}
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700 }}>
                    Padding ({draft.layout.padding})
                    <input
                      type="range"
                      min={10}
                      max={48}
                      value={draft.layout.padding}
                      onChange={(e) =>
                        setDraft({ ...draft, layout: { ...draft.layout, padding: Number(e.target.value) } })
                      }
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700 }}>
                    Corner Radius ({draft.layout.radius})
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={draft.layout.radius}
                      onChange={(e) =>
                        setDraft({ ...draft, layout: { ...draft.layout, radius: Number(e.target.value) } })
                      }
                    />
                  </label>
                </div>
              </>
            )}

            {tab === 'look' && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Filter
                  <select
                    value={draft.look.filterId}
                    onChange={(e) =>
                      setDraft({ ...draft, look: { ...draft.look, filterId: e.target.value } })
                    }
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    {FILTERS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.badge})
                      </option>
                    ))}
                  </select>
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700 }}>
                    Filter Intensity ({draft.look.intensity}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={draft.look.intensity}
                      onChange={(e) =>
                        setDraft({ ...draft, look: { ...draft.look, intensity: Number(e.target.value) } })
                      }
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700 }}>
                    Film Grain ({draft.look.grain}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={draft.look.grain}
                      onChange={(e) =>
                        setDraft({ ...draft, look: { ...draft.look, grain: Number(e.target.value) } })
                      }
                    />
                  </label>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Frame Theme
                  <select
                    value={draft.look.frameId}
                    onChange={(e) => {
                      const frame = FRAMES.find((f) => f.id === e.target.value);
                      if (!frame) return;
                      setDraft({
                        ...draft,
                        look: {
                          ...draft.look,
                          frameId: frame.id,
                          background: { type: frame.backgroundType, value: frame.backgroundValue },
                          caption: { ...draft.look.caption, color: frame.textColor },
                        },
                      });
                    }}
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    {FRAMES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Caption Text
                  <input
                    type="text"
                    value={draft.look.caption.text}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        look: { ...draft.look, caption: { ...draft.look.caption, text: e.target.value } },
                      })
                    }
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  />
                </label>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    value={draft.look.caption.font}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        look: {
                          ...draft.look,
                          caption: {
                            ...draft.look.caption,
                            font: e.target.value as Preset['look']['caption']['font'],
                          },
                        },
                      })
                    }
                    style={{ padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    <option value="Syne">Syne Display</option>
                    <option value="DM Sans">DM Sans</option>
                    <option value="Caveat">Caveat Handwritten</option>
                    <option value="DotGothic16">DotGothic Digicam</option>
                  </select>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={draft.look.caption.dateStamp}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          look: {
                            ...draft.look,
                            caption: { ...draft.look.caption, dateStamp: e.target.checked },
                          },
                        })
                      }
                    />
                    Orange Digicam Date Stamp
                  </label>
                </div>
              </>
            )}

            {tab === 'timer' && (
              <>
                <div style={{ fontWeight: 700 }}>Available Timer Chips</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {draft.capture.timers.map((t) => (
                    <span
                      key={t}
                      className="chrome-pill"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px' }}
                    >
                      {t}s
                      <button
                        type="button"
                        aria-label={`Remove ${t}s timer`}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            capture: {
                              ...draft.capture,
                              timers: draft.capture.timers.filter((x) => x !== t),
                              defaultTimer: draft.capture.defaultTimer === t ? 0 : draft.capture.defaultTimer,
                            },
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    className="btn"
                    style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        capture: { ...draft.capture, timers: [3, 5, 10], defaultTimer: 3 },
                      })
                    }
                  >
                    Restore [3, 5, 10]
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={newTimerInput}
                    onChange={(e) => setNewTimerInput(e.target.value)}
                    style={{ width: 90, padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  />
                  <button
                    type="button"
                    className="btn btn-lime"
                    onClick={() => {
                      const val = Math.max(1, Math.min(60, Math.round(Number(newTimerInput) || 3)));
                      const next = Array.from(new Set([...draft.capture.timers, val])).sort((a, b) => a - b);
                      setDraft({ ...draft, capture: { ...draft.capture, timers: next } });
                    }}
                  >
                    + Add Timer (1–60s)
                  </button>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Default Timer
                  <select
                    value={draft.capture.defaultTimer}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        capture: { ...draft.capture, defaultTimer: Number(e.target.value) },
                      })
                    }
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    <option value={0}>Off (Instant Shutter)</option>
                    {draft.capture.timers.map((t) => (
                      <option key={t} value={t}>
                        {t} seconds
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700 }}>
                  Pause Between Shots ({draft.capture.intervalSec}s)
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.5}
                    value={draft.capture.intervalSec}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        capture: { ...draft.capture, intervalSec: Number(e.target.value) },
                      })
                    }
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={draft.capture.mirrorOutput}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        capture: { ...draft.capture, mirrorOutput: e.target.checked },
                      })
                    }
                  />
                  Mirror saved photo (like selfie preview)
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={draft.capture.recordVideo}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        capture: { ...draft.capture, recordVideo: e.target.checked },
                      })
                    }
                  />
                  Record behind-the-scenes video automatically
                </label>
              </>
            )}

            {tab === 'poses' && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Reference Pose Mode
                  <select
                    value={draft.poses.mode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        poses: { ...draft.poses, mode: e.target.value as Preset['poses']['mode'] },
                      })
                    }
                    style={{ padding: 10, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    <option value="off">Off</option>
                    <option value="pip">Floating Pop-Up Card (PiP)</option>
                    <option value="ghost">Ghost Onion-Skin Overlay</option>
                  </select>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.poses.onlyDuringCountdown)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        poses: { ...draft.poses, onlyDuringCountdown: e.target.checked },
                      })
                    }
                  />
                  Show reference only during countdown
                </label>

                {Array.from({ length: draft.layout.shots }).map((_, idx) => (
                  <label key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 700 }}>
                    Shot #{idx + 1} Pose Reference
                    <select
                      value={draft.poses.perShot[idx] ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          poses: {
                            ...draft.poses,
                            perShot: { ...draft.poses.perShot, [idx]: e.target.value },
                          },
                        })
                      }
                      style={{ padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                    >
                      <option value="">None</option>
                      {allPoses.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}

                {!draft.lyrics?.cues?.length ? (
                  <button
                    type="button"
                    className="btn"
                    style={{ marginTop: 4 }}
                    onClick={() => setTab('lyrics')}
                  >
                    + Add Lyric Prompts (Optional)
                  </button>
                ) : null}
              </>
            )}

            {tab === 'lyrics' && (
              <>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <label style={{ fontWeight: 700 }}>
                    BPM:
                    <input
                      type="number"
                      min={40}
                      max={220}
                      value={draft.lyrics?.bpm ?? 120}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          lyrics: {
                            cues: draft.lyrics?.cues ?? [],
                            ...draft.lyrics,
                            bpm: Number(e.target.value) || undefined,
                          },
                        })
                      }
                      style={{ width: 76, marginLeft: 6, padding: 6, borderRadius: 8, border: '2px solid var(--ink)' }}
                    />
                  </label>
                  <button type="button" className="btn btn-lime" onClick={handleTapTempo}>
                    Tap Tempo
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(draft.lyrics?.cues ?? []).map((cue, idx) => (
                    <div
                      key={cue.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr auto',
                        gap: 6,
                        padding: 8,
                        border: '2px solid var(--ink)',
                        borderRadius: 12,
                        background: '#ffffff',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <input
                          type="text"
                          placeholder={`Shot #${idx + 1} lyric line`}
                          value={cue.text}
                          onChange={(e) => {
                            const cues = [...(draft.lyrics?.cues ?? [])];
                            cues[idx] = { ...cues[idx], text: e.target.value };
                            setDraft({ ...draft, lyrics: { ...(draft.lyrics ?? { cues: [] }), cues } });
                          }}
                          style={{ padding: 6, borderRadius: 8, border: '1.5px solid var(--ink)' }}
                        />
                        <input
                          type="text"
                          placeholder="Pose hint (optional)"
                          value={cue.poseHint ?? ''}
                          onChange={(e) => {
                            const cues = [...(draft.lyrics?.cues ?? [])];
                            cues[idx] = { ...cues[idx], poseHint: e.target.value };
                            setDraft({ ...draft, lyrics: { ...(draft.lyrics ?? { cues: [] }), cues } });
                          }}
                          style={{ padding: 5, borderRadius: 8, border: '1px solid #bbb', fontSize: '0.82rem' }}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ minHeight: 36, padding: '4px 10px' }}
                        onClick={() => {
                          const cues = (draft.lyrics?.cues ?? []).filter((_, i) => i !== idx);
                          setDraft({ ...draft, lyrics: { ...(draft.lyrics ?? { cues: [] }), cues } });
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      const cues = [
                        ...(draft.lyrics?.cues ?? []),
                        { id: nanoid(6), text: 'Strike your favorite pose!', poseHint: '' },
                      ];
                      setDraft({ ...draft, lyrics: { ...(draft.lyrics ?? { cues: [] }), cues } });
                    }}
                  >
                    + Add Lyric Cue
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                    Paste multi-line text (splits one line per shot):
                  </span>
                  <textarea
                    rows={3}
                    value={pasteLyrics}
                    onChange={(e) => setPasteLyrics(e.target.value)}
                    placeholder="Line 1&#10;Line 2&#10;Line 3&#10;Line 4"
                    style={{ padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  />
                  <button type="button" className="btn btn-cobalt" onClick={handleSplitPasteLyrics}>
                    Split Lines into Cues
                  </button>
                </div>
              </>
            )}

            {tab === 'share' && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={draft.share.qr}
                    onChange={(e) =>
                      setDraft({ ...draft, share: { ...draft.share, qr: e.target.checked } })
                    }
                  />
                  Enable QR code sharing on Output screen
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700 }}>
                  Link Expiry (hours)
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={draft.share.ttlHours}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        share: { ...draft.share, ttlHours: Math.max(1, Number(e.target.value) || 24) },
                      })
                    }
                    style={{ width: 120, padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={draft.share.includeVideo}
                    onChange={(e) =>
                      setDraft({ ...draft, share: { ...draft.share, includeVideo: e.target.checked } })
                    }
                  />
                  Include behind-the-scenes video in QR share
                </label>
              </>
            )}
          </div>

          {/* Live Preview Panel */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#141414',
              borderRadius: 14,
              padding: 16,
              minHeight: 300,
            }}
          >
            <div style={{ color: 'rgba(255,255,255,0.75)', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.08em', marginBottom: 8 }}>
              LIVE PRESET PREVIEW
            </div>
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Live preset preview"
                style={{
                  maxHeight: '52dvh',
                  maxWidth: '100%',
                  objectFit: 'contain',
                  borderRadius: 6,
                  boxShadow: '0 10px 26px rgba(0,0,0,0.45)',
                }}
              />
            ) : (
              <div style={{ color: '#fff' }}>Rendering preview...</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
