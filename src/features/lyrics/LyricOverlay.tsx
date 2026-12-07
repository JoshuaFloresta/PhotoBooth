import React, { useEffect, useState } from 'react';
import { Music2 } from 'lucide-react';
import type { LyricCue } from '../../lib/types';

interface LyricOverlayProps {
  cue: LyricCue | undefined;
  countdownRemaining: number | null;
  totalCountdown: number;
  bpm?: number;
}

export const LyricOverlay: React.FC<LyricOverlayProps> = ({
  cue,
  countdownRemaining,
  totalCountdown,
  bpm,
}) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!cue) return;
    if (countdownRemaining === null || totalCountdown <= 0) {
      setProgress(100);
      return;
    }
    const elapsed = totalCountdown - countdownRemaining + 1;
    const pct = Math.max(8, Math.min(100, Math.round((elapsed / totalCountdown) * 100)));
    setProgress(pct);
  }, [cue?.id, countdownRemaining, totalCountdown]);

  if (!cue) return null;

  return (
    <div
      className="lyric-banner"
      style={{
        position: 'absolute',
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 7,
        pointerEvents: 'none',
      }}
      aria-live="polite"
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: '0.68rem',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          color: 'rgba(255,255,255,0.72)',
          fontWeight: 700,
          marginBottom: 4,
        }}
      >
        <Music2 size={12} />
        <span>Lyric Pose</span>
        {bpm ? <span>· {bpm} BPM</span> : null}
      </div>

      <div>
        <span className="lyric-sweep">
          {cue.text}
          <span
            className="lyric-sweep-fill"
            style={{
              width: `${progress}%`,
              transition: 'width 0.35s linear',
            }}
            aria-hidden="true"
          >
            {cue.text}
          </span>
        </span>
      </div>

      {cue.poseHint ? (
        <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.78)', marginTop: 4 }}>
          {cue.poseHint}
        </div>
      ) : null}
    </div>
  );
};
