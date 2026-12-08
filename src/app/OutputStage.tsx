import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  Printer,
  QrCode,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';
import { nanoid } from 'nanoid';
import type { DuetPair } from './useBoothStore';
import type { AppSettings, Preset, Session } from '../lib/types';
import { canvasToBlob, composeSheet } from '../features/compose/composeSheet';
import { PAPER_SIZES } from '../features/compose/layouts';
import {
  buildPdfBlob,
  downloadBlob,
  exportShotsZip,
  shareOrDownload,
} from '../features/export/exportUtils';
import { PrinterAnimation } from '../features/print/PrinterAnimation';
import { printSheet, printViaPdfFallback } from '../features/print/printUtils';
import { createShareSession, makeShareQR, type CreatedShare } from '../features/share/shareApi';

interface OutputStageProps {
  preset: Preset;
  shots: Blob[];
  duetPairs?: DuetPair[] | null;
  recordedVideo: Blob | null;
  settings: AppSettings;
  onSessionSaved: (session: Session) => void;
  onBackToEdit?: () => void;
  doneLabel?: string;
  onDoneReset: () => void;
}

export const OutputStage: React.FC<OutputStageProps> = ({
  preset,
  shots,
  duetPairs,
  recordedVideo,
  settings,
  onSessionSaved,
  onBackToEdit,
  doneLabel = 'Done · Start New Session',
  onDoneReset,
}) => {
  const [paperSize, setPaperSize] = useState(preset.layout.paper);
  const [duplicateForCutting, setDuplicateForCutting] = useState(
    Boolean(preset.layout.duplicateForCutting)
  );
  const [sheetCanvas, setSheetCanvas] = useState<HTMLCanvasElement | null>(null);
  const [sheetPngBlob, setSheetPngBlob] = useState<Blob | null>(null);
  const [sheetDataUrl, setSheetDataUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [fullImageOpen, setFullImageOpen] = useState(false);

  const [shareModal, setShareModal] = useState<{
    share: CreatedShare;
    qrDataUrl: string;
    copied: boolean;
  } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const savedSessionRef = React.useRef(false);
  const onSessionSavedRef = React.useRef(onSessionSaved);
  onSessionSavedRef.current = onSessionSaved;

  // Render final high-res sheet in parallel with the printer animation (300 DPI with 150 DPI mobile memory fallback)
  useEffect(() => {
    let active = true;
    setRenderError(null);
    const adjustedPreset: Preset = {
      ...preset,
      layout: {
        ...preset.layout,
        paper: paperSize,
        duplicateForCutting,
      },
    };

    const renderSheet = async () => {
      let canvas: HTMLCanvasElement;
      try {
        canvas = await composeSheet(adjustedPreset, shots, { scale: 1, dpi: 300 });
      } catch {
        canvas = await composeSheet(adjustedPreset, shots, { scale: 1, dpi: 150 });
      }
      if (!active) return;
      const blob = await canvasToBlob(canvas, 'image/png');
      if (!active) return;
      const dataUrl = canvas.toDataURL('image/png');
      setSheetCanvas(canvas);
      setSheetPngBlob(blob);
      setSheetDataUrl(dataUrl);

      if (!savedSessionRef.current) {
        savedSessionRef.current = true;
        onSessionSavedRef.current({
          id: nanoid(10),
          presetId: preset.id,
          presetName: preset.name,
          createdAt: Date.now(),
          shots,
          presetSnapshot: JSON.parse(JSON.stringify(adjustedPreset)) as Preset,
          duetPairs: duetPairs ?? undefined,
          sheet: blob,
          video: recordedVideo ?? undefined,
        });
      }
    };

    void renderSheet().catch((err) => {
      if (active) {
        setRenderError(
          err instanceof Error ? err.message : 'Could not render final sheet. Try a smaller paper size.'
        );
      }
    });

    return () => {
      active = false;
    };
  }, [preset, shots, duetPairs, paperSize, duplicateForCutting, recordedVideo]);

  const handleAnimationComplete = useCallback(() => {}, []);

  const ready = Boolean(sheetDataUrl && sheetCanvas && sheetPngBlob);
  const dateTag = new Date().toISOString().slice(0, 10);

  const triggerSaveFeedback = (msg: string) => {
    setSaveFeedback(msg);
    window.setTimeout(() => setSaveFeedback((prev) => (prev === msg ? null : prev)), 4000);
  };

  const effectivePrintPaper =
    duplicateForCutting && preset.layout.kind === 'strip' && paperSize.w === 2 && paperSize.h === 6
      ? { w: 4, h: 6, unit: 'in' as const }
      : paperSize;

  const handleDownloadJpeg = async () => {
    if (!sheetCanvas) return;
    const blob = await canvasToBlob(sheetCanvas, 'image/jpeg', 0.92);
    downloadBlob(blob, `photobooth-${dateTag}.jpg`);
  };

  const handleDownloadPdf = () => {
    if (!sheetCanvas) return;
    const pdfBlob = buildPdfBlob(sheetCanvas, effectivePrintPaper);
    downloadBlob(pdfBlob, `photobooth-${dateTag}.pdf`);
  };

  const handleDownloadZip = async () => {
    const zipBlob = await exportShotsZip(shots, `photobooth-${dateTag}`);
    downloadBlob(zipBlob, `photobooth-shots-${dateTag}.zip`);
  };

  const handleShareQr = async () => {
    if (!sheetPngBlob) return;
    setSharing(true);
    setShareError(null);
    try {
      const share = await createShareSession({
        sheetBlob: sheetPngBlob,
        videoBlob: preset.share.includeVideo ? recordedVideo ?? undefined : undefined,
        ttlHours: preset.share.ttlHours,
        eventTitle: settings.eventTitle,
        shareApiBaseUrl: settings.shareApiBaseUrl || undefined,
      });
      const qr = await makeShareQR(share.url);
      setShareModal({ share, qrDataUrl: qr.dataUrl, copied: false });
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Failed to create share QR');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16,
        padding: '8px 4px 20px',
        overflowY: 'auto',
        height: '100%',
      }}
    >
      {/* Printer Feed Animation (§5.3) */}
      <PrinterAnimation
        imageUrl={sheetDataUrl}
        soundEnabled={preset.capture.sound && !settings.muted}
        onComplete={handleAnimationComplete}
      />

      {/* Action Controls */}
      <div
        className="card-retro"
        style={{
          width: 'min(760px, 100%)',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          opacity: ready ? 1 : 0.72,
        }}
      >
        {renderError ? (
          <div style={{ padding: 10, borderRadius: 10, background: '#ffe4e6', color: '#be123c', fontWeight: 700, fontSize: '0.84rem', textAlign: 'center' }}>
            {renderError}
          </div>
        ) : null}

        {saveFeedback ? (
          <div style={{ padding: 8, borderRadius: 10, background: '#ecfccb', color: '#365314', fontWeight: 700, fontSize: '0.82rem', textAlign: 'center' }}>
            {saveFeedback}
          </div>
        ) : null}
        {/* Paper Size Picker & Duplicate for cutting */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            paddingBottom: 10,
            borderBottom: '2px solid var(--ink)',
          }}
        >
          <label style={{ fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            Paper Size:
            <select
              value={
                PAPER_SIZES.find(
                  (p) => p.w === paperSize.w && p.h === paperSize.h && p.unit === paperSize.unit
                )?.id ?? 'custom'
              }
              onChange={(e) => {
                const found = PAPER_SIZES.find((p) => p.id === e.target.value);
                if (found) setPaperSize({ w: found.w, h: found.h, unit: found.unit });
              }}
              style={{ padding: '6px 10px', borderRadius: 10, border: '2px solid var(--ink)' }}
            >
              {PAPER_SIZES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          {preset.layout.kind === 'strip' ? (
            <label style={{ fontWeight: 700, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={duplicateForCutting}
                onChange={(e) => setDuplicateForCutting(e.target.checked)}
              />
              2×6 side-by-side on 4×6 (cut-ready)
            </label>
          ) : null}
        </div>

        {/* Primary Output Buttons */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            disabled={!ready}
            className="btn btn-primary kiosk-target"
            onClick={() => {
              if (!sheetPngBlob) return;
              downloadBlob(sheetPngBlob, `photobooth-${dateTag}.png`);
              triggerSaveFeedback('Saved PNG! On iPhone/in-app browser, you can also tap "Open Full Photo" and press & hold to save.');
            }}
          >
            <Download size={18} />
            {ready ? 'Save Photo (PNG)' : 'Preparing Photo...'}
          </button>

          <button
            type="button"
            disabled={!ready}
            className="btn btn-lime kiosk-target"
            onClick={async () => {
              if (!sheetPngBlob) return;
              const mode = await shareOrDownload(sheetPngBlob, `photobooth-${dateTag}.png`, 'My photobooth strip');
              if (mode === 'downloaded') {
                triggerSaveFeedback('Downloaded photo to your device!');
              } else if (mode === 'shared') {
                triggerSaveFeedback('Shared photo!');
              }
            }}
          >
            <Share2 size={18} />
            Share / AirDrop
          </button>

          <button
            type="button"
            disabled={!ready}
            className="btn kiosk-target"
            onClick={() => sheetDataUrl && void printSheet(sheetDataUrl, effectivePrintPaper)}
          >
            <Printer size={18} />
            Print
          </button>

          {preset.share.qr ? (
            <button
              type="button"
              disabled={!ready || sharing}
              className="btn btn-cobalt kiosk-target"
              onClick={() => void handleShareQr()}
            >
              <QrCode size={18} />
              {sharing ? 'Creating QR...' : 'Share QR'}
            </button>
          ) : null}
        </div>

        {/* Secondary Export Formats */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            disabled={!ready}
            className="btn"
            style={{ minHeight: 38, fontSize: '0.84rem' }}
            onClick={() => setFullImageOpen(true)}
          >
            <ExternalLink size={15} />
            Open Full Photo (Press & Hold Save)
          </button>
          <button
            type="button"
            disabled={!ready}
            className="btn"
            style={{ minHeight: 38, fontSize: '0.84rem' }}
            onClick={() => {
              void handleDownloadJpeg();
              triggerSaveFeedback('Saved JPEG image!');
            }}
          >
            <Download size={15} />
            JPEG
          </button>
          <button
            type="button"
            disabled={!ready}
            className="btn"
            style={{ minHeight: 38, fontSize: '0.84rem' }}
            onClick={handleDownloadPdf}
          >
            <FileText size={15} />
            PDF
          </button>
          <button
            type="button"
            disabled={!ready}
            className="btn"
            style={{ minHeight: 38, fontSize: '0.84rem' }}
            onClick={() => sheetCanvas && printViaPdfFallback(sheetCanvas, effectivePrintPaper)}
          >
            <Printer size={15} />
            PDF Print Fallback
          </button>
          <button
            type="button"
            disabled={!ready}
            className="btn"
            style={{ minHeight: 38, fontSize: '0.84rem' }}
            onClick={() => void handleDownloadZip()}
          >
            <Archive size={15} />
            Shots ZIP
          </button>
          {recordedVideo ? (
            <button
              type="button"
              className="btn btn-dark"
              style={{ minHeight: 38, fontSize: '0.84rem' }}
              onClick={() =>
                downloadBlob(
                  recordedVideo,
                  `photobooth-clip-${dateTag}.${recordedVideo.type.includes('mp4') ? 'mp4' : 'webm'}`
                )
              }
            >
              <Film size={15} />
              Download Video
            </button>
          ) : null}
        </div>

        {shareError ? (
          <div style={{ color: 'var(--danger)', textAlign: 'center', fontWeight: 700, fontSize: '0.85rem' }}>
            {shareError}
          </div>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, paddingTop: 4, flexWrap: 'wrap' }}>
          {onBackToEdit ? (
            <button type="button" className="btn" onClick={onBackToEdit}>
              Back to Edit
            </button>
          ) : null}
          <button type="button" className="btn" onClick={onDoneReset}>
            <RotateCcw size={16} />
            {doneLabel}
          </button>
        </div>
      </div>

      {/* Mobile Long-Press / Full Photo Save Modal */}
      {fullImageOpen && sheetDataUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full Size Photo"
          onClick={() => setFullImageOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 75,
            background: 'rgba(17,17,17,0.88)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: 16,
          }}
        >
          <div style={{ color: '#ffffff', fontSize: '0.85rem', fontWeight: 700, textAlign: 'center' }}>
            Press & hold the photo below to Save to Photos, or tap Download
          </div>
          <img
            src={sheetDataUrl}
            alt="Full resolution photobooth sheet"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxHeight: '76dvh',
              maxWidth: '94vw',
              objectFit: 'contain',
              borderRadius: 8,
              background: '#ffffff',
            }}
          />
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-lime"
              onClick={(e) => {
                e.stopPropagation();
                if (sheetPngBlob) downloadBlob(sheetPngBlob, `photobooth-${dateTag}.png`);
              }}
            >
              <Download size={15} />
              Download PNG
            </button>
            <button type="button" className="btn" onClick={() => setFullImageOpen(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}

      {/* QR Code Share Modal (§5.5) */}
      {shareModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scan QR to view and download photo"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(20,18,26,0.75)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div className="card-retro" style={{ maxWidth: 400, width: '100%', padding: 20, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Scan to Download</h3>
              <button type="button" className="btn btn-icon" onClick={() => setShareModal(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', margin: '8px 0 12px' }}>
              {shareModal.share.isLocalOnly
                ? 'Local-only mode: this link is stored in your browser IndexedDB. Configure a Share Server URL in Settings for cross-device QR scanning.'
                : `Available for ${preset.share.ttlHours} hours. No account required.`}
            </p>
            <img
              src={shareModal.qrDataUrl}
              alt="QR code to share page"
              style={{
                width: 240,
                height: 240,
                border: '3px solid var(--ink)',
                borderRadius: 16,
                background: '#fff',
              }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input
                type="text"
                readOnly
                value={shareModal.share.url}
                style={{ flex: 1, padding: 8, borderRadius: 10, border: '2px solid var(--ink)', fontSize: '0.8rem' }}
              />
              <button
                type="button"
                className="btn btn-lime"
                onClick={() => {
                  void navigator.clipboard?.writeText(shareModal.share.url);
                  setShareModal({ ...shareModal, copied: true });
                }}
              >
                {shareModal.copied ? <Check size={14} /> : <Copy size={14} />}
                {shareModal.copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div style={{ marginTop: 10 }}>
              <a
                href={shareModal.share.url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-cobalt"
                style={{ width: '100%', textDecoration: 'none' }}
              >
                Open Share Page
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
