import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Copy,
  FlipHorizontal,
  ImagePlus,
  Music,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Square,
  Star,
  SwitchCamera,
  Timer,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { nanoid } from 'nanoid';
import { isLowEndDevice } from '../../lib/device';
import { saveBlobToDb } from '../../lib/storage';
import type { AppSettings, Preset, ReferencePose, SavedDuetInvite } from '../../lib/types';
import { buildPreviewCssFilter } from '../compose/filters';
import { getCaptureAspect } from '../compose/layouts';
import { grabFrame } from '../capture/grabFrame';
import { runSequence } from '../capture/runSequence';
import {
  createDuetInvite,
  DUET_TTL_OPTIONS,
  mergeDuet,
  subscribeDuetCompletion,
} from '../duet/duetApi';
import { LyricOverlay } from '../lyrics/LyricOverlay';
import { startRecording, type ActiveRecording } from '../recorder/videoRecorder';
import { BUNDLED_POSES, resolvePoseById } from '../reference/posePack';
import { ReferenceOverlay } from '../reference/ReferenceOverlay';
import { makeShareQR } from '../share/shareApi';
import {
  classifyCameraError,
  createDemoCameraStream,
  listVideoDevices,
  startCamera,
  type CameraErrorInfo,
} from './cameraApi';

interface CameraStageProps {
  preset: Preset;
  activeTimer: number;
  customReferences: ReferencePose[];
  settings: AppSettings;
  retakeIndex: number | null;
  savedDuetCount?: number;
  onSelectTimer: (sec: number) => void;
  onAddTimer: (sec: number) => void;
  onRemoveTimer: (sec: number) => void;
  onResetTimers: () => void;
  onUpdatePreset: (preset: Preset) => void;
  onAddCustomReference: (ref: ReferencePose) => void;
  onCountdownChange: (active: boolean) => void;
  onCompleteSequence: (
    shots: Blob[],
    video: Blob | null,
    duetPairs?: Array<{ left: Blob; right: Blob }> | null
  ) => void;
  onRetakeCaptured: (index: number, blob: Blob) => void | Promise<void>;
  onCancelRetake?: () => void;
  onSaveDuetInvite?: (invite: SavedDuetInvite) => void;
  onOpenSavedDuets?: () => void;
}

