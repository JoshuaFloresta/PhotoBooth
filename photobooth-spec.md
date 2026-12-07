# Trendy Photobooth: Build Spec

> A responsive, installable web photobooth with editable presets, a printer-style animation, print/export, QR sharing, duet (split-frame) photos, lyric-pose prompts, reference-pose pop-ups, flexible timers and video recording.
> Hand this file to a developer or an AI coding assistant as the single source of truth.

---

## 0. How to use this document

1. Read **§2 Feature map** to see where each requirement lives.
2. Build in the order of **§12 Roadmap** (each milestone is shippable).
3. Check yourself against **§13 Definition of done** before calling a feature finished.
4. §14 has a starter prompt you can paste into an AI coding tool.

---

## 1. Product summary

| | |
|---|---|
| **What** | A web-based photobooth that runs on phones, tablets, laptops and event kiosks |
| **Vibe** | Y2K digicam, film strip, sticker-sheet scrapbook, "pose to the lyric" trend |
| **Who** | Friends and couples on their phones; event hosts running a kiosk; content creators |
| **Platforms** | Any modern browser (Chrome, Safari, Firefox, Edge), installable as a PWA |
| **Principles** | Fast to first photo (under 3 taps), big touch targets, works offline except sharing, no account required |

---

## 2. Feature map (your requirements → this spec)

| # | Requirement | Section |
|---|---|---|
| 1 | Default: everything expected from a photobooth | §5.1 |
| 2 | Presets that can be edited | §5.2 |
| 3 | Animation for printing | §5.3 |
| 4 | Print the paper, or export the image and download it | §5.4 |
| 5 | QR code to share the photo taken | §5.5 |
| 6 | Highlight feature: take the left side, invite another person for the other side, plus lyric-based pose prompts | §5.6 |
| 7 | Responsive on all user devices | §5.7 |
| 8 | Add and remove timer | §5.8 |
| 9 | Record a video while taking the photos | §5.9 |
| 10 | Reference photo pop-up to copy a pose before the real shot | §5.10 |

---

## 3. Tech stack

| Concern | Recommendation | Notes |
|---|---|---|
| App | **Vite + React + TypeScript** | Vanilla JS also works; the logic below is framework-agnostic |
| State | Zustand (or Redux Toolkit) | The booth is a state machine (§4) |
| Styling | CSS variables + Tailwind (optional) | Tokens in §9 |
| Camera | `navigator.mediaDevices.getUserMedia` | HTTPS or `localhost` required |
| Capture and compose | Canvas 2D (WebGL optional for filters) | Render final art at 300 DPI |
| Video | `MediaRecorder` | Record the camera stream or `canvas.captureStream()` |
| QR | `qrcode` npm package | Generates a data-URL or SVG |
| PDF fallback | `jspdf` | Exact paper size when `@page` is unreliable |
| GIF / boomerang | `gifenc` or `gif.js` | Optional export |
| Local storage | `idb-keyval` (IndexedDB) | Presets, sessions, uploaded reference photos |
| PWA | `vite-plugin-pwa` | Offline shell, install prompt |
| Backend (for sharing only) | **Option A:** Supabase Storage + Edge Function. **Option B:** Cloudflare Worker + R2 | Only needed for QR share and remote duet |
| IDs | `nanoid(12)` or UUID v4 | Unguessable share links |

If no backend is configured, the app runs in **local-only mode**. QR share and remote duet are hidden, and everything else works.

---

## 4. User flow and state machine

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> PickPreset: tap to start
  PickPreset --> CameraReady: camera permission granted
  CameraReady --> Countdown: shutter (timer on)
  CameraReady --> Capturing: shutter (timer off)
  Countdown --> Capturing: timer reaches 0
  Capturing --> Countdown: more shots left
  Capturing --> Review: all shots taken
  Review --> Countdown: retake one shot
  Review --> Edit: continue
  Edit --> Output: finish
  Output --> Idle: done or auto-reset (kiosk)
