import type { LayoutKind, Preset } from '../../lib/types';

export interface PaperSizeOption {
  id: string;
  label: string;
  w: number;
  h: number;
  unit: 'in' | 'mm';
}

export const PAPER_SIZES: PaperSizeOption[] = [
  { id: '2x6', label: '2×6 in (Strip)', w: 2, h: 6, unit: 'in' },
  { id: '4x6', label: '4×6 in (Postcard)', w: 4, h: 6, unit: 'in' },
  { id: '5x7', label: '5×7 in', w: 5, h: 7, unit: 'in' },
  { id: 'photocard', label: '55×85 mm (Photocard)', w: 55, h: 85, unit: 'mm' },
  { id: 'a6', label: 'A6 (105×148 mm)', w: 105, h: 148, unit: 'mm' },
  { id: 'a4', label: 'A4 (210×297 mm)', w: 210, h: 297, unit: 'mm' },
];

export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function paperToPixels(
  paper: { w: number; h: number; unit: 'in' | 'mm' },
  dpi = 300
): { w: number; h: number } {
  const factor = paper.unit === 'in' ? dpi : dpi / 25.4;
  return {
    w: Math.max(120, Math.round(paper.w * factor)),
    h: Math.max(120, Math.round(paper.h * factor)),
  };
}

export function getCaptureAspect(preset: Preset): number {
  const { kind, shots, paper } = preset.layout;
  const dim = paperToPixels(paper, 100);
  const pad = preset.layout.padding;
  const gap = preset.layout.gap;
  const captionH = Math.round(dim.h * 0.11);

  if (kind === 'polaroid') return 1;
  if (kind === 'photocard') return 0.72;
  if (kind === 'single') {
    const aw = Math.max(10, dim.w - pad * 2);
    const ah = Math.max(10, dim.h - pad * 2 - captionH);
    return aw / ah;
  }
  if (kind === 'grid') {
    const cols = shots <= 2 ? 1 : 2;
    const rows = Math.ceil(shots / cols);
    const aw = (dim.w - pad * 2 - gap * (cols - 1)) / cols;
    const ah = (dim.h - pad * 2 - captionH - gap * (rows - 1)) / rows;
    return aw / ah;
  }
  // strip or duet
  const aw = dim.w - pad * 2;
  const ah = (dim.h - pad * 2 - captionH - gap * (shots - 1)) / Math.max(1, shots);
  return Math.max(0.55, Math.min(1.8, aw / ah));
}

export function computeLayoutSlots(
  kind: LayoutKind,
  shotsCount: number,
  sheetW: number,
  sheetH: number,
  paddingRatio: number,
  gapRatio: number,
  hasCaptionOrStamp: boolean
): { slots: SlotRect[]; footerTop: number } {
  const pad = Math.round(sheetW * paddingRatio);
  const gap = Math.round(sheetW * gapRatio);
  const footerH =
    kind === 'polaroid'
      ? Math.round(sheetH * 0.19)
      : hasCaptionOrStamp
        ? Math.round(sheetH * 0.1)
        : Math.round(sheetH * 0.06);

  const availW = Math.max(40, sheetW - pad * 2);
  const availH = Math.max(40, sheetH - pad * 2 - footerH);
  const count = Math.max(1, Math.min(6, shotsCount));
  const slots: SlotRect[] = [];

  if (kind === 'single' || kind === 'polaroid' || kind === 'photocard') {
    const side = kind === 'polaroid' ? Math.min(availW, availH) : availW;
    const slotW = side;
    const slotH = kind === 'polaroid' ? side : availH;
    const offsetX = pad + (availW - slotW) / 2;
    const offsetY = pad + (availH - slotH) / 2;
    slots.push({ x: offsetX, y: offsetY, w: slotW, h: slotH });
  } else if (kind === 'grid') {
    const cols = count <= 2 ? 1 : 2;
    const rows = Math.ceil(count / cols);
    const cellW = (availW - gap * (cols - 1)) / cols;
    const cellH = (availH - gap * (rows - 1)) / rows;
    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      slots.push({
        x: pad + col * (cellW + gap),
        y: pad + row * (cellH + gap),
        w: cellW,
        h: cellH,
      });
    }
  } else {
    // strip or duet (vertical cuts)
    const cellW = availW;
    const cellH = (availH - gap * (count - 1)) / count;
    for (let i = 0; i < count; i++) {
      slots.push({
        x: pad,
        y: pad + i * (cellH + gap),
        w: cellW,
        h: cellH,
      });
    }
  }

  return {
    slots,
    footerTop: sheetH - footerH - Math.round(pad * 0.35),
  };
}
