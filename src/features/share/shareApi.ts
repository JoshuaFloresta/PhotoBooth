import { nanoid } from 'nanoid';
import QRCode from 'qrcode';
import {
  deleteLocalShareRecord,
  loadLocalShareRecord,
  saveLocalShareRecord,
} from '../../lib/storage';

export async function makeShareQR(url: string): Promise<{ url: string; dataUrl: string }> {
  const dataUrl = await QRCode.toDataURL(url, {
    margin: 2,
    width: 512,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#14121a',
      light: '#ffffff',
    },
  });
  return { url, dataUrl };
}

export interface CreatedShare {
  id: string;
  url: string;
  deleteToken: string;
  expiresAt: number;
  isLocalOnly: boolean;
}

export async function createShareSession(params: {
  sheetBlob: Blob;
  videoBlob?: Blob;
  ttlHours: number;
  eventTitle?: string;
  shareApiBaseUrl?: string;
}): Promise<CreatedShare> {
  const ttlMs = Math.max(1, params.ttlHours) * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;

  if (params.shareApiBaseUrl) {
    const base = params.shareApiBaseUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ttlHours: params.ttlHours,
        hasVideo: Boolean(params.videoBlob),
        eventTitle: params.eventTitle,
      }),
    });
    if (!res.ok) throw new Error('Failed to create share upload slot');
    const data = (await res.json()) as {
      id: string;
      deleteToken: string;
      expiresAt: number;
      uploadUrls: { sheet: string; video?: string };
    };

    const putSheet = await fetch(data.uploadUrls.sheet, {
      method: 'PUT',
      headers: { 'Content-Type': params.sheetBlob.type || 'image/png' },
      body: params.sheetBlob,
    });
    if (!putSheet.ok) throw new Error('Failed to upload photostrip');

    if (params.videoBlob && data.uploadUrls.video) {
      await fetch(data.uploadUrls.video, {
        method: 'PUT',
        headers: { 'Content-Type': params.videoBlob.type || 'video/webm' },
        body: params.videoBlob,
      });
    }

    return {
      id: data.id,
      url: `${window.location.origin}/?s=${data.id}`,
      deleteToken: data.deleteToken,
      expiresAt: data.expiresAt,
      isLocalOnly: false,
    };
  }

  // Local-only mode fallback (stored in browser IndexedDB)
  const id = nanoid(12);
  const deleteToken = nanoid(16);
  await saveLocalShareRecord({
    id,
    createdAt: Date.now(),
    expiresAt,
    deleteToken,
    eventTitle: params.eventTitle,
    sheetBlob: params.sheetBlob,
    videoBlob: params.videoBlob,
  });

  return {
    id,
    url: `${window.location.origin}/?s=${id}`,
    deleteToken,
    expiresAt,
    isLocalOnly: true,
  };
}

export async function fetchSharedSession(id: string, shareApiBaseUrl?: string) {
  if (shareApiBaseUrl) {
    const base = shareApiBaseUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/api/sessions/${id}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id: string;
      expiresAt: number;
      eventTitle?: string;
      sheetUrl: string;
      videoUrl?: string;
    };
    return {
      ...data,
      isLocalOnly: false,
    };
  }

  const local = await loadLocalShareRecord(id);
  if (!local) return null;
  return {
    id: local.id,
    expiresAt: local.expiresAt,
    eventTitle: local.eventTitle,
    sheetBlob: local.sheetBlob,
    videoBlob: local.videoBlob,
    isLocalOnly: true,
  };
}

export async function deleteSharedSession(
  id: string,
  deleteToken: string,
  shareApiBaseUrl?: string
): Promise<void> {
  if (shareApiBaseUrl) {
    const base = shareApiBaseUrl.replace(/\/$/, '');
    const res = await fetch(`${base}/api/sessions/${id}`, {
      method: 'DELETE',
      headers: { 'X-Delete-Token': deleteToken },
    });
    if (!res.ok) throw new Error('Could not delete shared session');
    return;
  }
  await deleteLocalShareRecord(id);
}