```

**Screens:** Attract/Idle → Preset picker → Camera → Review → Edit (frames, stickers, text) → Output (print animation, download, QR) → Reset.

---

## 5. Features

### 5.1 Default photobooth features (the baseline)

Everything a person expects from a photobooth:

- **Live camera preview**, mirrored by default (selfie view), with a toggle for the saved output (mirrored or true).
- **Camera switching** (front/back) and a device picker on desktop.
- **Countdown** with big numerals and a soft tick sound, then **flash** (white overlay fade) and **shutter sound**.
- **Multi-shot sequences** (1, 2, 3, 4 or 6 shots) with an automatic gap between shots.
- **Layouts:** vertical strip (3 or 4 cuts), 2×2 grid, single, polaroid, photocard.
- **Review screen** to retake any single shot or the whole set.
- **Filters** (B&W, film, warm, cool, Y2K digicam, soft glow), intensity slider, and a grain overlay.
- **Frames and backgrounds:** colors, gradients, images, patterns.
- **Stickers and text:** drag, scale, rotate; captions; optional date stamp (orange digicam style).
- **Sound effects** with a mute toggle, and **haptic buzz** on mobile where supported.
- **Attract screen** (kiosk): looping demo plus "Tap to start", with auto-reset after inactivity.
- **Session gallery** to revisit shots from the current session.
- **Permission handling:** friendly screens for "camera blocked", "no camera found" and "camera in use".
- **Settings:** language, sounds, default preset, kiosk mode, PIN-protected admin.

Core capture helper (cover-crop to the target aspect, mirror, filter):

```ts
export function grabFrame(
  video: HTMLVideoElement,
  o: { aspect: number; mirror: boolean; filter?: string }
): HTMLCanvasElement {
  const vw = video.videoWidth, vh = video.videoHeight;
  let sw = vw, sh = vw / o.aspect;
  if (sh > vh) { sh = vh; sw = vh * o.aspect; }
  const sx = (vw - sw) / 2, sy = (vh - sh) / 2;

  const c = document.createElement('canvas');
  c.width = Math.round(sw); c.height = Math.round(sh);
  const ctx = c.getContext('2d')!;
  if (o.filter) ctx.filter = o.filter;          // see note below
  if (o.mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
```

> **Safari note:** `ctx.filter` is not reliable across all Safari versions. Use a small WebGL shader pipeline (or per-pixel fallback) for filters, and confirm this in the test matrix (§11).

Camera start:

```ts
export const startCamera = (facingMode: 'user' | 'environment' = 'user', audio = false) =>
  navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    audio,
  });
```

The `<video>` element needs `playsinline muted autoplay` or iOS Safari will refuse to show the preview inline.

---

### 5.2 Editable presets

A **preset** bundles every decision about how a session looks and behaves, so a host (or a user) can switch the whole vibe with one tap.

**Built-in presets (read-only, but duplicable):**

| Preset | Layout | Look | Notes |
|---|---|---|---|
| Classic Strip | 4-cut vertical, 2×6 in | B&W, white border | The traditional booth |
| Digicam Y2K | 2×2 grid | Flash-blown, orange date stamp | Grain and sparkle stickers |
| Film Roll | 3-cut vertical | Warm film, sprocket-hole frame | |
| Polaroid | Single | Cream border, handwritten caption | |
| Photocard | Single, 55×85 mm | Holo gradient frame | |
| Duet Split | Half-and-half | Seam heart, two names | Uses §5.6 |
| Lyric Pose | 4-cut | Karaoke-style overlay | Uses §5.6 |

**Preset editor UI**

- Tabs: **Layout · Look · Timer · Poses · Lyrics · Share**
- **Live preview** using sample photos, updated on every change
- Actions: **Duplicate, Rename, Reset to default, Delete** (custom only)
- **Import/Export JSON** to move presets between devices
- Presets are saved to IndexedDB, versioned (`version: 1`) with a migration function for future schema changes
- A "pin to home" toggle puts favourites first in the picker

**Schema**

```ts
interface Preset {
  id: string;
  name: string;
  version: 1;
  builtIn: boolean;

  layout: {
    kind: 'strip' | 'grid' | 'single' | 'polaroid' | 'photocard' | 'duet';
    shots: number;                                   // 1..6
    paper: { w: number; h: number; unit: 'in' | 'mm' };
    padding: number; gap: number; radius: number;
    duplicateForCutting?: boolean;                   // two strips on a 4x6 sheet
  };

