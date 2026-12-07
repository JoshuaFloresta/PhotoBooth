import React, { useEffect, useState } from 'react';
import { FastForward } from 'lucide-react';
import { isReducedMotion } from '../../lib/device';
import { soundEngine } from '../../lib/sound';

interface PrinterAnimationProps {
  imageUrl: string | null;
  soundEnabled: boolean;
  onComplete: () => void;
}

export const PrinterAnimation: React.FC<PrinterAnimationProps> = ({
  imageUrl,
  soundEnabled,
  onComplete,
}) => {
  const [skipped, setSkipped] = useState(() => isReducedMotion());
  const [done, setDone] = useState(() => isReducedMotion());

  useEffect(() => {
    if (skipped || !imageUrl) {
      if (imageUrl && skipped) {
        setDone(true);
        onComplete();
      }
      return;
    }

    let stopHum: (() => void) | undefined;
    if (soundEnabled) {
      stopHum = soundEngine.playPrinterHum(4.6);
    }

    const timer = window.setTimeout(() => {
      setDone(true);
      if (soundEnabled) soundEngine.playChime();
      onComplete();
    }, 5150);

    return () => {
      window.clearTimeout(timer);
      stopHum?.();
    };
  }, [imageUrl, skipped, soundEnabled, onComplete]);

  const handleSkip = () => {
    setSkipped(true);
    setDone(true);
    onComplete();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, width: '100%' }}>
      <div className="printer" aria-live="polite">
        <div className="printer-head">
          <div className="printer-status-row">
            <span>{done ? 'PRINT READY' : 'PRINTING...'}</span>
            <span className={`printer-led ${done ? 'done' : ''}`} aria-hidden="true" />
          </div>
          <div className="slot" />
        </div>

        <div className="printer-rails-wrap">
          <div className="tray">
            {imageUrl ? (
              <img
                className={`paper ${skipped ? 'skipped' : ''}`}
                src={imageUrl}
                alt="Your finished photobooth strip"
              />
            ) : (
              <div
                style={{
                  height: 220,
                  background: 'rgba(17,17,17,0.06)',
                  borderRadius: 8,
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                }}
              >
                Preparing print...
              </div>
            )}
          </div>
        </div>

        <div className="printer-catch-tray" aria-hidden="true" />
      </div>

      {!done && imageUrl ? (
        <button type="button" className="btn" onClick={handleSkip}>
          <FastForward size={15} />
          Skip
        </button>
      ) : null}
    </div>
  );
};
