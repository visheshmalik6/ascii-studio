import { CHARACTER_SETS, DETAIL_PRESETS, THEMES } from "../config/presets";
import { createEngineBuffers, sampleAsciiFrame } from "./asciiEngine";
import type { AsciiFrame, MediaSource, StudioSettings } from "../types/studio";

const PIPELINE_3D_SCRIPT = `
const RENDER_SIZE = 180;
function createBuffer3D(canvas, size) {
  const s = size || RENDER_SIZE;
  if (canvas.width !== s) canvas.width = s;
  if (canvas.height !== s) canvas.height = s;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(s, s);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) { data[i] = 8; data[i + 1] = 8; data[i + 2] = 8; data[i + 3] = 255; }
  const zBuf = new Float32Array(s * s).fill(-1e9);
  return { size: s, data, zBuf, img, ctx };
}
function commitBuffer3D(buf) { buf.ctx.putImageData(buf.img, 0, 0); }
function setPixel3D(buf, px, py, z, lum) {
  const ix = px | 0, iy = py | 0;
  if (ix < 0 || iy < 0 || ix >= buf.size || iy >= buf.size) return;
  const idx = iy * buf.size + ix;
  if (z <= buf.zBuf[idx]) return;
  buf.zBuf[idx] = z;
  const v = Math.max(8, Math.min(255, (lum * 255) | 0));
  const p = idx * 4;
  buf.data[p] = v; buf.data[p + 1] = v; buf.data[p + 2] = v;
}
function rotateYX(x, y, z, cosY, sinY, cosX, sinX) {
  const x1 = x * cosY + z * sinY;
  const z1 = -x * sinY + z * cosY;
  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;
  return { x: x1, y: y2, z: z2 };
}
function shadeNormal(nx, ny, nz, baseShade, twoSided, specPower, specWeight) {
  const len = Math.hypot(nx, ny, nz) || 1;
  const ux = nx / len, uy = ny / len, uz = nz / len;
  const lx = 0.48, ly = 0.62, lz = 0.62;
  let ndotl = ux * lx + uy * ly + uz * lz;
  ndotl = twoSided ? Math.abs(ndotl) : Math.max(0, ndotl);
  const hz = lz + 1, hLen = Math.hypot(lx, ly, hz) || 1;
  let ndoth = (ux * lx + uy * ly + uz * hz) / hLen;
  ndoth = twoSided ? Math.abs(ndoth) : Math.max(0, ndoth);
  const spec = Math.pow(ndoth, specPower) * specWeight;
  const rim = Math.pow(1 - Math.abs(uz), 2.2) * 0.24;
  return Math.min(1, baseShade * (0.24 + 0.76 * ndotl) + spec + rim);
}
function drawTriangle3D(buf, v0, v1, v2, cx, cy, scale, camDist, twoSided, specPower, specWeight) {
  const p0 = camDist / (camDist - v0.z), p1 = camDist / (camDist - v1.z), p2 = camDist / (camDist - v2.z);
  const x0 = cx + v0.x * scale * p0, y0 = cy - v0.y * scale * p0;
  const x1 = cx + v1.x * scale * p1, y1 = cy - v1.y * scale * p1;
  const x2 = cx + v2.x * scale * p2, y2 = cy - v2.y * scale * p2;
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
      const sx = px + 0.5, sy = py + 0.5;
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
      buf.data[p] = v; buf.data[p + 1] = v; buf.data[p + 2] = v;
    }
  }
}
function drawQuad3D(buf, v00, v10, v11, v01, cx, cy, scale, camDist, twoSided, specPower, specWeight) {
  drawTriangle3D(buf, v00, v10, v11, cx, cy, scale, camDist, twoSided, specPower, specWeight);
  drawTriangle3D(buf, v00, v11, v01, cx, cy, scale, camDist, twoSided, specPower, specWeight);
}
function drawLine3D(buf, ax, ay, az, bx, by, bz, cx, cy, scale, camDist, lumA, lumB, thickness) {
  const pa = camDist / (camDist - az), pb = camDist / (camDist - bz);
  const x0 = cx + ax * scale * pa, y0 = cy - ay * scale * pa;
  const x1 = cx + bx * scale * pb, y1 = cy - by * scale * pb;
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, z = az + (bz - az) * u, lum = lumA + (lumB - lumA) * u;
    if (thickness <= 1) { setPixel3D(buf, x, y, z, lum); }
    else {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx * dx + dy * dy <= 1) setPixel3D(buf, x + dx, y + dy, z, lum * (dx === 0 && dy === 0 ? 1 : 0.78));
    }
  }
}`;

const ROSE_BUILDER_SCRIPT = `
function buildRoseIntoBuffer(buf, t) {
  const s = buf.size, cx = s * 0.5, cy = s * 0.41, scale = s * 0.27, camDist = 4.2;
  const rotY = t * 0.65, tiltX = 0.44 + Math.sin(t * 0.7) * 0.08;
  const cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(tiltX), sX = Math.sin(tiltX);
  const makeVert = (px, py, pz, nx, ny, nz, shade) => {
    const p = rotateYX(px, py, pz, cY, sY, cX, sX);
    const n = rotateYX(nx, ny, nz, cY, sY, cX, sX);
    return { x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, shade };
  };
  const drawPetal = (baseAngle, petalR, openTilt, petalW, yOffset, heightScale, curlAmt, baseBright) => {
    const uSteps = 6, vSteps = 6, grid = [];
    for (let ui = 0; ui <= uSteps; ui++) {
      const u = ui / uSteps, row = [];
      for (let vi = 0; vi <= vSteps; vi++) {
        const v = (vi / vSteps) * 2 - 1;
        const cup = Math.sin(u * Math.PI * 0.88), taper = Math.sin(Math.pow(u, 0.75) * Math.PI * 0.85);
        const theta = baseAngle + v * petalW * (0.42 + 0.58 * taper);
        const curl = Math.pow(Math.max(0, u - 0.55) / 0.45, 2) * curlAmt * (1 - 0.35 * v * v);
        const radial = 0.06 + u * petalR * Math.sin(openTilt) + curl * 0.45;
        const y = yOffset + (cup * 0.54 * Math.cos(openTilt * 0.65) - u * 0.12) * heightScale - curl;
        const px = Math.cos(theta) * radial, pz = Math.sin(theta) * radial;
        const nx = Math.cos(theta) * (0.65 + 0.25 * u), nz = Math.sin(theta) * (0.65 + 0.25 * u), ny = 0.42 + (1 - u) * 0.35;
        const crease = 0.16 + 0.84 * Math.pow(u, 1.05), lip = Math.pow(u, 2.4) * 0.38;
        const shade = Math.min(1, baseBright * crease * (0.74 + 0.26 * Math.abs(v)) + lip);
        row.push(makeVert(px, y, pz, nx, ny, nz, shade));
      }
      grid.push(row);
    }
    for (let ui = 0; ui < uSteps; ui++) for (let vi = 0; vi < vSteps; vi++) drawQuad3D(buf, grid[ui][vi], grid[ui + 1][vi], grid[ui + 1][vi + 1], grid[ui][vi + 1], cx, cy, scale, camDist, true, 24, 0.3);
  };
  for (let i = 0; i < 6; i++) drawPetal(i * 2.39996, 0.28, 0.22 + i * 0.04, 0.62, 0.22 - i * 0.02, 0.96, 0.06, 0.58 + i * 0.04);
  for (let i = 0; i < 7; i++) drawPetal(0.4 + i * ((Math.PI * 2) / 7) + i * 0.18, 0.54, 0.54 + (i % 2) * 0.08, 0.56, 0.08, 0.88, 0.18, 0.68);
  for (let i = 0; i < 8; i++) drawPetal(0.85 + i * ((Math.PI * 2) / 8) + i * 0.12, 0.84, 0.9 + (i % 2) * 0.1, 0.54, -0.06, 0.8, 0.3, 0.76);
  const stemSegs = 7, stemSides = 8;
  for (let si = 0; si < stemSegs; si++) {
    const y0 = -0.18 - (si / stemSegs) * 1.18, y1 = -0.18 - ((si + 1) / stemSegs) * 1.18;
    const sw0 = Math.sin((si / stemSegs) * 2.4) * 0.05, sw1 = Math.sin(((si + 1) / stemSegs) * 2.4) * 0.05;
    for (let a = 0; a < stemSides; a++) {
      const th0 = (a / stemSides) * Math.PI * 2, th1 = ((a + 1) / stemSides) * Math.PI * 2, r = 0.078;
      drawQuad3D(buf, makeVert(sw0 + Math.cos(th0) * r, y0, Math.sin(th0) * r, Math.cos(th0), 0, Math.sin(th0), 0.72), makeVert(sw1 + Math.cos(th0) * r, y1, Math.sin(th0) * r, Math.cos(th0), 0, Math.sin(th0), 0.72), makeVert(sw1 + Math.cos(th1) * r, y1, Math.sin(th1) * r, Math.cos(th1), 0, Math.sin(th1), 0.72), makeVert(sw0 + Math.cos(th1) * r, y0, Math.sin(th1) * r, Math.cos(th1), 0, Math.sin(th1), 0.72), cx, cy, scale, camDist, false, 16, 0.18);
    }
  }
  const leafAngles = [0.2, 2.3, 4.4];
  for (let li = 0; li < leafAngles.length; li++) {
    const la = leafAngles[li], ca = Math.cos(la), sa = Math.sin(la), lyBase = -0.54 - li * 0.18, lu = 5, lv = 4, lGrid = [];
    for (let ui = 0; ui <= lu; ui++) {
      const u = ui / lu, row = [];
      for (let vi = 0; vi <= lv; vi++) {
        const v = (vi / lv) * 2 - 1, w = Math.sin(u * Math.PI) * 0.3, reach = 0.06 + u * 0.78, droop = u * 0.14 - u * u * 0.18;
        row.push(makeVert(reach * ca - v * w * sa, lyBase + droop - v * v * 0.04, reach * sa + v * w * ca, ca * 0.3, 0.85, sa * 0.3, 0.74));
      }
      lGrid.push(row);
    }
    for (let ui = 0; ui < lu; ui++) for (let vi = 0; vi < lv; vi++) drawQuad3D(buf, lGrid[ui][vi], lGrid[ui + 1][vi], lGrid[ui + 1][vi + 1], lGrid[ui][vi + 1], cx, cy, scale, camDist, true, 14, 0.22);
  }
}`;