  capture: {
    timers: number[];                                // user-editable list, e.g. [3, 5, 10]
    defaultTimer: number;                            // 0 = off
    intervalSec: number;                             // pause between shots
    mirrorPreview: boolean; mirrorOutput: boolean;
    flash: boolean; sound: boolean;
    recordVideo: boolean;
  };

  look: {
    filterId: string; intensity: number; grain: number;
    frameId: string;
    background: { type: 'color' | 'gradient' | 'image'; value: string };
    stickers: Array<{ id: string; x: number; y: number; scale: number; rotate: number }>;
    caption: { text: string; font: string; color: string; dateStamp: boolean };
  };

  poses: {
    mode: 'off' | 'pip' | 'ghost';                   // see §5.10
    referenceIds: string[];
    perShot: Record<number, string>;                 // shot index -> reference id
  };

  lyrics?: LyricTrack;                               // see §5.6

  share: { qr: boolean; ttlHours: number; includeVideo: boolean };
}
```

---

### 5.3 Printing animation

When the user taps **Print**, show a printer that feeds out the finished paper. It sells the "real booth" feeling and masks the time it takes to render the final image.

**Sequence (about 4 to 6 s):**

1. Printer body slides in, the status light blinks, a soft motor hum plays.
2. The paper feeds out of the slot in **stepped increments** (like a real print head), not a smooth slide.
3. At the end: small wobble, "tear" snap, a drop shadow settles.
4. Buttons fade in: **Print · Download · Share QR**.

```html
<div class="printer">
  <div class="slot"></div>
  <div class="tray">                  <!-- overflow hidden: paper is invisible until it feeds out -->
    <img class="paper" src="..." alt="Your photostrip" />
  </div>
</div>
```

```css
.printer { width: min(90vw, 420px); margin-inline: auto; }
.slot {
  height: 18px; border-radius: 9px; background: #14121a;
  box-shadow: inset 0 4px 8px #000; position: relative; z-index: 2;
}
.tray { overflow: hidden; margin-top: -9px; padding: 0 8%; }
.paper {
  width: 100%; display: block;
  transform: translateY(-100%);
  animation: feed 4.8s steps(28, end) forwards, settle .5s 4.8s ease-out forwards;
  filter: drop-shadow(0 8px 12px rgba(0,0,0,.25));
}
@keyframes feed   { to { transform: translateY(0); } }
@keyframes settle { 0%{transform:translateY(0) rotate(0)} 40%{transform:translateY(4px) rotate(-1deg)}
                    100%{transform:translateY(0) rotate(0)} }

@media (prefers-reduced-motion: reduce) {
  .paper { animation: none; transform: none; }       /* show the result immediately */
}
```

Requirements:

- Respect `prefers-reduced-motion`.
- Offer a **Skip** button.
- Sound is optional and off if the device is muted.
- Render the final image **in parallel** with the animation; the buttons stay disabled until the render promise resolves.

---

### 5.4 Print the paper, or export and download

**Render pipeline**

- Compose the final sheet on a canvas at **300 DPI** (a 2×6 in strip is 600×1800 px; a 4×6 in sheet is 1200×1800 px).
- A single `composeSheet(preset, photos, { scale })` function feeds every output: preview, print, PNG, JPEG, PDF.

**Print**

```css
/* Inject @page dynamically from preset.layout.paper */
@page { size: 2in 6in; margin: 0; }

