import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, RefreshCw, RotateCcw, Square, Star } from 'lucide-react';
import { nanoid } from 'nanoid';
import type { AppSettings, Preset, SeamStyle } from '../../lib/types';
import { DEFAULT_SETTINGS } from '../../lib/storage';
import { soundEngine } from '../../lib/sound';
import { sleep } from '../../lib/sleep';
import { OutputStage } from '../../app/OutputStage';
import { ReviewEditStage } from '../../app/ReviewEditStage';
import { useBoothStore, type DuetPair } from '../../app/useBoothStore';
import { createDemoCameraStream, startCamera } from '../camera/cameraApi';
import { grabFrame } from '../capture/grabFrame';
import { buildPreviewCssFilter } from '../compose/filters';
import { getCaptureAspect } from '../compose/layouts';
import { BUILT_IN_PRESETS } from '../presets/defaults';
import { completeDuetInvite, fetchDuetInvite, mergeDuet } from './duetApi';

interface DuetGuestPageProps {
  inviteId: string;
  shareApiBaseUrl?: string;
  settings?: AppSettings;
}

export const DuetGuestPage: React.FC<DuetGuestPageProps> = ({
  inviteId,
  shareApiBaseUrl,
  settings = DEFAULT_SETTINGS,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const demoStopRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const submissionIdRef = useRef<string>(nanoid(8));

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [guestStage, setGuestStage] = useState<'capture' | 'review' | 'output'>('capture');

  const [guestPreset, setGuestPreset] = useState<Preset>(() => {
    const base = BUILT_IN_PRESETS.find((p) => p.id === 'duet-split') ?? BUILT_IN_PRESETS[0];
    return JSON.parse(JSON.stringify(base)) as Preset;
  });
  const [lyricCues, setLyricCues] = useState<string[]>([]);
  const [hostShots, setHostShots] = useState<Blob[]>([]);
  const [hostUrls, setHostUrls] = useState<string[]>([]);
  const [rightShots, setRightShots] = useState<Array<Blob | null>>([]);
  const [rightUrls, setRightUrls] = useState<Array<string | null>>([]);
  const [mergedShots, setMergedShots] = useState<Blob[]>([]);
  const [duetPairs, setDuetPairs] = useState<DuetPair[]>([]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [singleRetakeIdx, setSingleRetakeIdx] = useState<number | null>(null);
  const [timerSec, setTimerSec] = useState(3);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [showFlash, setShowFlash] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [isDemoCam, setIsDemoCam] = useState(false);

  const bindStreamToVideos = useCallback(async (stream: MediaStream) => {
    if (captureVideoRef.current) {
      if (captureVideoRef.current.srcObject !== stream) {
        captureVideoRef.current.srcObject = stream;
      }
      await captureVideoRef.current.play().catch(() => {});
    }
    if (videoRef.current) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
      await videoRef.current.play().catch(() => {});
    }
  }, []);

  const attachGuestCaptureVideo = useCallback((el: HTMLVideoElement | null) => {
    captureVideoRef.current = el;
    if (el && streamRef.current) {
      if (el.srcObject !== streamRef.current) {
        el.srcObject = streamRef.current;
      }
      if (el.paused) {
        void el.play().catch(() => {});
      }
    }
  }, []);

  const attachGuestPreviewVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current) {
      if (el.srcObject !== streamRef.current) {
        el.srcObject = streamRef.current;
      }
      if (el.paused) {
        void el.play().catch(() => {});
      }
    }
  }, []);

  const startGuestCamera = useCallback(
    async (forceDemo = false) => {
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
    },
    [bindStreamToVideos]
  );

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
        const matched =
          BUILT_IN_PRESETS.find((p) => p.id === inv.presetId) ??
          BUILT_IN_PRESETS.find((p) => p.id === 'duet-split') ??
          BUILT_IN_PRESETS[0];
        const cloned = JSON.parse(JSON.stringify(matched)) as Preset;
        cloned.layout = {
          ...cloned.layout,
          shots: inv.hostShots.length,
          duetSeam: (inv.seamStyle as SeamStyle) || cloned.layout.duetSeam || 'clean',
          ...(typeof inv.slotAspect === 'number' && inv.slotAspect < 2.4 && inv.hostShots.length >= 4
            ? { paper: { w: 4, h: 8, unit: 'in' as const } }
            : {}),
        };
        cloned.look = {
          ...cloned.look,
          filterId: inv.filterId || cloned.look.filterId || 'none',
        };
        setGuestPreset(cloned);
        setHostShots(inv.hostShots);
        setRightShots(new Array(inv.hostShots.length).fill(null));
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

  // Attach and resume stream whenever activeIdx moves video element, stage returns to capture, or after cancel
  useEffect(() => {
    if (guestStage !== 'capture') return;
    const hasLiveTrack =
      streamRef.current?.getVideoTracks().some((t) => t.readyState === 'live') ?? false;
    if (!loading && !camError && camReady && !hasLiveTrack) {
      void startGuestCamera(isDemoCam);
      return;
    }
    if (streamRef.current) {
      void bindStreamToVideos(streamRef.current);
    }
  }, [activeIdx, bindStreamToVideos, camError, camReady, capturing, guestStage, isDemoCam, loading, rightShots, singleRetakeIdx, startGuestCamera]);

  const slotAspect = useMemo(() => getCaptureAspect(guestPreset), [guestPreset]);
  const halfAspect = slotAspect / 2;

  const mergeAndEnterReview = useCallback(
    async (capturedRight: Blob[]) => {
      const pairs: DuetPair[] = hostShots.map((leftBlob, i) => ({
        left: leftBlob,
        right: capturedRight[i] ?? capturedRight[0],
      }));
      const out = { w: 1200, h: Math.max(360, Math.round(1200 / slotAspect)) };
      const seam = guestPreset.layout.duetSeam ?? 'clean';
      const fit = guestPreset.layout.imageFit ?? 'cover';
      const mergedBlobs = await Promise.all(
        pairs.map((p) => mergeDuet(p.left, p.right, out, seam, fit))
      );
      setDuetPairs(pairs);
      setMergedShots(mergedBlobs);
      setGuestStage('review');
      void completeDuetInvite(inviteId, mergedBlobs, shareApiBaseUrl, submissionIdRef.current).catch(() => {});
    },
    [guestPreset.layout.duetSeam, guestPreset.layout.imageFit, hostShots, inviteId, shareApiBaseUrl, slotAspect]
  );

  const handleCancelGuestCapture = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setCapturing(false);
    setCountdownNum(null);
    const firstMissing = rightShots.findIndex((s) => !s);
    setActiveIdx(singleRetakeIdx ?? (firstMissing >= 0 ? firstMissing : 0));
    if (streamRef.current) {
      void bindStreamToVideos(streamRef.current);
    }
  };

  const handleRunSequence = async () => {
    if (!camReady || capturing) return;
    const hasLiveTrack =
      streamRef.current?.getVideoTracks().some((t) => t.readyState === 'live') ?? false;
    if (!hasLiveTrack) {
      await startGuestCamera(isDemoCam);
    }
    if (!captureVideoRef.current || !streamRef.current) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCapturing(true);

    const nextRight = [...rightShots];
    const indices =
      singleRetakeIdx !== null
        ? [singleRetakeIdx]
        : hostShots.map((_, i) => i).filter((i) => !nextRight[i]);

    try {
      for (let step = 0; step < indices.length; step++) {
        const i = indices[step];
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

        const frame = grabFrame(captureVideoRef.current, { aspect: halfAspect, mirror: true });
        const blob = await new Promise<Blob>((res, rej) =>
          frame.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/png')
        );
        nextRight[i] = blob;
        setRightShots([...nextRight]);

        if (step < indices.length - 1) {
          await sleep(1200, ctrl.signal);
        }
      }

      setSingleRetakeIdx(null);
      if (nextRight.every(Boolean)) {
        await mergeAndEnterReview(nextRight as Blob[]);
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
    setSingleRetakeIdx(idx);
    setActiveIdx(idx);
    setGuestStage('capture');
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

  const handlePartnerSessionSaved = useCallback((session: Parameters<ReturnType<typeof useBoothStore.getState>['addSession']>[0]) => {
    useBoothStore.getState().addSession({
      ...session,
      presetName: `${session.presetName} (Duet)`,
      duet: { inviteId, role: 'guest' },
    });
  }, [inviteId]);

  const partnerHeader = (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '8px 14px',
        background: '#ffffff',
        borderBottom: '1.5px solid var(--ink)',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.96rem' }}>
          Photobooth · Duet Partner
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(
          [
            ['capture', '1. Snap Half'],
            ['review', '2. Edit'],
            ['output', '3. Save & Print'],
          ] as const
        ).map(([step, label]) => {
          const disabled = step !== 'capture' && mergedShots.length === 0;
          return (
            <button
              key={step}
              type="button"
              disabled={disabled}
              className={`btn ${guestStage === step ? 'btn-dark' : ''}`}
              style={{ minHeight: 32, padding: '3px 10px', fontSize: '0.76rem' }}
              onClick={() => setGuestStage(step)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </header>
  );

  // Partner Review & Edit Stage (Retake individual poses, filter, frame, stickers, caption, aspect ratio)
  if (guestStage === 'review') {
    return (
      <div className="booth-shell">
        {partnerHeader}
        <main style={{ minHeight: 0, overflow: 'hidden', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ background: '#ecfccb', color: '#365314', border: '1px solid #bef264', borderRadius: 10, padding: '6px 12px', fontSize: '0.8rem', fontWeight: 700, textAlign: 'center' }}>
            Your half is synced with your friend! Customize your look or tap Print &amp; Export to save.
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <ReviewEditStage
              preset={guestPreset}
              shots={mergedShots}
              duetPairs={duetPairs}
              recordedVideo={null}
              onUpdatePreset={(next) => setGuestPreset(next)}
              onRecomposeDuetShots={(remerged, nextPreset) => {
                setMergedShots(remerged);
                setGuestPreset(nextPreset);
              }}
              onRetakeSingle={(idx) => handleRetakeSlot(idx)}
              onRetakeAll={() => {
                submissionIdRef.current = nanoid(8);
                setRightShots(new Array(hostShots.length).fill(null));
                setSingleRetakeIdx(null);
                setActiveIdx(0);
                setGuestStage('capture');
              }}
              onFinishToOutput={() => {
                void completeDuetInvite(inviteId, mergedShots, shareApiBaseUrl, submissionIdRef.current).catch(() => {});
                setGuestStage('output');
              }}
            />
          </div>
        </main>
      </div>
    );
  }

  // Partner Print & Export Stage
  if (guestStage === 'output') {
    return (
      <div className="booth-shell">
        {partnerHeader}
        <main style={{ minHeight: 0, overflow: 'hidden', padding: 12, display: 'flex', flexDirection: 'column' }}>
          <OutputStage
            preset={guestPreset}
            shots={mergedShots}
            duetPairs={duetPairs}
            recordedVideo={null}
            settings={{ ...settings, shareApiBaseUrl: shareApiBaseUrl ?? settings.shareApiBaseUrl }}
            onSessionSaved={handlePartnerSessionSaved}
            onBackToEdit={() => setGuestStage('review')}
            doneLabel="Open Main Photobooth"
            onDoneReset={() => {
              window.location.href = '/';
            }}
          />
        </main>
      </div>
    );
  }

  const total = hostShots.length;
  const activeCue = lyricCues[activeIdx] || '';
  const filterCss = buildPreviewCssFilter(guestPreset.look.filterId, 100);
  const previewFit = (guestPreset.layout.imageFit ?? 'cover') === 'cover' ? 'cover' : 'contain';

  return (
    <div className="booth-shell">
      {partnerHeader}
      <main
        style={{
          minHeight: 0,
          overflowY: 'auto',
          background: 'var(--paper)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '12px 16px',
        }}
      >
      <video
        ref={attachGuestCaptureVideo}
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
        <div
          className="duet-strip-frame"
          aria-label="Duet pose strip"
          style={{ ['--duet-row-aspect' as string]: String(slotAspect) }}
        >
          {hostUrls.map((leftUrl, idx) => {
            const rightUrl = rightUrls[idx];
            const isActiveSlot =
              singleRetakeIdx !== null
                ? idx === singleRetakeIdx && !rightUrl
                : idx === activeIdx && !rightUrl;
            return (
              <div key={idx} className="duet-strip-row">
                {/* Sender's Left Half */}
                <div className="duet-half-cell" style={{ background: '#ffffff' }}>
                  <img
                    src={leftUrl}
                    alt={`Partner pose ${idx + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: previewFit, filter: filterCss }}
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
                        style={{ width: '100%', height: '100%', objectFit: previewFit, filter: filterCss }}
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
                          ref={attachGuestPreviewVideo}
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

      {/* Minimal Execution Bar */}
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

        {capturing ? (
          <button type="button" className="btn btn-danger kiosk-target" onClick={handleCancelGuestCapture}>
            <Square size={16} />
            Cancel
          </button>
        ) : (
          <button
            type="button"
            disabled={!camReady}
            className="btn btn-primary kiosk-target"
            style={{ minWidth: 190 }}
            onClick={() => void handleRunSequence()}
          >
            <Camera size={18} />
            {singleRetakeIdx !== null
              ? `Retake Pose #${singleRetakeIdx + 1}`
              : rightShots.some(Boolean)
                ? 'Continue Remaining Poses'
                : `Start ${total} Poses`}
          </button>
        )}

        {rightShots.every(Boolean) && !capturing ? (
          <button
            type="button"
            className="btn btn-dark"
            onClick={() => void mergeAndEnterReview(rightShots as Blob[])}
          >
            Edit & Print
          </button>
        ) : null}

        {rightShots.some(Boolean) && !capturing ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRightShots(new Array(total).fill(null));
              setSingleRetakeIdx(null);
              setActiveIdx(0);
            }}
          >
            <RotateCcw size={15} />
            Redo All
          </button>
        ) : null}
      </div>
      </main>
    </div>
  );
};