const PROCEDURAL_SCRIPTS: Record<string, string> = {
  "geometric-sphere": `
function renderSample(canvas, t) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.5, radius = s * 0.24, angle = t * 1.45;
  const cosA = Math.cos(angle), sinA = Math.sin(angle), cosT = Math.cos(0.35), sinT = Math.sin(0.35);
  const l1x = Math.cos(angle * 0.9) * 0.72, l1y = -0.52, l1z = Math.sin(angle * 0.9) * 0.45 + 0.55;
  const lLen = Math.hypot(l1x, l1y, l1z) || 1, lx = l1x / lLen, ly = l1y / lLen, lz = l1z / lLen;
  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      const nx = (px - cx) / radius, ny = (py - cy) / radius, r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      const rvx = 2 * nz * nx, rvy = 2 * nz * ny, rvz = 2 * nz * nz - 1;
      const rx = rvx * cosA + rvz * sinA, rz0 = -rvx * sinA + rvz * cosA;
      const ry = rvy * cosT - rz0 * sinT, rz = rvy * sinT + rz0 * cosT;
      const diag = Math.sin((rx + ry) * 3.8 + angle * 0.6);
      const horizon = ry < 0.05 ? 0.64 + 0.3 * (1 + ry) : 0.08 + 0.22 * Math.max(0, diag);
      const band = Math.pow(Math.max(0, Math.cos(Math.atan2(rz, rx) * 3.0 + ry * 2.4)), 5) * 0.52;
      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const hz = lz + 1, hLen = Math.hypot(lx, ly, hz) || 1;
      const spec = Math.pow(Math.max(0, (nx * lx + ny * ly + nz * hz) / hLen), 36);
      const fresnel = Math.pow(1 - nz, 2.3) * 0.58;
      setPixel3D(buf, px, py, nz, Math.min(1, 0.08 + horizon * 0.48 + band + ndotl * 0.25 + spec * 0.98 + fresnel));
    }
  }
  const drawRing = (ringR, tiltX, tiltZ, speed, phaseOffset) => {
    const segs = 120, cX = Math.cos(tiltX), sX = Math.sin(tiltX), cZ = Math.cos(tiltZ), sZ = Math.sin(tiltZ), orbitRot = t * speed + phaseOffset;
    const pt = (i) => {
      const a = (i / segs) * Math.PI * 2, x0 = Math.cos(a) * ringR, z0 = Math.sin(a) * ringR;
      const y1 = -z0 * sX, z1 = z0 * cX, x2 = x0 * cZ - y1 * sZ, y2 = x0 * sZ + y1 * cZ;
      const glint = 0.48 + 0.52 * Math.pow(0.5 + 0.5 * Math.cos(a * 2 - orbitRot), 2);
      const depthShade = 0.52 + 0.48 * ((z1 + ringR) / (2 * ringR));
      return { x: x2, y: -y2, z: z1, lum: Math.min(1, glint * depthShade * 0.96) };
    };
    let prev = pt(0);
    for (let i = 1; i <= segs; i++) {
      const curr = pt(i);
      drawLine3D(buf, prev.x, prev.y, prev.z, curr.x, curr.y, curr.z, cx, cy, radius, 100, prev.lum, curr.lum, 2);
      prev = curr;
    }
  };
  drawRing(1.38, 1.12, 0.42, 1.85, 0);
  drawRing(1.56, -1.05, -0.58, -1.35, 1.2);
  commitBuffer3D(buf);
}`,
  "rotating-rose": `
${ROSE_BUILDER_SCRIPT}
function renderSample(canvas, t) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  buildRoseIntoBuffer(buf, t);
  commitBuffer3D(buf);
}`,
  "lily-bouquet": `
function renderSample(canvas, t) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.52, scale = s * 0.26, camDist = 4.2;
  const rotY = t * 0.68, cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(0.32), sX = Math.sin(0.32);
  const lilies = [
    { ox: 0, oy: 0.64, oz: 0, tiltX: 0.12, tiltZ: 0, size: 0.62 },
    { ox: -0.62, oy: 0.18, oz: 0.34, tiltX: 0.56, tiltZ: 0.58, size: 0.56 },
    { ox: 0.62, oy: 0.16, oz: 0.3, tiltX: 0.52, tiltZ: -0.58, size: 0.56 },
    { ox: -0.18, oy: 0.24, oz: -0.54, tiltX: -0.52, tiltZ: 0.24, size: 0.54 },
    { ox: 0.24, oy: -0.04, oz: 0.56, tiltX: 0.76, tiltZ: -0.24, size: 0.5 }
  ];
  for (let li = 0; li < lilies.length; li++) {
    const lily = lilies[li], clX = Math.cos(lily.tiltX), slX = Math.sin(lily.tiltX), clZ = Math.cos(lily.tiltZ), slZ = Math.sin(lily.tiltZ);
    const place = (lx, ly, lz, nx, ny, nz, shade) => {
      const y1 = ly * clX - lz * slX, z1 = ly * slX + lz * clX, x2 = lx * clZ - y1 * slZ, y2 = lx * slZ + y1 * clZ;
      const ny1 = ny * clX - nz * slX, nz1 = ny * slX + nz * clX, nx2 = nx * clZ - ny1 * slZ, ny2 = nx * slZ + ny1 * clZ;
      const wp = rotateYX(lily.ox + x2 * lily.size, lily.oy + y2 * lily.size, lily.oz + z1 * lily.size, cY, sY, cX, sX);
      const wn = rotateYX(nx2, ny2, nz1, cY, sY, cX, sX);
      return { x: wp.x, y: wp.y, z: wp.z, nx: wn.x, ny: wn.y, nz: wn.z, shade };
    };
    for (let p = 0; p < 6; p++) {
      const pAngle = (p / 6) * Math.PI * 2, cp = Math.cos(pAngle), sp = Math.sin(pAngle);
      const uSteps = 6, vSteps = 4, pGrid = [];
      for (let ui = 0; ui <= uSteps; ui++) {
        const u = ui / uSteps, flare = u < 0.3 ? 0.07 + u * 0.45 : 0.2 + Math.pow((u - 0.3) / 0.7, 1.35) * 0.78;
        const height = u * 0.78 - Math.pow(u, 3.2) * 0.34, width = Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.3, row = [];
        for (let vi = 0; vi <= vSteps; vi++) {
          const v = (vi / vSteps) * 2 - 1;
          row.push(place(cp * flare - sp * v * width, height - v * v * 0.07 * u, sp * flare + cp * v * width, cp * 0.62, 0.72, sp * 0.62, 0.24 + 0.72 * Math.pow(u, 0.7)));
        }
        pGrid.push(row);
      }
      for (let ui = 0; ui < uSteps; ui++) for (let vi = 0; vi < vSteps; vi++) drawQuad3D(buf, pGrid[ui][vi], pGrid[ui + 1][vi], pGrid[ui + 1][vi + 1], pGrid[ui][vi + 1], cx, cy, scale, camDist, true, 18, 0.26);
    }
    for (let st = 0; st < 5; st++) {
      const sa = (st / 5) * Math.PI * 2 + 0.3;
      const p0 = place(0, 0.14, 0, 0, 1, 0, 0.5), p1 = place(Math.cos(sa) * 0.17, 0.76, Math.sin(sa) * 0.17, 0, 1, 0, 1);
      drawLine3D(buf, p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, cx, cy, scale, camDist, 0.45, 1.0, 2);
    }
    const sTop = rotateYX(lily.ox, lily.oy, lily.oz, cY, sY, cX, sX);
    const sBot = rotateYX(lily.ox * 0.14, -1.02, lily.oz * 0.14, cY, sY, cX, sX);
    drawLine3D(buf, sTop.x, sTop.y, sTop.z, sBot.x, sBot.y, sBot.z, cx, cy, scale, camDist, 0.58, 0.38, 2);
  }
  for (let li = 0; li < 4; li++) {
    const la = (li / 4) * Math.PI * 2 + 0.4, ca = Math.cos(la), sa = Math.sin(la), lu = 5, lv = 3, lGrid = [];
    for (let ui = 0; ui <= lu; ui++) {
      const u = ui / lu, row = [];
      for (let vi = 0; vi <= lv; vi++) {
        const v = (vi / lv) * 2 - 1, w = Math.sin(u * Math.PI) * 0.16, reach = 0.08 + u * 0.85, ly = -0.62 + Math.sin(u * Math.PI * 0.85) * 0.42 - u * 0.25;
        const wp = rotateYX(reach * ca - v * w * sa, ly, reach * sa + v * w * ca, cY, sY, cX, sX);
        const wn = rotateYX(ca * 0.3, 0.85, sa * 0.3, cY, sY, cX, sX);
        row.push({ x: wp.x, y: wp.y, z: wp.z, nx: wn.x, ny: wn.y, nz: wn.z, shade: 0.52 + u * 0.2 });
      }
      lGrid.push(row);
    }
    for (let ui = 0; ui < lu; ui++) for (let vi = 0; vi < lv; vi++) drawQuad3D(buf, lGrid[ui][vi], lGrid[ui + 1][vi], lGrid[ui + 1][vi + 1], lGrid[ui][vi + 1], cx, cy, scale, camDist, true, 12, 0.15);
  }
  commitBuffer3D(buf);
}`,
  "torus-donut": `
function renderSample(canvas, t) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.5, scale = s * 0.22, camDist = 4.4;
  const A = t * 1.1, B = t * 0.68, cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
  const R1 = 0.44, R2 = 1.02, uSegs = 26, vSegs = 40, ring = [];
  for (let vi = 0; vi <= vSegs; vi++) {
    const phi = (vi / vSegs) * Math.PI * 2, cp = Math.cos(phi), sp = Math.sin(phi), col = [];
    for (let ui = 0; ui <= uSegs; ui++) {
      const theta = (ui / uSegs) * Math.PI * 2, ct = Math.cos(theta), st = Math.sin(theta);
      const p = rotateYX((R2 + R1 * ct) * cp, R1 * st, (R2 + R1 * ct) * sp, cB, sB, cA, sA);
      const n = rotateYX(ct * cp, st, ct * sp, cB, sB, cA, sA);
      col.push({ x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, shade: 0.88 });
    }
    ring.push(col);
  }
  for (let vi = 0; vi < vSegs; vi++) for (let ui = 0; ui < uSegs; ui++) drawQuad3D(buf, ring[vi][ui], ring[vi + 1][ui], ring[vi + 1][ui + 1], ring[vi][ui + 1], cx, cy, scale, camDist, false, 32, 0.45);
  commitBuffer3D(buf);
}`,
  "wireframe-heart": `
function renderSample(canvas, t) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.48, pulse = 1 + 0.055 * Math.sin(t * 3.2), scale = s * 0.02 * pulse, camDist = 48;
  const rotY = t * 0.95, cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(0.22), sX = Math.sin(0.22);
  const sampleHeart = (u, v) => {
    const su = Math.sin(u), cu = Math.cos(u);
    const p = rotateYX(16 * su * su * su * Math.sin(v), 13 * cu - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u), 6.5 * su * Math.cos(v), cY, sY, cX, sX);
    return { x: p.x, y: p.y, z: p.z, lum: Math.min(1, Math.max(0.26, 0.58 + p.z / 20)) };
  };
  for (let m = 0; m < 16; m++) {
    const v = (m / 16) * Math.PI * 2;
    let prev = sampleHeart(0, v);
    for (let ui = 1; ui <= 26; ui++) {
      const curr = sampleHeart((ui / 26) * Math.PI, v);
      drawLine3D(buf, prev.x, prev.y, prev.z, curr.x, curr.y, curr.z, cx, cy, scale, camDist, prev.lum, curr.lum, 2);
      prev = curr;
    }
  }
  for (let p = 1; p < 10; p++) {
    const u = (p / 10) * Math.PI;
    let prev = sampleHeart(u, 0);
    for (let vi = 1; vi <= 32; vi++) {
      const curr = sampleHeart(u, (vi / 32) * Math.PI * 2);
      drawLine3D(buf, prev.x, prev.y, prev.z, curr.x, curr.y, curr.z, cx, cy, scale, camDist, prev.lum, curr.lum, 2);
      prev = curr;
    }
  }
  commitBuffer3D(buf);
}`,
  "saturn-3d": `
function renderSample(canvas, t, intensity) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.5, radius = s * 0.19, rot = t * 0.7;
  const tiltX = 0.42, tiltZ = -0.26, cX = Math.cos(tiltX), sX = Math.sin(tiltX), cZ = Math.cos(tiltZ), sZ = Math.sin(tiltZ);
  const inten = intensity === undefined ? 1 : intensity;
  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      const nx = (px - cx) / radius, ny = (py - cy) / radius, r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2), lon = Math.atan2(nx, nz) + rot, lat = ny;
      const bands = 0.5 + 0.5 * Math.sin(lat * 14 + Math.sin(lon * 2) * 0.35);
      const storm = Math.exp(-Math.pow((lat - 0.28) * 6, 2) - Math.pow(Math.sin(lon - 1.2) * 3, 2)) * 0.35;
      const ndotl = Math.max(0.1, nx * 0.55 - ny * 0.45 + nz * 0.7);
      const atmo = Math.pow(1 - nz, 2.2) * 0.42;
      const ringShadow = Math.abs(ny + nx * 0.18) < 0.08 && nx > -0.2 ? 0.55 : 1;
      const lum = Math.min(1, ((0.24 + bands * 0.38 + storm) * ndotl * ringShadow + atmo) * Math.min(1.3, 0.8 + inten * 0.2));
      setPixel3D(buf, px, py, nz, lum);
    }
  }
  const ringBands = [[1.32, 1.66, 0.88], [1.74, 2.04, 0.72]], segs = 72;
  for (let b = 0; b < ringBands.length; b++) {
    const rIn = ringBands[b][0], rOut = ringBands[b][1], base = ringBands[b][2];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + t * 0.3, a1 = ((i + 1) / segs) * Math.PI * 2 + t * 0.3;
      const pt = (ang, rr) => {
        const x0 = Math.cos(ang) * rr, z0 = Math.sin(ang) * rr;
        const y1 = -z0 * sX, z1 = z0 * cX, x2 = x0 * cZ - y1 * sZ, y2 = x0 * sZ + y1 * cZ;
        const shadow = z1 < 0 && Math.abs(x2) < 0.92 ? 0.28 : 1;
        return { x: x2, y: -y2, z: z1, nx: 0, ny: 0.85, nz: 0.5, shade: base * shadow * (0.68 + 0.32 * ((z1 + rOut) / (2 * rOut))) };
      };
      drawQuad3D(buf, pt(a0, rIn), pt(a0, rOut), pt(a1, rOut), pt(a1, rIn), cx, cy, radius, 100, true, 12, 0.15);
    }
  }
  commitBuffer3D(buf);
}`,
  "rotating-galaxy": `
function renderSample(canvas, t, intensity) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.5, arms = 4, count = 2100;
  const tilt = 0.58 + Math.sin(t * 0.42) * 0.1, camYaw = Math.sin(t * 0.25) * 0.14;
  const cT = Math.cos(tilt), sT = Math.sin(tilt), cW = Math.cos(camYaw), sW = Math.sin(camYaw);
  const inten = intensity === undefined ? 1 : intensity, mul = Math.min(1.25, 0.75 + inten * 0.25);
  for (let i = 0; i < count; i++) {
    const s1 = Math.sin(i * 12.9898 + 1.3) * 43758.5453, rand1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 78.233 + 4.7) * 23421.631, rand2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 45.164 + 9.1) * 19283.741, rand3 = s3 - Math.floor(s3);
    const isCore = i < 420, arm = i % arms;
    const r = isCore ? Math.pow(rand1, 1.45) * 0.22 : 0.12 + Math.pow(rand1, 1.05) * 0.84;
    const spin = Math.log(1 + r * 4.2) * 3.1 - t * (1.15 - r * 0.45);
    const spread = isCore ? (rand2 - 0.5) * Math.PI * 2 : (rand2 - 0.5) * (0.14 + r * 0.16);
    const angle = (arm / arms) * Math.PI * 2 + spin + spread;
    const thick = (rand3 - 0.5) * (isCore ? 0.18 : 0.08 * (1 - r * 0.6));
    const x0 = Math.cos(angle) * r, z0 = Math.sin(angle) * r;
    const x1 = x0 * cW + z0 * sW, z1 = -x0 * sW + z0 * cW, y2 = thick * cT - z1 * sT, z2 = thick * sT + z1 * cT;
    const persp = 3.0 / (3.0 - z2), sx = cx + x1 * s * 0.44 * persp, sy = cy + y2 * s * 0.44 * persp;
    const coreGlow = Math.exp(-r * 4.2), knot = rand3 > 0.88 && !isCore ? 0.24 : 0;
    const lum = Math.min(1, (0.26 + coreGlow * 0.78 + (1 - r) * 0.24 + knot) * mul);
    if (isCore || knot > 0) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx * dx + dy * dy <= 1) setPixel3D(buf, sx + dx, sy + dy, z2, lum * (dx === 0 && dy === 0 ? 1 : 0.76));
    } else if (r < 0.62) {
      setPixel3D(buf, sx, sy, z2, lum); setPixel3D(buf, sx + 1, sy, z2, lum * 0.72);
    } else {
      setPixel3D(buf, sx, sy, z2, lum * 0.85);
    }
  }
  commitBuffer3D(buf);
}`,
  "rose-universe": `
${ROSE_BUILDER_SCRIPT}
function renderSample(canvas, t, intensity) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  buildRoseIntoBuffer(buf, t * 0.78);
  const s = buf.size, inten = intensity === undefined ? 1 : intensity, mul = Math.min(1.2, 0.75 + inten * 0.25);
  for (let i = 0; i < 160; i++) {
    const s1 = Math.sin(i * 41.3 + 3.1) * 19283.4, r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 93.7 + 7.2) * 31829.7, r2 = s2 - Math.floor(s2);
    const orbitR = 0.55 + r1 * 0.65, ang = r2 * Math.PI * 2 + t * (0.45 + r1 * 0.55), yOff = (r1 - 0.5) * 1.1 + Math.sin(t * 1.3 + i) * 0.08;
    const x3 = Math.cos(ang) * orbitR, z3 = Math.sin(ang) * orbitR, persp = 4.2 / (4.2 - z3);
    const px = s * 0.5 + x3 * s * 0.34 * persp, py = s * 0.46 + yOff * s * 0.32 * persp;
    const lum = Math.min(1, (0.45 + 0.55 * Math.sin(t * 3.5 + i * 2.1)) * 0.94 * mul);
    setPixel3D(buf, px, py, z3, lum);
    if (z3 > 0.2) setPixel3D(buf, px + 1, py, z3, lum * 0.75);
  }
  commitBuffer3D(buf);
}`,
  "wp-infinity": `
function renderSample(canvas, t, intensity) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size, cx = s * 0.5, cy = s * 0.5, scale = 54, camDist = 4.2;
  const rotY = t * 0.88, tiltX = 0.38 + Math.sin(t * 0.52) * 0.2;
  const cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(tiltX), sX = Math.sin(tiltX);
  const inten = intensity === undefined ? 1 : intensity, mul = Math.min(1.2, 0.78 + inten * 0.22);
  const spine = (u) => {
    const su = Math.sin(u), cu = Math.cos(u), denom = 1 + su * su;
    return { x: (1.28 * cu) / denom, y: (1.08 * su * cu) / denom, z: 0.28 * su };
  };
  const curveSegs = 68, tubeSegs = 12, tubeR = 0.145, rings = [];
  for (let i = 0; i <= curveSegs; i++) {
    const u = (i / curveSegs) * Math.PI * 2, p = spine(u), pNext = spine(u + 0.02);
    const tx = pNext.x - p.x, ty = pNext.y - p.y, tz = pNext.z - p.z, tLen = Math.hypot(tx, ty, tz) || 1;
    const ux = tx / tLen, uy = ty / tLen, uz = tz / tLen;
    let bx = -uy, by = ux;
    const bLen = Math.hypot(bx, by) || 1;
    bx /= bLen; by /= bLen;
    const nx = -uz * by, ny = uz * bx, nz = ux * by - uy * bx, ring = [];
    for (let j = 0; j <= tubeSegs; j++) {
      const a = (j / tubeSegs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const lnx = bx * ca + nx * sa, lny = by * ca + ny * sa, lnz = nz * sa;
      const wp = rotateYX(p.x + lnx * tubeR, p.y + lny * tubeR, p.z + lnz * tubeR, cY, sY, cX, sX);
      const wn = rotateYX(lnx, lny, lnz, cY, sY, cX, sX);
      ring.push({ x: wp.x, y: wp.y, z: wp.z, nx: wn.x, ny: wn.y, nz: wn.z, shade: 0.92 * mul });
    }
    rings.push(ring);
  }
  for (let i = 0; i < curveSegs; i++) for (let j = 0; j < tubeSegs; j++) drawQuad3D(buf, rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1], cx, cy, scale, camDist, true, 24, 0.45);
  commitBuffer3D(buf);
}`
};