@media print {
  body * { visibility: hidden; }
  #print-sheet, #print-sheet * { visibility: visible; }
  #print-sheet { position: fixed; inset: 0; width: 100%; height: 100%; }
}
```

```ts
function printSheet(dataUrl: string) {
  const el = document.getElementById('print-sheet') as HTMLImageElement;
  el.src = dataUrl;
  el.decode().then(() => window.print());
}
```

- **Duplicate for cutting:** when `duplicateForCutting` is on, place two identical 2×6 strips side by side on a 4×6 sheet. This is how most photo printers produce booth strips.
- **Fallback:** where `@page size` is ignored (some Safari versions), generate a PDF with `jspdf` at the exact paper size and open it for printing.
- Show a **paper-size picker**: 2×6, 4×6, 5×7, A6, A4, plus custom.

**Export and download**

| Format | Use | How |
|---|---|---|
| PNG | Lossless | `canvas.toBlob(cb, 'image/png')` |
| JPEG | Smaller (quality 0.92) | `canvas.toBlob(cb, 'image/jpeg', 0.92)` |
| PDF | Print shops | `jspdf` at exact paper size |
| Individual shots | Zip or multi-download | `fflate` or sequential downloads |
| GIF / boomerang | Socials (optional) | `gifenc` |
| Session video | See §5.9 | MediaRecorder blob |

```ts
export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;                       // e.g. photobooth-2026-12-07.png
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
```

**Mobile save tip:** on iOS and Android, prefer the Web Share API with files so users get "Save Image" and can drop the photo into their gallery:

```ts
if (navigator.canShare?.({ files: [file] })) {
  await navigator.share({ files: [file], title: 'My photobooth strip' });
} else {
  download(blob, file.name);               // desktop fallback
}
```

---

### 5.5 QR code sharing

**Flow**

1. User taps **Share**.
2. Client requests an upload slot: `POST /api/sessions` returns `{ id, uploadUrls }`.
3. Client uploads the strip image (and the video if enabled) to storage.
4. Client builds `https://<your-domain>/s/<id>` and renders a QR.
5. Scanning opens a **share page** where the person can view and download the photo and video.

```ts
import QRCode from 'qrcode';

export async function makeShareQR(id: string) {
  const url = `${location.origin}/s/${id}`;
  return {
    url,
    dataUrl: await QRCode.toDataURL(url, { margin: 1, width: 512, errorCorrectionLevel: 'M' }),
  };
}
```

**Share page (`/s/:id`)**

- Mobile-first, shows the photo (and video) with big **Download** and **Share** buttons.
- Shows an **expiry notice** ("available for 24 hours") and a **Delete now** button.
- Optional branding for event hosts (logo, event name).

**Rules**

- Default **TTL: 24 h** (preset-configurable), then auto-delete via a storage lifecycle rule.
- IDs must be unguessable (12+ chars, random).
- Show the QR **large and high-contrast**, with a copy-link fallback.
- The QR screen must work even if the user hasn't signed in anywhere. No accounts.

---

### 5.6 Highlight feature: Duet (split frame) and Lyric Pose

> *Interpretation used in this spec:* one person takes the **left half** of the frame, then **invites another person** to take the **right half**, and the two halves are merged into one photo. A lyric line can drive the pose for each shot. If you meant something different by "highlight", only this section needs to change.

#### A. Duet / Split Frame

Each person is captured at the **half-frame aspect**: `(frameWidth / 2) : frameHeight`. The camera preview is masked to that half so the person frames themselves correctly.

**Mode 1: Same device (hand over)**

1. Person A sees a half-width preview on the **left** and takes their shot.
2. The left half stays on screen as a **ghost/solid** image.
3. The camera preview moves to the **right** half; Person B steps in and takes their shot.
4. The halves are merged.

**Mode 2: Remote invite**

1. Person A takes their half and taps **Invite a friend**.
2. The app creates an invite link and QR: `/duet/<inviteId>`.
3. Person B opens it on their own phone and sees A's half as a guide, with their own camera on the right half.
4. B takes their half; the merge happens on B's device and is uploaded.
5. A's screen updates automatically (polling, SSE or Supabase Realtime) and shows the merged photo.

```ts
export function mergeDuet(left: CanvasImageSource, right: CanvasImageSource, out: { w: number; h: number }) {
  const c = document.createElement('canvas');
  c.width = out.w; c.height = out.h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(left,  0,         0, out.w / 2, out.h);
  ctx.drawImage(right, out.w / 2, 0, out.w / 2, out.h);
  // Optional seam styles: thin line, zig-zag, torn paper, heart in the middle
  return c;
}
```

Options: **seam style**, **swap sides**, and **duet over multiple shots** (A and B alternate per shot in a strip).

