import { buildPdfBlob, downloadBlob } from '../export/exportUtils';

export function injectPrintPageRule(paper: { w: number; h: number; unit: 'in' | 'mm' }) {
  let styleEl = document.getElementById('pb-page-rule') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'pb-page-rule';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@page { size: ${paper.w}${paper.unit} ${paper.h}${paper.unit}; margin: 0; }`;
}

export async function printSheet(
  dataUrl: string,
  paper: { w: number; h: number; unit: 'in' | 'mm' }
) {
  injectPrintPageRule(paper);
  const el = document.getElementById('print-sheet') as HTMLImageElement | null;
  if (!el) {
    window.print();
    return;
  }
  el.src = dataUrl;
  try {
    await el.decode();
  } catch {
    // proceed even if decode rejects
  }
  window.print();
}

export function printViaPdfFallback(
  canvas: HTMLCanvasElement,
  paper: { w: number; h: number; unit: 'in' | 'mm' },
  filename = 'photobooth-print.pdf'
) {
  const pdfBlob = buildPdfBlob(canvas, paper);
  const url = URL.createObjectURL(pdfBlob);
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    downloadBlob(pdfBlob, filename);
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
