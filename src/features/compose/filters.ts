export interface FilterDef {
  id: string;
  name: string;
  badge: string;
  cssPreview: string;
}

export const FILTERS: FilterDef[] = [
  { id: 'none', name: 'Original', badge: 'RAW', cssPreview: 'none' },
  { id: 'bw', name: 'Classic B&W', badge: 'MONO', cssPreview: 'grayscale(1) contrast(1.18)' },
  { id: 'film', name: 'Film 400', badge: '35MM', cssPreview: 'contrast(1.08) saturate(0.88) sepia(0.18)' },
  { id: 'warm', name: 'Golden Warm', badge: 'SUN', cssPreview: 'saturate(1.16) sepia(0.22) brightness(1.04)' },
  { id: 'cool', name: 'Ice Chrome', badge: 'ICE', cssPreview: 'saturate(0.92) contrast(1.08) hue-rotate(8deg) brightness(1.03)' },
  { id: 'y2k', name: 'Digicam Y2K', badge: 'CCD', cssPreview: 'contrast(1.24) saturate(1.28) brightness(1.08)' },
  { id: 'softglow', name: 'Soft Glow', badge: 'HALO', cssPreview: 'brightness(1.09) contrast(0.94) saturate(1.08)' },
];

export function getFilterDef(id: string): FilterDef {
  return FILTERS.find((f) => f.id === id) ?? FILTERS[0];
}

export function buildPreviewCssFilter(filterId: string, intensity = 100): string {
  if (filterId === 'none' || intensity <= 0) return 'none';
  const t = Math.max(0, Math.min(1, intensity / 100));
  switch (filterId) {
    case 'bw':
      return `grayscale(${t}) contrast(${1 + 0.18 * t})`;
    case 'film':
      return `contrast(${1 + 0.08 * t}) saturate(${1 - 0.12 * t}) sepia(${0.18 * t})`;
    case 'warm':
      return `saturate(${1 + 0.16 * t}) sepia(${0.22 * t}) brightness(${1 + 0.04 * t})`;
    case 'cool':
      return `saturate(${1 - 0.08 * t}) contrast(${1 + 0.08 * t}) brightness(${1 + 0.03 * t})`;
    case 'y2k':
      return `contrast(${1 + 0.24 * t}) saturate(${1 + 0.28 * t}) brightness(${1 + 0.08 * t})`;
    case 'softglow':
      return `brightness(${1 + 0.09 * t}) contrast(${1 - 0.06 * t}) saturate(${1 + 0.08 * t})`;
    default:
      return 'none';
  }
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

/**
 * Per-pixel Canvas 2D filter + film grain pipeline.
 * Avoids ctx.filter so Safari iOS/macOS renders identically to Chrome/Firefox (§5.1).
 */
export function applyFilterAndGrainToCanvas(
  canvas: HTMLCanvasElement,
  filterId: string,
  intensity = 100,
  grain = 0
): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  const t = Math.max(0, Math.min(1, intensity / 100));
  const gAmount = Math.max(0, Math.min(1, grain / 100));
  if ((filterId === 'none' || t === 0) && gAmount === 0) {
    return canvas;
  }

  // Optional subtle glow pass for softglow
  if (filterId === 'softglow' && t > 0) {
    const glow = document.createElement('canvas');
    glow.width = canvas.width;
    glow.height = canvas.height;
    const gctx = glow.getContext('2d');
    if (gctx) {
      gctx.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.24 * t;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(glow, 0, 0);
      ctx.restore();
    }
  }

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  const grainAmp = gAmount * 36;

  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i];
    const g0 = data[i + 1];
    const b0 = data[i + 2];

    let r = r0;
    let g = g0;
    let b = b0;

    if (filterId !== 'none' && t > 0) {
      switch (filterId) {
        case 'bw': {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const c = (lum - 128) * 1.2 + 128;
          r = c;
          g = c;
          b = c;
          break;
        }
        case 'film': {
          // Lifted shadows, slightly warm highlights, muted saturation
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = r * 0.9 + lum * 0.1 + 10;
          g = g * 0.9 + lum * 0.1 + 5;
          b = b * 0.84 + lum * 0.16 - 4;
          r = (r - 128) * 1.08 + 132;
          g = (g - 128) * 1.08 + 130;
          b = (b - 128) * 1.06 + 128;
          break;
        }
        case 'warm': {
          r = r * 1.08 + 12;
          g = g * 1.02 + 4;
          b = b * 0.88 - 4;
          break;
        }
        case 'cool': {
          r = r * 0.92 - 2;
          g = g * 1.01 + 3;
          b = b * 1.12 + 10;
          break;
        }
        case 'y2k': {
          // Punchy flash-blown CCD look: higher contrast + vibrant color + bright midtones
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = lum + (r - lum) * 1.3;
          g = lum + (g - lum) * 1.28;
          b = lum + (b - lum) * 1.32;
          r = (r - 128) * 1.22 + 138;
          g = (g - 128) * 1.22 + 136;
          b = (b - 128) * 1.22 + 140;
          break;
        }
        case 'softglow': {
          r = r * 1.05 + 8;
          g = g * 1.04 + 7;
          b = b * 1.05 + 9;
          break;
        }
      }

      r = r0 + (r - r0) * t;
      g = g0 + (g - g0) * t;
      b = b0 + (b - b0) * t;
    }

    if (grainAmp > 0) {
      const n = (Math.random() - 0.5) * grainAmp;
      r += n;
      g += n;
      b += n;
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}