Invites expire after **30 minutes** by default, and the half-photo is deleted when the invite expires.

#### B. Lyric Pose (the trend)

Show a **lyric line as the pose prompt** for each shot, so people act out the line during the countdown.

```ts
interface LyricCue {
  text: string;            // short line, typed by the user
  poseHint?: string;       // e.g. "hand on heart", "look away dramatic"
  referenceId?: string;    // optional reference photo for this cue (§5.10)
  startMs?: number;        // for audio-synced mode
}

interface LyricTrack {
  title?: string;
  artist?: string;
  bpm?: number;
  audioBlobId?: string;    // user-supplied local audio file, optional
  cues: LyricCue[];
}
```

**Behaviour**

- One cue per shot (cue 1 → shot 1, and so on). The cue is shown in large text over the preview, with a karaoke-style highlight sweeping across it during the countdown.
- **Editor:** add, remove and reorder cues; paste a block of text and split it by line.
- **Audio-synced mode (optional):** the user loads their own audio file; the shutter fires at each cue's `startMs`, or the countdown length is derived from `bpm`.
- **Beat mode:** the countdown ticks follow the BPM (tap-tempo button to set it).
- Lyric text is **saved in the preset** and can be shared with the preset JSON.

> **Licensing note:** do **not** bundle a lyric database or music in the app. Lyrics and songs are copyrighted. Let users type their own short lines and load their own audio files. For any public or commercial deployment, use a properly licensed lyric/music provider and get the licenses you need.

---

### 5.7 Responsive on all devices

**Layout targets**

| Device | Layout |
|---|---|
| Phone, portrait | Full-bleed camera, bottom control bar, presets in a bottom sheet |
| Phone, landscape | Camera left, control rail right |
| Tablet / kiosk | Large touch targets (≥ 56 px), attract screen, optional locked-down kiosk mode |
| Desktop / laptop | Three-column: presets/editor · camera · outputs; keyboard shortcuts |

```css
:root { --safe-b: env(safe-area-inset-bottom); }

.booth { display: grid; height: 100dvh; grid-template-rows: 1fr auto; padding-bottom: var(--safe-b); }

@media (orientation: landscape) and (max-height: 600px) {
  .booth { grid-template-columns: 1fr 160px; grid-template-rows: 1fr; }
}
@media (min-width: 1024px) {
  .booth { grid-template-columns: 320px 1fr 320px; grid-template-rows: 1fr; }
}
```

**Checklist**

- Use `100dvh`, not `100vh` (mobile browser bars).
- Honor **safe-area insets** (notches, home indicators).
- Re-read `videoWidth/Height` on `orientationchange` and resize.
- Touch **and** mouse **and** keyboard (Space = shutter, `T` = timer, `R` = retake, `Esc` = cancel).
- iOS Safari: `playsinline`, audio only after a user gesture; use a PWA (standalone) for full-screen kiosk since iPhone Safari lacks the Fullscreen API.
- Layouts use CSS container queries or `clamp()` so nothing overflows at 320 px width.
- Test with 200% text zoom and on a low-end Android device.

---

### 5.8 Timer: add and remove

**Behaviour**

- Timer chips in the camera view: **Off · 3 · 5 · 10 · ＋**
- **Off** disables the countdown. The shutter fires immediately (manual mode).
- **＋** opens a small dialog to add a **custom timer** (1 to 60 s). The new chip appears in the list.
- **Remove** a timer by long-press (touch) or hover-× (desktop), or from the preset editor. Built-in 3/5/10 can be hidden but restored via "Reset".
- A **default timer** is chosen per preset (`capture.defaultTimer`, `0` = off).
- **Gap between shots** (`intervalSec`) is separate from the countdown and is also editable.
- Optional **hands-free mode**: the whole sequence runs from one tap.
- The timer list is saved in the preset (`capture.timers`).

