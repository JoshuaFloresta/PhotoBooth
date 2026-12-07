const PALETTES = [
  ['#ff4fa3', '#fff6e9', '#14121a'],
  ['#2b4bff', '#c6ff3d', '#14121a'],
  ['#ff99ac', '#24194a', '#ffe14d'],
  ['#7be3ff', '#ff4fa3', '#fff6e9'],
  ['#c6ff3d', '#14121a', '#ff7dc0'],
  ['#ffe14d', '#2b4bff', '#ffffff'],
];

const cachedSamples: string[] = [];

export function getSamplePhotos(count = 6): string[] {
  if (cachedSamples.length === 0) {
    for (let i = 0; i < 6; i++) {
      const [bg, accent, fg] = PALETTES[i % PALETTES.length];
      const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600">
          <defs>
            <linearGradient id="g${i}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="${bg}"/>
              <stop offset="100%" stop-color="${accent}"/>
            </linearGradient>
          </defs>
          <rect width="480" height="600" fill="url(#g${i})"/>
          <circle cx="240" cy="235" r="88" fill="#ffe0c8" stroke="${fg}" stroke-width="8"/>
          <path d="M130 500 C130 375 350 375 350 500 Z" fill="${fg}"/>
          <circle cx="208" cy="222" r="10" fill="${fg}"/>
          <circle cx="272" cy="222" r="10" fill="${fg}"/>
          <path d="M210 264 Q240 292 270 264" fill="none" stroke="${fg}" stroke-width="8" stroke-linecap="round"/>
          <text x="240" y="92" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="30" fill="${fg}">POSE #${i + 1}</text>
        </svg>
      `.trim();
      cachedSamples.push(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    }
  }
  return cachedSamples.slice(0, count);
}
