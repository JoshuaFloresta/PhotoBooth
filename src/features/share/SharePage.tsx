import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Film, Share2, Trash2 } from 'lucide-react';
import { deleteSharedSession, fetchSharedSession } from './shareApi';
import { downloadBlob, shareOrDownload } from '../export/exportUtils';

interface SharePageProps {
  shareId: string;
  shareApiBaseUrl?: string;
  onBackToBooth: () => void;
}

export const SharePage: React.FC<SharePageProps> = ({
  shareId,
  shareApiBaseUrl,
  onBackToBooth,
}) => {
  const [loading, setLoading] = useState(true);
  const [deleted, setDeleted] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [eventTitle, setEventTitle] = useState('Trendy Photobooth');
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [sheetBlob, setSheetBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);

  useEffect(() => {
    let active = true;
    const urlsToRevoke: string[] = [];

    fetchSharedSession(shareId, shareApiBaseUrl)
      .then(async (res) => {
        if (!active) return;
        if (!res) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        setEventTitle(res.eventTitle || 'Trendy Photobooth');
        setExpiresAt(res.expiresAt);

        if ('sheetBlob' in res && res.sheetBlob) {
          const u = URL.createObjectURL(res.sheetBlob);
          urlsToRevoke.push(u);
          setSheetBlob(res.sheetBlob);
          setSheetUrl(u);
          if (res.videoBlob) {
            const vu = URL.createObjectURL(res.videoBlob);
            urlsToRevoke.push(vu);
            setVideoBlob(res.videoBlob);
            setVideoUrl(vu);
          }
        } else if ('sheetUrl' in res) {
          setSheetUrl(res.sheetUrl);
          const b = await fetch(res.sheetUrl).then((r) => r.blob());
          if (active) setSheetBlob(b);
          if (res.videoUrl) {
            setVideoUrl(res.videoUrl);
            const vb = await fetch(res.videoUrl).then((r) => r.blob());
            if (active) setVideoBlob(vb);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setNotFound(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      urlsToRevoke.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [shareId, shareApiBaseUrl]);

  const hoursLeft = Math.max(1, Math.ceil((expiresAt - Date.now()) / (60 * 60 * 1000)));

  const handleDeleteNow = async () => {
    await deleteSharedSession(shareId, '', shareApiBaseUrl);
    setDeleted(true);
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'var(--paper)',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <div
        style={{
          width: 'min(520px, 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <button type="button" className="btn" onClick={onBackToBooth}>
          <ArrowLeft size={16} />
          Booth
        </button>
        <span className="chrome-pill" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
          {eventTitle}
        </span>
      </div>

      <div className="card-retro" style={{ width: 'min(520px, 100%)', padding: 20, textAlign: 'center' }}>
        {loading ? (
          <div>Loading shared photostrip...</div>
        ) : deleted ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Photo Deleted</h2>
            <p style={{ margin: 0 }}>This share link has been removed.</p>
            <button type="button" className="btn btn-primary" onClick={onBackToBooth}>
              Take New Photos
            </button>
          </div>
        ) : notFound ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Link Expired or Not Found</h2>
            <p style={{ margin: 0 }}>Shared photostrips expire automatically after their TTL.</p>
            <button type="button" className="btn btn-primary" onClick={onBackToBooth}>
              Open Photobooth
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'var(--lime)',
                border: '1.5px solid var(--ink)',
              }}
            >
              Available for ~{hoursLeft} {hoursLeft === 1 ? 'hour' : 'hours'}
            </div>

            {sheetUrl ? (
              <img
                src={sheetUrl}
                alt="Shared photobooth strip"
                style={{
                  maxHeight: '55dvh',
                  maxWidth: '100%',
                  borderRadius: 10,
                  border: '2px solid var(--ink)',
                  boxShadow: 'var(--shadow)',
                }}
              />
            ) : null}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
              <button
                type="button"
                className="btn btn-primary kiosk-target"
                style={{ flex: 1, minWidth: 160 }}
                onClick={() => sheetBlob && downloadBlob(sheetBlob, `photobooth-${shareId}.png`)}
              >
                <Download size={18} />
                Download Photo
              </button>
              <button
                type="button"
                className="btn btn-lime kiosk-target"
                style={{ flex: 1, minWidth: 160 }}
                onClick={() =>
                  sheetBlob && void shareOrDownload(sheetBlob, `photobooth-${shareId}.png`)
                }
              >
                <Share2 size={18} />
                Save / Share
              </button>
            </div>

            {videoUrl ? (
              <div style={{ width: '100%', marginTop: 6 }}>
                <video
                  src={videoUrl}
                  controls
                  playsInline
                  style={{ width: '100%', borderRadius: 12, border: '2px solid var(--ink)' }}
                />
                {videoBlob ? (
                  <button
                    type="button"
                    className="btn btn-dark"
                    style={{ marginTop: 8, width: '100%' }}
                    onClick={() => downloadBlob(videoBlob, `photobooth-${shareId}.webm`)}
                  >
                    <Film size={16} />
                    Download Behind-the-Scenes Video
                  </button>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              className="btn btn-danger"
              style={{ marginTop: 8, minHeight: 36, fontSize: '0.82rem' }}
              onClick={() => void handleDeleteNow()}
            >
              <Trash2 size={14} />
              Delete Now
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
