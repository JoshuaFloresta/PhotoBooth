import React, { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import type { Preset } from '../lib/types';
import { composeSheet } from '../features/compose/composeSheet';
import { getSamplePhotos } from '../features/compose/samplePhotos';

interface AttractScreenProps {
  eventTitle: string;
  presets: Preset[];
  onStart: () => void;
}

export const AttractScreen: React.FC<AttractScreenProps> = ({
  eventTitle,
  presets,
  onStart,
}) => {
  const [idx, setIdx] = useState(0);
  const [stripPreview, setStripPreview] = useState<string>('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIdx((i) => (i + 1) % Math.max(1, presets.length));
    }, 3200);
    return () => window.clearInterval(timer);
  }, [presets.length]);

  useEffect(() => {
    let active = true;
    const target = presets[idx % presets.length];
    if (!target) return;
    composeSheet(target, getSamplePhotos(target.layout.shots), { scale: 0.3 })
      .then((c) => {
        if (active) setStripPreview(c.toDataURL('image/png'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [idx, presets]);

  const current = presets[idx % presets.length];
  const displayTitle =
    !eventTitle || eventTitle === 'Trendy Photobooth' ? 'Photobooth' : eventTitle;

  return (
    <div
      style={{
        height: '100%',
        display: 'grid',
        placeItems: 'center',
        padding: 18,
      }}
    >
      <div
        className="card-retro"
        style={{
          width: 'min(820px, 100%)',
          padding: '28px 24px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 24,
          alignItems: 'center',
          background: '#ffffff',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            alignItems: 'flex-start',
            minWidth: 0,
          }}
        >
          <span className="chrome-pill" style={{ padding: '5px 12px', fontSize: '0.74rem', letterSpacing: '0.06em' }}>
            MINIMAL BOOTH · DUET · LYRIC POSE
          </span>

          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(1.85rem, 4.2vw, 2.75rem)',
              lineHeight: 1.05,
              fontWeight: 800,
              letterSpacing: '-0.02em',
              maxWidth: '100%',
              overflowWrap: 'break-word',
            }}
          >
            {displayTitle}
          </h1>

          <p style={{ margin: 0, fontSize: '0.96rem', color: 'var(--ink-soft)', lineHeight: 1.5 }}>
            Instant black-and-white film strips, split-frame duets with friends, lyric-guided
            poses, and print or QR sharing.
          </p>

          <button
            type="button"
            className="btn btn-primary kiosk-target"
            style={{ fontSize: '1.05rem', padding: '13px 26px', marginTop: 4 }}
            onClick={onStart}
          >
            <Camera size={20} />
            Tap to Start Booth
          </button>

          <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ink-soft)' }}>
            Runs locally in browser · No account required
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            background: '#f5f3ef',
            borderRadius: 14,
            padding: 18,
            border: '1.5px solid var(--border)',
            minWidth: 0,
          }}
        >
          <div style={{ color: 'var(--ink-soft)', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.08em' }}>
            {current?.name.toUpperCase()}
          </div>
          {stripPreview ? (
            <img
              src={stripPreview}
              alt={`${current?.name} sample strip`}
              style={{
                height: 260,
                maxWidth: '100%',
                objectFit: 'contain',
                borderRadius: 4,
                boxShadow: '0 10px 24px rgba(17,17,17,0.14)',
              }}
            />
          ) : (
            <div style={{ height: 260, display: 'grid', placeItems: 'center', color: 'var(--ink-soft)' }}>
              Loading...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