function buildSharedDrawScript(settings: StudioSettings): string {
  const theme = THEMES[settings.theme];
  return `
const THEME = ${JSON.stringify(theme)};
const SETTINGS = ${JSON.stringify({
    theme: settings.theme,
    customText: settings.customText,
    effects: settings.effects,
    effectParams: settings.effectParams,
    bgBrightness: settings.bgBrightness,
    framing: settings.framing
  })};
const FONT = "'Courier New', ui-monospace, Menlo, monospace";
const RAIN_GLYPHS = "0123456789$+-*/=%\\"'#&_(),.;:?!\\\\|{}<>[]^~";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash = (a, b, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

function drawFrame(ctx, frame, W, H, t) {
  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, W, H);
  const gridW = frame.cols * frame.cellW;
  const gridH = frame.rows * frame.cellH;
  const ox = (W - gridW) / 2;
  const oy = (H - gridH) / 2;
  const cx = ox + gridW / 2;
  const cy = oy + gridH / 2;
  ctx.save();
  ctx.translate(cx + SETTINGS.framing.panX, cy + SETTINGS.framing.panY);
  ctx.scale(SETTINGS.framing.zoom, SETTINGS.framing.zoom);
  ctx.translate(-cx, -cy);
  ctx.font = "bold " + Math.max(2.2, frame.fontSize) + "px " + FONT;
  ctx.textBaseline = "top";
  const fx = SETTINGS.effects;
  const isMatrix = SETTINGS.theme === "matrix";
  const rainOn = fx.rain || isMatrix;
  const pulse = fx.pulse ? 0.84 + 0.16 * (0.5 + 0.5 * Math.sin(t * 2.4)) : 1;
  const gTick = Math.floor(t * 9);
  let lastC = "", lastA = -1;
  for (let i = 0; i < frame.cells.length; i++) {
    const cell = frame.cells[i];
    let ch = cell.ch;
    if (ch === " ") continue;
    let x = ox + cell.c * frame.cellW;
    let y = oy + cell.r * frame.cellH;
    let color = cell.color;
    let alpha = cell.alpha * pulse;
    if (fx.wave) {
      x += Math.sin(t * 2.6 + cell.r * 0.18) * frame.cellW * 0.45;
      y += Math.cos(t * 2.1 + cell.c * 0.14) * frame.cellH * 0.25;
    }
    if (fx.glitch) {
      const band = Math.floor(cell.r / 4);
      const gc = hash(band, gTick, 19);
      if (gc > 0.92) {
        x += (hash(band, gTick, 23) - 0.5) * frame.cellW * 5.5;
        if (gc > 0.96) ch = RAIN_GLYPHS[Math.floor(hash(cell.c, cell.r, gTick) * RAIN_GLYPHS.length)];
      }
    }
    if (fx.flicker && hash(cell.c, cell.r, Math.floor(t * 12)) > 0.95) alpha *= 0.4;
    if (rainOn) {
      const spd = 15 + hash(cell.c, 31) * 20, ph = hash(cell.c, 37) * (frame.rows + 30);
      const tr = Math.max(10, frame.rows * 0.14), span = frame.rows + tr * 1.3;
      const dist = ((t * spd + ph) % span) - cell.r;
      if (dist >= 0 && dist < tr) {
        const rn = 1 - dist / tr;
        if (dist < 1.5) {
          color = THEME.highlight;
          if (!SETTINGS.customText.trim()) ch = RAIN_GLYPHS[Math.floor(t * 14 + cell.c * 7) % RAIN_GLYPHS.length];
        } else if (isMatrix) {
          color = "rgb(" + Math.round(rn * 18) + "," + Math.round(clamp(55 + cell.ink * 120 + rn * 85, 0, 255)) + "," + Math.round(14 + rn * 50) + ")";
        } else {
          alpha = Math.min(1, alpha + rn * 0.35);
        }
      }
    }
    if (fx.scanlines && cell.r % 2 === 1) alpha *= 0.55;
    const qa = Math.round(clamp(alpha, 0, 1) * 50) / 50;
    if (color !== lastC) { ctx.fillStyle = color; lastC = color; }
    if (qa !== lastA) { ctx.globalAlpha = qa; lastA = qa; }
    ctx.fillText(ch, x, y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}`;
}

