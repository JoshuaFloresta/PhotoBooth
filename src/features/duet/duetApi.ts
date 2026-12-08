import { nanoid } from 'nanoid';
import { loadLocalDuetRecord, saveLocalDuetRecord } from '../../lib/storage';
import type { SeamStyle } from '../../lib/types';

async function blobOrSourceToBitmap(src: Blob | CanvasImageSource): Promise<CanvasImageSource> {
  if (!(src instanceof Blob)) return src;
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(src);
    } catch {
      // fallback
    }
  }
  const url = URL.createObjectURL(src);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getImageDims(src: CanvasImageSource): { w: number; h: number } {
  if (src instanceof HTMLCanvasElement) return { w: src.width, h: src.height };
  if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) {
    return { w: src.width, h: src.height };
  }
  if (src instanceof HTMLImageElement) {
    return { w: src.naturalWidth || src.width, h: src.naturalHeight || src.height };
  }
  return { w: 800, h: 600 };
}

function drawContainHalf(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const { w: sw0, h: sh0 } = getImageDims(src);
  if (!sw0 || !sh0) return;
  const scale = Math.min(dw / sw0, dh / sh0);
  const w = sw0 * scale;
  const h = sh0 * scale;
  const x = dx + (dw - w) / 2;
  const y = dy + (dh - h) / 2;
  ctx.drawImage(src, 0, 0, sw0, sh0, x, y, w, h);
}

function drawCoverHalf(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const { w: sw0, h: sh0 } = getImageDims(src);
  if (!sw0 || !sh0) return;
  const targetRatio = dw / dh;
  const srcRatio = sw0 / sh0;
  let sx = 0;
  let sy = 0;
  let sw = sw0;
  let sh = sh0;
  if (srcRatio > targetRatio) {
    sw = sh0 * targetRatio;
    sx = (sw0 - sw) / 2;
  } else {
    sh = sw0 / targetRatio;
    sy = (sh0 - sh) / 2;
  }
  ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
}

