import type { SampleItem } from "../types/studio";

const W = 192;
const H = 120;

const hsh = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function buf(canvas: HTMLCanvasElement) {
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 8;
    d[i + 1] = 8;
    d[i + 2] = 8;
    d[i + 3] = 255;
  }
  return { ctx, img, d };
}

function dot(d: Uint8ClampedArray, x: number, y: number, v: number, r = 0) {
  const ix = x | 0;
  const iy = y | 0;
  const val = Math.max(8, Math.min(255, v | 0));
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const px = ix + dx;
      const py = iy + dy;
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const idx = (py * W + px) * 4;
      if (val > d[idx]) {
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
      }
    }
  }
}

function line(d: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number, v: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    dot(d, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, v);
  }
}

function wpStarfield(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const count = Math.round(380 * Math.min(1.5, inten));
  for (let i = 0; i < count; i++) {
    const sx = (hsh(i * 3) - 0.5) * 2.2;
    const sy = (hsh(i * 3 + 1) - 0.5) * 2.2;
    const z = ((hsh(i * 3 + 2) - t * 0.42) % 1 + 1) % 1;
    const zz = Math.max(0.04, z);
    const px = W * 0.5 + (sx / zz) * W * 0.42;
    const py = H * 0.5 + (sy / zz) * H * 0.42;
    const pz = Math.min(1, zz + 0.04);
    const ox = W * 0.5 + (sx / pz) * W * 0.42;
    const oy = H * 0.5 + (sy / pz) * H * 0.42;
    const lum = (1 - zz) * 250;
    line(d, ox, oy, px, py, lum);
  }
  ctx.putImageData(img, 0, 0);
}

function wpBlackHole(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  for (let i = 0; i < 650; i++) {
    const r0 = 16 + hsh(i * 2) * 58;
    const ang = hsh(i * 2 + 1) * Math.PI * 2 + t * (2.6 - r0 * 0.025);
    const px = cx + Math.cos(ang) * r0 * 1.45;
    const py = cy + Math.sin(ang) * r0 * 0.42;
    const lum = Math.max(40, (1 - (r0 - 16) / 60) * 255 * Math.min(1.2, inten));
    dot(d, px, py, lum);
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) {
        const idx = (y * W + x) * 4;
        d[idx] = d[idx + 1] = d[idx + 2] = 8;
      } else if (dist < 17) {
        dot(d, x, y, 220);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpNebula(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = x * 0.045;
      const ny = y * 0.055;
      const v =
        Math.sin(nx + t * 0.5 + Math.cos(ny * 0.8 - t * 0.3)) +
        Math.cos(ny * 1.2 - t * 0.4 + Math.sin(nx * 0.7 + t * 0.25)) +
        Math.sin((nx + ny) * 0.6 + t * 0.35);
      const lum = Math.max(0, (v + 1.2) / 4.2) * 225 * Math.min(1.25, inten);
      if (lum > 18) dot(d, x, y, lum);
    }
  }
  for (let i = 0; i < 90; i++) {
    dot(d, hsh(i * 5) * W, hsh(i * 5 + 1) * H, 150 + 100 * Math.sin(t * 2 + i));
  }
  ctx.putImageData(img, 0, 0);
}

