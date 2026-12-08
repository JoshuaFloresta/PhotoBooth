export interface FrameDef {
  id: string;
  name: string;
  backgroundType: 'color' | 'gradient';
  backgroundValue: string;
  textColor: string;
  pattern?: 'none' | 'dots' | 'grid' | 'checker' | 'sprocket' | 'stars';
  borderColor?: string;
}

export const FRAMES: FrameDef[] = [
  {
    id: 'classic-white',
    name: 'Classic White',
    backgroundType: 'color',
    backgroundValue: '#ffffff',
    textColor: '#14121a',
    pattern: 'none',
    borderColor: '#e5e2dc',
  },
  {
    id: 'obsidian-black',
    name: 'Midnight Strip',
    backgroundType: 'color',
    backgroundValue: '#14121a',
    textColor: '#fff6e9',
    pattern: 'none',
    borderColor: '#2c2838',
  },
  {
    id: 'cream-paper',
    name: 'Cream Polaroid',
    backgroundType: 'color',
    backgroundValue: '#fff6e9',
    textColor: '#14121a',
    pattern: 'none',
    borderColor: '#e9dcc6',
  },
  {
    id: 'y2k-chrome',
    name: 'Y2K Chrome',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(135deg, #f4f4f8 0%, #b9bccb 45%, #f9f9fc 62%, #9a9db0 100%)',
    textColor: '#14121a',
    pattern: 'grid',
    borderColor: '#14121a',
  },
  {
    id: 'pink-checker',
    name: 'Bubblegum Check',
    backgroundType: 'color',
    backgroundValue: '#ffd2ea',
    textColor: '#14121a',
    pattern: 'checker',
    borderColor: '#ff4fa3',
  },
  {
    id: 'cobalt-grid',
    name: 'Cobalt Cyber',
    backgroundType: 'color',
    backgroundValue: '#2b4bff',
    textColor: '#ffffff',
    pattern: 'grid',
    borderColor: '#c6ff3d',
  },
  {
    id: 'film-sprocket',
    name: '35mm Sprocket',
    backgroundType: 'color',
    backgroundValue: '#19171e',
    textColor: '#ff9638',
    pattern: 'sprocket',
    borderColor: '#3a3544',
  },
  {
    id: 'holo-dream',
    name: 'Holo Photocard',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(135deg, #ff9ce3 0%, #b8f2ff 48%, #c6ff3d 100%)',
    textColor: '#14121a',
    pattern: 'stars',
    borderColor: '#ffffff',
  },
  {
    id: 'lime-acid',
    name: 'Acid Lime',
    backgroundType: 'color',
    backgroundValue: '#c6ff3d',
    textColor: '#14121a',
    pattern: 'dots',
    borderColor: '#14121a',
  },
  {
    id: 'sunset-grad',
    name: 'Peach Sunset',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #ff6a88 0%, #ff99ac 50%, #fff6e9 100%)',
    textColor: '#14121a',
    pattern: 'none',
    borderColor: '#ff4fa3',
  },
  {
    id: 'starry-night',
    name: 'Starry Velvet',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #121024 0%, #24194a 100%)',
    textColor: '#fff6e9',
    pattern: 'stars',
    borderColor: '#c6ff3d',
  },
  {
    id: 'cherry-dots',
    name: 'Cherry Pop',
    backgroundType: 'color',
    backgroundValue: '#ff4fa3',
    textColor: '#ffffff',
    pattern: 'dots',
    borderColor: '#fff6e9',
  },
  {
    id: 'xmas-pine',
    name: 'Christmas Pine',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #0d3b2e 0%, #165945 100%)',
    textColor: '#fff6e9',
    pattern: 'stars',
    borderColor: '#e63946',
  },
  {
    id: 'spooky-night',
    name: 'Spooky Night',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #170924 0%, #2b103c 100%)',
    textColor: '#ff8c24',
    pattern: 'dots',
    borderColor: '#ff7a00',
  },
  {
    id: 'nye-gold',
    name: 'New Year Gold',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #0c0e18 0%, #1c1b2e 100%)',
    textColor: '#ffd86b',
    pattern: 'stars',
    borderColor: '#ffd86b',
  },
  {
    id: 'valentine-blush',
    name: 'Valentine Blush',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #ffe2ed 0%, #ffb5cf 100%)',
    textColor: '#880d3a',
    pattern: 'dots',
    borderColor: '#ff2e63',
  },
  {
    id: 'lunar-crimson',
    name: 'Lunar Crimson',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #7a0010 0%, #bf1e2e 100%)',
    textColor: '#ffd86b',
    pattern: 'stars',
    borderColor: '#ffd86b',
  },
  {
    id: 'easter-pastel',
    name: 'Spring Pastel',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(135deg, #e2f7eb 0%, #fff4c4 50%, #fde2f3 100%)',
    textColor: '#242038',
    pattern: 'dots',
    borderColor: '#ff9ce3',
  },
  {
    id: 'autumn-harvest',
    name: 'Autumn Harvest',
    backgroundType: 'gradient',
    backgroundValue: 'linear-gradient(180deg, #fff1df 0%, #f3c694 100%)',
    textColor: '#4a2511',
    pattern: 'grid',
    borderColor: '#c85a17',
  },
];

export function getFrameDef(id: string): FrameDef {
  return FRAMES.find((f) => f.id === id) ?? FRAMES[0];
}

export function drawFrameBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: FrameDef,
  overrideBg?: { type: 'color' | 'gradient' | 'image'; value: string }
) {
  const bgType = overrideBg?.type ?? frame.backgroundType;
  const bgVal = overrideBg?.value ?? frame.backgroundValue;

  if (bgType === 'gradient' || bgVal.startsWith('linear-gradient')) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    const colors = bgVal.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/g);
    if (colors && colors.length >= 2) {
      colors.forEach((c, idx) => grad.addColorStop(idx / (colors.length - 1), c));
    } else {
      grad.addColorStop(0, '#ff9ce3');
      grad.addColorStop(1, '#c6ff3d');
    }
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = bgVal || '#ffffff';
  }
  ctx.fillRect(0, 0, w, h);

  // Draw optional frame pattern
  const pattern = frame.pattern ?? 'none';
  if (pattern === 'none') return;

  ctx.save();
  if (pattern === 'dots') {
    const step = Math.max(18, Math.round(w * 0.055));
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let y = step / 2; y < h; y += step) {
      for (let x = step / 2; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2, step * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'grid') {
    const step = Math.max(22, Math.round(w * 0.06));
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = Math.max(1, w * 0.002);
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (pattern === 'checker') {
    const size = Math.max(20, Math.round(w * 0.075));
    ctx.fillStyle = 'rgba(255, 79, 163, 0.22)';
    for (let y = 0; y < h; y += size) {
      for (let x = 0; x < w; x += size) {
        if ((Math.floor(x / size) + Math.floor(y / size)) % 2 === 0) {
          ctx.fillRect(x, y, size, size);
        }
      }
    }
  } else if (pattern === 'sprocket') {
    const holeW = Math.max(8, Math.round(w * 0.032));
    const holeH = Math.round(holeW * 1.4);
    const stepY = Math.round(holeH * 1.9);
    const margin = Math.max(4, Math.round(w * 0.015));
    ctx.fillStyle = '#fff6e9';
    for (let y = margin; y < h - holeH; y += stepY) {
      ctx.beginPath();
      ctx.roundRect(margin, y, holeW, holeH, 3);
      ctx.roundRect(w - margin - holeW, y, holeW, holeH, 3);
      ctx.fill();
    }
  } else if (pattern === 'stars') {
    const count = 28;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random placement
      const px = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const py = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
      const sx = px * w;
      const sy = py * h;
      const r = Math.max(3, w * 0.012);
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.3, sy - r * 0.3);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.3, sy + r * 0.3);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.3, sy + r * 0.3);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.3, sy - r * 0.3);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
