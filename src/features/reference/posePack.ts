import type { ReferencePose } from '../../lib/types';

function poseSvg(inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300">
    <rect width="240" height="300" fill="none"/>
    ${inner}
  </svg>`;
}

export const BUNDLED_POSES: ReferencePose[] = [
  {
    id: 'pose-peace',
    label: 'Peace + Tilt',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(255,79,163,0.18)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="114" cy="95" r="34"/>
        <path d="M64 250 C64 176 168 176 168 250"/>
        <path d="M162 192 L180 122 L172 90 M180 122 L196 94"/>
      </g>
    `),
  },
  {
    id: 'pose-cheek-heart',
    label: 'Cheek Heart',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(198,255,61,0.18)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="120" cy="100" r="36"/>
        <path d="M66 254 C66 178 174 178 174 254"/>
        <path d="M84 198 Q70 144 88 122 Q98 112 104 126"/>
        <path d="M156 198 Q170 144 152 122 Q142 112 136 126"/>
      </g>
    `),
  },
  {
    id: 'pose-dramatic',
    label: 'Look Away',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(43,75,255,0.2)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="128" cy="96" r="34"/>
        <path d="M104 94 L90 96 M114 82 L106 82" />
        <path d="M68 252 C68 176 178 176 178 252"/>
        <path d="M148 190 L122 140 L108 138"/>
      </g>
    `),
  },
  {
    id: 'pose-chin',
    label: 'Flower Chin',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(255,79,163,0.18)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="120" cy="98" r="35"/>
        <path d="M68 254 C68 182 172 182 172 254"/>
        <path d="M88 205 L94 146 L108 134"/>
        <path d="M152 205 L146 146 L132 134"/>
      </g>
    `),
  },
  {
    id: 'pose-star',
    label: 'Hands High',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(198,255,61,0.18)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="120" cy="110" r="32"/>
        <path d="M74 254 C74 184 166 184 166 254"/>
        <path d="M82 192 L54 96 L48 70"/>
        <path d="M158 192 L186 96 L192 70"/>
      </g>
    `),
  },
  {
    id: 'pose-shades',
    label: 'Cool Lean',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(43,75,255,0.2)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="124" cy="96" r="34"/>
        <rect x="98" y="84" width="22" height="14" rx="4"/>
        <rect x="126" y="84" width="22" height="14" rx="4"/>
        <path d="M68 254 C74 176 176 176 176 254"/>
        <path d="M160 202 L134 156 L112 152"/>
      </g>
    `),
  },
  {
    id: 'pose-half-heart',
    label: 'Half Heart (Duet)',
    source: 'pack',
    svgMarkup: poseSvg(`
      <g stroke="#ffffff" stroke-width="6" fill="rgba(255,79,163,0.22)" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="88" cy="108" r="32"/>
        <path d="M36 254 C36 184 134 184 134 254"/>
        <path d="M116 196 Q150 142 178 148 Q194 156 178 178 Q160 198 140 206"/>
        <line x1="184" y1="30" x2="184" y2="270" stroke-dasharray="10 10" opacity="0.6"/>
      </g>
    `),
  },
];

export function resolvePoseById(
  id: string | undefined,
  customRefs: ReferencePose[]
): ReferencePose | undefined {
  if (!id) return undefined;
  return customRefs.find((r) => r.id === id) ?? BUNDLED_POSES.find((r) => r.id === id);
}
