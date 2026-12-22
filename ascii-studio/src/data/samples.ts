import type { SampleItem } from "../types/studio";
import {
  renderChromeSphere3D,
  renderGalaxy3D,
  renderLilyBouquet3D,
  renderRose3D,
  renderRoseUniverse3D,
  renderSaturn3D,
  renderTorus3D,
  renderWireframeHeart3D
} from "./procedural3d";
import { WALLPAPER_ITEMS } from "./wallpapers";

function ensureCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#080808";
  ctx.fillRect(0, 0, w, h);
  return ctx;
}

function renderPortraitSample(canvas: HTMLCanvasElement, t: number) {
  const w = 320;
  const h = 400;
  const g = ensureCanvas(canvas, w, h);
  const breathe = Math.sin(t * 1.4) * 2.2;
  const gazeX = Math.sin(t * 0.65) * 3.5;
  const blinkCycle = t % 4.4;
  const blink = blinkCycle > 4.15 ? Math.sin(((blinkCycle - 4.15) / 0.25) * Math.PI) : 0;

  const bg = g.createRadialGradient(160, 155, 12, 160, 165, 165);
  bg.addColorStop(0, "#262626");
  bg.addColorStop(1, "#080808");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  g.fillStyle = "#1c1c1c";
  g.beginPath();
  g.ellipse(160, 376 + breathe * 0.6, 130, 108, 0, Math.PI, Math.PI * 2);
  g.fill();

  const head = g.createRadialGradient(142 + gazeX * 0.4, 136 + breathe, 10, 160, 164 + breathe, 104);
  head.addColorStop(0, "#fafafa");
  head.addColorStop(0.55, "#949494");
  head.addColorStop(1, "#222222");
  g.fillStyle = head;
  g.beginPath();
  g.ellipse(160, 166 + breathe, 78, 100, 0, 0, Math.PI * 2);
  g.fill();

  const eyeH = Math.max(1.5, 7 * (1 - blink));
  g.fillStyle = "#121212";
  g.beginPath();
  g.ellipse(130, 152 + breathe, 14, eyeH, 0, 0, Math.PI * 2);
  g.ellipse(190, 152 + breathe, 14, eyeH, 0, 0, Math.PI * 2);
  g.fill();

  if (blink < 0.7) {
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(132 + gazeX, 150 + breathe, 2.6, 0, Math.PI * 2);
    g.arc(192 + gazeX, 150 + breathe, 2.6, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = "#262626";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(160, 158 + breathe);
  g.lineTo(155, 194 + breathe);
  g.lineTo(167, 197 + breathe);
  g.stroke();

  g.strokeStyle = "#1f1f1f";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(160, 218 + breathe, 22, 0.2, Math.PI - 0.2);
  g.stroke();
}

function renderCatSample(canvas: HTMLCanvasElement, t: number) {
  const w = 320;
  const h = 380;
  const g = ensureCanvas(canvas, w, h);
  const breathe = Math.sin(t * 1.6) * 2;
  const blinkCycle = t % 5.0;
  const blink = blinkCycle > 4.72 ? Math.sin(((blinkCycle - 4.72) / 0.28) * Math.PI) : 0;

  const glow = g.createRadialGradient(160, 190, 18, 160, 190, 155);
  glow.addColorStop(0, "#4a4a4a");
  glow.addColorStop(1, "#080808");
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  g.fillStyle = "#d0d0d0";
  g.beginPath();
  g.moveTo(84, 148 + breathe);
  g.lineTo(96, 58 + breathe);
  g.lineTo(146, 120 + breathe);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(236, 148 + breathe);
  g.lineTo(224, 58 + breathe);
  g.lineTo(174, 120 + breathe);
  g.closePath();
  g.fill();

  const face = g.createRadialGradient(160, 175 + breathe, 12, 160, 188 + breathe, 96);
  face.addColorStop(0, "#f5f5f5");
  face.addColorStop(0.65, "#8a8a8a");
  face.addColorStop(1, "#202020");
  g.fillStyle = face;
  g.beginPath();
  g.ellipse(160, 190 + breathe, 86, 78, 0, 0, Math.PI * 2);
  g.fill();

  const eyeH = Math.max(1.5, 12 * (1 - blink));
  for (const ex of [126, 194]) {
    g.fillStyle = "#101010";
    g.beginPath();
    g.ellipse(ex, 178 + breathe, 16, eyeH, 0, 0, Math.PI * 2);
    g.fill();
    if (blink < 0.7) {
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(ex + Math.sin(t * 0.7) * 2, 178 + breathe, 3.8, eyeH * 0.8, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  g.fillStyle = "#1a1a1a";
  g.beginPath();
  g.moveTo(152, 206 + breathe);
  g.lineTo(168, 206 + breathe);
  g.lineTo(160, 216 + breathe);
  g.closePath();
  g.fill();

  g.strokeStyle = "#e0e0e0";
  g.lineWidth = 2;
  const twitch = Math.sin(t * 2.2) * 1.5;
  for (const dir of [-1, 1]) {
    for (const dy of [-8, 0, 8]) {
      g.beginPath();
      g.moveTo(160 + dir * 30, 212 + dy + breathe);
      g.lineTo(160 + dir * 102, 207 + dy * 1.6 + twitch + breathe);
      g.stroke();
    }
  }
}

function renderCoupleSample(canvas: HTMLCanvasElement, t: number) {
  const w = 360;
  const h = 320;
  const g = ensureCanvas(canvas, w, h);
  const pulse = 0.88 + 0.12 * Math.sin(t * 1.5);
  const driftX = Math.sin(t * 0.8) * 12;

  const back = g.createRadialGradient(180 + driftX, 148, 12, 180, 154, 165 * pulse);
  back.addColorStop(0, "#ffffff");
  back.addColorStop(0.55, "#4d4d4d");
  back.addColorStop(1, "#080808");
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);

  for (const [cx, cy, tilt] of [
    [135, 145, 0.08],
    [225, 154, -0.08]
  ]) {
    g.fillStyle = "#161616";
    g.beginPath();
    g.ellipse(cx, 296, 72, 76, 0, Math.PI, Math.PI * 2);
    g.fill();
    const f = g.createRadialGradient(cx, cy - 12, 6, cx, cy, 58);
    f.addColorStop(0, "#d8d8d8");
    f.addColorStop(0.7, "#505050");
    f.addColorStop(1, "#181818");
    g.fillStyle = f;
    g.beginPath();
    g.ellipse(cx, cy, 45, 58, tilt, 0, Math.PI * 2);
    g.fill();
  }
}

function renderLandscapeSample(canvas: HTMLCanvasElement, t: number) {
  const w = 380;
  const h = 290;
  const g = ensureCanvas(canvas, w, h);
  const shimmer = Math.sin(t * 1.1) * 18;

  const sky = g.createLinearGradient(0, 0, 0, 180);
  sky.addColorStop(0, "#0b0b0b");
  sky.addColorStop(0.6, "#6e6e6e");
  sky.addColorStop(1, "#e8e8e8");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, 180);

  g.fillStyle = "rgba(255,255,255,0.14)";
  const cloudX = ((t * 14) % (w + 140)) - 70;
  g.beginPath();
  g.ellipse(cloudX, 64, 58, 12, 0, 0, Math.PI * 2);
  g.ellipse((cloudX + 190) % (w + 140) - 70, 92, 46, 10, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(280 + shimmer * 0.15, 70, 22, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#262626";
  g.beginPath();
  g.moveTo(0, 180);
  g.lineTo(84, 88);
  g.lineTo(165, 150);
  g.lineTo(246, 72);
  g.lineTo(335, 145);
  g.lineTo(380, 115);
  g.lineTo(380, 180);
  g.closePath();
  g.fill();

  const lake = g.createLinearGradient(0, 180, 0, 290);
  lake.addColorStop(0, "#bdbdbd");
  lake.addColorStop(1, "#121212");
  g.fillStyle = lake;
  g.fillRect(0, 180, w, 110);

  g.strokeStyle = "rgba(255,255,255,0.28)";
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const ry = 194 + i * 15;
    const rx = 180 + Math.sin(t * 2 + i * 1.3) * 28;
    g.beginPath();
    g.moveTo(rx - 32, ry);
    g.lineTo(rx + 32, ry);
    g.stroke();
  }
}

function snapshotUrl(w: number, h: number, fn: (c: HTMLCanvasElement, t: number) => void): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  fn(c, 0.6);
  return c.toDataURL("image/png");
}

export const SAMPLE_GALLERY: SampleItem[] = [
  {
    id: "geometric-sphere",
    title: "Chrome Sphere",
    category: "objects3d",
    subtitle: "Dual-ring 3D chrome",
    width: 180,
    height: 180,
    renderAt: renderChromeSphere3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderChromeSphere3D)
  },
  {
    id: "rotating-rose",
    title: "Rotating Rose",
    category: "objects3d",
    subtitle: "Layered 3D petals",
    width: 180,
    height: 180,
    renderAt: renderRose3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderRose3D)
  },
  {
    id: "lily-bouquet",
    title: "Lily Bouquet",
    category: "objects3d",
    subtitle: "3D trumpet cluster",
    width: 180,
    height: 180,
    renderAt: renderLilyBouquet3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderLilyBouquet3D)
  },
  {
    id: "torus-donut",
    title: "3D Torus",
    category: "objects3d",
    subtitle: "Mathematical donut",
    width: 180,
    height: 180,
    renderAt: renderTorus3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderTorus3D)
  },
  {
    id: "wireframe-heart",
    title: "Wireframe Heart",
    category: "objects3d",
    subtitle: "Pulsing 3D heart",
    width: 180,
    height: 180,
    renderAt: renderWireframeHeart3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderWireframeHeart3D)
  },
  {
    id: "saturn-3d",
    title: "Saturn",
    category: "objects3d",
    subtitle: "Ringed planet & shadows",
    width: 180,
    height: 180,
    renderAt: renderSaturn3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderSaturn3D)
  },
  {
    id: "rotating-galaxy",
    title: "Rotating Galaxy",
    category: "objects3d",
    subtitle: "Spiral star clusters",
    width: 180,
    height: 180,
    renderAt: renderGalaxy3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderGalaxy3D)
  },
  {
    id: "rose-universe",
    title: "3D Rose Universe",
    category: "objects3d",
    subtitle: "Floating rose & stardust",
    width: 180,
    height: 180,
    renderAt: renderRoseUniverse3D,
    renderDataUrl: () => snapshotUrl(180, 180, renderRoseUniverse3D)
  },
  ...WALLPAPER_ITEMS,
  {
    id: "human-portrait",
    title: "Studio Portrait",
    category: "portraits",
    subtitle: "Live blinking & gaze",
    width: 320,
    height: 400,
    renderAt: renderPortraitSample,
    renderDataUrl: () => snapshotUrl(320, 400, renderPortraitSample)
  },
  {
    id: "cat-portrait",
    title: "Midnight Cat",
    category: "pets",
    subtitle: "Feline blink & whiskers",
    width: 320,
    height: 380,
    renderAt: renderCatSample,
    renderDataUrl: () => snapshotUrl(320, 380, renderCatSample)
  },
  {
    id: "couple-silhouette",
    title: "Couple Frame",
    category: "couples",
    subtitle: "Floating rim light",
    width: 360,
    height: 320,
    renderAt: renderCoupleSample,
    renderDataUrl: () => snapshotUrl(360, 320, renderCoupleSample)
  },
  {
    id: "alpine-landscape",
    title: "Alpine Dusk",
    category: "landscapes",
    subtitle: "Drifting clouds & ripples",
    width: 380,
    height: 290,
    renderAt: renderLandscapeSample,
    renderDataUrl: () => snapshotUrl(380, 290, renderLandscapeSample)
  }
];