function wpGalaxyCollision(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const sep = 28 + Math.sin(t * 0.5) * 18;
  for (const dir of [-1, 1]) {
    const gx = W * 0.5 + dir * sep;
    const gy = H * 0.5 + dir * Math.cos(t * 0.5) * 8;
    for (let i = 0; i < 380; i++) {
      const r = Math.pow(hsh(i * 4 + dir), 0.7) * 44;
      const arm = i % 3;
      const a = (arm / 3) * Math.PI * 2 + r * 0.14 - t * dir * (1.2 - r * 0.015);
      const px = gx + Math.cos(a) * r * 1.2;
      const py = gy + Math.sin(a) * r * 0.62;
      dot(d, px, py, (255 - r * 3.8) * Math.min(1.2, inten));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpPlanetarySystem(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  for (let y = -8; y <= 8; y++) {
    for (let x = -8; x <= 8; x++) {
      if (x * x + y * y <= 64) dot(d, cx + x, cy + y, 255 - Math.hypot(x, y) * 16);
    }
  }
  const planets = [
    { r: 18, sp: 1.9, sz: 2 },
    { r: 30, sp: 1.2, sz: 3 },
    { r: 44, sp: 0.75, sz: 4 },
    { r: 58, sp: 0.48, sz: 3 }
  ];
  for (const p of planets) {
    for (let a = 0; a < Math.PI * 2; a += 0.08) {
      dot(d, cx + Math.cos(a) * p.r * 1.45, cy + Math.sin(a) * p.r * 0.68, 55);
    }
    const ang = t * p.sp + p.r;
    const px = cx + Math.cos(ang) * p.r * 1.45;
    const py = cy + Math.sin(ang) * p.r * 0.68;
    dot(d, px, py, 240 * Math.min(1.2, inten), p.sz);
  }
  ctx.putImageData(img, 0, 0);
}

function wpWormhole(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / 1.3;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy) + 1;
      const ang = Math.atan2(dy, dx);
      const u = 180 / dist + t * 5.2;
      const v = ang * 4 + t * 1.8;
      const pat = 0.5 + 0.5 * Math.sin(u) * Math.cos(v);
      const fade = Math.min(1, dist / 24);
      dot(d, x, y, pat * fade * 235 * Math.min(1.2, inten));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpDigitalRain(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let x = 0; x < W; x += 2) {
    const spd = 22 + hsh(x * 7) * 34;
    const ph = hsh(x * 13) * H * 2;
    const head = (t * spd + ph) % (H + 45);
    const len = 18 + hsh(x * 19) * 24;
    for (let k = 0; k < len; k++) {
      const y = head - k;
      if (y >= 0 && y < H) {
        const lum = k < 2 ? 255 : Math.max(20, (1 - k / len) * 210 * Math.min(1.2, inten));
        dot(d, x, y, lum);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpOceanWaves(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let row = 0; row < 18; row++) {
    const baseY = 26 + row * 5.2;
    for (let x = 0; x < W; x++) {
      const wave =
        Math.sin(x * 0.055 + t * 2.1 + row * 0.45) * 6 +
        Math.cos(x * 0.032 - t * 1.4 + row * 0.25) * 4;
      const y = baseY + wave;
      const lum = Math.min(255, (90 + row * 9 + (wave + 10) * 6) * Math.min(1.2, inten));
      dot(d, x, y, lum);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpMountainMist(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let layer = 0; layer < 4; layer++) {
    const base = 42 + layer * 18;
    const scroll = t * (4 + layer * 3);
    for (let x = 0; x < W; x++) {
      const h =
        Math.sin((x + scroll) * (0.025 + layer * 0.008)) * 16 +
        Math.cos((x + scroll) * 0.06) * 7;
      const peakY = base + h;
      const shade = (85 + layer * 42) * Math.min(1.2, inten);
      for (let y = Math.max(0, peakY | 0); y < H; y++) {
        const fog = Math.sin(y * 0.09 - t * 1.2 + x * 0.03) * 28;
        dot(d, x, y, Math.max(16, shade - (y - peakY) * 1.2 + fog));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpFallingPetals(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const count = Math.round(55 * Math.min(1.4, inten));
  for (let i = 0; i < count; i++) {
    const x = ((hsh(i * 4) * W + t * (12 + hsh(i * 4 + 1) * 14) + Math.sin(t * 2 + i) * 14) % W + W) % W;
    const y = (hsh(i * 4 + 2) * H + t * (16 + hsh(i * 4 + 3) * 18)) % H;
    const rot = t * 2.5 + i;
    const rx = Math.cos(rot) * 4;
    const ry = Math.sin(rot) * 2.5;
    line(d, x - rx, y - ry, x + rx, y + ry, 235);
    dot(d, x, y, 255, 1);
  }
  ctx.putImageData(img, 0, 0);
}

function wpRainyWindow(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const bg = 32 + 24 * Math.sin(x * 0.05 + y * 0.04 + t * 0.4);
      dot(d, x, y, bg);
    }
  }
  for (let i = 0; i < 42; i++) {
    const x = hsh(i * 3) * W + Math.sin(t * 2 + i) * 1.5;
    const spd = 28 + hsh(i * 3 + 1) * 35;
    const y = (hsh(i * 3 + 2) * H + t * spd) % H;
    line(d, x, y - 10, x, y, 160 * Math.min(1.2, inten));
    dot(d, x, y, 255, 1);
  }
  ctx.putImageData(img, 0, 0);
}

function wpUnderwater(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ray = Math.max(0, Math.sin(x * 0.08 - y * 0.03 + t * 1.2));
      const lum = ray * (1 - y / H) * 150 * Math.min(1.2, inten);
      if (lum > 18) dot(d, x, y, lum);
    }
  }
  for (let i = 0; i < 38; i++) {
    const bx = hsh(i * 2) * W + Math.sin(t * 2.2 + i) * 4;
    const by = H - ((hsh(i * 2 + 1) * H + t * (14 + (i % 5) * 4)) % H);
    dot(d, bx, by, 235, i % 3 === 0 ? 1 : 0);
  }
  ctx.putImageData(img, 0, 0);
}

function wpParticleTunnel(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  for (let ring = 0; ring < 26; ring++) {
    const z = ((ring / 26 - t * 0.45) % 1 + 1) % 1;
    const zz = Math.max(0.06, z);
    const rad = 18 / zz;
    const pts = 24;
    for (let p = 0; p < pts; p++) {
      const a = (p / pts) * Math.PI * 2 + t * 0.9 + ring * 0.2;
      const px = cx + Math.cos(a) * rad * 1.3;
      const py = cy + Math.sin(a) * rad * 0.85;
      dot(d, px, py, (1 - zz) * 255 * Math.min(1.2, inten), zz < 0.25 ? 1 : 0);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpLiquidMetal(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x * 0.06;
      const dy = y * 0.08;
      const v =
        Math.sin(dx + t * 1.6) +
        Math.sin(dy - t * 1.2) +
        Math.sin((dx + dy) * 0.7 + t * 1.4) +
        Math.cos(Math.hypot(dx - 5, dy - 4) * 1.1 - t * 2.0);
      const spec = Math.pow(Math.max(0, Math.sin(v * 1.5)), 4);
      dot(d, x, y, (45 + spec * 210) * Math.min(1.2, inten));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpFractalUniverse(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = Math.cos(t * 0.55) * 0.72;
  const cy = Math.sin(t * 0.42) * 0.45;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      let zx = ((px - W * 0.5) / (W * 0.34));
      let zy = ((py - H * 0.5) / (H * 0.34));
      let iter = 0;
      while (zx * zx + zy * zy < 4 && iter < 16) {
        const tmp = zx * zx - zy * zy + cx;
        zy = 2 * zx * zy + cy;
        zx = tmp;
        iter++;
      }
      if (iter < 16) {
        dot(d, px, py, (iter / 15) * 250 * Math.min(1.2, inten));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpDnaHelix(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  for (let y = 6; y < H - 6; y += 2) {
    const phase = y * 0.085 - t * 2.4;
    const x1 = cx + Math.sin(phase) * 34;
    const x2 = cx + Math.sin(phase + Math.PI) * 34;
    const z1 = Math.cos(phase);
    const z2 = Math.cos(phase + Math.PI);
    if (y % 6 === 0) line(d, x1, y, x2, y, 125 * Math.min(1.2, inten));
    dot(d, x1, y, 155 + z1 * 95, 1);
    dot(d, x2, y, 155 + z2 * 95, 1);
  }
  ctx.putImageData(img, 0, 0);
}

function wpInfinity(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const zBuf = new Float32Array(W * H).fill(-1e9);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const rotY = t * 0.88;
  const tiltX = 0.38 + Math.sin(t * 0.52) * 0.2;
  const cY = Math.cos(rotY);
  const sY = Math.sin(rotY);
  const cX = Math.cos(tiltX);
  const sX = Math.sin(tiltX);

  const spine = (u: number) => {
    const su = Math.sin(u);
    const cu = Math.cos(u);
    const denom = 1 + su * su;
    return {
      x: (1.28 * cu) / denom,
      y: (1.08 * su * cu) / denom,
      z: 0.28 * su
    };
  };

  const rot = (x: number, y: number, z: number) => {
    const x1 = x * cY + z * sY;
    const z1 = -x * sY + z * cY;
    const y2 = y * cX - z1 * sX;
    const z2 = y * sX + z1 * cX;
    return { x: x1, y: y2, z: z2 };
  };

  const curveSegs = 68;
  const tubeSegs = 12;
  const tubeR = 0.145;
  const rings: { x: number; y: number; z: number; nx: number; ny: number; nz: number }[][] = [];

  for (let i = 0; i <= curveSegs; i++) {
    const u = (i / curveSegs) * Math.PI * 2;
    const p = spine(u);
    const pNext = spine(u + 0.02);
    const tx = pNext.x - p.x;
    const ty = pNext.y - p.y;
    const tz = pNext.z - p.z;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    const uz = tz / tLen;

    let bx = -uy;
    let by = ux;
    const bz = 0;
    const bLen = Math.hypot(bx, by, bz) || 1;
    bx /= bLen;
    by /= bLen;

    const nx = uy * bz - uz * by;
    const ny = uz * bx - ux * bz;
    const nz = ux * by - uy * bx;

    const ring: { x: number; y: number; z: number; nx: number; ny: number; nz: number }[] = [];
    for (let j = 0; j <= tubeSegs; j++) {
      const a = (j / tubeSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lnx = bx * ca + nx * sa;
      const lny = by * ca + ny * sa;
      const lnz = bz * ca + nz * sa;
      const wp = rot(p.x + lnx * tubeR, p.y + lny * tubeR, p.z + lnz * tubeR);
      const wn = rot(lnx, lny, lnz);
      ring.push({ x: wp.x, y: wp.y, z: wp.z, nx: wn.x, ny: wn.y, nz: wn.z });
    }
    rings.push(ring);
  }

  const camDist = 4.2;
  const scale = 54;
  const mul = Math.min(1.2, 0.78 + inten * 0.22);

  const tri = (
    v0: { x: number; y: number; z: number; nx: number; ny: number; nz: number },
    v1: { x: number; y: number; z: number; nx: number; ny: number; nz: number },
    v2: { x: number; y: number; z: number; nx: number; ny: number; nz: number }
  ) => {
    const p0 = camDist / (camDist - v0.z);
    const p1 = camDist / (camDist - v1.z);
    const p2 = camDist / (camDist - v2.z);
    const x0 = cx + v0.x * scale * p0;
    const y0 = cy - v0.y * scale * p0;
    const x1 = cx + v1.x * scale * p1;
    const y1 = cy - v1.y * scale * p1;
    const x2 = cx + v2.x * scale * p2;
    const y2 = cy - v2.y * scale * p2;
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (Math.abs(area) < 0.05) return;
    const inv = 1 / area;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const w0 = ((x1 - (px + 0.5)) * (y2 - (py + 0.5)) - (y1 - (py + 0.5)) * (x2 - (px + 0.5))) * inv;
        const w1 = ((x2 - (px + 0.5)) * (y0 - (py + 0.5)) - (y2 - (py + 0.5)) * (x0 - (px + 0.5))) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;
        const z = w0 * v0.z + w1 * v1.z + w2 * v2.z;
        const idx = py * W + px;
        if (z <= zBuf[idx]) continue;
        zBuf[idx] = z;
        const nx = w0 * v0.nx + w1 * v1.nx + w2 * v2.nx;
        const ny = w0 * v0.ny + w1 * v1.ny + w2 * v2.ny;
        const nz = w0 * v0.nz + w1 * v1.nz + w2 * v2.nz;
        const len = Math.hypot(nx, ny, nz) || 1;
        const ndotl = Math.max(0, (nx * 0.45 + ny * 0.6 + nz * 0.66) / len);
        const spec = Math.pow(ndotl, 24) * 0.45;
        const rim = Math.pow(1 - Math.abs(nz / len), 2.2) * 0.25;
        const v = Math.min(255, Math.round((0.22 + 0.72 * ndotl + spec + rim) * 255 * mul));
        const pIdx = idx * 4;
        d[pIdx] = d[pIdx + 1] = d[pIdx + 2] = v;
      }
    }
  };

  for (let i = 0; i < curveSegs; i++) {
    for (let j = 0; j < tubeSegs; j++) {
      tri(rings[i][j], rings[i + 1][j], rings[i + 1][j + 1]);
      tri(rings[i][j], rings[i + 1][j + 1], rings[i][j + 1]);
    }
  }

  ctx.putImageData(img, 0, 0);
}

function wpMorphingCube(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const morph = 0.5 + 0.5 * Math.sin(t * 1.4);
  const verts = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
  ].map(([x, y, z]) => {
    const len = Math.hypot(x, y, z);
    const s = 1 - morph + (morph * 1.35) / len;
    return [x * s, y * s, z * s];
  });
  const cY = Math.cos(t * 1.1);
  const sY = Math.sin(t * 1.1);
  const cX = Math.cos(t * 0.7);
  const sX = Math.sin(t * 0.7);
  const proj = verts.map(([x, y, z]) => {
    const x1 = x * cY + z * sY;
    const z1 = -x * sY + z * cY;
    const y2 = y * cX - z1 * sX;
    const z2 = y * sX + z1 * cX;
    const p = 3.5 / (3.5 - z2);
    return [cx + x1 * 28 * p, cy + y2 * 28 * p, z2];
  });
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  for (const [a, b] of edges) {
    const lum = Math.min(255, (180 + (proj[a][2] + proj[b][2]) * 25) * Math.min(1.2, inten));
    line(d, proj[a][0], proj[a][1], proj[b][0], proj[b][1], lum);
  }
  ctx.putImageData(img, 0, 0);
}

function wpParticleExplosion(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const cycle = 0.5 - 0.5 * Math.cos(t * 1.4);
  for (let i = 0; i < 420; i++) {
    const a = hsh(i * 3) * Math.PI * 2;
    const elev = (hsh(i * 3 + 1) - 0.5) * Math.PI;
    const maxR = 14 + hsh(i * 3 + 2) * 58;
    const r = 6 + cycle * maxR;
    const px = cx + Math.cos(a) * Math.cos(elev) * r * 1.35;
    const py = cy + Math.sin(elev) * r * 0.9;
    dot(d, px, py, (255 - cycle * 85) * Math.min(1.2, inten));
  }
  ctx.putImageData(img, 0, 0);
}

function wpKineticWaves(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  for (let layer = 0; layer < 8; layer++) {
    const cy = 18 + layer * 12;
    for (let x = 0; x < W; x++) {
      const y = cy + Math.sin(x * (0.04 + layer * 0.005) + t * (1.8 + layer * 0.25)) * (8 + layer);
      dot(d, x, y, (120 + layer * 16) * Math.min(1.2, inten));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpFloatingChrome(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const orbs = [
    { x: W * 0.3, y: H * 0.45, r: 16, sp: 1.1 },
    { x: W * 0.68, y: H * 0.52, r: 22, sp: -0.8 },
    { x: W * 0.5, y: H * 0.28, r: 11, sp: 1.5 }
  ];
  for (const o of orbs) {
    const oy = o.y + Math.sin(t * 1.3 + o.x) * 6;
    for (let y = -o.r; y <= o.r; y++) {
      for (let x = -o.r; x <= o.r; x++) {
        const nx = x / o.r;
        const ny = y / o.r;
        if (nx * nx + ny * ny > 1) continue;
        const nz = Math.sqrt(1 - nx * nx - ny * ny);
        const band = Math.pow(0.5 + 0.5 * Math.cos(nx * 4 + t * o.sp * 2), 3);
        dot(d, o.x + x, oy + y, (40 + nz * 120 + band * 120) * Math.min(1.2, inten));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpFloatingFlowers(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const zBuf = new Float32Array(W * H).fill(-1e9);
  const flowers = [
    { x: W * 0.22, y: H * 0.48, sc: 18, tilt: 0.45, sp: 0.75 },
    { x: W * 0.5, y: H * 0.36, sc: 22, tilt: 0.52, sp: -0.6 },
    { x: W * 0.78, y: H * 0.52, sc: 19, tilt: 0.4, sp: 0.85 },
    { x: W * 0.36, y: H * 0.72, sc: 15, tilt: 0.58, sp: -0.9 },
    { x: W * 0.66, y: H * 0.74, sc: 16, tilt: 0.48, sp: 0.7 }
  ];
  const mul = Math.min(1.2, 0.78 + inten * 0.22);
  for (let fi = 0; fi < flowers.length; fi++) {
    const fl = flowers[fi];
    const fy = fl.y + Math.sin(t * 1.1 + fi * 1.5) * 8;
    const rot = t * fl.sp + fi;
    const cT = Math.cos(fl.tilt);
    for (let p = 0; p < 6; p++) {
      const pa = (p / 6) * Math.PI * 2 + rot;
      for (let u = 0.15; u <= 1; u += 0.08) {
        const rad = u * fl.sc;
        const w = Math.sin(u * Math.PI) * 0.38;
        for (let v = -1; v <= 1; v += 0.22) {
          const ang = pa + v * w;
          const px = fl.x + Math.cos(ang) * rad;
          const py = fy + Math.sin(ang) * rad * cT - Math.sin(u * Math.PI) * 4;
          const pz = Math.sin(ang) * rad * Math.sin(fl.tilt);
          const ix = px | 0;
          const iy = py | 0;
          if (ix >= 0 && iy >= 0 && ix < W && iy < H) {
            const idx = iy * W + ix;
            if (pz > zBuf[idx]) {
              zBuf[idx] = pz;
              const lum = Math.min(255, (70 + u * 165) * mul);
              dot(d, ix, iy, lum);
            }
          }
        }
      }
    }
    dot(d, fl.x, fy, 255, 2);
  }
  ctx.putImageData(img, 0, 0);
}

function wpMinimalSaturn(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const rad = 22;
  for (let y = -rad; y <= rad; y++) {
    for (let x = -rad; x <= rad; x++) {
      const nx = x / rad;
      const ny = y / rad;
      if (nx * nx + ny * ny > 1) continue;
      const nz = Math.sqrt(1 - nx * nx - ny * ny);
      dot(d, cx + x, cy + y, (65 + Math.max(0, nx * 0.5 - ny * 0.4 + nz * 0.7) * 175) * Math.min(1.2, inten));
    }
  }
  for (let a = 0; a < Math.PI * 2; a += 0.03) {
    const rx = Math.cos(a) * 44;
    const rz = Math.sin(a) * 44;
    const ry = rz * 0.28 + rx * 0.18;
    if (rz > 0 || Math.abs(rx) > rad * 0.9) {
      const glint = 0.65 + 0.35 * Math.cos(a * 2 - t * 1.4);
      dot(d, cx + rx, cy + ry, 220 * glint);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wpHorizon(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const hy = Math.round(H * 0.54);
  for (let x = 0; x < W; x++) {
    dot(d, x, hy, 245);
    const glow = Math.sin(x * 0.04 + t * 0.8) * 15;
    for (let dy = 1; dy < 18; dy++) {
      dot(d, x, hy - dy, Math.max(10, (180 - dy * 10 + glow) * Math.min(1.2, inten)));
    }
  }
  for (let z = 1; z < 14; z++) {
    const y = hy + (z * z) * 0.35 + ((t * 6) % 4);
    if (y < H) line(d, 0, y, W - 1, y, Math.max(25, 160 - z * 10));
  }
  ctx.putImageData(img, 0, 0);
}

function wpOrbitalGeometry(c: HTMLCanvasElement, t: number, inten = 1) {
  const { ctx, img, d } = buf(c);
  const cx = W * 0.5;
  const cy = H * 0.5;
  for (let k = 0; k < 4; k++) {
    const r = 14 + k * 11;
    const tilt = t * (0.6 + k * 0.25);
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const x = Math.cos(a) * r * Math.cos(tilt) - Math.sin(a) * r * 0.45 * Math.sin(tilt);
      const y = Math.cos(a) * r * Math.sin(tilt) + Math.sin(a) * r * 0.45 * Math.cos(tilt);
      dot(d, cx + x * 1.25, cy + y, (140 + k * 28) * Math.min(1.2, inten));
    }
  }
  ctx.putImageData(img, 0, 0);
}

function snap(fn: (c: HTMLCanvasElement, t: number, inten?: number) => void): string {
  const c = document.createElement("canvas");
  fn(c, 0.8, 1);
  return c.toDataURL("image/png");
}

const RAW_WALLPAPERS: [string, string, string, (c: HTMLCanvasElement, t: number, inten?: number) => void][] = [
  ["wp-starfield", "Infinite Starfield", "3D warp space flight", wpStarfield],
  ["wp-black-hole", "Black Hole", "Accretion disk & event horizon", wpBlackHole],
  ["wp-nebula", "Nebula", "Swirling cosmic clouds", wpNebula],
  ["wp-galaxy-collision", "Galaxy Collision", "Dual interacting spirals", wpGalaxyCollision],
  ["wp-planetary-system", "Planetary System", "Orbiting moons & central star", wpPlanetarySystem],
  ["wp-wormhole", "Wormhole", "Infinite perspective tunnel", wpWormhole],
  ["wp-digital-rain", "Digital Rain", "Layered falling code streams", wpDigitalRain],
  ["wp-ocean-waves", "Ocean Waves", "Continuous 3D wave crests", wpOceanWaves],
  ["wp-mountain-mist", "Mountain Mist", "Layered peaks & drifting fog", wpMountainMist],
  ["wp-falling-petals", "Falling Petals", "3D drifting blossom petals", wpFallingPetals],
  ["wp-rainy-window", "Rainy Window", "Sliding raindrops & reflections", wpRainyWindow],
  ["wp-underwater", "Underwater World", "Light rays & rising bubbles", wpUnderwater],
  ["wp-particle-tunnel", "3D Particle Tunnel", "Rotating depth rings", wpParticleTunnel],
  ["wp-liquid-metal", "Liquid Metal", "Morphing chrome surface", wpLiquidMetal],
  ["wp-fractal-universe", "Fractal Universe", "Animated Julia fractal", wpFractalUniverse],
  ["wp-dna-helix", "DNA Helix", "Intertwined rotating strands", wpDnaHelix],
  ["wp-infinity", "Geometric Infinity", "Rotating 3D lemniscate", wpInfinity],
  ["wp-morphing-cube", "Morphing 3D Cube", "Cube-to-sphere wireframe", wpMorphingCube],
  ["wp-particle-explosion", "Particle Explosion", "Expanding & reforming burst", wpParticleExplosion],
  ["wp-kinetic-waves", "Kinetic Waves", "Harmonic multi-layer waves", wpKineticWaves],
  ["wp-floating-chrome", "Floating Chrome Objects", "Reflective metallic orbs", wpFloatingChrome],
  ["wp-floating-flowers", "Floating Flowers", "Drifting blossoms in dark space", wpFloatingFlowers],
  ["wp-minimal-saturn", "Minimal Saturn", "Planet & tilted ring", wpMinimalSaturn],
  ["wp-horizon", "Horizon", "Glowing minimal landscape", wpHorizon],
  ["wp-orbital-geometry", "Orbital Geometry", "Interconnected rotating rings", wpOrbitalGeometry]
];

export const WALLPAPER_ITEMS: SampleItem[] = RAW_WALLPAPERS.map(([id, title, subtitle, fn]) => ({
  id,
  title,
  category: "wallpapers",
  subtitle,
  width: W,
  height: H,
  renderAt: fn,
  renderDataUrl: () => snap(fn)
}));