```ts
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('aborted', 'AbortError'));
    }, { once: true });
  });

async function countdown(seconds: number, onTick: (n: number) => void, signal: AbortSignal) {
  for (let n = seconds; n > 0; n--) { onTick(n); await sleep(1000, signal); }
}

async function runSequence(preset: Preset, timer: number, ctrl: AbortController) {
  const shots: HTMLCanvasElement[] = [];
  for (let i = 0; i < preset.layout.shots; i++) {
    showCues(i);                                     // reference photo + lyric line
    if (timer > 0) await countdown(timer, setTick, ctrl.signal);
    flash(); playShutter();
    shots.push(grabFrame(videoEl, { aspect, mirror: preset.capture.mirrorOutput }));
    if (i < preset.layout.shots - 1) await sleep(preset.capture.intervalSec * 1000, ctrl.signal);
  }
  return shots;
}
```

A **Cancel** button must be always visible during the countdown (aborts via `AbortController`).

---

### 5.9 Record video while taking photos

**Behaviour**

- A **🎥 Record** toggle (on by default in presets that enable it). Recording starts at the first countdown and stops after the last shot (plus a short tail).
- Two sources:
  - **Camera stream** (fast, raw): `new MediaRecorder(stream)`
  - **Composite canvas** (filters, stickers and lyric overlay baked in): `canvas.captureStream(30)`
- **Audio** is off by default; asking for the mic is a separate, explicit toggle.
- The result is saved with the session and available for **download** and on the **share page** (§5.5).
- Show a small red **REC** indicator and elapsed time.

```ts
function pickMime() {
  const options = [
    'video/mp4;codecs=avc1',     // Safari and recent Chrome, best for sharing
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return options.find(t => MediaRecorder.isTypeSupported(t)) ?? '';
}

export function startRecording(stream: MediaStream) {
  const chunks: BlobPart[] = [];
  const mimeType = pickMime();
  const rec = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 4_000_000 } : undefined);
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.start(1000);                                    // emit chunks every second
  return () => new Promise<Blob>(resolve => {
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType }));
    rec.stop();
  });
}
```

Notes: cap the length (say 2 min), release blobs with `URL.revokeObjectURL`, and keep file size reasonable before upload. On low-end phones, drop to 720p.

---

### 5.10 Reference photo pop-up (copy the pose)

Show a **reference pose** before and during the countdown so the user can copy it, without it ever appearing in the saved photo.

**Modes** (`poses.mode`):

| Mode | What the user sees |
|---|---|
| `pip` | A small floating reference card on top of the preview |
| `ghost` | The reference as a semi-transparent outline layer over the live camera (onion-skin) |
| `off` | Nothing |

**Behaviour**

- **Pop-up card:** draggable, resizable (pinch or corner handle), tap to enlarge, close button, and an **opacity** slider for ghost mode.
- **Sources:** upload from the device, take a photo as reference, or choose from a bundled **pose pack** (original illustrations/silhouettes made for the app).
- **Per-shot references:** assign a different reference to each shot (`poses.perShot`).
- **Timing option:** "Show only during countdown" or "Always show".
- **Flip** button (mirror the reference so it matches the selfie preview).
- It is rendered as a **DOM overlay**, not on the capture canvas, so it never ends up in the photo. In ghost mode, draw it in a separate layer that is excluded from `grabFrame`.
- Combine with Lyric Pose (§5.6B): a cue can carry both a lyric line and a reference photo.

```ts
interface ReferencePose {
  id: string;
  label?: string;
  source: 'upload' | 'pack' | 'camera';
  blobId: string;            // stored in IndexedDB
  flip?: boolean;
}
```

---

## 6. Data model (sessions)

```ts
interface Session {
  id: string;
  presetId: string;
  createdAt: number;
  shots: Blob[];                       // raw captures
  sheet?: Blob;                        // composed image (PNG)
  video?: Blob;
  share?: { id: string; url: string; expiresAt: number };
  duet?: { inviteId?: string; role: 'host' | 'guest'; leftBlob?: Blob; rightBlob?: Blob };
}
```

Local sessions are wiped on reset in kiosk mode and kept for 7 days on personal devices (with a "Clear all" button).

---

## 7. Architecture and folder structure

