import * as THREE from 'three';

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (g) draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}
const noise = (g: CanvasRenderingContext2D, s: number, n: number, a: number) => {
  for (let i = 0; i < n; i++) {
    const v = Math.random() * 255;
    g.fillStyle = `rgba(${v},${v},${v},${a})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
};

export function makeWallTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#d8d8d0'; g.fillRect(0, 0, s, s);
    noise(g, s, 900, 0.07);
    for (let i = 0; i < 7; i++) { // water stains
      const x = Math.random() * s; const grad = g.createLinearGradient(x, 0, x, s * (0.3 + Math.random() * 0.5));
      grad.addColorStop(0, 'rgba(60,50,30,0.22)'); grad.addColorStop(1, 'rgba(60,50,30,0)');
      g.fillStyle = grad; g.fillRect(x, 0, 6 + Math.random() * 14, s);
    }
    g.fillStyle = 'rgba(30,20,15,0.5)'; g.fillRect(0, s * 0.88, s, s * 0.12); // baseboard
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, s * 0.88, s, 2);
  });
}
export function makeFloorTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#a9a9a9'; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2);
    noise(g, s, 1400, 0.09);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
  });
}

export interface FaceAsset { texture: THREE.Texture; url: string; aspect: number; custom: boolean }
let cached: Promise<FaceAsset> | null = null;
let current: FaceAsset | null = null;
export const getFace = () => current;

function fallbackFace(): FaceAsset {
  // Placeholder full-body figure, used only when no /minhdu.* image is provided.
  const w = 256, h = 512;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#12090a';
  g.fillRect(92, 350, 34, 160); g.fillRect(132, 350, 34, 160);            // legs
  g.beginPath(); g.moveTo(66, 215); g.lineTo(190, 215); g.lineTo(178, 360); g.lineTo(78, 360); g.closePath(); g.fill(); // torso
  g.fillRect(40, 220, 26, 150); g.fillRect(190, 220, 26, 150);            // arms
  g.fillStyle = '#d9c3a8'; g.fillRect(36, 366, 30, 24); g.fillRect(190, 366, 30, 24); // hands
  g.fillStyle = '#7f1d1d'; g.beginPath(); g.moveTo(120, 218); g.lineTo(136, 218); g.lineTo(142, 300); g.lineTo(128, 320); g.lineTo(114, 300); g.closePath(); g.fill(); // tie
  const k = 0.68;
  g.save(); g.translate(128 - 128 * k, 6); g.scale(k, k);
  g.fillStyle = '#1a1010'; g.beginPath(); g.ellipse(128, 120, 92, 108, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#d9c3a8'; g.beginPath(); g.ellipse(128, 165, 84, 118, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1a1010'; g.beginPath(); g.ellipse(128, 82, 92, 52, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#fff'; for (const x of [92, 164]) { g.beginPath(); g.ellipse(x, 150, 24, 17, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#000'; for (const x of [96, 160]) { g.beginPath(); g.arc(x, 152, 9, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#5a1010'; g.lineWidth = 6; g.beginPath(); g.moveTo(70, 128); g.lineTo(112, 138); g.moveTo(186, 128); g.lineTo(144, 138); g.stroke();
  g.fillStyle = '#6b0f12'; g.beginPath(); g.moveTo(80, 220); g.quadraticCurveTo(128, 290, 176, 220); g.quadraticCurveTo(128, 245, 80, 220); g.fill();
  g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(92 + i * 14, 226 + Math.sin(i / 5 * Math.PI) * 10, 8, 9);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { texture: t, url: c.toDataURL('image/png'), aspect: w / h, custom: false };
}

/** Looks for the developer's full image at /minhdu.(png|jpg|jpeg|webp); falls back to a drawn placeholder face. */
export function loadFace(): Promise<FaceAsset> {
  if (cached) return cached;
  const base = import.meta.env.BASE_URL;
  cached = (async () => {
    const loader = new THREE.TextureLoader();
    for (const name of ['minhdu.png', 'minhdu.jpg', 'minhdu.jpeg', 'minhdu.webp']) {
      try {
        const url = `${base}${name}`;
        const texture = await loader.loadAsync(url);
        texture.colorSpace = THREE.SRGBColorSpace;
        const img = texture.image as { width: number; height: number };
        return { texture, url, aspect: img.width / img.height, custom: true } as FaceAsset;
      } catch { /* try the next file name */ }
    }
    return fallbackFace();
  })().then((f) => { current = f; return f; });
  return cached;
}