function wrapStandaloneDocument(title: string, bodyScript: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100dvh; overflow: hidden; background: #0a0a0a; display: flex; align-items: center; justify-content: center; color: #e5e5e5; font-family: ui-monospace, Menlo, monospace; }
    canvas { display: block; width: 100%; height: 100%; }
    #err { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; padding: 24px; text-align: center; background: #0a0a0a; color: #f87171; font-size: 13px; }
  </style>
</head>
<body>
  <canvas id="stage"></canvas>
  <div id="err"></div>
  <script>
    (() => {
      function showError(err) {
        const el = document.getElementById("err");
        if (el) {
          el.style.display = "flex";
          el.textContent = "Render error: " + (err && err.message ? err.message : String(err));
        }
      }
      function boot() {
        try {
          ${bodyScript}
        } catch (err) {
          showError(err);
        }
      }
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot, { once: true });
      } else {
        boot();
      }
    })();
  </script>
</body>
</html>`;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not encode video data."));
    reader.readAsDataURL(blob);
  });
}

async function extractVideoFrames(
  media: Extract<MediaSource, { kind: "video" }>,
  settings: StudioSettings
) {
  const video = media.element;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 3;
  const total = Math.min(36, Math.max(12, Math.round(duration * 10)));
  const offCanvas = document.createElement("canvas");
  const buffers = createEngineBuffers();
  const liteSettings: StudioSettings = { ...settings, detail: "soft", density: Math.min(0.85, settings.density) };
  const wasPaused = video.paused;
  const prevTime = video.currentTime;
  const framesData = [];

  video.pause();
  for (let i = 0; i < total; i++) {
    const target = Math.min(Math.max(0, duration - 0.04), (i / total) * duration);
    await new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener("seeked", done);
        resolve();
      };
      video.addEventListener("seeked", done, { once: true });
      video.currentTime = target;
      window.setTimeout(done, 220);
    });
    const f = sampleAsciiFrame(offCanvas, media, liteSettings, 640, 480, 0.6, buffers, target);
    if (f) {
      framesData.push({
        cols: f.cols,
        rows: f.rows,
        cellW: f.cellW,
        cellH: f.cellH,
        fontSize: f.fontSize,
        cells: f.cells.map((c) => [c.c, c.r, c.ch, c.color, Math.round(c.alpha * 100) / 100, Math.round(c.ink * 100) / 100])
      });
    }
  }
  try {
    video.currentTime = prevTime;
  } catch {
  }
  if (!wasPaused) {
    video.play().catch(() => {});
  }
  return { framesData, fps: Math.max(6, Math.min(24, total / duration)) };
}

export async function generateStandaloneHtml(
  media: MediaSource,
  frame: AsciiFrame,
  settings: StudioSettings
): Promise<string> {
  const procScript = media.kind === "procedural" ? PROCEDURAL_SCRIPTS[media.sampleId] : undefined;
  const drawScript = buildSharedDrawScript(settings);

  if (procScript && media.kind === "procedural") {
    const theme = THEMES[settings.theme];
    const detail = DETAIL_PRESETS[settings.detail];
    const rampKey = settings.characterSet === "custom" ? "classic" : settings.characterSet;
    const ramp = CHARACTER_SETS[rampKey].ramp;

    const bodyScript = `
      const CFG = ${JSON.stringify({
        mobileCols: detail.mobileCols,
        desktopCols: detail.desktopCols,
        density: settings.density,
        letterSpacing: settings.letterSpacing,
        fontSizeScale: settings.fontSizeScale,
        brightness: settings.brightness,
        contrast: settings.contrast,
        cutoff: settings.cutoff,
        autoEnhance: settings.autoEnhance,
        invert: settings.invert,
        customText: settings.customText,
        animSpeed: settings.animSpeed,
        animIntensity: settings.animIntensity,
        ramp,
        theme
      })};
      ${PIPELINE_3D_SCRIPT}
      ${procScript}
      ${drawScript}
      const canvas = document.getElementById("stage");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas context unavailable");
      const srcCanvas = document.createElement("canvas");
      const offCanvas = document.createElement("canvas");
      const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });
      if (!offCtx) throw new Error("Offscreen 2D context unavailable");
      let W = 0, H = 0, dpr = 1, charAspect = 0.6, elapsed = 0, lastNow = null, rafId = 0;

      function measure() {
        ctx.save();
        ctx.font = "bold 20px " + FONT;
        const w = ctx.measureText("M").width;
        ctx.restore();
        if (w > 4 && w < 20) charAspect = clamp(w / 20, 0.48, 0.68);
      }

      function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
        H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
        canvas.width = Math.max(1, Math.floor(W * dpr));
        canvas.height = Math.max(1, Math.floor(H * dpr));
        measure();
      }

      function sample(t) {
        renderSample(srcCanvas, t, CFG.animIntensity);
        const pad = W <= 640 ? 12 : 32;
        const maxW = Math.max(120, W - pad * 2), maxH = Math.max(120, H - pad * 2);
        const asp = srcCanvas.width / Math.max(1, srcCanvas.height);
        let pH = maxH, pW = pH * asp;
        if (pW > maxW) { pW = maxW; pH = pW / asp; }
        const cols = clamp(Math.round((W <= 640 ? CFG.mobileCols : CFG.desktopCols) * CFG.density), 36, 240);
        const eff = charAspect * CFG.letterSpacing;
        const rows = clamp(Math.round((cols * eff) / asp), 18, 280);
        const cellW = Math.min(pW / cols, (pH / rows) * eff);
        const cellH = cellW / eff;
        const fontSize = Math.max(2.5, cellH * 1.06 * CFG.fontSizeScale);
        offCanvas.width = cols; offCanvas.height = rows;
        offCtx.drawImage(srcCanvas, 0, 0, cols, rows);
        const px = offCtx.getImageData(0, 0, cols, rows).data;
        const custom = CFG.customText.replace(/\\s+/g, "");
        const cells = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const j = (r * cols + c) * 4;
            let lum = (0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2]) / 255;
            if (CFG.autoEnhance) { const l = Math.pow(lum, 0.84); lum = clamp(l * 0.35 + (l * l * (3 - 2 * l)) * 0.65, 0, 1); }
            lum = clamp((lum - 0.5) * CFG.contrast + 0.5 + CFG.brightness, 0, 1);
            if (CFG.invert) lum = 1 - lum;
            if (lum < CFG.cutoff) continue;
            const ink = clamp(0.18 + 0.82 * Math.pow(lum, 0.88), 0, 1);
            const ch = custom.length > 0 ? custom[(r * cols + c) % custom.length] : CFG.ramp[clamp(Math.round(ink * (CFG.ramp.length - 1)), 0, CFG.ramp.length - 1)];
            if (ch === " ") continue;
            let color;
            if (CFG.theme.mode === "rose" && CFG.theme.mid) {
              const p0 = ink < 0.55 ? CFG.theme.lo : CFG.theme.mid, p1 = ink < 0.55 ? CFG.theme.mid : CFG.theme.hi;
              const u = ink < 0.55 ? ink / 0.55 : (ink - 0.55) / 0.45;
              color = "rgb(" + Math.round(p0[0] + (p1[0] - p0[0]) * u) + "," + Math.round(p0[1] + (p1[1] - p0[1]) * u) + "," + Math.round(p0[2] + (p1[2] - p0[2]) * u) + ")";
            } else {
              const p0 = CFG.theme.lo, p1 = CFG.theme.hi;
              color = "rgb(" + Math.round(p0[0] + (p1[0] - p0[0]) * ink) + "," + Math.round(p0[1] + (p1[1] - p0[1]) * ink) + "," + Math.round(p0[2] + (p1[2] - p0[2]) * ink) + ")";
            }
            cells.push({ c, r, ch, color, alpha: custom.length > 0 ? 0.25 + 0.75 * ink : 1, ink });
          }
        }
        return { cols, rows, cellW, cellH, fontSize, cells };
      }

      function loop(now) {
        try {
          if (lastNow !== null) elapsed += Math.min(0.1, Math.max(0, (now - lastNow) / 1000)) * CFG.animSpeed;
          lastNow = now;
          const fr = sample(elapsed);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawFrame(ctx, fr, W, H, elapsed);
          rafId = requestAnimationFrame(loop);
        } catch (err) {
          stopLoop();
          showError(err);
        }
      }

      function startLoop() {
        if (rafId) return;
        lastNow = null;
        rafId = requestAnimationFrame(loop);
      }

      function stopLoop() {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastNow = null;
      }

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopLoop();
        else startLoop();
      });
      window.addEventListener("resize", resize);
      resize();
      startLoop();
    `;

    return wrapStandaloneDocument(`ASCII Studio — ${media.name}`, bodyScript);
  }

  if (media.kind === "procedural") {
    const offCanvas = document.createElement("canvas");
    const buffers = createEngineBuffers();
    const total = 24;
    const dt = 0.08;
    const framesData = [];
    const liteSettings: StudioSettings = { ...settings, detail: "soft", density: Math.min(0.85, settings.density) };

    for (let i = 0; i < total; i++) {
      const f = sampleAsciiFrame(offCanvas, media, liteSettings, 640, 480, 0.6, buffers, i * dt);
      if (f) {
        framesData.push({
          cols: f.cols,
          rows: f.rows,
          cellW: f.cellW,
          cellH: f.cellH,
          fontSize: f.fontSize,
          cells: f.cells.map((c) => [c.c, c.r, c.ch, c.color, Math.round(c.alpha * 100) / 100, Math.round(c.ink * 100) / 100])
        });
      }
    }

    if (framesData.length > 0) {
      const bodyScript = `
        const RAW_FRAMES = ${JSON.stringify(framesData)};
        const ANIM_SPEED = ${JSON.stringify(settings.animSpeed)};
        const FRAMES = RAW_FRAMES.map((fr) => ({
          cols: fr.cols, rows: fr.rows, cellW: fr.cellW, cellH: fr.cellH, fontSize: fr.fontSize,
          cells: fr.cells.map((x) => ({ c: x[0], r: x[1], ch: x[2], color: x[3], alpha: x[4], ink: x[5] }))
        }));
        ${drawScript}
        const canvas = document.getElementById("stage");
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas context unavailable");
        let W = 0, H = 0, dpr = 1, elapsed = 0, lastNow = null, rafId = 0;

        function resize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
          H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
          canvas.width = Math.max(1, Math.floor(W * dpr));
          canvas.height = Math.max(1, Math.floor(H * dpr));
        }

        function loop(now) {
          try {
            if (lastNow !== null) elapsed += Math.min(0.1, Math.max(0, (now - lastNow) / 1000)) * ANIM_SPEED;
            lastNow = now;
            const base = FRAMES[Math.floor(elapsed * 12) % FRAMES.length];
            const pad = Math.min(W, H) * 0.05;
            const scale = Math.min((W - pad * 2) / (base.cols * base.cellW), (H - pad * 2) / (base.rows * base.cellH));
            const scaled = { cols: base.cols, rows: base.rows, cellW: base.cellW * scale, cellH: base.cellH * scale, fontSize: base.fontSize * scale, cells: base.cells };
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawFrame(ctx, scaled, W, H, elapsed);
            rafId = requestAnimationFrame(loop);
          } catch (err) {
            stopLoop();
            showError(err);
          }
        }

        function startLoop() {
          if (rafId) return;
          lastNow = null;
          rafId = requestAnimationFrame(loop);
        }

        function stopLoop() {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          lastNow = null;
        }

        document.addEventListener("visibilitychange", () => {
          if (document.hidden) stopLoop();
          else startLoop();
        });
        window.addEventListener("resize", resize);
        resize();
        startLoop();
      `;
      return wrapStandaloneDocument(`ASCII Studio — ${media.name}`, bodyScript);
    }
  }

  if (media.kind === "video") {
    const theme = THEMES[settings.theme];
    const detail = DETAIL_PRESETS[settings.detail];
    const rampKey = settings.characterSet === "custom" ? "classic" : settings.characterSet;
    const ramp = CHARACTER_SETS[rampKey].ramp;

    let videoDataUrl = "";
    try {
      const resp = await fetch(media.objectUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        if (blob.size > 0) {
          videoDataUrl = await blobToDataUrl(blob);
        }
      }
    } catch {
    }

    if (videoDataUrl) {
      const videoScript = `
        const VIDEO_DATA_URL = ${JSON.stringify(videoDataUrl)};
        const CFG = ${JSON.stringify({
          mobileCols: detail.mobileCols,
          desktopCols: detail.desktopCols,
          density: settings.density,
          letterSpacing: settings.letterSpacing,
          fontSizeScale: settings.fontSizeScale,
          brightness: settings.brightness,
          contrast: settings.contrast,
          cutoff: settings.cutoff,
          autoEnhance: settings.autoEnhance,
          invert: settings.invert,
          customText: settings.customText,
          rotation: settings.framing.rotation,
          width: media.width || 640,
          height: media.height || 480,
          ramp,
          theme
        })};
        ${drawScript}
        const canvas = document.getElementById("stage");
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas context unavailable");
        const offCanvas = document.createElement("canvas");
        const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });
        if (!offCtx) throw new Error("Offscreen 2D context unavailable");
        const video = document.createElement("video");
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.autoplay = true;
        video.preload = "auto";
        video.setAttribute("muted", "");
        video.setAttribute("playsinline", "");
        video.src = VIDEO_DATA_URL;
        let W = 0, H = 0, dpr = 1, charAspect = 0.6, elapsed = 0, lastNow = null, rafId = 0, lastFrame = null;

        function measure() {
          ctx.save();
          ctx.font = "bold 20px " + FONT;
          const w = ctx.measureText("M").width;
          ctx.restore();
          if (w > 4 && w < 20) charAspect = clamp(w / 20, 0.48, 0.68);
        }

        function resize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
          H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
          canvas.width = Math.max(1, Math.floor(W * dpr));
          canvas.height = Math.max(1, Math.floor(H * dpr));
          measure();
        }

        function drawRotated(w, h) {
          offCtx.save();
          offCtx.clearRect(0, 0, w, h);
          if (CFG.rotation === 90) {
            offCtx.translate(w, 0);
            offCtx.rotate(Math.PI / 2);
            offCtx.drawImage(video, 0, 0, h, w);
          } else if (CFG.rotation === 180) {
            offCtx.translate(w, h);
            offCtx.rotate(Math.PI);
            offCtx.drawImage(video, 0, 0, w, h);
          } else if (CFG.rotation === 270) {
            offCtx.translate(0, h);
            offCtx.rotate(-Math.PI / 2);
            offCtx.drawImage(video, 0, 0, h, w);
          } else {
            offCtx.drawImage(video, 0, 0, w, h);
          }
          offCtx.restore();
        }

        function sampleVideo() {
          if (video.readyState < 2) return null;
          const vw = video.videoWidth || CFG.width;
          const vh = video.videoHeight || CFG.height;
          const rot = CFG.rotation === 90 || CFG.rotation === 270;
          const sw = rot ? vh : vw;
          const sh = rot ? vw : vh;
          const pad = W <= 640 ? 12 : 32;
          const maxW = Math.max(120, W - pad * 2), maxH = Math.max(120, H - pad * 2);
          const asp = sw / Math.max(1, sh);
          let pH = maxH, pW = pH * asp;
          if (pW > maxW) { pW = maxW; pH = pW / asp; }
          const cols = clamp(Math.round((W <= 640 ? CFG.mobileCols : CFG.desktopCols) * CFG.density), 36, 240);
          const eff = charAspect * CFG.letterSpacing;
          const rows = clamp(Math.round((cols * eff) / asp), 18, 280);
          const cellW = Math.min(pW / cols, (pH / rows) * eff);
          const cellH = cellW / eff;
          const fontSize = Math.max(2.5, cellH * 1.06 * CFG.fontSizeScale);
          offCanvas.width = cols;
          offCanvas.height = rows;
          drawRotated(cols, rows);
          const px = offCtx.getImageData(0, 0, cols, rows).data;
          const custom = CFG.customText.replace(/\\s+/g, "");
          const cells = [];
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const j = (r * cols + c) * 4;
              let lum = (0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2]) / 255;
              if (CFG.autoEnhance) { const l = Math.pow(lum, 0.84); lum = clamp(l * 0.35 + (l * l * (3 - 2 * l)) * 0.65, 0, 1); }
              lum = clamp((lum - 0.5) * CFG.contrast + 0.5 + CFG.brightness, 0, 1);
              if (CFG.invert) lum = 1 - lum;
              if (lum < CFG.cutoff) continue;
              const ink = clamp(0.18 + 0.82 * Math.pow(lum, 0.88), 0, 1);
              const ch = custom.length > 0 ? custom[(r * cols + c) % custom.length] : CFG.ramp[clamp(Math.round(ink * (CFG.ramp.length - 1)), 0, CFG.ramp.length - 1)];
              if (ch === " ") continue;
              let color;
              if (CFG.theme.mode === "color") {
                const gain = (0.38 + 0.62 * ink) / Math.max(0.08, lum);
                const cr = clamp(Math.round(px[j] * gain), 24, 255);
                const cg = clamp(Math.round(px[j + 1] * gain), 24, 255);
                const cb = clamp(Math.round(px[j + 2] * gain), 24, 255);
                color = "rgb(" + cr + "," + cg + "," + cb + ")";
              } else if (CFG.theme.mode === "rose" && CFG.theme.mid) {
                const p0 = ink < 0.55 ? CFG.theme.lo : CFG.theme.mid, p1 = ink < 0.55 ? CFG.theme.mid : CFG.theme.hi;
                const u = ink < 0.55 ? ink / 0.55 : (ink - 0.55) / 0.45;
                color = "rgb(" + Math.round(p0[0] + (p1[0] - p0[0]) * u) + "," + Math.round(p0[1] + (p1[1] - p0[1]) * u) + "," + Math.round(p0[2] + (p1[2] - p0[2]) * u) + ")";
              } else {
                const p0 = CFG.theme.lo, p1 = CFG.theme.hi;
                color = "rgb(" + Math.round(p0[0] + (p1[0] - p0[0]) * ink) + "," + Math.round(p0[1] + (p1[1] - p0[1]) * ink) + "," + Math.round(p0[2] + (p1[2] - p0[2]) * ink) + ")";
              }
              cells.push({ c, r, ch, color, alpha: custom.length > 0 ? 0.25 + 0.75 * ink : 1, ink });
            }
          }
          return { cols, rows, cellW, cellH, fontSize, cells };
        }

        function loop(now) {
          try {
            if (lastNow !== null) elapsed += Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
            lastNow = now;
            const sampled = sampleVideo();
            if (sampled) lastFrame = sampled;
            if (lastFrame) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              drawFrame(ctx, lastFrame, W, H, elapsed);
            } else {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.fillStyle = "#0a0a0a";
              ctx.fillRect(0, 0, W, H);
            }
            rafId = requestAnimationFrame(loop);
          } catch (err) {
            stopLoop();
            showError(err);
          }
        }

        function startLoop() {
          if (rafId) return;
          lastNow = null;
          video.play().catch(() => {});
          rafId = requestAnimationFrame(loop);
        }

        function stopLoop() {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          lastNow = null;
        }

        video.addEventListener("loadeddata", () => {
          video.play().catch(() => {});
        });
        window.addEventListener("pointerdown", () => {
          if (video.paused) video.play().catch(() => {});
        }, { passive: true });
        document.addEventListener("visibilitychange", () => {
          if (document.hidden) {
            stopLoop();
            video.pause();
          } else {
            startLoop();
          }
        });
        window.addEventListener("resize", resize);
        resize();
        startLoop();
      `;
      return wrapStandaloneDocument(`ASCII Studio — ${media.name}`, videoScript);
    }

    const { framesData, fps } = await extractVideoFrames(media, settings);
    if (framesData.length > 0) {
      const framesScript = `
        const RAW_FRAMES = ${JSON.stringify(framesData)};
        const FPS = ${JSON.stringify(fps)};
        const FRAMES = RAW_FRAMES.map((fr) => ({
          cols: fr.cols, rows: fr.rows, cellW: fr.cellW, cellH: fr.cellH, fontSize: fr.fontSize,
          cells: fr.cells.map((x) => ({ c: x[0], r: x[1], ch: x[2], color: x[3], alpha: x[4], ink: x[5] }))
        }));
        ${drawScript}
        const canvas = document.getElementById("stage");
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas context unavailable");
        let W = 0, H = 0, dpr = 1, elapsed = 0, lastNow = null, rafId = 0;
        function resize() {
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
          H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
          canvas.width = Math.max(1, Math.floor(W * dpr));
          canvas.height = Math.max(1, Math.floor(H * dpr));
        }
        function loop(now) {
          try {
            if (lastNow !== null) elapsed += Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
            lastNow = now;
            const base = FRAMES[Math.floor(elapsed * FPS) % FRAMES.length];
            const pad = Math.min(W, H) * 0.05;
            const scale = Math.min((W - pad * 2) / (base.cols * base.cellW), (H - pad * 2) / (base.rows * base.cellH));
            const scaled = { cols: base.cols, rows: base.rows, cellW: base.cellW * scale, cellH: base.cellH * scale, fontSize: base.fontSize * scale, cells: base.cells };
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawFrame(ctx, scaled, W, H, elapsed);
            rafId = requestAnimationFrame(loop);
          } catch (err) {
            stopLoop();
            showError(err);
          }
        }
        function startLoop() { if (!rafId) { lastNow = null; rafId = requestAnimationFrame(loop); } }
        function stopLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } lastNow = null; }
        document.addEventListener("visibilitychange", () => { if (document.hidden) stopLoop(); else startLoop(); });
        window.addEventListener("resize", resize);
        resize();
        startLoop();
      `;
      return wrapStandaloneDocument(`ASCII Studio — ${media.name}`, framesScript);
    }
  }

  const compactCells = frame.cells.map((c) => [
    c.c,
    c.r,
    c.ch,
    c.color,
    Math.round(c.alpha * 100) / 100,
    Math.round(c.ink * 100) / 100
  ]);

  const staticScript = `
    const RAW = ${JSON.stringify({
      cols: frame.cols,
      rows: frame.rows,
      cellW: frame.cellW,
      cellH: frame.cellH,
      fontSize: frame.fontSize,
      cells: compactCells
    })};
    const BASE_FRAME = {
      cols: RAW.cols,
      rows: RAW.rows,
      cellW: RAW.cellW,
      cellH: RAW.cellH,
      fontSize: RAW.fontSize,
      cells: RAW.cells.map((x) => ({ c: x[0], r: x[1], ch: x[2], color: x[3], alpha: x[4], ink: x[5] }))
    };
    ${drawScript}
    const canvas = document.getElementById("stage");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    let W = 0, H = 0, dpr = 1, elapsed = 0, lastNow = null, rafId = 0;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
      H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
      canvas.width = Math.max(1, Math.floor(W * dpr));
      canvas.height = Math.max(1, Math.floor(H * dpr));
    }

    function loop(now) {
      try {
        if (lastNow !== null) elapsed += Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;
        const pad = Math.min(W, H) * 0.06;
        const scale = Math.min((W - pad * 2) / (BASE_FRAME.cols * BASE_FRAME.cellW), (H - pad * 2) / (BASE_FRAME.rows * BASE_FRAME.cellH));
        const scaled = {
          cols: BASE_FRAME.cols,
          rows: BASE_FRAME.rows,
          cellW: BASE_FRAME.cellW * scale,
          cellH: BASE_FRAME.cellH * scale,
          fontSize: BASE_FRAME.fontSize * scale,
          cells: BASE_FRAME.cells
        };
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawFrame(ctx, scaled, W, H, elapsed);
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        stopLoop();
        showError(err);
      }
    }

    function startLoop() {
      if (rafId) return;
      lastNow = null;
      rafId = requestAnimationFrame(loop);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastNow = null;
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopLoop();
      else startLoop();
    });
    window.addEventListener("resize", resize);
    resize();
    startLoop();
  `;

  return wrapStandaloneDocument("ASCII Studio Portrait", staticScript);
}

export function downloadHtmlFile(html: string, filename = "ascii-studio-export.html"): void {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
