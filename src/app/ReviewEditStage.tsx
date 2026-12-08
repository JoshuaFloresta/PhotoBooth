import React, { useEffect, useRef, useState } from 'react';
import { Check, Printer, RotateCcw, Sparkles, Sticker, Trash2 } from 'lucide-react';
import { nanoid } from 'nanoid';
import type { Preset, StickerPlacement } from '../lib/types';
import { composeSheet } from '../features/compose/composeSheet';
import { FILTERS } from '../features/compose/filters';
import { FRAMES } from '../features/compose/frames';
import { getCaptureAspect } from '../features/compose/layouts';
import { STICKERS } from '../features/compose/stickers';
import { mergeDuet } from '../features/duet/duetApi';
import type { DuetPair } from './useBoothStore';

interface ReviewEditStageProps {
  preset: Preset;
  shots: Blob[];
  duetPairs?: DuetPair[] | null;
  recordedVideo: Blob | null;
  onUpdatePreset: (preset: Preset) => void;
  onRecomposeDuetShots?: (shots: Blob[], nextPreset: Preset) => void;
  onRetakeSingle: (index: number) => void;
  onRetakeAll: () => void;
  onFinishToOutput: () => void;
}

export const ReviewEditStage: React.FC<ReviewEditStageProps> = ({
  preset,
  shots,
  duetPairs,
  recordedVideo,
  onUpdatePreset,
  onRecomposeDuetShots,
  onRetakeSingle,
  onRetakeAll,
  onFinishToOutput,
}) => {
  const [shotUrls, setShotUrls] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [selectedStickerUid, setSelectedStickerUid] = useState<string | null>(null);
  const [editTab, setEditTab] = useState<'shots' | 'look' | 'stickers' | 'text'>('look');
  const previewContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const urls = shots.map((b) => URL.createObjectURL(b));
    setShotUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [shots]);

  useEffect(() => {
    let active = true;
    if (!shots.length) return;
    composeSheet(preset, shots, { scale: 0.4 })
      .then((canvas) => {
        if (active) setPreviewUrl(canvas.toDataURL('image/png'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [preset, shots]);

  const addSticker = (stickerId: string) => {
    const placement: StickerPlacement = {
      uid: nanoid(8),
      id: stickerId,
      x: 0.5,
      y: 0.5,
      scale: 0.9,
      rotate: 0,
    };
    onUpdatePreset({
      ...preset,
      look: {
        ...preset.look,
        stickers: [...preset.look.stickers, placement],
      },
    });
    setSelectedStickerUid(placement.uid);
  };

  const updateSticker = (uid: string, patch: Partial<StickerPlacement>) => {
    onUpdatePreset({
      ...preset,
      look: {
        ...preset.look,
        stickers: preset.look.stickers.map((s) => (s.uid === uid ? { ...s, ...patch } : s)),
      },
    });
  };

  const removeSticker = (uid: string) => {
    onUpdatePreset({
      ...preset,
      look: {
        ...preset.look,
        stickers: preset.look.stickers.filter((s) => s.uid !== uid),
      },
    });
    if (selectedStickerUid === uid) setSelectedStickerUid(null);
  };

  const selectedSticker = preset.look.stickers.find((s) => s.uid === selectedStickerUid);

  // Drag sticker directly on preview image
  const handlePreviewClickToMove = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!selectedSticker || !previewContainerRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    updateSticker(selectedSticker.uid, { x, y });
  };

  const applyLayoutOrFitChange = async (nextPreset: Preset) => {
    onUpdatePreset(nextPreset);
    if (duetPairs?.length && onRecomposeDuetShots) {
      const slotAspect = getCaptureAspect(nextPreset);
      const out = { w: 1200, h: Math.max(360, Math.round(1200 / slotAspect)) };
      const seam = nextPreset.layout.duetSeam ?? 'clean';
      const fit = nextPreset.layout.imageFit ?? 'cover';
      const merged = await Promise.all(
        duetPairs.map((pair) => mergeDuet(pair.left, pair.right, out, seam, fit))
      );
      onRecomposeDuetShots(merged, nextPreset);
    }
  };

  const currentFit = preset.layout.imageFit ?? (preset.layout.kind === 'duet' ? 'cover' : 'cover');
  const isDuetOrGridDuet = Boolean(duetPairs?.length || preset.layout.kind === 'duet');
  const layoutChoices: Array<{
    id: string;
    label: string;
    kind: Preset['layout']['kind'];
    paper: Preset['layout']['paper'];
  }> = isDuetOrGridDuet
    ? [
        { id: 'duet-4x6', label: '4×6 Wide Strip', kind: 'duet', paper: { w: 4, h: 6, unit: 'in' } },
        { id: 'duet-4x8', label: '4×8 Square Halves', kind: 'duet', paper: { w: 4, h: 8, unit: 'in' } },
        { id: 'duet-5x7', label: '5×7 Balanced', kind: 'duet', paper: { w: 5, h: 7, unit: 'in' } },
        { id: 'duet-grid', label: '2×2 Grid (6×4)', kind: 'grid', paper: { w: 6, h: 4, unit: 'in' } },
      ]
    : [
        { id: 'std-strip', label: '2×6 Strip', kind: 'strip', paper: { w: 2, h: 6, unit: 'in' } },
        { id: 'std-grid', label: '2×2 Grid (4×6)', kind: 'grid', paper: { w: 4, h: 6, unit: 'in' } },
        { id: 'std-tall', label: '4×8 Tall', kind: 'strip', paper: { w: 4, h: 8, unit: 'in' } },
        { id: 'std-polaroid', label: 'Polaroid', kind: 'polaroid', paper: { w: 4, h: 5, unit: 'in' } },
      ];

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: 14,
        height: '100%',
        minHeight: 0,
      }}
    >
      {/* Left: Sheet Live Preview */}
      <div
        ref={previewContainerRef}
        className="card-retro"
        style={{
          background: '#14121a',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 280,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div style={{ color: 'rgba(255,255,255,0.78)', fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.06em', marginBottom: 8 }}>
          {selectedSticker
            ? 'TAP PREVIEW TO PLACE STICKER'
            : 'REVIEW & CUSTOMIZE'}
        </div>
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Composed photobooth preview"
            onClick={handlePreviewClickToMove}
            style={{
              maxHeight: '62dvh',
              maxWidth: '100%',
              objectFit: 'contain',
              borderRadius: 4,
              cursor: selectedSticker ? 'crosshair' : 'default',
              boxShadow: '0 14px 36px rgba(0,0,0,0.5)',
            }}
          />
        ) : (
          <div style={{ color: '#fff' }}>Composing preview...</div>
        )}
        {recordedVideo ? (
          <span
            className="chrome-pill"
            style={{ marginTop: 10, padding: '4px 12px', fontSize: '0.75rem' }}
          >
            Clip captured ({Math.round(recordedVideo.size / 1024)} KB)
          </span>
        ) : null}
      </div>

      {/* Right: Edit Controls */}
      <div
        className="card-retro"
        style={{
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* Tab Bar */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(
            [
              ['shots', `Shots (${shots.length})`],
              ['look', 'Filter & Frame'],
              ['stickers', 'Stickers'],
              ['text', 'Caption & Date'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`btn ${editTab === id ? 'btn-dark' : ''}`}
              style={{ minHeight: 36, padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => setEditTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingRight: 4 }}>
          {editTab === 'shots' && (
            <>
              <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                Tap Retake on any individual frame, or re-shoot the entire sequence.
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
                  gap: 10,
                }}
              >
                {shotUrls.map((url, idx) => (
                  <div
                    key={idx}
                    style={{
                      border: '1.5px solid var(--ink)',
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: '#141414',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <img
                      src={url}
                      alt={`Shot ${idx + 1}`}
                      style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover' }}
                    />
                    <button
                      type="button"
                      className="btn"
                      style={{
                        borderRadius: 0,
                        border: 'none',
                        borderTop: '1.5px solid var(--ink)',
                        minHeight: 34,
                        fontSize: '0.78rem',
                      }}
                      onClick={() => onRetakeSingle(idx)}
                    >
                      <RotateCcw size={13} />
                      Retake #{idx + 1}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {editTab === 'look' && (
            <>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Photo Framing</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn ${currentFit === 'cover' ? 'btn-dark' : ''}`}
                    style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.8rem' }}
                    onClick={() =>
                      void applyLayoutOrFitChange({
                        ...preset,
                        layout: { ...preset.layout, imageFit: 'cover' },
                      })
                    }
                  >
                    Fill Frame (No Bars)
                  </button>
                  <button
                    type="button"
                    className={`btn ${currentFit === 'contain' ? 'btn-dark' : ''}`}
                    style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.8rem' }}
                    onClick={() =>
                      void applyLayoutOrFitChange({
                        ...preset,
                        layout: { ...preset.layout, imageFit: 'contain' },
                      })
                    }
                  >
                    Fit Full Photo (No Crop)
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Sheet Layout & Ratio</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {layoutChoices.map((choice) => {
                    const active =
                      preset.layout.kind === choice.kind &&
                      preset.layout.paper.w === choice.paper.w &&
                      preset.layout.paper.h === choice.paper.h;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        className={`btn ${active ? 'btn-dark' : ''}`}
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() =>
                          void applyLayoutOrFitChange({
                            ...preset,
                            layout: {
                              ...preset.layout,
                              kind: choice.kind,
                              paper: choice.paper,
                            },
                          })
                        }
                      >
                        {choice.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Filter</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`btn ${preset.look.filterId === f.id ? 'btn-dark' : ''}`}
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                      onClick={() =>
                        onUpdatePreset({ ...preset, look: { ...preset.look, filterId: f.id } })
                      }
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                  Intensity ({preset.look.intensity}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={preset.look.intensity}
                    onChange={(e) =>
                      onUpdatePreset({
                        ...preset,
                        look: { ...preset.look, intensity: Number(e.target.value) },
                      })
                    }
                    style={{ width: '100%' }}
                  />
                </label>
                <label style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                  Film Grain ({preset.look.grain}%)
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={preset.look.grain}
                    onChange={(e) =>
                      onUpdatePreset({
                        ...preset,
                        look: { ...preset.look, grain: Number(e.target.value) },
                      })
                    }
                    style={{ width: '100%' }}
                  />
                </label>
              </div>

              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Frame & Background</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 6 }}>
                  {FRAMES.map((frame) => {
                    const active = preset.look.frameId === frame.id;
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() =>
                          onUpdatePreset({
                            ...preset,
                            look: {
                              ...preset.look,
                              frameId: frame.id,
                              background: { type: frame.backgroundType, value: frame.backgroundValue },
                              caption: { ...preset.look.caption, color: frame.textColor },
                            },
                          })
                        }
                        style={{
                          padding: '8px 8px',
                          borderRadius: 10,
                          border: active ? '2.5px solid var(--pink)' : '2px solid var(--ink)',
                          background: frame.backgroundValue,
                          color: frame.textColor,
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          textAlign: 'center',
                        }}
                      >
                        {active ? <Check size={12} style={{ marginRight: 3 }} /> : null}
                        {frame.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {editTab === 'stickers' && (
            <>
              <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                <Sticker size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Tap a sticker to add, then tap preview to move it:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: 6 }}>
                {STICKERS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    title={st.label}
                    aria-label={`Add ${st.label} sticker`}
                    onClick={() => addSticker(st.id)}
                    style={{
                      border: '2px solid var(--ink)',
                      borderRadius: 12,
                      padding: 6,
                      background: '#fff6e9',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(st.svg)}`}
                      alt={st.label}
                      style={{ width: 34, height: 34 }}
                    />
                  </button>
                ))}
              </div>

              {preset.look.stickers.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>Placed Stickers</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {preset.look.stickers.map((s, idx) => (
                      <button
                        key={s.uid}
                        type="button"
                        className={`btn ${selectedStickerUid === s.uid ? 'btn-lime' : ''}`}
                        style={{ minHeight: 32, padding: '3px 10px', fontSize: '0.76rem' }}
                        onClick={() => setSelectedStickerUid(s.uid)}
                      >
                        #{idx + 1} {STICKERS.find((d) => d.id === s.id)?.label ?? s.id}
                      </button>
                    ))}
                  </div>

                  {selectedSticker ? (
                    <div
                      style={{
                        padding: 10,
                        border: '2px solid var(--ink)',
                        borderRadius: 12,
                        background: '#fff6e9',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <label style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                        Scale ({selectedSticker.scale.toFixed(1)}×)
                        <input
                          type="range"
                          min={0.4}
                          max={2.4}
                          step={0.1}
                          value={selectedSticker.scale}
                          onChange={(e) =>
                            updateSticker(selectedSticker.uid, { scale: Number(e.target.value) })
                          }
                          style={{ width: '100%' }}
                        />
                      </label>
                      <label style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                        Rotate ({selectedSticker.rotate}°)
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={5}
                          value={selectedSticker.rotate}
                          onChange={(e) =>
                            updateSticker(selectedSticker.uid, { rotate: Number(e.target.value) })
                          }
                          style={{ width: '100%' }}
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                        onClick={() => removeSticker(selectedSticker.uid)}
                      >
                        <Trash2 size={14} />
                        Remove Sticker
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          )}

          {editTab === 'text' && (
            <>
              <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 6 }}>
                Strip Caption
                <input
                  type="text"
                  value={preset.look.caption.text}
                  onChange={(e) =>
                    onUpdatePreset({
                      ...preset,
                      look: { ...preset.look, caption: { ...preset.look.caption, text: e.target.value } },
                    })
                  }
                  placeholder="Write a caption (or leave blank)..."
                  style={{ padding: 10, borderRadius: 10, border: '1.5px solid var(--ink)' }}
                />
              </label>

              {preset.layout.kind === 'duet' ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                    padding: 10,
                    border: '1.5px solid var(--ink)',
                    borderRadius: 12,
                    background: 'var(--paper)',
                  }}
                >
                  <label style={{ fontWeight: 700, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    Left Half Label
                    <input
                      type="text"
                      value={preset.layout.duetNames?.[0] ?? ''}
                      placeholder="e.g. YOU (or blank)"
                      onChange={(e) =>
                        onUpdatePreset({
                          ...preset,
                          layout: {
                            ...preset.layout,
                            duetNames: [e.target.value, preset.layout.duetNames?.[1] ?? ''],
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
                      value={preset.layout.duetNames?.[1] ?? ''}
                      placeholder="e.g. HALVES FRAMES"
                      onChange={(e) =>
                        onUpdatePreset({
                          ...preset,
                          layout: {
                            ...preset.layout,
                            duetNames: [preset.layout.duetNames?.[0] ?? '', e.target.value],
                          },
                        })
                      }
                      style={{ padding: 8, borderRadius: 8, border: '1.5px solid var(--ink)' }}
                    />
                  </label>
                  <label
                    style={{
                      gridColumn: '1 / -1',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    Center Seam Style
                    <select
                      value={preset.layout.duetSeam ?? 'clean'}
                      onChange={(e) =>
                        void applyLayoutOrFitChange({
                          ...preset,
                          layout: {
                            ...preset.layout,
                            duetSeam: e.target.value as Preset['layout']['duetSeam'],
                          },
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
                </div>
              ) : null}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  Font
                  <select
                    value={preset.look.caption.font}
                    onChange={(e) =>
                      onUpdatePreset({
                        ...preset,
                        look: {
                          ...preset.look,
                          caption: {
                            ...preset.look.caption,
                            font: e.target.value as Preset['look']['caption']['font'],
                          },
                        },
                      })
                    }
                    style={{ padding: 8, borderRadius: 10, border: '2px solid var(--ink)' }}
                  >
                    <option value="Syne">Syne Bold</option>
                    <option value="DM Sans">DM Sans</option>
                    <option value="Caveat">Caveat Handwritten</option>
                    <option value="DotGothic16">DotGothic Digicam</option>
                  </select>
                </label>

                <label style={{ fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  Text Color
                  <input
                    type="color"
                    value={preset.look.caption.color}
                    onChange={(e) =>
                      onUpdatePreset({
                        ...preset,
                        look: {
                          ...preset.look,
                          caption: { ...preset.look.caption, color: e.target.value },
                        },
                      })
                    }
                    style={{ width: 56, height: 38, padding: 2, borderRadius: 8, border: '2px solid var(--ink)' }}
                  />
                </label>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={preset.look.caption.dateStamp}
                  onChange={(e) =>
                    onUpdatePreset({
                      ...preset,
                      look: {
                        ...preset.look,
                        caption: { ...preset.look.caption, dateStamp: e.target.checked },
                      },
                    })
                  }
                />
                Show orange digicam date stamp ('YY MM DD)
              </label>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 10,
            paddingTop: 10,
            borderTop: '2px solid var(--ink)',
            flexWrap: 'wrap',
          }}
        >
          <button type="button" className="btn" onClick={onRetakeAll}>
            <RotateCcw size={16} />
            Retake All
          </button>
          <button type="button" className="btn btn-primary kiosk-target" onClick={onFinishToOutput}>
            <Printer size={18} />
            <Sparkles size={16} />
            Print & Export
          </button>
        </div>
      </div>
    </div>
  );
};
