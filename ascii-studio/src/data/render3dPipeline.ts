export const RENDER_SIZE = 180;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Vertex3D {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  shade: number;
}

export interface Buffer3D {
  size: number;
  data: Uint8ClampedArray;
  zBuf: Float32Array;
  img: ImageData;
  ctx: CanvasRenderingContext2D;
}

export function createBuffer3D(canvas: HTMLCanvasElement, size = RENDER_SIZE): Buffer3D {
  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 8;
    data[i + 1] = 8;
    data[i + 2] = 8;
    data[i + 3] = 255;
  }
  const zBuf = new Float32Array(size * size).fill(-1e9);
  return { size, data, zBuf, img, ctx };
}

export function commitBuffer3D(buf: Buffer3D) {
  buf.ctx.putImageData(buf.img, 0, 0);
}

export function setPixel3D(buf: Buffer3D, px: number, py: number, z: number, lum: number) {
  const ix = px | 0;
  const iy = py | 0;
  if (ix < 0 || iy < 0 || ix >= buf.size || iy >= buf.size) return;
  const idx = iy * buf.size + ix;
  if (z <= buf.zBuf[idx]) return;
  buf.zBuf[idx] = z;
  const v = Math.max(8, Math.min(255, (lum * 255) | 0));
  const p = idx * 4;
  buf.data[p] = v;
  buf.data[p + 1] = v;
  buf.data[p + 2] = v;
}

export function rotateYX(x: number, y: number, z: number, cosY: number, sinY: number, cosX: number, sinX: number): Vec3 {
  const x1 = x * cosY + z * sinY;
  const z1 = -x * sinY + z * cosY;
  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;
  return { x: x1, y: y2, z: z2 };
}

export function shadeNormal(
  nx: number,
  ny: number,
  nz: number,
  baseShade: number,
  twoSided: boolean,
  specPower = 24,
  specWeight = 0.35
): number {
  const len = Math.hypot(nx, ny, nz) || 1;
  const ux = nx / len;
  const uy = ny / len;
  const uz = nz / len;

  const lx = 0.48;
  const ly = 0.62;
  const lz = 0.62;

  let ndotl = ux * lx + uy * ly + uz * lz;
  if (twoSided) {
    ndotl = Math.abs(ndotl);
  } else {
    ndotl = Math.max(0, ndotl);
  }

  const hz = lz + 1;
  const hLen = Math.hypot(lx, ly, hz) || 1;
  let ndoth = (ux * lx + uy * ly + uz * hz) / hLen;
  ndoth = twoSided ? Math.abs(ndoth) : Math.max(0, ndoth);
  const spec = Math.pow(ndoth, specPower) * specWeight;
  const rim = Math.pow(1 - Math.abs(uz), 2.2) * 0.24;

  return Math.min(1, baseShade * (0.24 + 0.76 * ndotl) + spec + rim);
}

export function drawTriangle3D(
  buf: Buffer3D,
  v0: Vertex3D,
  v1: Vertex3D,
  v2: Vertex3D,
  cx: number,
  cy: number,
  scale: number,
  camDist: number,
  twoSided: boolean,
  specPower = 24,
  specWeight = 0.3
) {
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
  if (!twoSided && area > 0) return;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
  const maxX = Math.min(buf.size - 1, Math.ceil(Math.max(x0, x1, x2)));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const maxY = Math.min(buf.size - 1, Math.ceil(Math.max(y0, y1, y2)));

  const invArea = 1 / area;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const sx = px + 0.5;
      const sy = py + 0.5;
      const w0 = ((x1 - sx) * (y2 - sy) - (y1 - sy) * (x2 - sx)) * invArea;
      const w1 = ((x2 - sx) * (y0 - sy) - (y2 - sy) * (x0 - sx)) * invArea;
      const w2 = 1 - w0 - w1;
      if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;

      const z = w0 * v0.z + w1 * v1.z + w2 * v2.z;
      const idx = py * buf.size + px;
      if (z <= buf.zBuf[idx]) continue;

      const nx = w0 * v0.nx + w1 * v1.nx + w2 * v2.nx;
      const ny = w0 * v0.ny + w1 * v1.ny + w2 * v2.ny;
      const nz = w0 * v0.nz + w1 * v1.nz + w2 * v2.nz;
      const sh = w0 * v0.shade + w1 * v1.shade + w2 * v2.shade;

      const lum = shadeNormal(nx, ny, nz, sh, twoSided, specPower, specWeight);
      buf.zBuf[idx] = z;
      const v = Math.max(8, Math.min(255, (lum * 255) | 0));
      const p = idx * 4;
      buf.data[p] = v;
      buf.data[p + 1] = v;
      buf.data[p + 2] = v;
    }
  }
}

export function drawQuad3D(
  buf: Buffer3D,
  v00: Vertex3D,
  v10: Vertex3D,
  v11: Vertex3D,
  v01: Vertex3D,
  cx: number,
  cy: number,
  scale: number,
  camDist: number,
  twoSided: boolean,
  specPower = 24,
  specWeight = 0.3
) {
  drawTriangle3D(buf, v00, v10, v11, cx, cy, scale, camDist, twoSided, specPower, specWeight);
  drawTriangle3D(buf, v00, v11, v01, cx, cy, scale, camDist, twoSided, specPower, specWeight);
}

export function drawLine3D(
  buf: Buffer3D,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  scale: number,
  camDist: number,
  lumA: number,
  lumB: number,
  thickness = 1
) {
  const pa = camDist / (camDist - az);
  const pb = camDist / (camDist - bz);
  const x0 = cx + ax * scale * pa;
  const y0 = cy - ay * scale * pa;
  const x1 = cx + bx * scale * pb;
  const y1 = cy - by * scale * pb;

  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = x0 + (x1 - x0) * u;
    const y = y0 + (y1 - y0) * u;
    const z = az + (bz - az) * u;
    const lum = lumA + (lumB - lumA) * u;
    if (thickness <= 1) {
      setPixel3D(buf, x, y, z, lum);
    } else {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx * dx + dy * dy <= 1) {
            setPixel3D(buf, x + dx, y + dy, z, lum * (dx === 0 && dy === 0 ? 1 : 0.78));
          }
        }
      }
    }
  }
}
