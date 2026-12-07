import { jsPDF } from 'jspdf';
import { zipSync } from 'fflate';
import { canWebShareFiles } from '../../lib/device';

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function shareOrDownload(blob: Blob, filename: string, title = 'My photobooth strip') {
  const file = new File([blob], filename, { type: blob.type || 'image/png' });
  if (canWebShareFiles([file])) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared' as const;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled' as const;
      }
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded' as const;
}

export function buildPdfBlob(
  canvas: HTMLCanvasElement,
  paper: { w: number; h: number; unit: 'in' | 'mm' }
): Blob {
  const orientation = paper.w > paper.h ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: paper.unit,
    format: [paper.w, paper.h],
    compress: true,
  });
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  doc.addImage(dataUrl, 'JPEG', 0, 0, paper.w, paper.h, undefined, 'FAST');
  return doc.output('blob');
}

export async function exportShotsZip(shots: Blob[], prefix = 'photobooth-shots'): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {};
  for (let i = 0; i < shots.length; i++) {
    const buf = await shots[i].arrayBuffer();
    entries[`${prefix}-shot-${i + 1}.png`] = new Uint8Array(buf);
  }
  const zipped = zipSync(entries, { level: 0 });
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy.buffer], { type: 'application/zip' });
}