export async function mergeDuet(
  left: Blob | CanvasImageSource,
  right: Blob | CanvasImageSource,
  out: { w: number; h: number } = { w: 1200, h: 600 },
  seam: SeamStyle = 'clean',
  fit: 'contain' | 'cover' = 'cover'
): Promise<Blob> {
  const [leftImg, rightImg] = await Promise.all([
    blobOrSourceToBitmap(left),
    blobOrSourceToBitmap(right),
  ]);

  const c = document.createElement('canvas');
  c.width = out.w;
  c.height = out.h;
  const ctx = c.getContext('2d')!;
  const halfW = out.w / 2;

  ctx.clearRect(0, 0, out.w, out.h);

  const drawHalf = fit === 'cover' ? drawCoverHalf : drawContainHalf;
  drawHalf(ctx, leftImg, 0, 0, halfW, out.h);
  drawHalf(ctx, rightImg, halfW, 0, halfW, out.h);

  // Seam overlay
  if (seam === 'line') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(halfW, 0);
    ctx.lineTo(halfW, out.h);
    ctx.stroke();
  } else if (seam === 'zigzag') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(halfW, 0);
    for (let y = 0, i = 0; y <= out.h; y += 32, i++) {
      ctx.lineTo(halfW + (i % 2 === 0 ? 10 : -10), y);
    }
    ctx.stroke();
  } else if (seam === 'torn') {
    ctx.fillStyle = '#fff6e9';
    ctx.beginPath();
    ctx.moveTo(halfW - 6, 0);
    for (let y = 0; y <= out.h; y += 20) {
      ctx.lineTo(halfW + 5 + Math.sin(y * 0.25) * 4, y);
    }
    for (let y = out.h; y >= 0; y -= 20) {
      ctx.lineTo(halfW - 5 + Math.cos(y * 0.3) * 4, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (seam === 'heart') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(halfW, 0);
    ctx.lineTo(halfW, out.h);
    ctx.stroke();
  }

  return new Promise<Blob>((resolve, reject) => {
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to merge duet'))), 'image/png');
  });
}

const CHANNEL_NAME = 'pb-duet-channel';

function broadcastDuetUpdate(inviteId: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  const bc = new BroadcastChannel(CHANNEL_NAME);
  bc.postMessage({ type: 'duet-completed', inviteId });
  bc.close();
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

export async function createDuetInvite(params: {
  presetId: string;
  seamStyle: SeamStyle;
  filterId?: string;
  slotAspect?: number;
  lyricCues?: string[];
  hostShots: Blob[];
  shareApiBaseUrl?: string;
}): Promise<{ inviteId: string; inviteUrl: string }> {
  const inviteId = nanoid(12);
  const expiresAt = Date.now() + 30 * 60 * 1000; // 30 minutes (§5.6)

  if (params.shareApiBaseUrl) {
    const hostShotDataUrls = await Promise.all(params.hostShots.map(blobToDataUrl));
    const res = await fetch(`${params.shareApiBaseUrl.replace(/\/$/, '')}/api/duet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteId,
        presetId: params.presetId,
        seamStyle: params.seamStyle,
        filterId: params.filterId,
        slotAspect: params.slotAspect,
        lyricCues: params.lyricCues,
        hostShots: hostShotDataUrls,
      }),
    });
    if (!res.ok) throw new Error('Failed to create remote duet invite');
    const data = (await res.json()) as { inviteId: string };
    return {
      inviteId: data.inviteId,
      inviteUrl: `${window.location.origin}/?duet=${data.inviteId}`,
    };
  }

  // Local multi-tab / same-browser invite fallback
  await saveLocalDuetRecord({
    inviteId,
    createdAt: Date.now(),
    expiresAt,
    presetId: params.presetId,
    seamStyle: params.seamStyle,
    filterId: params.filterId,
    slotAspect: params.slotAspect,
    lyricCues: params.lyricCues,
    hostShots: params.hostShots,
    completed: false,
  });

  return {
    inviteId,
    inviteUrl: `${window.location.origin}/?duet=${inviteId}`,
  };
}

export async function fetchDuetInvite(inviteId: string, shareApiBaseUrl?: string) {
  if (shareApiBaseUrl) {
    const res = await fetch(`${shareApiBaseUrl.replace(/\/$/, '')}/api/duet/${inviteId}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      inviteId: string;
      presetId: string;
      seamStyle: SeamStyle;
      filterId?: string;
      slotAspect?: number;
      lyricCues?: string[];
      hostShotUrls: string[];
      completed: boolean;
    };
    const hostShots = await Promise.all(data.hostShotUrls.map((u) => fetch(u).then((r) => r.blob())));
    return { ...data, hostShots };
  }
  const local = await loadLocalDuetRecord(inviteId);
  if (!local) return null;
  return local;
}

export async function completeDuetInvite(
  inviteId: string,
  mergedShots: Blob[],
  shareApiBaseUrl?: string
): Promise<void> {
  if (shareApiBaseUrl) {
    const mergedDataUrls = await Promise.all(mergedShots.map(blobToDataUrl));
    const res = await fetch(`${shareApiBaseUrl.replace(/\/$/, '')}/api/duet/${inviteId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mergedShots: mergedDataUrls }),
    });
    if (!res.ok) throw new Error('Failed to upload merged duet');
    return;
  }

  const local = await loadLocalDuetRecord(inviteId);
  if (!local) throw new Error('Duet invite expired or not found');
  await saveLocalDuetRecord({
    ...local,
    mergedShots,
    completed: true,
  });
  broadcastDuetUpdate(inviteId);
}

export function subscribeDuetCompletion(
  inviteId: string,
  shareApiBaseUrl: string | undefined,
  onComplete: (mergedShots: Blob[]) => void
): () => void {
  let stopped = false;

  const checkLocal = async () => {
    const rec = await loadLocalDuetRecord(inviteId);
    if (!stopped && rec?.completed && rec.mergedShots?.length) {
      stopped = true;
      onComplete(rec.mergedShots);
    }
  };

  let bc: BroadcastChannel | null = null;
  if (!shareApiBaseUrl && typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (e) => {
      if (e.data?.type === 'duet-completed' && e.data?.inviteId === inviteId) {
        void checkLocal();
      }
    };
  }

  const timer = window.setInterval(async () => {
    if (stopped) return;
    if (shareApiBaseUrl) {
      try {
        const res = await fetch(`${shareApiBaseUrl.replace(/\/$/, '')}/api/duet/${inviteId}/status`);
        if (res.ok) {
          const data = (await res.json()) as { completed: boolean; mergedShotUrls?: string[] };
          if (data.completed && data.mergedShotUrls?.length) {
            const blobs = await Promise.all(data.mergedShotUrls.map((u) => fetch(u).then((r) => r.blob())));
            if (!stopped) {
              stopped = true;
              onComplete(blobs);
            }
          }
        }
      } catch {
        // ignore transient polling failure
      }
    } else {
      await checkLocal();
    }
  }, 1500);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    bc?.close();
  };
}
