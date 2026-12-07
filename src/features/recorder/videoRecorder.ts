export function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const options = [
    'video/mp4;codecs=avc1',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  return options.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

export interface ActiveRecording {
  stop: () => Promise<Blob>;
  mimeType: string;
}

export function startRecording(
  stream: MediaStream,
  options?: { maxDurationMs?: number; onMaxReached?: () => void }
): ActiveRecording | null {
  if (typeof MediaRecorder === 'undefined') return null;

  const chunks: BlobPart[] = [];
  const mimeType = pickMime();
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(
      stream,
      mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined
    );
  } catch {
    rec = new MediaRecorder(stream);
  }

  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  let stopped = false;
  const maxMs = options?.maxDurationMs ?? 120_000;
  const maxTimer = window.setTimeout(() => {
    if (!stopped && rec.state === 'recording') {
      options?.onMaxReached?.();
    }
  }, maxMs);

  rec.start(1000);

  return {
    mimeType: rec.mimeType || mimeType || 'video/webm',
    stop: () =>
      new Promise<Blob>((resolve) => {
        window.clearTimeout(maxTimer);
        if (stopped || rec.state === 'inactive') {
          resolve(new Blob(chunks, { type: rec.mimeType || mimeType || 'video/webm' }));
          return;
        }
        stopped = true;
        rec.onstop = () => {
          resolve(new Blob(chunks, { type: rec.mimeType || mimeType || 'video/webm' }));
        };
        rec.stop();
      }),
  };
}
