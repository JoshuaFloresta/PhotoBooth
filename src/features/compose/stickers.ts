export interface StickerDef {
  id: string;
  label: string;
  svg: string;
}

function wrapSvg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
}

export const STICKERS: StickerDef[] = [
  {
    id: 'sparkle-lime',
    label: 'Lime Sparkle',
    svg: wrapSvg(`<path d="M50 6 L60 40 L94 50 L60 60 L50 94 L40 60 L6 50 L40 40 Z" fill="#c6ff3d" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'sparkle-pink',
    label: 'Pink Sparkle',
    svg: wrapSvg(`<path d="M50 8 L58 42 L92 50 L58 58 L50 92 L42 58 L8 50 L42 42 Z" fill="#ff4fa3" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'heart-pink',
    label: 'Bubble Heart',
    svg: wrapSvg(`<path d="M50 86 C20 66 8 48 8 31 C8 17 19 8 32 8 C41 8 47 13 50 19 C53 13 59 8 68 8 C81 8 92 17 92 31 C92 48 80 66 50 86 Z" fill="#ff4fa3" stroke="#14121a" stroke-width="5"/><circle cx="30" cy="28" r="6" fill="#ffffff" opacity="0.8"/>`),
  },
  {
    id: 'heart-pixel',
    label: 'Pixel Heart',
    svg: wrapSvg(`<path d="M20 20 H40 V30 H60 V20 H80 V30 H90 V50 H80 V60 H70 V70 H60 V80 H40 V70 H30 V60 H20 V50 H10 V30 H20 Z" fill="#ff3b4e" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'star-gold',
    label: 'Pop Star',
    svg: wrapSvg(`<polygon points="50,6 63,36 95,38 70,59 78,91 50,74 22,91 30,59 5,38 37,36" fill="#ffe14d" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'bow-ribbon',
    label: 'Coquette Bow',
    svg: wrapSvg(`<path d="M50 48 C28 24 10 26 12 46 C14 62 32 58 50 52 C68 58 86 62 88 46 C90 26 72 24 50 48 Z" fill="#ff7dc0" stroke="#14121a" stroke-width="5"/><path d="M46 52 L28 84 L40 80 L48 56 M54 52 L72 84 L60 80 L52 56" fill="#ff7dc0" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/><circle cx="50" cy="50" r="9" fill="#fff6e9" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'smiley-y2k',
    label: 'Y2K Smiley',
    svg: wrapSvg(`<circle cx="50" cy="50" r="42" fill="#c6ff3d" stroke="#14121a" stroke-width="5"/><circle cx="36" cy="40" r="5" fill="#14121a"/><circle cx="64" cy="40" r="5" fill="#14121a"/><path d="M30 58 Q50 76 70 58" fill="none" stroke="#14121a" stroke-width="6" stroke-linecap="round"/>`),
  },
  {
    id: 'butterfly',
    label: 'Cyber Butterfly',
    svg: wrapSvg(`<path d="M50 48 C24 12 6 24 14 48 C20 62 36 58 48 54 C30 62 22 82 36 86 C46 88 48 70 50 56 C52 70 54 88 64 86 C78 82 70 62 52 54 C64 58 80 62 86 48 C94 24 76 12 50 48 Z" fill="#7be3ff" stroke="#14121a" stroke-width="5"/><line x1="50" y1="24" x2="50" y2="78" stroke="#14121a" stroke-width="6" stroke-linecap="round"/>`),
  },
  {
    id: 'cherries',
    label: 'Cherries',
    svg: wrapSvg(`<path d="M56 16 Q42 36 32 58 M56 16 Q66 38 70 56" fill="none" stroke="#14121a" stroke-width="5" stroke-linecap="round"/><path d="M56 16 Q76 12 82 24 Q68 28 56 16 Z" fill="#7ce64c" stroke="#14121a" stroke-width="4"/><circle cx="30" cy="68" r="18" fill="#ff3b4e" stroke="#14121a" stroke-width="5"/><circle cx="68" cy="66" r="18" fill="#ff3b4e" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'sunglasses',
    label: 'Cool Shades',
    svg: wrapSvg(`<rect x="8" y="34" width="36" height="26" rx="8" fill="#14121a"/><rect x="56" y="34" width="36" height="26" rx="8" fill="#14121a"/><line x1="44" y1="44" x2="56" y2="44" stroke="#14121a" stroke-width="6"/><line x1="16" y1="42" x2="26" y2="52" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/><line x1="64" y1="42" x2="74" y2="52" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>`),
  },
  {
    id: 'lightning',
    label: 'Lightning Bolt',
    svg: wrapSvg(`<polygon points="56,6 20,54 46,54 38,94 80,44 52,44" fill="#ffe14d" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'music-note',
    label: 'Lyric Note',
    svg: wrapSvg(`<path d="M38 72 V24 L80 14 V62" fill="none" stroke="#14121a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28" cy="74" r="12" fill="#ff4fa3" stroke="#14121a" stroke-width="5"/><circle cx="70" cy="64" r="12" fill="#2b4bff" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'crown',
    label: 'Crown',
    svg: wrapSvg(`<polygon points="12,76 16,30 36,52 50,22 64,52 84,30 88,76" fill="#ffe14d" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/><rect x="12" y="72" width="76" height="12" rx="4" fill="#ff4fa3" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'cloud',
    label: 'Fluffy Cloud',
    svg: wrapSvg(`<path d="M26 74 H76 A16 16 0 0 0 78 42 A22 22 0 0 0 36 34 A18 18 0 0 0 26 74 Z" fill="#ffffff" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'flower',
    label: 'Daisy Pop',
    svg: wrapSvg(`<circle cx="50" cy="22" r="14" fill="#ff9ce3" stroke="#14121a" stroke-width="4"/><circle cx="76" cy="40" r="14" fill="#ff9ce3" stroke="#14121a" stroke-width="4"/><circle cx="66" cy="72" r="14" fill="#ff9ce3" stroke="#14121a" stroke-width="4"/><circle cx="34" cy="72" r="14" fill="#ff9ce3" stroke="#14121a" stroke-width="4"/><circle cx="24" cy="40" r="14" fill="#ff9ce3" stroke="#14121a" stroke-width="4"/><circle cx="50" cy="50" r="16" fill="#ffe14d" stroke="#14121a" stroke-width="4"/>`),
  },
  {
    id: 'crescent',
    label: 'Dream Moon',
    svg: wrapSvg(`<path d="M64 14 A38 38 0 1 0 86 72 A28 28 0 1 1 64 14 Z" fill="#ffe14d" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'cd-disc',
    label: 'Chrome CD',
    svg: wrapSvg(`<circle cx="50" cy="50" r="42" fill="#d9e0ff" stroke="#14121a" stroke-width="5"/><path d="M50 8 L66 44 L92 50 L58 62 Z" fill="#ff4fa3" opacity="0.45"/><path d="M50 92 L34 56 L8 50 L42 38 Z" fill="#c6ff3d" opacity="0.55"/><circle cx="50" cy="50" r="14" fill="#fff6e9" stroke="#14121a" stroke-width="5"/>`),
  },
  {
    id: 'peace',
    label: 'Peace Badge',
    svg: wrapSvg(`<circle cx="50" cy="50" r="40" fill="#2b4bff" stroke="#14121a" stroke-width="5"/><line x1="50" y1="10" x2="50" y2="90" stroke="#ffffff" stroke-width="6"/><line x1="50" y1="50" x2="22" y2="78" stroke="#ffffff" stroke-width="6"/><line x1="50" y1="50" x2="78" y2="78" stroke="#ffffff" stroke-width="6"/>`),
  },
  {
    id: 'flame',
    label: 'Hot Flame',
    svg: wrapSvg(`<path d="M52 10 C64 28 84 40 82 62 C80 80 66 90 50 90 C32 90 18 78 20 58 C22 44 32 34 36 26 C38 38 46 38 48 30 C48 22 50 16 52 10 Z" fill="#ff6a2b" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'gem',
    label: 'Y2K Gem',
    svg: wrapSvg(`<polygon points="28,16 72,16 92,42 50,88 8,42" fill="#7be3ff" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/><polyline points="8,42 92,42" stroke="#14121a" stroke-width="4"/><polyline points="28,16 38,42 50,88 62,42 72,16" fill="none" stroke="#14121a" stroke-width="4"/>`),
  },
  {
    id: 'cat-ears',
    label: 'Kitty Ears',
    svg: wrapSvg(`<polygon points="16,74 22,22 48,54" fill="#ff4fa3" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/><polygon points="84,74 78,22 52,54" fill="#ff4fa3" stroke="#14121a" stroke-width="5" stroke-linejoin="round"/>`),
  },
  {
    id: 'orbit',
    label: 'Cyber Orbit',
    svg: wrapSvg(`<circle cx="50" cy="50" r="22" fill="#ff4fa3" stroke="#14121a" stroke-width="5"/><ellipse cx="50" cy="50" rx="44" ry="15" transform="rotate(-24 50 50)" fill="none" stroke="#c6ff3d" stroke-width="6"/>`),
  },
  {
    id: 'tag-bestie',
    label: 'BESTIE Tag',
    svg: wrapSvg(`<rect x="8" y="28" width="84" height="44" rx="14" fill="#c6ff3d" stroke="#14121a" stroke-width="5"/><text x="50" y="57" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="22" fill="#14121a">BESTIE</text>`),
  },
  {
    id: 'tag-luv',
    label: 'LUV U Tag',
    svg: wrapSvg(`<rect x="8" y="28" width="84" height="44" rx="14" fill="#ff4fa3" stroke="#14121a" stroke-width="5"/><text x="50" y="57" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="22" fill="#ffffff">LUV U</text>`),
  },
];

export function getStickerDef(id: string): StickerDef | undefined {
  return STICKERS.find((s) => s.id === id);
}

const stickerImageCache = new Map<string, HTMLImageElement>();

export async function loadStickerImage(id: string): Promise<HTMLImageElement | null> {
  const cached = stickerImageCache.get(id);
  if (cached && cached.complete) return cached;

  const def = getStickerDef(id);
  if (!def) return null;

  const blob = new Blob([def.svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    stickerImageCache.set(id, img);
    return img;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
