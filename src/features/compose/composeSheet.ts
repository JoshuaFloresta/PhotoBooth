import type { Preset, SeamStyle } from '../../lib/types';
import { applyFilterAndGrainToCanvas } from './filters';
import { drawFrameBackground, getFrameDef } from './frames';
import { computeLayoutSlots, paperToPixels } from './layouts';
import { loadStickerImage } from './stickers';

export interface ComposeOptions {
  scale?: number; // 1 = full 300 DPI, 0.35 = preview
  dpi?: number;
  paperOverride?: { w: number; h: number; unit: 'in' | 'mm' };
  skipStickers?: boolean;
}

async function sourceToBitmap(src: Blob | HTMLCanvasElement | string): Promise<CanvasImageSource> {
  if (src instanceof HTMLCanvasElement) return src;
  if (typeof src === 'string') {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  }
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(src);
    } catch {
      // Fallback below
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

function getSourceDims(source: CanvasImageSource): { w: number; h: number } {
  if (source instanceof HTMLCanvasElement) return { w: source.width, h: source.height };
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    return { w: source.width, h: source.height };
  }
  if (source instanceof HTMLImageElement) {
    return { w: source.naturalWidth || source.width, h: source.naturalHeight || source.height };
  }
  return { w: 800, h: 600 };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const { w: sw0, h: sh0 } = getSourceDims(source);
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
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawContainImage(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  bgColor = '#ffffff'
) {
  const { w: sw0, h: sh0 } = getSourceDims(source);
  if (!sw0 || !sh0) return;
  ctx.fillStyle = bgColor;
  ctx.fillRect(dx, dy, dw, dh);
  const scale = Math.min(dw / sw0, dh / sh0);
  const w = sw0 * scale;
  const h = sh0 * scale;
  const x = dx + (dw - w) / 2;
  const y = dy + (dh - h) / 2;
  ctx.drawImage(source, 0, 0, sw0, sh0, x, y, w, h);
}

function drawDuetSeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seam: SeamStyle
) {
  if (seam === 'clean') return;
  const midX = x + w / 2;
  ctx.save();
  if (seam === 'line') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, w * 0.008);
    ctx.beginPath();
    ctx.moveTo(midX, y);
    ctx.lineTo(midX, y + h);
    ctx.stroke();
  } else if (seam === 'zigzag') {
    const step = Math.max(12, h / 14);
    const amp = Math.max(5, w * 0.018);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, w * 0.007);
    ctx.beginPath();
    ctx.moveTo(midX, y);
    for (let py = y, idx = 0; py <= y + h; py += step, idx++) {
      ctx.lineTo(midX + (idx % 2 === 0 ? amp : -amp), Math.min(y + h, py));
    }
    ctx.stroke();
  } else if (seam === 'torn') {
    const step = Math.max(8, h / 22);
    ctx.fillStyle = '#fff6e9';
    ctx.beginPath();
    ctx.moveTo(midX - 5, y);
    for (let py = y; py <= y + h; py += step) {
      const jitter = Math.sin(py * 0.35) * 4;
      ctx.lineTo(midX + jitter + 4, py);
    }
    for (let py = y + h; py >= y; py -= step) {
      const jitter = Math.cos(py * 0.42) * 4;
      ctx.lineTo(midX + jitter - 4, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (seam === 'heart') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(2, w * 0.006);
    ctx.beginPath();
    ctx.moveTo(midX, y);
    ctx.lineTo(midX, y + h);
    ctx.stroke();

    const size = Math.max(16, Math.min(w, h) * 0.14);
    const cy = y + h / 2;
    ctx.fillStyle = '#111111';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, size * 0.12);
    ctx.beginPath();
    ctx.moveTo(midX, cy + size * 0.45);
    ctx.bezierCurveTo(midX - size * 0.7, cy + size * 0.05, midX - size * 0.65, cy - size * 0.55, midX, cy - size * 0.2);
    ctx.bezierCurveTo(midX + size * 0.65, cy - size * 0.55, midX + size * 0.7, cy + size * 0.05, midX, cy + size * 0.45);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function formatDateStamp(date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `'${yy} ${mm} ${dd}`;
}

async function renderSinglePanel(
  preset: Preset,
  sources: CanvasImageSource[],
  panelW: number,
  panelH: number,
  skipStickers = false
): Promise<HTMLCanvasElement> {
  const panel = document.createElement('canvas');
  panel.width = panelW;
  panel.height = panelH;
  const ctx = panel.getContext('2d')!;

  const frame = getFrameDef(preset.look.frameId);
  drawFrameBackground(ctx, panelW, panelH, frame, preset.look.background);

  const hasCaptionOrStamp = Boolean(preset.look.caption.text.trim() || preset.look.caption.dateStamp);
  const paddingRatio = Math.max(0.03, Math.min(0.14, preset.layout.padding / 400));
  const gapRatio = Math.max(0.015, Math.min(0.08, preset.layout.gap / 400));

  const { slots, footerTop } = computeLayoutSlots(
    preset.layout.kind,
    preset.layout.shots,
    panelW,
    panelH,
    paddingRatio,
    gapRatio,
    hasCaptionOrStamp
  );

  const useContain =
    (preset.layout.imageFit ?? (preset.layout.kind === 'duet' ? 'contain' : 'cover')) === 'contain';
  const slotBgColor = frame.backgroundType === 'color' ? frame.backgroundValue : '#ffffff';

  // Render each photo slot through offscreen canvas for cross-browser filter + grain
  const slotRadius = Math.max(0, Math.round((preset.layout.radius / 200) * panelW * 0.5));
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const src = sources[i % Math.max(1, sources.length)];
    if (!src) continue;

    const slotCanvas = document.createElement('canvas');
    slotCanvas.width = Math.max(2, Math.round(slot.w));
    slotCanvas.height = Math.max(2, Math.round(slot.h));
    const sctx = slotCanvas.getContext('2d')!;
    if (useContain) {
      drawContainImage(sctx, src, 0, 0, slotCanvas.width, slotCanvas.height, slotBgColor);
    } else {
      drawCoverImage(sctx, src, 0, 0, slotCanvas.width, slotCanvas.height);
    }

    applyFilterAndGrainToCanvas(
      slotCanvas,
      preset.look.filterId,
      preset.look.intensity,
      preset.look.grain
    );

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(slot.x, slot.y, slot.w, slot.h, slotRadius);
    ctx.clip();
    ctx.drawImage(slotCanvas, slot.x, slot.y, slot.w, slot.h);

    if (preset.layout.kind === 'duet') {
      drawDuetSeam(ctx, slot.x, slot.y, slot.w, slot.h, preset.layout.duetSeam ?? 'clean');
    }

    if (preset.look.caption.dateStamp) {
      const stampFontSize = Math.max(10, Math.round(slot.w * 0.055));
      ctx.font = `700 ${stampFontSize}px "DotGothic16", monospace`;
      ctx.fillStyle = '#ff7b1c';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 4;
      ctx.textAlign = 'right';
      ctx.fillText(formatDateStamp(), slot.x + slot.w - stampFontSize * 0.5, slot.y + slot.h - stampFontSize * 0.5);
    }
    ctx.restore();

    if (frame.borderColor) {
      ctx.save();
      ctx.strokeStyle = frame.borderColor;
      ctx.lineWidth = Math.max(1, Math.round(panelW * 0.004));
      ctx.beginPath();
      ctx.roundRect(slot.x, slot.y, slot.w, slot.h, slotRadius);
      ctx.stroke();
      ctx.restore();
    }
  }

  const hasDuetNames = Boolean(
    preset.layout.kind === 'duet' &&
      preset.layout.duetNames &&
      (preset.layout.duetNames[0]?.trim() || preset.layout.duetNames[1]?.trim())
  );

  // Draw duet names if applicable
  if (hasDuetNames && preset.layout.duetNames) {
    const [leftName, rightName] = preset.layout.duetNames;
    const labelFontSize = Math.max(10, Math.round(panelW * 0.028));
    ctx.save();
    ctx.font = `700 ${labelFontSize}px "Syne", sans-serif`;
    ctx.fillStyle = preset.look.caption.color || frame.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelY = footerTop + Math.round(panelH * 0.01);
    if (leftName?.trim()) ctx.fillText(leftName.trim(), panelW * 0.27, labelY, panelW * 0.42);
    if (rightName?.trim()) ctx.fillText(rightName.trim(), panelW * 0.73, labelY, panelW * 0.42);
    ctx.restore();
  }

  // Draw caption text
  if (preset.look.caption.text.trim()) {
    const fontFamily =
      preset.look.caption.font === 'Caveat'
        ? '"Caveat", cursive'
        : preset.look.caption.font === 'DotGothic16'
          ? '"DotGothic16", monospace'
          : preset.look.caption.font === 'Syne'
            ? '"Syne", sans-serif'
            : '"DM Sans", sans-serif';
    const fontSize = Math.max(12, Math.round(panelW * (preset.look.caption.font === 'Caveat' ? 0.075 : 0.042)));
    ctx.save();
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = preset.look.caption.color || frame.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const captionY = hasDuetNames
      ? footerTop + Math.round(panelH * 0.058)
      : footerTop + (panelH - footerTop) * 0.46;
    ctx.fillText(preset.look.caption.text.trim(), panelW / 2, captionY, panelW * 0.88);
    ctx.restore();
  }

  // Render placed stickers
  if (!skipStickers) {
    for (const st of preset.look.stickers) {
      const img = await loadStickerImage(st.id);
      if (!img) continue;
      const baseSize = panelW * 0.16 * st.scale;
      ctx.save();
      ctx.translate(st.x * panelW, st.y * panelH);
      ctx.rotate((st.rotate * Math.PI) / 180);
      ctx.drawImage(img, -baseSize / 2, -baseSize / 2, baseSize, baseSize);
      ctx.restore();
    }
  }

  return panel;
}

export async function composeSheet(
  preset: Preset,
  photos: Array<Blob | HTMLCanvasElement | string>,
  options: ComposeOptions = {}
): Promise<HTMLCanvasElement> {
  const dpi = options.dpi ?? 300;
  const scale = options.scale ?? 1;
  const paper = options.paperOverride ?? preset.layout.paper;

  const isDuplicateStrip =
    Boolean(preset.layout.duplicateForCutting) &&
    preset.layout.kind === 'strip' &&
    paper.w === 2 &&
    paper.h === 6 &&
    paper.unit === 'in' &&
    !options.paperOverride;

  const targetPaper = isDuplicateStrip ? { w: 4, h: 6, unit: 'in' as const } : paper;
  const fullDim = paperToPixels(targetPaper, dpi);
  const outW = Math.max(120, Math.round(fullDim.w * scale));
  const outH = Math.max(120, Math.round(fullDim.h * scale));

  const sources = await Promise.all(photos.map(sourceToBitmap));
  try {
    if (isDuplicateStrip) {
      const halfW = Math.floor(outW / 2);
      const singleStrip = await renderSinglePanel(
        preset,
        sources,
        halfW,
        outH,
        Boolean(options.skipStickers)
      );
      const sheet = document.createElement('canvas');
      sheet.width = outW;
      sheet.height = outH;
      const ctx = sheet.getContext('2d')!;
      ctx.drawImage(singleStrip, 0, 0, halfW, outH);
      ctx.drawImage(singleStrip, halfW, 0, outW - halfW, outH);

      // Subtle dashed cut guide down the center
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 18, 26, 0.25)';
      ctx.lineWidth = Math.max(1, outW * 0.002);
      ctx.setLineDash([Math.max(6, outH * 0.01), Math.max(6, outH * 0.01)]);
      ctx.beginPath();
      ctx.moveTo(halfW, 0);
      ctx.lineTo(halfW, outH);
      ctx.stroke();
      ctx.restore();
      return sheet;
    }

    return await renderSinglePanel(preset, sources, outW, outH, Boolean(options.skipStickers));
  } finally {
    sources.forEach((s) => {
      if (typeof ImageBitmap !== 'undefined' && s instanceof ImageBitmap) {
        s.close();
      }
    });
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas to Blob'));
      },
      mime,
      quality
    );
  });
}