export const CameraStage: React.FC<CameraStageProps> = ({
  preset,
  activeTimer,
  customReferences,
  settings,
  retakeIndex,
  savedDuetCount = 0,
  onSelectTimer,
  onAddTimer,
  onRemoveTimer,
  onResetTimers,
  onUpdatePreset,
  onAddCustomReference,
  onCountdownChange,
  onCompleteSequence,
  onRetakeCaptured,
  onCancelRetake,
  onSaveDuetInvite,
  onOpenSavedDuets,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const demoStopRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recorderRef = useRef<ActiveRecording | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const refUploadInput = useRef<HTMLInputElement>(null);
  const lyricAudioInput = useRef<HTMLInputElement>(null);
  const rightImportInputRef = useRef<HTMLInputElement>(null);
  const importTargetIdxRef = useRef<number | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraError, setCameraError] = useState<CameraErrorInfo | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [isDemoCam, setIsDemoCam] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);
  const [pauseNum, setPauseNum] = useState<number | null>(null);
  const [activeShotIdx, setActiveShotIdx] = useState(retakeIndex ?? 0);
  const [showFlash, setShowFlash] = useState(false);

  const [recordVideo, setRecordVideo] = useState(preset.capture.recordVideo);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);

  const [showAddTimer, setShowAddTimer] = useState(false);
  const [customTimerVal, setCustomTimerVal] = useState('7');

  const [poseFlipped, setPoseFlipped] = useState(false);
  const [poseHidden, setPoseHidden] = useState(false);

  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [localAudioName, setLocalAudioName] = useState<string>('');

  // Duet state (shows all N poses in the strip to check every pose)
  const isDuet = preset.layout.kind === 'duet' && retakeIndex === null;
  const isImportDuet = isDuet && preset.layout.duetPartnerSource === 'import';
  const [duetMode, setDuetMode] = useState<'same-device' | 'remote'>('same-device');
  const [duetSide, setDuetSide] = useState<'left' | 'right'>('left');
  const [duetLeftShots, setDuetLeftShots] = useState<Blob[]>([]);
  const [duetRightShots, setDuetRightShots] = useState<Blob[]>([]);
  const [duetLeftPreviewUrls, setDuetLeftPreviewUrls] = useState<string[]>([]);
  const [duetRightPreviewUrls, setDuetRightPreviewUrls] = useState<string[]>([]);
  const [duetRetakeLeftIdx, setDuetRetakeLeftIdx] = useState<number | null>(null);
  const [duetTtlHours, setDuetTtlHours] = useState<number>(24);
  const [duetInvite, setDuetInvite] = useState<{
    inviteId: string;
    url: string;
    qrDataUrl: string;
    expiresAt: number;
  } | null>(null);
  const [savedLeftNotice, setSavedLeftNotice] = useState(false);

  useEffect(() => {
    setRecordVideo(preset.capture.recordVideo);
  }, [preset.capture.recordVideo]);

  useEffect(() => {
    setPoseHidden(false);
    setDuetLeftShots([]);
    setDuetRightShots([]);
    setDuetInvite(null);
    setDuetSide('left');
    setDuetRetakeLeftIdx(null);
  }, [preset.id, preset.layout.kind, preset.layout.duetPartnerSource]);

  useEffect(() => {
    const urls = duetLeftShots.map((b) => URL.createObjectURL(b));
    setDuetLeftPreviewUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [duetLeftShots]);

  useEffect(() => {
    const urls = duetRightShots.map((b) => URL.createObjectURL(b));
    setDuetRightPreviewUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [duetRightShots]);

  const stopStream = useCallback(() => {
    demoStopRef.current?.();
    demoStopRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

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

  const attachCaptureVideo = useCallback((el: HTMLVideoElement | null) => {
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

  const attachPreviewVideo = useCallback((el: HTMLVideoElement | null) => {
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

  const initCamera = useCallback(
    async (opts?: { forceDemo?: boolean; deviceId?: string; facing?: 'user' | 'environment' }) => {
      stopStream();
      setCameraError(null);
      setCameraReady(false);

      if (opts?.forceDemo) {
        const demo = createDemoCameraStream();
        streamRef.current = demo.stream;
        demoStopRef.current = demo.stop;
        setIsDemoCam(true);
        await bindStreamToVideos(demo.stream);
        setCameraReady(true);
        return;
      }

      try {
        setIsDemoCam(false);
        const stream = await startCamera({
          facingMode: opts?.facing ?? facingMode,
          deviceId: opts?.deviceId ?? (selectedDeviceId || undefined),
          audio: settings.recordMicAudio,
          lowRes: isLowEndDevice(),
        });
        streamRef.current = stream;
        await bindStreamToVideos(stream);
        const cams = await listVideoDevices();
        setDevices(cams);
        setCameraReady(true);
      } catch (err) {
        setCameraError(classifyCameraError(err));
      }
    },
    [bindStreamToVideos, facingMode, selectedDeviceId, settings.recordMicAudio, stopStream]
  );

  useEffect(() => {
    void initCamera();
    return () => {
      abortRef.current?.abort();
      stopStream();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
    };
  }, [initCamera, stopStream]);

  // Re-attach and resume stream whenever the video element mounts in a new cell or after cancel/retry
  useEffect(() => {
    if (!streamRef.current) return;
    if (captureVideoRef.current) {
      if (captureVideoRef.current.srcObject !== streamRef.current) {
        captureVideoRef.current.srcObject = streamRef.current;
      }
      if (captureVideoRef.current.paused) {
        void captureVideoRef.current.play().catch(() => {});
      }
    }
    if (videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {});
      }
    }
  }, [
    activeShotIdx,
    duetSide,
    duetRetakeLeftIdx,
    duetLeftShots.length,
    duetRightShots.length,
    isRunning,
    cameraReady,
    cameraError,
    preset.id,
    preset.layout.kind,
  ]);

  const baseAspect = useMemo(() => getCaptureAspect(preset), [preset]);
  const captureAspect = preset.layout.kind === 'duet' ? baseAspect / 2 : baseAspect;

  const currentPose = useMemo(() => {
    if (poseHidden || preset.poses.mode === 'off') return undefined;
    if (preset.poses.onlyDuringCountdown && !isRunning) return undefined;
    const shotPoseId =
      preset.poses.perShot[activeShotIdx] ??
      preset.lyrics?.cues[activeShotIdx]?.referenceId ??
      preset.poses.referenceIds[0];
    return resolvePoseById(shotPoseId, customReferences);
  }, [poseHidden, preset.poses, preset.lyrics, isRunning, activeShotIdx, customReferences]);

  const currentLyricCue = useMemo(() => {
    if (!preset.lyrics?.cues.length) return undefined;
    return preset.lyrics.cues[activeShotIdx % preset.lyrics.cues.length];
  }, [preset.lyrics, activeShotIdx]);

  const cancelCapture = useCallback(async () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (recorderRef.current) {
      await recorderRef.current.stop();
      recorderRef.current = null;
    }
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    setIsRecording(false);
    setRecSeconds(0);
    setIsRunning(false);
    setCountdownNum(null);
    setPauseNum(null);
    if (isDuet) {
      setDuetRetakeLeftIdx(null);
      const count = duetSide === 'left' ? duetLeftShots.length : duetRightShots.length;
      setActiveShotIdx(Math.min(count, Math.max(0, preset.layout.shots - 1)));
    } else {
      setActiveShotIdx(retakeIndex ?? 0);
    }
    onCountdownChange(false);
    if (streamRef.current) {
      void bindStreamToVideos(streamRef.current);
    }
  }, [
    bindStreamToVideos,
    duetLeftShots.length,
    duetRightShots.length,
    duetSide,
    isDuet,
    onCountdownChange,
    preset.layout.shots,
    retakeIndex,
  ]);

  const triggerShutter = useCallback(async () => {
    if (!cameraReady || isRunning) return;

    // Ensure camera stream tracks are still live; re-initialize automatically if interrupted
    const hasLiveTrack =
      streamRef.current?.getVideoTracks().some((t) => t.readyState === 'live') ?? false;
    if (!hasLiveTrack) {
      await initCamera({ forceDemo: isDemoCam });
    }
    if (!captureVideoRef.current || !streamRef.current) return;

    const targetSingleIdx = duetRetakeLeftIdx ?? retakeIndex;
    if (isDuet && targetSingleIdx === null) {
      // Restarting a cancelled/partial sequence clears stale shots on that side only
      // (never clear inserted right images in Import Duet!)
      if (isImportDuet) {
        setDuetLeftShots([]);
        setDuetSide('left');
      } else if (duetSide === 'left') {
        setDuetLeftShots([]);
      } else {
        setDuetRightShots([]);
      }
      setActiveShotIdx(0);
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setIsRunning(true);
    onCountdownChange(true);

    let activeRec: ActiveRecording | null = null;
    if (
      recordVideo &&
      streamRef.current &&
      retakeIndex === null &&
      duetRetakeLeftIdx === null &&
      (!isDuet || duetSide === 'left')
    ) {
      activeRec = startRecording(streamRef.current, {
        maxDurationMs: 120_000,
        onMaxReached: () => {
          void activeRec?.stop();
        },
      });
      if (activeRec) {
        recorderRef.current = activeRec;
        setIsRecording(true);
        setRecSeconds(0);
        recTimerRef.current = window.setInterval(() => {
          setRecSeconds((s) => s + 1);
        }, 1000);
      }
    }

    if (localAudioUrl && audioElRef.current) {
      audioElRef.current.currentTime = 0;
      void audioElRef.current.play().catch(() => {});
    }

    try {
      const targetSingleIdx = duetRetakeLeftIdx ?? retakeIndex;
      const captured = await runSequence(
        preset,
        () => captureVideoRef.current,
        {
          timerSeconds: activeTimer,
          aspect: captureAspect,
          startAtShot: targetSingleIdx ?? 0,
          singleShotOnly: targetSingleIdx !== null,
        },
        {
          onShotStart: (idx) => {
            setActiveShotIdx(idx);
            setPauseNum(null);
          },
          onTick: (n) => setCountdownNum(n),
          onFlash: () => {
            setShowFlash(true);
            window.setTimeout(() => setShowFlash(false), 360);
          },
          onShotCaptured: (idx, blob) => {
            setCountdownNum(null);
            if (isDuet && duetRetakeLeftIdx === null) {
              if (duetSide === 'left') {
                setDuetLeftShots((prev) => {
                  const next = [...prev];
                  next[idx] = blob;
                  return next;
                });
              } else {
                setDuetRightShots((prev) => {
                  const next = [...prev];
                  next[idx] = blob;
                  return next;
                });
              }
            }
          },
          onPauseBetweenShots: (p) => setPauseNum(p),
        },
        ctrl
      );

      let videoBlob: Blob | null = null;
      if (activeRec) {
        await new Promise((r) => window.setTimeout(r, 450));
        videoBlob = await activeRec.stop();
        recorderRef.current = null;
        if (recTimerRef.current) window.clearInterval(recTimerRef.current);
        setIsRecording(false);
      }

      if (audioElRef.current) audioElRef.current.pause();

      setIsRunning(false);
      setCountdownNum(null);
      setPauseNum(null);
      onCountdownChange(false);

      if (retakeIndex !== null && captured[0]) {
        await onRetakeCaptured(retakeIndex, captured[0]);
        return;
      }

      if (isDuet) {
        if (duetRetakeLeftIdx !== null && captured[0]) {
          setDuetLeftShots((prev) => {
            const next = [...prev];
            next[duetRetakeLeftIdx] = captured[0];
            return next;
          });
          setDuetRetakeLeftIdx(null);
          return;
        }
        if (duetSide === 'left') {
          const duetOut = { w: 1200, h: Math.max(360, Math.round(1200 / baseAspect)) };
          const duetFit = preset.layout.imageFit ?? 'cover';
          if (isImportDuet) {
            const availableRight = duetRightShots.filter(Boolean);
            if (availableRight.length > 0) {
              const seam = preset.layout.duetSeam ?? 'clean';
              const pairs = captured.map((leftBlob, idx) => ({
                left: leftBlob,
                right: duetRightShots[idx] ?? availableRight[idx % availableRight.length],
              }));
              const merged = await Promise.all(
                pairs.map((pair) => mergeDuet(pair.left, pair.right, duetOut, seam, duetFit))
              );
              setDuetLeftShots([]);
              setDuetRightShots([]);
              setDuetSide('left');
              onCompleteSequence(merged, videoBlob, pairs);
              return;
            }
            // Keep duetSide on 'left' so Import Duet waits for imported right images rather than camera right mode
            setDuetLeftShots(captured);
            setActiveShotIdx(0);
            return;
          }
          setDuetLeftShots(captured);
          setDuetSide('right');
          setActiveShotIdx(0);
          return;
        } else {
          const seam = preset.layout.duetSeam ?? 'clean';
          const duetOut = { w: 1200, h: Math.max(360, Math.round(1200 / baseAspect)) };
          const duetFit = preset.layout.imageFit ?? 'cover';
          const pairs = duetLeftShots.map((leftBlob, idx) => ({
            left: leftBlob,
            right: captured[idx] ?? captured[0],
          }));
          const merged = await Promise.all(
            pairs.map((pair) => mergeDuet(pair.left, pair.right, duetOut, seam, duetFit))
          );
          setDuetLeftShots([]);
          setDuetRightShots([]);
          setDuetSide('left');
          onCompleteSequence(merged, videoBlob, pairs);
          return;
        }
      }

      onCompleteSequence(captured, videoBlob);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      await cancelCapture();
    }
  }, [
    activeTimer,
    baseAspect,
    cameraReady,
    cancelCapture,
    captureAspect,
    duetLeftShots,
    duetRetakeLeftIdx,
    duetRightShots,
    duetSide,
    initCamera,
    isDemoCam,
    isDuet,
    isImportDuet,
    isRunning,
    localAudioUrl,
    onCompleteSequence,
    onCountdownChange,
    onRetakeCaptured,
    preset,
    recordVideo,
    retakeIndex,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!isRunning) void triggerShutter();
      } else if (e.key === 'Escape' && isRunning) {
        e.preventDefault();
        void cancelCapture();
      } else if ((e.key === 't' || e.key === 'T') && !isRunning) {
        e.preventDefault();
        const opts = [0, ...preset.capture.timers];
        const nextIdx = (opts.indexOf(activeTimer) + 1) % opts.length;
        onSelectTimer(opts[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTimer, cancelCapture, isRunning, onSelectTimer, preset.capture.timers, triggerShutter]);

  const handleCreateRemoteDuetInvite = async (openModal = true, ttlOverride?: number) => {
    if (!duetLeftShots.length) return;
    const ttlHours = ttlOverride ?? duetTtlHours;
    const seamStyle = preset.layout.duetSeam ?? 'clean';
    const lyricCues = preset.lyrics?.cues.map((c) => c.text);
    const { inviteId, inviteUrl, expiresAt } = await createDuetInvite({
      presetId: preset.id,
      seamStyle,
      filterId: preset.look.filterId,
      slotAspect: baseAspect,
      lyricCues,
      ttlHours,
      hostShots: duetLeftShots,
      shareApiBaseUrl: settings.shareApiBaseUrl || undefined,
    });
    onSaveDuetInvite?.({
      inviteId,
      inviteUrl,
      presetId: preset.id,
      presetName: preset.name,
      seamStyle,
      filterId: preset.look.filterId,
      slotAspect: baseAspect,
      lyricCues,
      createdAt: Date.now(),
      ttlHours,
      expiresAt,
      collectedSubmissionIds: [],
      leftShots: duetLeftShots,
    });
    setSavedLeftNotice(true);
    window.setTimeout(() => setSavedLeftNotice(false), 3000);

    if (openModal) {
      const qr = await makeShareQR(inviteUrl);
      setDuetInvite({ inviteId, url: inviteUrl, qrDataUrl: qr.dataUrl, expiresAt });
    }

    subscribeDuetCompletion(inviteId, settings.shareApiBaseUrl || undefined, (mergedShots) => {
      setDuetInvite(null);
      setDuetLeftShots([]);
      setDuetRightShots([]);
      setDuetSide('left');
      onCompleteSequence(mergedShots, null);
    });
  };

  const handleUploadReference = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = `ref-${nanoid(8)}`;
    const blobId = `pose-${id}`;
    await saveBlobToDb(blobId, file);
    onAddCustomReference({
      id,
      label: file.name.replace(/\.[^.]+$/, '').slice(0, 18) || 'Uploaded Pose',
      source: 'upload',
      blobId,
    });
    onUpdatePreset({
      ...preset,
      poses: {
        ...preset.poses,
        mode: preset.poses.mode === 'off' ? 'pip' : preset.poses.mode,
        perShot: { ...preset.poses.perShot, [activeShotIdx]: id },
      },
    });
    setPoseHidden(false);
    e.target.value = '';
  };

  const handleCaptureReferenceFromCamera = async () => {
    if (!captureVideoRef.current || !cameraReady) return;
    const canvas = grabFrame(captureVideoRef.current, {
      aspect: captureAspect,
      mirror: preset.capture.mirrorPreview,
    });
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return;
    const id = `ref-${nanoid(8)}`;
    const blobId = `pose-${id}`;
    await saveBlobToDb(blobId, blob);
    onAddCustomReference({
      id,
      label: `Cam Pose ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      source: 'camera',
      blobId,
    });
    onUpdatePreset({
      ...preset,
      poses: {
        ...preset.poses,
        mode: preset.poses.mode === 'off' ? 'pip' : preset.poses.mode,
        perShot: { ...preset.poses.perShot, [activeShotIdx]: id },
      },
    });
    setPoseHidden(false);
  };

  const handleUploadLyricAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localAudioUrl) URL.revokeObjectURL(localAudioUrl);
    setLocalAudioUrl(URL.createObjectURL(file));
    setLocalAudioName(file.name);
    e.target.value = '';
  };

  const handleImportRightImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const targetIdx = importTargetIdxRef.current;
    importTargetIdxRef.current = null;

    if (targetIdx !== null) {
      setDuetRightShots((prev) => {
        const next = [...prev];
        next[targetIdx] = files[0];
        return next;
      });
    } else {
      const filled = Array.from({ length: preset.layout.shots }, (_, idx) => files[idx % files.length]);
      setDuetRightShots(filled);
    }
    e.target.value = '';
  };

  const handleMergeImportDuet = async () => {
    const availableRight = duetRightShots.filter(Boolean);
    if (!duetLeftShots.length || !availableRight.length) return;
    const seam = preset.layout.duetSeam ?? 'clean';
    const duetOut = { w: 1200, h: Math.max(360, Math.round(1200 / baseAspect)) };
    const duetFit = preset.layout.imageFit ?? 'cover';
    const pairs = duetLeftShots.map((leftBlob, idx) => ({
      left: leftBlob,
      right: duetRightShots[idx] ?? availableRight[idx % availableRight.length],
    }));
    const merged = await Promise.all(
      pairs.map((pair) => mergeDuet(pair.left, pair.right, duetOut, seam, duetFit))
    );
    setDuetLeftShots([]);
    setDuetRightShots([]);
    setDuetSide('left');
    onCompleteSequence(merged, null, pairs);
  };

  const allPoses = [...BUNDLED_POSES, ...customReferences];
  const previewFilterCss = buildPreviewCssFilter(preset.look.filterId, preset.look.intensity);
  const duetRows = preset.layout.shots;

  const renderVideoEl = (cellStyle?: React.CSSProperties) => (
    <video
      ref={attachPreviewVideo}
      playsInline
      muted
      autoPlay
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        transform: preset.capture.mirrorPreview && !isDemoCam ? 'scaleX(-1)' : undefined,
        filter: previewFilterCss,
        ...cellStyle,
      }}
    />
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', minHeight: 0 }}>
      <input
        ref={rightImportInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={handleImportRightImages}
      />
      {/* Always-mounted offscreen capture element so moving preview across Duet rows never freezes frames */}
      <video
        ref={attachCaptureVideo}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        style={{ position: 'fixed', width: 2, height: 2, opacity: 0.001, pointerEvents: 'none', top: -20, left: -20 }}
      />
      {showFlash ? <div className="shutter-flash" aria-hidden="true" /> : null}
      {localAudioUrl ? <audio ref={audioElRef} src={localAudioUrl} preload="auto" /> : null}

      {/* Top Camera Status & Device Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="chrome-pill" style={{ padding: '4px 12px', fontSize: '0.8rem' }}>
            {retakeIndex !== null
              ? preset.layout.kind === 'duet'
                ? `Retaking Left Half #${retakeIndex + 1} (Right Half Preserved)`
                : `Retaking Shot #${retakeIndex + 1}`
              : isDuet
                ? duetRetakeLeftIdx !== null
                  ? `Retaking Left Pose #${duetRetakeLeftIdx + 1}`
                  : duetSide === 'left'
                    ? `Duet · Your Half (${duetLeftShots.length}/${duetRows})`
                    : `Duet · Partner Half (${duetRightShots.length}/${duetRows})`
                : `${preset.name} · ${preset.layout.shots} ${preset.layout.shots === 1 ? 'shot' : 'shots'}`}
          </span>

          {isDuet && savedDuetCount > 0 && onOpenSavedDuets ? (
            <button
              type="button"
              className="btn"
              style={{ minHeight: 28, padding: '2px 10px', fontSize: '0.74rem' }}
              onClick={onOpenSavedDuets}
            >
              <Bookmark size={12} />
              Saved Links ({savedDuetCount})
            </button>
          ) : null}

          {isRecording ? (
            <span
              role="status"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#111111',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.76rem',
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#ffffff' }} />
              REC {String(Math.floor(recSeconds / 60)).padStart(2, '0')}:
              {String(recSeconds % 60).padStart(2, '0')}
            </span>
          ) : null}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {devices.length > 1 ? (
            <select
              aria-label="Select camera device"
              value={selectedDeviceId}
              onChange={(e) => {
                setSelectedDeviceId(e.target.value);
                void initCamera({ deviceId: e.target.value });
              }}
              style={{
                padding: '5px 10px',
                borderRadius: 999,
                border: '1.5px solid var(--ink)',
                background: '#fff',
                fontSize: '0.78rem',
                fontWeight: 600,
                maxWidth: 150,
              }}
            >
              <option value="">Default Camera</option>
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            className="btn"
            style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
            onClick={() => {
              const next = facingMode === 'user' ? 'environment' : 'user';
              setFacingMode(next);
              void initCamera({ facing: next });
            }}
          >
            <SwitchCamera size={14} />
            Flip Cam
          </button>

          <button
            type="button"
            className={`btn ${preset.capture.mirrorOutput ? 'btn-dark' : ''}`}
            style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
            onClick={() =>
              onUpdatePreset({
                ...preset,
                capture: { ...preset.capture, mirrorOutput: !preset.capture.mirrorOutput },
              })
            }
          >
            <FlipHorizontal size={14} />
            {preset.capture.mirrorOutput ? 'Save: Mirrored' : 'Save: True'}
          </button>
        </div>
      </div>

      {/* Main Viewport */}
      <div
        className="card-retro"
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 240,
          background: isDuet ? 'var(--paper)' : '#141414',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {cameraError ? (
          <div
            style={{
              color: isDuet ? 'var(--ink)' : '#ffffff',
              textAlign: 'center',
              padding: 24,
              maxWidth: 420,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Camera size={38} />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>{cameraError.title}</h3>
            <p style={{ margin: 0, fontSize: '0.9rem', opacity: 0.8 }}>{cameraError.message}</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={() => void initCamera()}>
                <RefreshCw size={15} />
                Retry Camera
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void initCamera({ forceDemo: true })}
              >
                Use Demo Camera
              </button>
            </div>
          </div>
        ) : isDuet ? (
          /* Duet Editorial Booth View: Shows ALL N poses in the strip to check every pose */
          <div className="duet-editorial-layout">
            {/* Left Minimal Pose Counter (shows song/title only if lyrics were added) */}
            <div style={{ justifySelf: 'center', textAlign: 'left', maxWidth: 200 }}>
              <Star size={20} fill="#111111" color="#111111" />
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: 'clamp(1.35rem, 2.5vw, 1.95rem)',
                  lineHeight: 1.05,
                  marginTop: 6,
                  letterSpacing: '-0.02em',
                }}
              >
                {duetRows} POSES
              </div>
              {preset.lyrics?.title ? (
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-soft)', marginTop: 4 }}>
                  {preset.lyrics.title}
                </div>
              ) : null}
            </div>

            {/* Center Full Vertical Strip showing ALL snaps taken */}
            <div
              className="duet-strip-frame"
              aria-label="All duet poses preview"
              style={{ ['--duet-row-aspect' as string]: String(baseAspect) }}
            >
              {Array.from({ length: duetRows }).map((_, idx) => {
                const leftUrl = duetLeftPreviewUrls[idx];
                const rightUrl = duetRightPreviewUrls[idx];
                const isLeftLive =
                  duetRetakeLeftIdx !== null
                    ? idx === duetRetakeLeftIdx
                    : duetSide === 'left' &&
                      (isRunning
                        ? idx === activeShotIdx
                        : !leftUrl && idx === Math.min(duetLeftShots.length, duetRows - 1));
                const isRightLive =
                  duetRetakeLeftIdx === null &&
                  duetSide === 'right' &&
                  !isImportDuet &&
                  (isRunning
                    ? idx === activeShotIdx
                    : !rightUrl && idx === Math.min(duetRightShots.length, duetRows - 1));

                return (
                  <div key={idx} className="duet-strip-row">
                    {/* Left Half (Host) */}
                    <div
                      className="duet-half-cell"
                      style={{
                        background: isLeftLive || !leftUrl ? '#141414' : '#ffffff',
                        border: isLeftLive ? '1.5px dashed rgba(255,255,255,0.75)' : undefined,
                      }}
                    >
                      {isLeftLive ? (
                        <>
                          {renderVideoEl()}
                          {countdownNum !== null ? (
                            <div
                              style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'grid',
                                placeItems: 'center',
                                fontFamily: 'var(--font-display)',
                                fontWeight: 800,
                                fontSize: '2.2rem',
                                color: '#fff',
                                textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                              }}
                            >
                              {countdownNum}
                            </div>
                          ) : null}
                          <span style={{ position: 'absolute', top: 3, left: 5, fontSize: '0.6rem', fontWeight: 700 }}>
                            {idx + 1}/{duetRows}
                          </span>
                        </>
                      ) : leftUrl ? (
                        <>
                          <img
                            src={leftUrl}
                            alt={`Left pose ${idx + 1}`}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: (preset.layout.imageFit ?? 'cover') === 'cover' ? 'cover' : 'contain',
                              filter: previewFilterCss,
                            }}
                          />
                          {!isRunning ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDuetRetakeLeftIdx(idx);
                                setActiveShotIdx(idx);
                              }}
                              title={`Retake pose ${idx + 1}`}
                              style={{
                                position: 'absolute',
                                bottom: 3,
                                left: 3,
                                background: 'rgba(17,17,17,0.78)',
                                color: '#fff',
                                fontSize: '0.6rem',
                                padding: '2px 6px',
                                borderRadius: 999,
                                border: '1px solid rgba(255,255,255,0.45)',
                              }}
                            >
                              Retake
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <span style={{ fontSize: '0.62rem', opacity: 0.55 }}>
                          {idx + 1}/{duetRows}
                        </span>
                      )}
                    </div>

                    {/* Right Half (Partner or Imported Image) */}
                    <div
                      className="duet-half-cell"
                      style={{
                        background: isRightLive || !rightUrl ? '#141414' : '#ffffff',
                        border: isRightLive && !isImportDuet ? '1.5px dashed rgba(255,255,255,0.75)' : undefined,
                      }}
                    >
                      {isRightLive ? (
                        <>
                          {renderVideoEl()}
                          {countdownNum !== null ? (
                            <div
                              style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'grid',
                                placeItems: 'center',
                                fontFamily: 'var(--font-display)',
                                fontWeight: 800,
                                fontSize: '2.2rem',
                                color: '#fff',
                                textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                              }}
                            >
                              {countdownNum}
                            </div>
                          ) : null}
                          <span style={{ position: 'absolute', top: 3, right: 5, fontSize: '0.6rem', fontWeight: 700 }}>
                            {idx + 1}/{duetRows}
                          </span>
                        </>
                      ) : rightUrl ? (
                        <>
                          <img
                            src={rightUrl}
                            alt={`Right pose ${idx + 1}`}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: (preset.layout.imageFit ?? 'cover') === 'cover' ? 'cover' : 'contain',
                              filter: previewFilterCss,
                            }}
                          />
                          {isImportDuet && !isRunning ? (
                            <button
                              type="button"
                              onClick={() => {
                                importTargetIdxRef.current = idx;
                                rightImportInputRef.current?.click();
                              }}
                              style={{
                                position: 'absolute',
                                bottom: 3,
                                right: 3,
                                background: 'rgba(17,17,17,0.78)',
                                color: '#fff',
                                fontSize: '0.6rem',
                                padding: '2px 6px',
                                borderRadius: 999,
                                border: '1px solid rgba(255,255,255,0.45)',
                              }}
                            >
                              Replace
                            </button>
                          ) : null}
                        </>
                      ) : isImportDuet ? (
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => {
                            importTargetIdxRef.current = idx;
                            rightImportInputRef.current?.click();
                          }}
                          style={{
                            color: '#ffffff',
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            border: '1px dashed rgba(255,255,255,0.6)',
                            borderRadius: 8,
                            padding: '6px 8px',
                          }}
                        >
                          + Import Img
                        </button>
                      ) : (
                        <>
                          <span style={{ position: 'absolute', top: 3, right: 5, fontSize: '0.6rem', opacity: 0.55 }}>
                            {idx + 1}/{duetRows}
                          </span>
                          <span style={{ fontSize: '0.62rem', opacity: 0.65 }}>their half</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Column: User-added Lyric Cue (only if added) + Pose Progress Dashes */}
            <div style={{ justifySelf: 'center', maxWidth: 220, textAlign: 'left' }}>
              {currentLyricCue?.text ? (
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 800,
                    fontSize: 'clamp(0.95rem, 1.8vw, 1.25rem)',
                    lineHeight: 1.18,
                    textTransform: 'uppercase',
                    marginBottom: 8,
                  }}
                >
                  {currentLyricCue.text}
                </div>
              ) : null}
              <div style={{ display: 'flex', gap: 5 }}>
                {Array.from({ length: duetRows }).map((_, idx) => {
                  const filled =
                    duetSide === 'left'
                      ? idx < duetLeftShots.length || idx === activeShotIdx
                      : idx < duetRightShots.length || idx === activeShotIdx;
                  return (
                    <span
                      key={idx}
                      style={{
                        width: 22,
                        height: 3.5,
                        borderRadius: 2,
                        background: filled ? '#111111' : '#cbc8c1',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Standard Single/Strip/Grid Camera Viewport */
          <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex' }}>
            {renderVideoEl()}

            <ReferenceOverlay
              pose={currentPose}
              mode={preset.poses.mode}
              ghostOpacity={preset.poses.ghostOpacity ?? 0.35}
              flipped={poseFlipped}
              onToggleFlip={() => setPoseFlipped((f) => !f)}
              onClose={() => setPoseHidden(true)}
            />

            <LyricOverlay
              cue={currentLyricCue}
              countdownRemaining={countdownNum}
              totalCountdown={activeTimer}
              bpm={preset.lyrics?.bpm}
            />

            {(countdownNum !== null || pauseNum !== null) && (
              <div
                aria-live="polite"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  zIndex: 10,
                }}
              >
                {countdownNum !== null ? (
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 'clamp(4.5rem, 16vw, 9rem)',
                      fontWeight: 800,
                      color: '#ffffff',
                      textShadow: '0 4px 24px rgba(0,0,0,0.85)',
                      lineHeight: 1,
                    }}
                  >
                    {countdownNum}
                  </div>
                ) : (
                  <div className="chrome-pill" style={{ padding: '8px 18px', fontSize: '1rem' }}>
                    Next shot in {pauseNum}s...
                  </div>
                )}
              </div>
            )}

            {preset.layout.shots > 1 && retakeIndex === null ? (
              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  display: 'flex',
                  gap: 6,
                  zIndex: 9,
                  background: 'rgba(17,17,17,0.72)',
                  padding: '6px 10px',
                  borderRadius: 999,
                }}
              >
                {Array.from({ length: preset.layout.shots }).map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      background:
                        idx < activeShotIdx
                          ? '#ffffff'
                          : idx === activeShotIdx
                            ? '#ffffff'
                            : 'rgba(255,255,255,0.32)',
                      transform: idx === activeShotIdx ? 'scale(1.25)' : undefined,
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Import Duet Controls Bar */}
      {isImportDuet && !isRunning ? (
        <div
          className="card-retro"
          style={{
            padding: 10,
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
            {duetLeftShots.length === duetRows
              ? 'Left poses captured — import right image(s) and merge:'
              : 'Import right-side image(s), then snap your left side:'}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => {
                importTargetIdxRef.current = null;
                rightImportInputRef.current?.click();
              }}
            >
              <ImagePlus size={14} />
              Import Right Image(s)
            </button>
            {duetLeftShots.length > 0 && duetRightShots.some(Boolean) ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.78rem' }}
                onClick={() => void handleMergeImportDuet()}
              >
                Merge & Edit
              </button>
            ) : null}
            {duetLeftShots.length > 0 || duetRightShots.some(Boolean) ? (
              <button
                type="button"
                className="btn"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
                onClick={() => {
                  setDuetSide('left');
                  setDuetLeftShots([]);
                  setDuetRightShots([]);
                  setActiveShotIdx(0);
                }}
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Camera/Link Duet Step 2 Options (Hand over OR Invite a Friend!) */}
      {isDuet && !isImportDuet && duetSide === 'right' && duetRetakeLeftIdx === null && !isRunning ? (
        <div
          className="card-retro"
          style={{
            padding: 10,
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
            All {duetRows} left poses captured — hand over or invite a friend:
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.76rem',
                fontWeight: 700,
              }}
            >
              Active:
              <select
                aria-label="Duet link active duration"
                value={duetTtlHours}
                onChange={(e) => setDuetTtlHours(Number(e.target.value))}
                style={{
                  padding: '4px 8px',
                  borderRadius: 999,
                  border: '1.5px solid var(--ink)',
                  background: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                }}
              >
                {DUET_TTL_OPTIONS.map((opt) => (
                  <option key={opt.hours} value={opt.hours}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={`btn ${duetMode === 'same-device' ? 'btn-dark' : ''}`}
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => {
                setDuetMode('same-device');
                setDuetInvite(null);
              }}
            >
              Same Device Ready
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => {
                setDuetMode('remote');
                void handleCreateRemoteDuetInvite(true);
              }}
            >
              <QrCode size={14} />
              Send Link / QR
            </button>
            <button
              type="button"
              className="btn btn-lime"
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => void handleCreateRemoteDuetInvite(false)}
              title="Save your left-side shots and link so you can reuse them anytime in Gallery"
            >
              <Bookmark size={14} />
              {savedLeftNotice ? 'Saved Left Link!' : 'Save Left Link'}
            </button>
            {savedDuetCount > 0 && onOpenSavedDuets ? (
              <button
                type="button"
                className="btn"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
                onClick={onOpenSavedDuets}
              >
                Saved ({savedDuetCount})
              </button>
            ) : null}
            <button
              type="button"
              className="btn"
              style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem' }}
              onClick={() => {
                setDuetSide('left');
                setDuetLeftShots([]);
                setDuetRightShots([]);
                setDuetInvite(null);
                setActiveShotIdx(0);
              }}
            >
              Reset All
            </button>
          </div>
        </div>
      ) : null}

      {/* Remote Duet QR Modal */}
      {duetInvite ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Invite friend to Duet"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 55,
            background: 'rgba(17,17,17,0.72)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div className="card-retro" style={{ maxWidth: 380, width: '100%', padding: 20, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Send Duet Link</h3>
              <button type="button" className="btn btn-icon" onClick={() => setDuetInvite(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', margin: '8px 0 8px', lineHeight: 1.4 }}>
              {settings.shareApiBaseUrl
                ? `Active until ${new Date(duetInvite.expiresAt).toLocaleString()}. Anyone with this link can take their half and each completion saves to Gallery.`
                : `Local-only mode: works in another tab on this browser until ${new Date(duetInvite.expiresAt).toLocaleString()}. Set a Share Backend URL in Settings for other devices.`}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>Active for:</span>
              <select
                aria-label="Change duet invite active duration"
                value={duetTtlHours}
                onChange={(e) => {
                  const nextHrs = Number(e.target.value);
                  setDuetTtlHours(nextHrs);
                  void handleCreateRemoteDuetInvite(true, nextHrs);
                }}
                style={{ padding: '4px 8px', borderRadius: 8, border: '1.5px solid var(--ink)', fontSize: '0.78rem', fontWeight: 600 }}
              >
                {DUET_TTL_OPTIONS.map((opt) => (
                  <option key={opt.hours} value={opt.hours}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <img
              src={duetInvite.qrDataUrl}
              alt="Duet invite QR code"
              style={{ width: 220, height: 220, border: '1.5px solid var(--ink)', borderRadius: 12 }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input
                type="text"
                readOnly
                value={duetInvite.url}
                style={{ flex: 1, padding: 8, borderRadius: 10, border: '1.5px solid var(--ink)', fontSize: '0.8rem' }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void navigator.clipboard?.writeText(duetInvite.url)}
              >
                <Copy size={14} />
                Copy
              </button>
            </div>
            <div style={{ marginTop: 10 }}>
              <a
                href={duetInvite.url}
                target="_blank"
                rel="noreferrer"
                className="btn"
                style={{ width: '100%', textDecoration: 'none' }}
              >
                Open Invite in New Tab
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {/* Controls Bar */}
      <div
        className="card-retro"
        style={{
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          background: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }} aria-label="Countdown timer options">
            <Timer size={15} />
            <button
              type="button"
              disabled={isRunning}
              className={`btn ${activeTimer === 0 ? 'btn-dark' : ''}`}
              style={{ minHeight: 32, padding: '3px 10px', fontSize: '0.78rem' }}
              onClick={() => onSelectTimer(0)}
            >
              Off
            </button>
            {preset.capture.timers.map((sec) => (
              <div key={sec} style={{ display: 'inline-flex', alignItems: 'center', position: 'relative' }}>
                <button
                  type="button"
                  disabled={isRunning}
                  className={`btn ${activeTimer === sec ? 'btn-dark' : ''}`}
                  style={{ minHeight: 32, padding: '3px 22px 3px 10px', fontSize: '0.78rem' }}
                  onClick={() => onSelectTimer(sec)}
                >
                  {sec}s
                </button>
                <button
                  type="button"
                  disabled={isRunning}
                  aria-label={`Remove ${sec}s timer`}
                  onClick={() => onRemoveTimer(sec)}
                  style={{
                    position: 'absolute',
                    right: 6,
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    opacity: 0.7,
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={isRunning}
              aria-label="Add custom timer"
              className="btn"
              style={{ minHeight: 32, padding: '3px 10px', fontSize: '0.78rem' }}
              onClick={() => setShowAddTimer(true)}
            >
              <Plus size={13} />
            </button>
            {preset.capture.timers.join(',') !== '3,5,10' ? (
              <button
                type="button"
                disabled={isRunning}
                aria-label="Restore default timers"
                className="btn"
                style={{ minHeight: 32, padding: '3px 8px', fontSize: '0.75rem' }}
                onClick={onResetTimers}
              >
                <RotateCcw size={12} />
              </button>
            ) : null}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {!isDuet ? (
              <>
                <select
                  aria-label="Reference pose mode"
                  value={poseHidden ? 'off' : preset.poses.mode}
                  onChange={(e) => {
                    setPoseHidden(false);
                    onUpdatePreset({
                      ...preset,
                      poses: { ...preset.poses, mode: e.target.value as Preset['poses']['mode'] },
                    });
                  }}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 999,
                    border: '1.5px solid var(--ink)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                  }}
                >
                  <option value="off">Pose: Off</option>
                  <option value="pip">Pose: Pop-up</option>
                  <option value="ghost">Pose: Ghost</option>
                </select>

                {preset.poses.mode !== 'off' && !poseHidden ? (
                  <select
                    aria-label="Select reference pose"
                    value={preset.poses.perShot[activeShotIdx] ?? preset.poses.referenceIds[0] ?? BUNDLED_POSES[0].id}
                    onChange={(e) =>
                      onUpdatePreset({
                        ...preset,
                        poses: {
                          ...preset.poses,
                          perShot: { ...preset.poses.perShot, [activeShotIdx]: e.target.value },
                        },
                      })
                    }
                    style={{
                      padding: '4px 8px',
                      borderRadius: 999,
                      border: '1.5px solid var(--ink)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      maxWidth: 125,
                    }}
                  >
                    {allPoses.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                ) : null}

                <input
                  ref={refUploadInput}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleUploadReference}
                />
                <button
                  type="button"
                  className="btn"
                  style={{ minHeight: 32, padding: '3px 9px', fontSize: '0.75rem' }}
                  onClick={() => refUploadInput.current?.click()}
                >
                  <ImagePlus size={13} />
                  Pose Img
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ minHeight: 32, padding: '3px 9px', fontSize: '0.75rem' }}
                  onClick={() => void handleCaptureReferenceFromCamera()}
                >
                  Snap Pose
                </button>
              </>
            ) : null}

            <input
              ref={lyricAudioInput}
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={handleUploadLyricAudio}
            />
            {preset.lyrics ? (
              <button
                type="button"
                className={`btn ${localAudioUrl ? 'btn-dark' : ''}`}
                style={{ minHeight: 32, padding: '3px 9px', fontSize: '0.75rem' }}
                onClick={() => lyricAudioInput.current?.click()}
                title={localAudioName || 'Load local audio track'}
              >
                <Music size={13} />
                {localAudioUrl ? 'Audio Ready' : 'Audio'}
              </button>
            ) : null}

            <button
              type="button"
              disabled={isRunning}
              className={`btn ${recordVideo ? 'btn-dark' : ''}`}
              style={{ minHeight: 32, padding: '3px 10px', fontSize: '0.76rem' }}
              onClick={() => setRecordVideo((v) => !v)}
            >
              {recordVideo ? <Video size={13} /> : <VideoOff size={13} />}
              {recordVideo ? 'REC On' : 'REC Off'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {isRunning ? (
            <button type="button" className="btn btn-danger kiosk-target" onClick={() => void cancelCapture()}>
              <Square size={16} />
              Cancel (Esc)
            </button>
          ) : retakeIndex !== null ? (
            <>
              {onCancelRetake ? (
                <button type="button" className="btn" onClick={onCancelRetake}>
                  Back to Edit
                </button>
              ) : null}
              <button
                type="button"
                disabled={!cameraReady}
                className="btn btn-primary kiosk-target"
                style={{ minWidth: 210, fontSize: '0.98rem', padding: '10px 24px' }}
                onClick={() => void triggerShutter()}
              >
                <Camera size={18} />
                {`Snap Retake #${retakeIndex + 1}`}
              </button>
            </>
          ) : isImportDuet && duetRetakeLeftIdx === null && duetLeftShots.length >= duetRows ? (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setDuetLeftShots([]);
                  setActiveShotIdx(0);
                  setDuetSide('left');
                }}
                title="Keep imported right images and retake your left poses"
              >
                <RotateCcw size={15} />
                Retake All Left
              </button>
              {duetRightShots.some(Boolean) ? (
                <button
                  type="button"
                  className="btn btn-primary kiosk-target"
                  style={{ minWidth: 210, fontSize: '0.98rem', padding: '10px 24px' }}
                  onClick={() => void handleMergeImportDuet()}
                >
                  Merge &amp; Edit ({duetRows} Poses) →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary kiosk-target"
                  style={{ minWidth: 210, fontSize: '0.98rem', padding: '10px 24px' }}
                  onClick={() => {
                    importTargetIdxRef.current = null;
                    rightImportInputRef.current?.click();
                  }}
                >
                  <ImagePlus size={18} />
                  Import Right Image(s)
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={!cameraReady}
              className="btn btn-primary kiosk-target"
              style={{ minWidth: 210, fontSize: '0.98rem', padding: '10px 24px' }}
              onClick={() => void triggerShutter()}
            >
              <Camera size={18} />
              {isDuet
                ? duetRetakeLeftIdx !== null
                  ? `Retake Left Pose #${duetRetakeLeftIdx + 1}`
                  : duetSide === 'left'
                    ? `Snap Left (${duetRows} Poses)`
                    : `Snap Right (${duetRows} Poses)`
                : activeTimer > 0
                  ? `Start ${preset.layout.shots}-Shot (${activeTimer}s)`
                  : 'Snap Now (Space)'}
            </button>
          )}
        </div>
      </div>

      {showAddTimer ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add custom timer"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 65,
            background: 'rgba(17,17,17,0.55)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div className="card-retro" style={{ width: 'min(320px, 100%)', padding: 18 }}>
            <h3 style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)' }}>Add Custom Timer</h3>
            <label style={{ display: 'block', fontWeight: 700, fontSize: '0.86rem' }}>
              Seconds (1–60)
              <input
                type="number"
                min={1}
                max={60}
                value={customTimerVal}
                onChange={(e) => setCustomTimerVal(e.target.value)}
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: 10,
                  borderRadius: 10,
                  border: '1.5px solid var(--ink)',
                }}
              />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="button" className="btn" onClick={() => setShowAddTimer(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onAddTimer(Number(customTimerVal) || 5);
                  setShowAddTimer(false);
                }}
              >
                Add
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
