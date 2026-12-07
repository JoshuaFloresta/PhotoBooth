import React, { useEffect, useState } from 'react';
import { Download, Film, Trash2, X } from 'lucide-react';
import type { Session } from '../lib/types';
import { downloadBlob } from '../features/export/exportUtils';

interface GalleryModalProps {
  sessions: Session[];
  onClearAll: () => void;
  onClose: () => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  sessions,
  onClearAll,
  onClose,
}) => {
  const [previews, setPreviews] = useState<Array<{ id: string; url: string; session: Session }>>([]);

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
          width: 'min(780px, 100%)',
          maxHeight: '88dvh',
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
          }}
        >
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.2rem' }}>
            Session Gallery ({sessions.length})
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {sessions.length > 0 ? (
              <button type="button" className="btn btn-danger" onClick={onClearAll}>
                <Trash2 size={15} />
                Clear All
              </button>
            ) : null}
            <button type="button" className="btn btn-icon" aria-label="Close gallery" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
          {previews.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 36, fontWeight: 600 }}>
              No photos captured yet in this session.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                gap: 12,
              }}
            >
              {previews.map(({ id, url, session }) => (
                <div
                  key={id}
                  className="card-retro"
                  style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  {url ? (
                    <img
                      src={url}
                      alt={session.presetName}
                      style={{
                        width: '100%',
                        height: 200,
                        objectFit: 'contain',
                        background: '#14121a',
                        borderRadius: 8,
                      }}
                    />
                  ) : null}
                  <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    {session.presetName} · {new Date(session.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {session.sheet ? (
                      <button
                        type="button"
                        className="btn btn-lime"
                        style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        onClick={() => downloadBlob(session.sheet!, `photobooth-${session.id}.png`)}
                      >
                        <Download size={13} />
                        PNG
                      </button>
                    ) : null}
                    {session.video ? (
                      <button
                        type="button"
                        className="btn btn-dark"
                        style={{ minHeight: 34, padding: '4px 8px', fontSize: '0.76rem' }}
                        onClick={() => downloadBlob(session.video!, `photobooth-${session.id}.webm`)}
                      >
                        <Film size={13} />
                        Clip
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
