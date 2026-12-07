import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Download, RefreshCw, RotateCcw, Share2, Star } from 'lucide-react';
import type { SeamStyle } from '../../lib/types';
import { soundEngine } from '../../lib/sound';
import { sleep } from '../../lib/sleep';
import { createDemoCameraStream, startCamera } from '../camera/cameraApi';
import { grabFrame } from '../capture/grabFrame';
import { composeSheet, canvasToBlob } from '../compose/composeSheet';
import { buildPreviewCssFilter } from '../compose/filters';
import { downloadBlob, shareOrDownload } from '../export/exportUtils';
import { BUILT_IN_PRESETS } from '../presets/defaults';
import { PrinterAnimation } from '../print/PrinterAnimation';
import { completeDuetInvite, fetchDuetInvite, mergeDuet } from './duetApi';

interface DuetGuestPageProps {
  inviteId: string;
  shareApiBaseUrl?: string;
}

export const DuetGuestPage: React.FC<DuetGuestPageProps> = ({
  inviteId,
  shareApiBaseUrl,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const captureVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const demoStopRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [seamStyle, setSeamStyle] = useState<SeamStyle>('clean');
  const [filterId, setFilterId] = useState<string>('none');
  const [lyricCues, setLyricCues] = useState<string[]>([]);
  const [hostShots, setHostShots] = useState<Blob[]>([]);
  const [hostUrls, setHostUrls] = useState<string[]>([]);
  const [rightShots, setRightShots] = useState<Array<Blob | null>>([]);
  const [rightUrls, setRightUrls] = useState<Array<string | null>>([]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [timerSec, setTimerSec] = useState(3);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [showFlash, setShowFlash] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [isDemoCam, setIsDemoCam] = useState(false);

  // Completed print output
  const [finalStripUrl, setFinalStripUrl] = useState<string | null>(null);
  const [finalStripBlob, setFinalStripBlob] = useState<Blob | null>(null);
  const [printAnimDone, setPrintAnimDone] = useState(false);

  const bindStreamToVideos = useCallback(async (stream: MediaStream) => {
    if (captureVideoRef.current) {
      captureVideoRef.current.srcObject = stream;
      await captureVideoRef.current.play().catch(() => {});
    }
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => {});
    }
  }, []);

  const startGuestCamera = useCallback(async (forceDemo = false) => {
    demoStopRef.current?.();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setCamError(null);
    setCamReady(false);

    if (forceDemo) {
      const demo = createDemoCameraStream();
      streamRef.current = demo.stream;
      demoStopRef.current = demo.stop;
      setIsDemoCam(true);
      await bindStreamToVideos(demo.stream);
      setCamReady(true);
      return;
    }

    try {
      setIsDemoCam(false);
      const stream = await startCamera({ facingMode: 'user' });
      streamRef.current = stream;
      await bindStreamToVideos(stream);
      setCamReady(true);
    } catch {
      setCamError('Camera permission needed to take your half.');
    }
  }, [bindStreamToVideos]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    fetchDuetInvite(inviteId, shareApiBaseUrl)
      .then((inv) => {
        if (!active) return;
        if (!inv) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        setHostShots(inv.hostShots);
        setRightShots(new Array(inv.hostShots.length).fill(null));
        setSeamStyle((inv.seamStyle as SeamStyle) || 'clean');
        setFilterId(inv.filterId || 'none');
        setLyricCues(inv.lyricCues || []);
        setLoading(false);
        void startGuestCamera();
      })
      .catch(() => {
        if (active) {
          setNotFound(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      abortRef.current?.abort();
      demoStopRef.current?.();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [inviteId, shareApiBaseUrl, startGuestCamera]);

  useEffect(() => {
    const urls = hostShots.map((b) => URL.createObjectURL(b));
    setHostUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [hostShots]);

  useEffect(() => {
    const urls = rightShots.map((b) => (b ? URL.createObjectURL(b) : null));
    setRightUrls(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [rightShots]);

  // Attach stream whenever activeIdx moves video element or captureVideoRef mounts
  useEffect(() => {
    if (captureVideoRef.current && streamRef.current && captureVideoRef.current.srcObject !== streamRef.current) {
      captureVideoRef.current.srcObject = streamRef.current;
      void captureVideoRef.current.play().catch(() => {});
    }
    if (videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [activeIdx, camReady, rightShots, loading]);

  const finishAndPrint = useCallback(
    async (capturedRight: Blob[]) => {
      const mergedBlobs = await Promise.all(
        hostShots.map((leftBlob, i) =>
          mergeDuet(leftBlob, capturedRight[i] ?? capturedRight[0], { w: 1200, h: 420 }, seamStyle)
        )
      );
      await completeDuetInvite(inviteId, mergedBlobs, shareApiBaseUrl);

      // Compose full B&W vertical duet strip for sleek printer animation
      const duetPreset = BUILT_IN_PRESETS.find((p) => p.id === 'duet-split') ?? BUILT_IN_PRESETS[0];
      const stripPreset = {
        ...duetPreset,
        layout: { ...duetPreset.layout, shots: mergedBlobs.length, duetSeam: seamStyle },
        look: { ...duetPreset.look, filterId },
      };
      const sheet = await composeSheet(stripPreset, mergedBlobs, { scale: 1, dpi: 300 });
      const sheetBlob = await canvasToBlob(sheet, 'image/png');
      setFinalStripBlob(sheetBlob);
      setFinalStripUrl(sheet.toDataURL('image/png'));
    },
    [filterId, hostShots, inviteId, seamStyle, shareApiBaseUrl]
  );

  const handleRunSequence = async () => {
    if (!captureVideoRef.current || !camReady || capturing) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCapturing(true);

    const nextRight = [...rightShots];
    try {
      for (let i = 0; i < hostShots.length; i++) {
        if (nextRight[i]) continue;
        setActiveIdx(i);

        for (let n = timerSec; n > 0; n--) {
          setCountdownNum(n);
          soundEngine.playTick(n === 1);
          await sleep(1000, ctrl.signal);
        }

        setCountdownNum(null);
        setShowFlash(true);
        window.setTimeout(() => setShowFlash(false), 320);
        soundEngine.playShutter();

        const frame = grabFrame(captureVideoRef.current, { aspect: 0.88, mirror: true });
        const blob = await new Promise<Blob>((res, rej) =>
          frame.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/png')
        );
        nextRight[i] = blob;
        setRightShots([...nextRight]);

        if (i < hostShots.length - 1) {
          await sleep(1200, ctrl.signal);
        }
      }

      if (nextRight.every(Boolean)) {
        await finishAndPrint(nextRight as Blob[]);
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        // ignore abort
      }
    } finally {
      setCapturing(false);
      setCountdownNum(null);
    }
  };

  const handleRetakeSlot = (idx: number) => {
    if (capturing) return;
    const next = [...rightShots];
    next[idx] = null;
    setRightShots(next);
    setActiveIdx(idx);
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--paper)' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Loading your half...</span>
      </div>
    );
  }

  if (notFound) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--paper)', padding: 24, textAlign: 'center' }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', margin: '0 0 8px' }}>
            {shareApiBaseUrl ? 'Invite Expired or Not Found' : 'Invite Not Found on This Device'}
          </h1>
          <p style={{ color: 'var(--ink-soft)', margin: 0, lineHeight: 1.5 }}>
            {shareApiBaseUrl
              ? 'This duet link is no longer active or has expired.'
              : 'No Share Server is configured yet, so duet invites are stored only inside the sender’s browser. To share across different phones/devices, deploy the share server and set VITE_SHARE_API_URL.'}
          </p>
        </div>
      </div>
    );
  }

  // After capturing all poses: show minimal wall-printer output
  if (finalStripUrl) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: 'var(--paper)',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
        }}
      >
        <PrinterAnimation
          imageUrl={finalStripUrl}
          soundEnabled
          onComplete={() => setPrintAnimDone(true)}
        />

        {printAnimDone && finalStripBlob ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary kiosk-target"
              onClick={() => downloadBlob(finalStripBlob, `duet-${inviteId}.png`)}
            >
              <Download size={17} />
              Download Strip
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void shareOrDownload(finalStripBlob, `duet-${inviteId}.png`, 'Our Duet Strip')}
            >
              <Share2 size={17} />
              Share
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  const total = hostShots.length;
  const activeCue = lyricCues[activeIdx] || '';
  const filterCss = buildPreviewCssFilter(filterId, 100);

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'var(--paper)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '12px 16px',
      }}
    >
      <video
        ref={captureVideoRef}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        style={{ position: 'fixed', width: 2, height: 2, opacity: 0.001, pointerEvents: 'none', top: -20, left: -20 }}
      />
      {showFlash ? <div className="shutter-flash" aria-hidden="true" /> : null}

      {/* Main 3-Column Editorial Duet Layout */}
      <div className="duet-editorial-layout" style={{ flex: 1 }}>
        {/* Left Pose Count */}
        <div style={{ justifySelf: 'center', textAlign: 'left', maxWidth: 240 }}>
          <Star size={22} fill="#111111" color="#111111" />
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: 'clamp(1.65rem, 3.2vw, 2.35rem)',
              lineHeight: 1.04,
              marginTop: 8,
              letterSpacing: '-0.02em',
            }}
          >
            {total} POSES
          </div>
        </div>

        {/* Center Full N-Row Vertical Strip */}
        <div className="duet-strip-frame" aria-label="Duet pose strip">
          {hostUrls.map((leftUrl, idx) => {
            const rightUrl = rightUrls[idx];
            const isActiveSlot = idx === activeIdx && !rightUrl;
            return (
              <div key={idx} className="duet-strip-row">
                {/* Sender's Left Half (all poses visible for receiver to match) */}
                <div className="duet-half-cell" style={{ background: '#ffffff' }}>
                  <img
                    src={leftUrl}
                    alt={`Partner pose ${idx + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: 'contain', filter: filterCss }}
                  />
                </div>

                {/* Receiver's Right Half */}
                <div
                  className="duet-half-cell"
                  style={{
                    background: rightUrl ? '#ffffff' : '#141414',
                    border: isActiveSlot ? '1.5px dashed rgba(255,255,255,0.72)' : undefined,
                  }}
                >
                  {rightUrl ? (
                    <>
                      <img
                        src={rightUrl}
                        alt={`Your pose ${idx + 1}`}
                        style={{ width: '100%', height: '100%', objectFit: 'contain', filter: filterCss }}
                      />
                      {!capturing ? (
                        <button
                          type="button"
                          onClick={() => handleRetakeSlot(idx)}
                          title={`Retake pose ${idx + 1}`}
                          style={{
                            position: 'absolute',
                            bottom: 4,
                            right: 4,
                            background: 'rgba(17,17,17,0.78)',
                            color: '#fff',
                            fontSize: '0.62rem',
                            padding: '2px 6px',
                            borderRadius: 999,
                            border: '1px solid rgba(255,255,255,0.4)',
                          }}
                        >
                          Retake
                        </button>
                      ) : null}
                    </>
                  ) : isActiveSlot ? (
                    <>
                      {camError ? (
                        <button
                          type="button"
                          onClick={() => void startGuestCamera(true)}
                          style={{
                            color: '#fff',
                            fontSize: '0.7rem',
                            textDecoration: 'underline',
                            padding: 6,
                          }}
                        >
                          Demo Cam
                        </button>
                      ) : (
                        <video
                          ref={videoRef}
                          playsInline
                          muted
                          autoPlay
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            transform: !isDemoCam ? 'scaleX(-1)' : undefined,
                            filter: filterCss,
                          }}
                        />
                      )}
                      {countdownNum !== null ? (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'grid',
                            placeItems: 'center',
                            fontFamily: 'var(--font-display)',
                            fontWeight: 800,
                            fontSize: '2.5rem',
                            color: '#ffffff',
                            textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                          }}
                        >
                          {countdownNum}
                        </div>
                      ) : null}
                      <span
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 6,
                          fontSize: '0.64rem',
                          fontWeight: 700,
                          opacity: 0.85,
                        }}
                      >
                        {idx + 1}/{total}
                      </span>
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 4,
                          fontSize: '0.62rem',
                          opacity: 0.78,
                        }}
                      >
                        your half
                      </span>
                    </>
                  ) : (
                    <>
                      <span
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 6,
                          fontSize: '0.64rem',
                          opacity: 0.55,
                        }}
                      >
                        {idx + 1}/{total}
                      </span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.55 }}>your half</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Lyric Cue (only if added) & Progress Dashes */}
        <div style={{ justifySelf: 'center', maxWidth: 250, textAlign: 'left' }}>
          {activeCue ? (
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'clamp(1.1rem, 2.2vw, 1.45rem)',
                lineHeight: 1.15,
                textTransform: 'uppercase',
                marginBottom: 10,
              }}
            >
              {activeCue}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 6 }}>
            {hostUrls.map((_, idx) => (
              <span
                key={idx}
                style={{
                  width: 24,
                  height: 3.5,
                  borderRadius: 2,
                  background: rightUrls[idx] || idx === activeIdx ? '#111111' : '#cbc8c1',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Minimal Execution Bar Only */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingTop: 10,
          flexWrap: 'wrap',
        }}
      >
        {camError ? (
          <button type="button" className="btn" onClick={() => void startGuestCamera(false)}>
            <RefreshCw size={15} />
            Retry Camera
          </button>
        ) : null}

        <button
          type="button"
          disabled={capturing}
          className="btn"
          onClick={() => setTimerSec((t) => (t === 3 ? 5 : t === 5 ? 0 : 3))}
        >
          Timer: {timerSec === 0 ? 'Off' : `${timerSec}s`}
        </button>

        <button
          type="button"
          disabled={!camReady || capturing}
          className="btn btn-primary kiosk-target"
          style={{ minWidth: 190 }}
          onClick={() => void handleRunSequence()}
        >
          <Camera size={18} />
          {capturing
            ? `Taking Pose ${activeIdx + 1}/${total}...`
            : rightShots.some(Boolean)
              ? 'Continue Remaining Poses'
              : `Start ${total} Poses`}
        </button>

        {rightShots.some(Boolean) && !capturing ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRightShots(new Array(total).fill(null));
              setActiveIdx(0);
            }}
          >
            <RotateCcw size={15} />
            Redo All
          </button>
        ) : null}
      </div>
    </div>
  );
};
