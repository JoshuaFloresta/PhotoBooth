/**
 * Captures a frame from the live <video> element, cover-cropped to the target aspect ratio,
 * optionally mirrored horizontally (§5.1).
 * Notice: DOM overlays (ReferenceOverlay, lyric banners, countdown) are NEVER drawn here.
 */
export function grabFrame(
  video: HTMLVideoElement,
  o: { aspect: number; mirror: boolean }
): HTMLCanvasElement {
  const vw = video.videoWidth || 960;
  const vh = video.videoHeight || 720;

  let sw = vw;
  let sh = vw / o.aspect;
  if (sh > vh) {
    sh = vh;
    sw = vh * o.aspect;
  }
  const sx = (vw - sw) / 2;
  const sy = (vh - sh) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(sw));
  canvas.height = Math.max(2, Math.round(sh));
  const ctx = canvas.getContext('2d')!;

  if (o.mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}