```
photobooth/
├─ public/
│  ├─ frames/  stickers/  poses/  sounds/        # original or licensed assets only
├─ src/
│  ├─ app/                  # routes: /  /booth  /s/:id  /duet/:inviteId  /admin
│  ├─ features/
│  │  ├─ camera/            # getUserMedia, device picker, permissions
│  │  ├─ capture/           # sequence runner, countdown, flash, shutter
│  │  ├─ presets/           # schema, editor UI, built-ins, import/export
│  │  ├─ compose/           # layouts, filters, frames, stickers, composeSheet()
│  │  ├─ print/             # printer animation, @page, PDF fallback
│  │  ├─ export/            # PNG/JPEG/PDF/GIF, download, Web Share
│  │  ├─ share/             # upload, QR, share page
│  │  ├─ duet/              # half-frame capture, invite, merge
│  │  ├─ lyrics/            # cues, karaoke overlay, audio sync
│  │  ├─ reference/         # PiP/ghost pose overlay, pose packs
│  │  └─ recorder/          # MediaRecorder wrapper
│  ├─ lib/                  # idb storage, sleep, device detection, i18n
│  └─ styles/               # tokens.css, base.css
└─ server/                  # share/invite endpoints (Worker or Edge Functions)
```

---

## 8. Backend API (only for sharing and remote duet)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/sessions` | Create a share session; returns `{ id, uploadUrls, expiresAt }` |
| `PUT` | `<presigned url>` | Upload image/video directly to storage |
| `GET` | `/s/:id` | Public share page |
| `DELETE` | `/api/sessions/:id` | Delete now (with a delete token returned at creation) |
| `POST` | `/api/duet` | Create an invite with the host's half; returns `inviteId` |
| `GET` | `/api/duet/:inviteId` | Guest fetches the host half and frame spec |
| `POST` | `/api/duet/:inviteId/complete` | Guest submits the merged photo |
| `GET` | `/api/duet/:inviteId/status` | Host polls (or subscribes) for completion |

---

## 9. Visual design direction ("trendy")

- **Aesthetic mix:** Y2K chrome + sticker scrapbook + film strip + digicam date stamp. Keep it playful but readable.
- **Original assets only:** do not copy the frames, characters or branding of existing booth or camera brands.

**Design tokens (starting point)**

```css
:root {
  --ink:    #14121a;
  --paper:  #fff6e9;
  --pink:   #ff4fa3;
  --lime:   #c6ff3d;
  --cobalt: #2b4bff;
  --chrome: linear-gradient(135deg, #f4f4f8, #b9bccb 45%, #f9f9fc 60%, #9a9db0);
  --radius: 20px;
  --shadow: 0 10px 30px rgba(20,18,26,.25);
  --font-display: 'Syne', system-ui, sans-serif;
  --font-body:    'DM Sans', system-ui, sans-serif;
  --font-hand:    'Caveat', cursive;           /* captions */
  --font-stamp:   'DotGothic16', monospace;    /* digicam date stamp */
}
```

**Motion:** springy button presses, sticker "pop" on placement, soft film-grain overlay, stepped printer feed (§5.3). Always honor `prefers-reduced-motion`.

**Sound:** short tick, shutter, printer hum, success chime. All under 100 KB each and optional.

---

## 10. Accessibility, privacy, security, performance

**Accessibility**

- All controls reachable by keyboard; visible focus states; ARIA labels on icon buttons.
- Countdown announced via `aria-live="polite"`.
- Contrast ≥ 4.5:1 for text; do not rely on color alone.
- Reduced-motion and sound-off modes.

**Privacy and security**

- Camera and mic are requested only when needed, with a plain-language explanation.
- Nothing leaves the device until the user taps **Share**.
- Uploaded files: content-type allowlist (`image/png`, `image/jpeg`, `video/mp4`, `video/webm`), max size limits, rate limiting, strip EXIF/GPS.
- Share links are unguessable, expire (default 24 h), and can be deleted by the user.
- Recording notice and consent line when the mic is enabled; clear **REC** indicator at all times.
- Kiosk mode wipes local data after each session.
- Never log image content.

**Performance**

- Use `ImageBitmap` and downscale previews; compose full-res only for output.
- Avoid re-creating canvases per frame; reuse them.
- Lazy-load stickers, frames and the editor chunk.
- Target: camera visible in under 1.5 s on a mid-range phone after permission is granted.

