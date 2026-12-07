export type CameraErrorKind = 'denied' | 'not-found' | 'in-use' | 'unsupported' | 'unknown';

export interface CameraErrorInfo {
  kind: CameraErrorKind;
  title: string;
  message: string;
}

export function classifyCameraError(err: unknown): CameraErrorInfo {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      kind: 'unsupported',
      title: 'Camera unavailable here',
      message: 'Browser camera access requires HTTPS or localhost.',
    };
  }
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      kind: 'denied',
      title: 'Camera permission blocked',
      message: 'Allow camera access in your browser site settings, then tap Retry.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      kind: 'not-found',
      title: 'No camera found',
      message: 'Connect a webcam or switch to Demo Camera mode to try the booth.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      kind: 'in-use',
      title: 'Camera is in use',
      message: 'Close any other app using your webcam (Zoom, OBS, Meet) and tap Retry.',
    };
  }
  return {
    kind: 'unknown',
    title: 'Could not start camera',
    message: err instanceof Error ? err.message : 'Unexpected camera error.',
  };
}

export async function startCamera(options: {
  facingMode?: 'user' | 'environment';
  deviceId?: string;
  audio?: boolean;
  lowRes?: boolean;
}): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('getUserMedia unsupported');
  }
  const width = options.lowRes ? 1280 : 1920;
  const height = options.lowRes ? 720 : 1080;

  const videoConstraints: MediaTrackConstraints = options.deviceId
    ? { deviceId: { exact: options.deviceId }, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } }
    : {
        facingMode: options.facingMode ?? 'user',
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: 30 },
      };

  return navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: Boolean(options.audio),
  });
}

export async function listVideoDevices(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'videoinput');
}

/**
 * Generates a live animated canvas MediaStream when no hardware camera is attached
 * or when the user chooses Demo Mode.
 */
export function createDemoCameraStream(): { stream: MediaStream; stop: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  let raf = 0;
  const start = performance.now();

  const draw = () => {
    const t = (performance.now() - start) / 1000;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#2b4bff');
    grad.addColorStop(0.5, '#ff4fa3');
    grad.addColorStop(1, '#fff6e9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Floating Y2K blobs
    for (let i = 0; i < 6; i++) {
      const x = canvas.width * (0.2 + 0.6 * ((Math.sin(t * 0.7 + i) + 1) / 2));
      const y = canvas.height * (0.2 + 0.6 * ((Math.cos(t * 0.5 + i * 1.4) + 1) / 2));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(198,255,61,0.35)' : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(x, y, 48 + (i % 3) * 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Friendly character silhouette in center
    const bob = Math.sin(t * 2.4) * 10;
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2 + 20 + bob);
    ctx.fillStyle = '#14121a';
    ctx.beginPath();
    ctx.arc(0, 175, 130, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = '#ffe0c8';
    ctx.strokeStyle = '#14121a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, -25, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes & smile
    ctx.fillStyle = '#14121a';
    ctx.beginPath();
    ctx.arc(-30, -35, 9, 0, Math.PI * 2);
    ctx.arc(30, -35, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -10, 32, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();

    // Demo badge
    ctx.fillStyle = 'rgba(20, 18, 26, 0.78)';
    ctx.beginPath();
    ctx.roundRect(24, 24, 230, 40, 20);
    ctx.fill();
    ctx.fillStyle = '#c6ff3d';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('DEMO CAM · READY', 44, 50);

    raf = requestAnimationFrame(draw);
  };

  draw();
  const stream = canvas.captureStream(30);
  return {
    stream,
    stop: () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}
