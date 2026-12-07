import React, { useEffect, useRef, useState } from 'react';
import { FlipHorizontal2, Maximize2, Minimize2, X } from 'lucide-react';
import type { ReferencePose } from '../../lib/types';
import { loadBlobFromDb } from '../../lib/storage';

interface ReferenceOverlayProps {
  pose: ReferencePose | undefined;
  mode: 'off' | 'pip' | 'ghost';
  ghostOpacity: number;
  flipped: boolean;
  onToggleFlip: () => void;
  onClose: () => void;
}

export const ReferenceOverlay: React.FC<ReferenceOverlayProps> = ({
  pose,
  mode,
  ghostOpacity,
  flipped,
  onToggleFlip,
  onClose,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [enlarged, setEnlarged] = useState(false);
  const [size, setSize] = useState(148);
  const [pos, setPos] = useState({ x: 16, y: 16 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; origSize: number } | null>(null);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setBlobUrl(null);
    if (pose?.blobId) {
      loadBlobFromDb(pose.blobId).then((blob) => {
        if (!active || !blob) return;
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      });
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pose?.id, pose?.blobId]);

  if (!pose || mode === 'off') return null;

  const isMirror = Boolean(pose.flip) !== flipped;
  const imgSrc = pose.svgMarkup
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pose.svgMarkup)}`
    : blobUrl;

  if (!imgSrc) return null;

  if (mode === 'ghost') {
    return (
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4,
          overflow: 'hidden',
        }}
      >
        <img
          src={imgSrc}
          alt=""
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            opacity: ghostOpacity,
            transform: isMirror ? 'scaleX(-1)' : undefined,
            filter: 'drop-shadow(0 0 8px rgba(20,18,26,0.65))',
          }}
        />
      </div>
    );
  }

  // PiP draggable/resizable popup card
  const cardWidth = enlarged ? 240 : size;

  return (
    <div
      role="region"
      aria-label={`Reference pose: ${pose.label}`}
      style={{
        position: 'absolute',
        left: pos.x,
        top: pos.y,
        width: cardWidth,
        zIndex: 8,
        background: 'rgba(17, 17, 17, 0.9)',
        border: '1.5px solid #ffffff',
        borderRadius: 12,
        overflow: 'hidden',
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
        touchAction: 'none',
        cursor: 'grab',
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, [data-resize]')) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        dragRef.current = { startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
      }}
      onPointerMove={(e) => {
        if (dragRef.current) {
          setPos({
            x: Math.max(6, dragRef.current.origX + (e.clientX - dragRef.current.startX)),
            y: Math.max(6, dragRef.current.origY + (e.clientY - dragRef.current.startY)),
          });
        } else if (resizeRef.current) {
          const delta = e.clientX - resizeRef.current.startX;
          setSize(Math.max(108, Math.min(280, resizeRef.current.origSize + delta)));
        }
      }}
      onPointerUp={() => {
        dragRef.current = null;
        resizeRef.current = null;
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 6px',
          background: '#111111',
          color: '#ffffff',
          fontSize: '0.7rem',
          fontWeight: 700,
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '62%' }}>
          {pose.label}
        </span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button
            type="button"
            aria-label="Flip reference pose"
            title="Flip pose"
            onClick={onToggleFlip}
            style={{ color: '#ffffff', padding: 3 }}
          >
            <FlipHorizontal2 size={13} />
          </button>
          <button
            type="button"
            aria-label={enlarged ? 'Shrink reference card' : 'Enlarge reference card'}
            onClick={() => setEnlarged((v) => !v)}
            style={{ color: '#fff', padding: 3 }}
          >
            {enlarged ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            type="button"
            aria-label="Hide reference pose"
            onClick={onClose}
            style={{ color: '#ffffff', padding: 3 }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div
        style={{ position: 'relative', aspectRatio: '4 / 5', background: 'rgba(255,255,255,0.06)' }}
        onDoubleClick={() => setEnlarged((v) => !v)}
      >
        <img
          src={imgSrc}
          alt={pose.label}
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            transform: isMirror ? 'scaleX(-1)' : undefined,
          }}
        />
        {!enlarged && (
          <div
            data-resize="true"
            title="Drag to resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              resizeRef.current = { startX: e.clientX, origSize: size };
            }}
            style={{
              position: 'absolute',
              right: 2,
              bottom: 2,
              width: 16,
              height: 16,
              borderRight: '2.5px solid #ffffff',
              borderBottom: '2.5px solid #ffffff',
              borderRadius: 2,
              cursor: 'nwse-resize',
            }}
          />
        )}
      </div>
    </div>
  );
};