---

## 11. Test matrix

| Area | Chrome (Android) | Safari (iOS) | Chrome/Edge (desktop) | Firefox | Safari (macOS) | Tablet kiosk |
|---|---|---|---|---|---|---|
| Camera and permissions | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Filters render correctly | ✅ | ✅ (check) | ✅ | ✅ | ✅ (check) | ✅ |
| MediaRecorder format | webm/mp4 | mp4 | webm/mp4 | webm | mp4 | ✅ |
| Print / `@page` size | ✅ | PDF fallback | ✅ | ✅ | PDF fallback | ✅ |
| Web Share with files | ✅ | ✅ | limited | ✗ | ✅ | ✅ |
| Orientation change | ✅ | ✅ | n/a | n/a | n/a | ✅ |
| QR scan to share page | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

Also test: camera denied/blocked, no camera, camera in use by another app, offline mode, very small (320 px) and very large (4K kiosk) screens, 100 consecutive sessions without memory growth.

---

## 12. Roadmap (build in this order)

| Milestone | Scope | Result |
|---|---|---|
| **M1 Core booth** | Camera, countdown, flash, 4-shot strip, review, PNG download | Usable booth |
| **M2 Look** | Filters, frames, stickers, caption, date stamp | Looks trendy |
| **M3 Presets** | Schema, built-ins, editor, import/export, IndexedDB | Editable vibes |
| **M4 Timer + Reference** | Add/remove timers, pose pop-up/ghost | Guided posing |
| **M5 Output** | Print CSS, PDF fallback, printer animation, Web Share | Print and save |
| **M6 Video** | MediaRecorder, REC indicator, download | Behind-the-scenes clips |
| **M7 QR Share** | Backend, upload, QR, share page, TTL, delete | Share by scan |
| **M8 Duet + Lyrics** | Half-frame same-device, then remote invite; lyric cues, beat mode | The viral feature |
| **M9 Polish** | PWA, kiosk mode, a11y pass, perf pass, test matrix | Ship it |

---

## 13. Definition of done (acceptance checklist)

**Default**
- [ ] Camera preview with permission flow and clear error states
- [ ] Countdown, flash, shutter sound; 1 to 6 shots; retake any shot
- [ ] At least 5 layouts, 6 filters, 10 frames, 20 stickers, captions, date stamp
- [ ] Kiosk attract screen and auto-reset

**Presets**
- [ ] 7 built-in presets; user can duplicate, edit, rename, delete, reset
- [ ] Live preview in the editor; import/export JSON

**Print animation**
- [ ] Stepped paper feed with settle; skip button; reduced-motion respected

**Print and export**
- [ ] Prints at the right paper size (or PDF fallback)
- [ ] Download PNG/JPEG/PDF; Web Share with file on mobile
- [ ] "Duplicate for cutting" on 4×6

**QR share**
- [ ] QR opens a mobile share page with download; link expires and can be deleted
- [ ] Copy-link fallback; works without an account

**Duet and lyrics**
- [ ] Same-device left/right half capture with ghost of the first half
- [ ] Remote invite by link/QR; host screen updates when the guest finishes
- [ ] Lyric cues per shot with karaoke highlight; user-supplied text and audio only

**Responsive**
- [ ] Works from 320 px phones to 4K kiosks, portrait and landscape
- [ ] Touch, mouse and keyboard all work

**Timer**
- [ ] Timer can be turned off, added (custom), removed, and restored; saved per preset

**Video**
- [ ] Records during the sequence, shows REC, downloadable, included on share page when enabled

**Reference photo**
- [ ] Pop-up card (drag, resize, enlarge) and ghost overlay; per-shot references; never captured in the photo

---

## 14. Starter prompt for an AI coding assistant

```text
Build the web app described in photobooth-spec.md.
Start with Milestone M1 and stop for review. Use Vite + React + TypeScript.
Keep the logic in the feature folders listed in §7 and use the Preset schema in §5.2
as the single source of truth for behaviour. Do not bundle copyrighted lyrics, music
or brand assets. After each milestone, run the relevant items from §13 and report
what passes and what doesn't.
```
