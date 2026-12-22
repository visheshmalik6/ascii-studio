import {
  type Buffer3D,
  RENDER_SIZE,
  type Vertex3D,
  commitBuffer3D,
  createBuffer3D,
  drawLine3D,
  drawQuad3D,
  rotateYX,
  setPixel3D
} from "./render3dPipeline";

export function renderChromeSphere3D(canvas: HTMLCanvasElement, t: number) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.5;
  const radius = s * 0.24;
  const angle = t * 1.45;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const cosT = Math.cos(0.35);
  const sinT = Math.sin(0.35);

  const l1x = Math.cos(angle * 0.9) * 0.72;
  const l1y = -0.52;
  const l1z = Math.sin(angle * 0.9) * 0.45 + 0.55;
  const lLen = Math.hypot(l1x, l1y, l1z) || 1;
  const lx = l1x / lLen;
  const ly = l1y / lLen;
  const lz = l1z / lLen;

  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      const nx = (px - cx) / radius;
      const ny = (py - cy) / radius;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;

      const nz = Math.sqrt(1 - r2);
      const rvx = 2 * nz * nx;
      const rvy = 2 * nz * ny;
      const rvz = 2 * nz * nz - 1;

      const rx = rvx * cosA + rvz * sinA;
      const rz0 = -rvx * sinA + rvz * cosA;
      const ry = rvy * cosT - rz0 * sinT;
      const rz = rvy * sinT + rz0 * cosT;

      const diag = Math.sin((rx + ry) * 3.8 + angle * 0.6);
      const horizon = ry < 0.05 ? 0.64 + 0.3 * (1 + ry) : 0.08 + 0.22 * Math.max(0, diag);
      const band = Math.pow(Math.max(0, Math.cos(Math.atan2(rz, rx) * 3.0 + ry * 2.4)), 5) * 0.52;

      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const hz = lz + 1;
      const hLen = Math.hypot(lx, ly, hz) || 1;
      const spec = Math.pow(Math.max(0, (nx * lx + ny * ly + nz * hz) / hLen), 36);
      const fresnel = Math.pow(1 - nz, 2.3) * 0.58;

      const lum = Math.min(1, 0.08 + horizon * 0.48 + band + ndotl * 0.25 + spec * 0.98 + fresnel);
      setPixel3D(buf, px, py, nz, lum);
    }
  }

  const drawRing = (ringR: number, tiltX: number, tiltZ: number, speed: number, phaseOffset: number) => {
    const segs = 120;
    const cX = Math.cos(tiltX);
    const sX = Math.sin(tiltX);
    const cZ = Math.cos(tiltZ);
    const sZ = Math.sin(tiltZ);
    const orbitRot = t * speed + phaseOffset;

    const pt = (i: number) => {
      const a = (i / segs) * Math.PI * 2;
      const x0 = Math.cos(a) * ringR;
      const z0 = Math.sin(a) * ringR;
      const y1 = -z0 * sX;
      const z1 = z0 * cX;
      const x2 = x0 * cZ - y1 * sZ;
      const y2 = x0 * sZ + y1 * cZ;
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
}

function buildRoseIntoBuffer(buf: Buffer3D, t: number) {
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.41;
  const scale = s * 0.27;
  const camDist = 4.2;

  const rotY = t * 0.65;
  const tiltX = 0.44 + Math.sin(t * 0.7) * 0.08;
  const cY = Math.cos(rotY);
  const sY = Math.sin(rotY);
  const cX = Math.cos(tiltX);
  const sX = Math.sin(tiltX);

  const makeVert = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, shade: number): Vertex3D => {
    const p = rotateYX(px, py, pz, cY, sY, cX, sX);
    const n = rotateYX(nx, ny, nz, cY, sY, cX, sX);
    return { x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, shade };
  };

  const drawPetal = (
    baseAngle: number,
    petalR: number,
    openTilt: number,
    petalW: number,
    yOffset: number,
    heightScale: number,
    curlAmt: number,
    baseBright: number
  ) => {
    const uSteps = 6;
    const vSteps = 6;
    const grid: Vertex3D[][] = [];
    for (let ui = 0; ui <= uSteps; ui++) {
      const u = ui / uSteps;
      const row: Vertex3D[] = [];
      for (let vi = 0; vi <= vSteps; vi++) {
        const v = (vi / vSteps) * 2 - 1;
        const cup = Math.sin(u * Math.PI * 0.88);
        const taper = Math.sin(Math.pow(u, 0.75) * Math.PI * 0.85);
        const theta = baseAngle + v * petalW * (0.42 + 0.58 * taper);
        const curl = Math.pow(Math.max(0, u - 0.55) / 0.45, 2) * curlAmt * (1 - 0.35 * v * v);
        const radial = 0.06 + u * petalR * Math.sin(openTilt) + curl * 0.45;
        const y = yOffset + (cup * 0.54 * Math.cos(openTilt * 0.65) - u * 0.12) * heightScale - curl;

        const px = Math.cos(theta) * radial;
        const pz = Math.sin(theta) * radial;
        const nx = Math.cos(theta) * (0.65 + 0.25 * u);
        const nz = Math.sin(theta) * (0.65 + 0.25 * u);
        const ny = 0.42 + (1 - u) * 0.35;

        const crease = 0.16 + 0.84 * Math.pow(u, 1.05);
        const lip = Math.pow(u, 2.4) * 0.38;
        const shade = Math.min(1, baseBright * crease * (0.74 + 0.26 * Math.abs(v)) + lip);
        row.push(makeVert(px, y, pz, nx, ny, nz, shade));
      }
      grid.push(row);
    }

    for (let ui = 0; ui < uSteps; ui++) {
      for (let vi = 0; vi < vSteps; vi++) {
        drawQuad3D(
          buf,
          grid[ui][vi],
          grid[ui + 1][vi],
          grid[ui + 1][vi + 1],
          grid[ui][vi + 1],
          cx,
          cy,
          scale,
          camDist,
          true,
          24,
          0.3
        );
      }
    }
  };

  for (let i = 0; i < 6; i++) {
    drawPetal(i * 2.39996, 0.28, 0.22 + i * 0.04, 0.62, 0.22 - i * 0.02, 0.96, 0.06, 0.58 + i * 0.04);
  }
  for (let i = 0; i < 7; i++) {
    drawPetal(0.4 + i * ((Math.PI * 2) / 7) + i * 0.18, 0.54, 0.54 + (i % 2) * 0.08, 0.56, 0.08, 0.88, 0.18, 0.68);
  }
  for (let i = 0; i < 8; i++) {
    drawPetal(0.85 + i * ((Math.PI * 2) / 8) + i * 0.12, 0.84, 0.9 + (i % 2) * 0.1, 0.54, -0.06, 0.8, 0.3, 0.76);
  }

  const stemSegs = 7;
  const stemSides = 8;
  for (let si = 0; si < stemSegs; si++) {
    const y0 = -0.18 - (si / stemSegs) * 1.18;
    const y1 = -0.18 - ((si + 1) / stemSegs) * 1.18;
    const sw0 = Math.sin((si / stemSegs) * 2.4) * 0.05;
    const sw1 = Math.sin(((si + 1) / stemSegs) * 2.4) * 0.05;
    for (let a = 0; a < stemSides; a++) {
      const th0 = (a / stemSides) * Math.PI * 2;
      const th1 = ((a + 1) / stemSides) * Math.PI * 2;
      const r = 0.078;
      drawQuad3D(
        buf,
        makeVert(sw0 + Math.cos(th0) * r, y0, Math.sin(th0) * r, Math.cos(th0), 0, Math.sin(th0), 0.72),
        makeVert(sw1 + Math.cos(th0) * r, y1, Math.sin(th0) * r, Math.cos(th0), 0, Math.sin(th0), 0.72),
        makeVert(sw1 + Math.cos(th1) * r, y1, Math.sin(th1) * r, Math.cos(th1), 0, Math.sin(th1), 0.72),
        makeVert(sw0 + Math.cos(th1) * r, y0, Math.sin(th1) * r, Math.cos(th1), 0, Math.sin(th1), 0.72),
        cx,
        cy,
        scale,
        camDist,
        false,
        16,
        0.18
      );
    }
  }

  const leafAngles = [0.2, 2.3, 4.4];
  for (let li = 0; li < leafAngles.length; li++) {
    const la = leafAngles[li];
    const ca = Math.cos(la);
    const sa = Math.sin(la);
    const lyBase = -0.54 - li * 0.18;
    const lu = 5;
    const lv = 4;
    const lGrid: Vertex3D[][] = [];
    for (let ui = 0; ui <= lu; ui++) {
      const u = ui / lu;
      const row: Vertex3D[] = [];
      for (let vi = 0; vi <= lv; vi++) {
        const v = (vi / lv) * 2 - 1;
        const w = Math.sin(u * Math.PI) * 0.3;
        const reach = 0.06 + u * 0.78;
        const droop = u * 0.14 - u * u * 0.18;
        const lx = reach * ca - v * w * sa;
        const lz = reach * sa + v * w * ca;
        const ly = lyBase + droop - v * v * 0.04;
        row.push(makeVert(lx, ly, lz, ca * 0.3, 0.85, sa * 0.3, 0.74));
      }
      lGrid.push(row);
    }
    for (let ui = 0; ui < lu; ui++) {
      for (let vi = 0; vi < lv; vi++) {
        drawQuad3D(buf, lGrid[ui][vi], lGrid[ui + 1][vi], lGrid[ui + 1][vi + 1], lGrid[ui][vi + 1], cx, cy, scale, camDist, true, 14, 0.22);
      }
    }
  }
}

export function renderRose3D(canvas: HTMLCanvasElement, t: number) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  buildRoseIntoBuffer(buf, t);
  commitBuffer3D(buf);
}

export function renderLilyBouquet3D(canvas: HTMLCanvasElement, t: number) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.52;
  const scale = s * 0.26;
  const camDist = 4.2;

  const rotY = t * 0.68;
  const cY = Math.cos(rotY);
  const sY = Math.sin(rotY);
  const cX = Math.cos(0.32);
  const sX = Math.sin(0.32);

  const lilies = [
    { ox: 0, oy: 0.64, oz: 0, tiltX: 0.12, tiltZ: 0, size: 0.62 },
    { ox: -0.62, oy: 0.18, oz: 0.34, tiltX: 0.56, tiltZ: 0.58, size: 0.56 },
    { ox: 0.62, oy: 0.16, oz: 0.3, tiltX: 0.52, tiltZ: -0.58, size: 0.56 },
    { ox: -0.18, oy: 0.24, oz: -0.54, tiltX: -0.52, tiltZ: 0.24, size: 0.54 },
    { ox: 0.24, oy: -0.04, oz: 0.56, tiltX: 0.76, tiltZ: -0.24, size: 0.5 }
  ];

  for (const lily of lilies) {
    const clX = Math.cos(lily.tiltX);
    const slX = Math.sin(lily.tiltX);
    const clZ = Math.cos(lily.tiltZ);
    const slZ = Math.sin(lily.tiltZ);

    const place = (lx: number, ly: number, lz: number, nx: number, ny: number, nz: number, shade: number): Vertex3D => {
      const y1 = ly * clX - lz * slX;
      const z1 = ly * slX + lz * clX;
      const x2 = lx * clZ - y1 * slZ;
      const y2 = lx * slZ + y1 * clZ;

      const ny1 = ny * clX - nz * slX;
      const nz1 = ny * slX + nz * clX;
      const nx2 = nx * clZ - ny1 * slZ;
      const ny2 = nx * slZ + ny1 * clZ;

      const wp = rotateYX(lily.ox + x2 * lily.size, lily.oy + y2 * lily.size, lily.oz + z1 * lily.size, cY, sY, cX, sX);
      const wn = rotateYX(nx2, ny2, nz1, cY, sY, cX, sX);
      return { x: wp.x, y: wp.y, z: wp.z, nx: wn.x, ny: wn.y, nz: wn.z, shade };
    };

    for (let p = 0; p < 6; p++) {
      const pAngle = (p / 6) * Math.PI * 2;
      const cp = Math.cos(pAngle);
      const sp = Math.sin(pAngle);

      const uSteps = 6;
      const vSteps = 4;
      const pGrid: Vertex3D[][] = [];

      for (let ui = 0; ui <= uSteps; ui++) {
        const u = ui / uSteps;
        const flare = u < 0.3 ? 0.07 + u * 0.45 : 0.2 + Math.pow((u - 0.3) / 0.7, 1.35) * 0.78;
        const height = u * 0.78 - Math.pow(u, 3.2) * 0.34;
        const width = Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.3;
        const row: Vertex3D[] = [];
        for (let vi = 0; vi <= vSteps; vi++) {
          const v = (vi / vSteps) * 2 - 1;
          const x = cp * flare - sp * v * width;
          const z = sp * flare + cp * v * width;
          const y = height - v * v * 0.07 * u;
          const throatShade = 0.24 + 0.72 * Math.pow(u, 0.7);
          row.push(place(x, y, z, cp * 0.62, 0.72, sp * 0.62, throatShade));
        }
        pGrid.push(row);
      }

      for (let ui = 0; ui < uSteps; ui++) {
        for (let vi = 0; vi < vSteps; vi++) {
          drawQuad3D(buf, pGrid[ui][vi], pGrid[ui + 1][vi], pGrid[ui + 1][vi + 1], pGrid[ui][vi + 1], cx, cy, scale, camDist, true, 18, 0.26);
        }
      }
    }

    for (let st = 0; st < 5; st++) {
      const sa = (st / 5) * Math.PI * 2 + 0.3;
      const p0 = place(0, 0.14, 0, 0, 1, 0, 0.5);
      const p1 = place(Math.cos(sa) * 0.17, 0.76, Math.sin(sa) * 0.17, 0, 1, 0, 1);
      drawLine3D(buf, p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, cx, cy, scale, camDist, 0.45, 1.0, 2);
    }

    const sTop = rotateYX(lily.ox, lily.oy, lily.oz, cY, sY, cX, sX);
    const sBot = rotateYX(lily.ox * 0.14, -1.02, lily.oz * 0.14, cY, sY, cX, sX);
    drawLine3D(buf, sTop.x, sTop.y, sTop.z, sBot.x, sBot.y, sBot.z, cx, cy, scale, camDist, 0.58, 0.38, 2);
  }

  for (let li = 0; li < 4; li++) {
    const la = (li / 4) * Math.PI * 2 + 0.4;
    const ca = Math.cos(la);
    const sa = Math.sin(la);
    const lu = 5;
    const lv = 3;
    const lGrid: Vertex3D[][] = [];
    for (let ui = 0; ui <= lu; ui++) {
      const u = ui / lu;
      const row: Vertex3D[] = [];
      for (let vi = 0; vi <= lv; vi++) {
        const v = (vi / lv) * 2 - 1;
        const w = Math.sin(u * Math.PI) * 0.16;
        const reach = 0.08 + u * 0.85;
        const ly = -0.62 + Math.sin(u * Math.PI * 0.85) * 0.42 - u * 0.25;
        const wp = rotateYX(reach * ca - v * w * sa, ly, reach * sa + v * w * ca, cY, sY, cX, sX);
        const wn = rotateYX(ca * 0.3, 0.85, sa * 0.3, cY, sY, cX, sX);
        row.push({ x: wp.x, y: wp.y, z: wp.z, nx: wn.x, ny: wn.y, nz: wn.z, shade: 0.52 + u * 0.2 });
      }
      lGrid.push(row);
    }
    for (let ui = 0; ui < lu; ui++) {
      for (let vi = 0; vi < lv; vi++) {
        drawQuad3D(buf, lGrid[ui][vi], lGrid[ui + 1][vi], lGrid[ui + 1][vi + 1], lGrid[ui][vi + 1], cx, cy, scale, camDist, true, 12, 0.15);
      }
    }
  }

  commitBuffer3D(buf);
}

export function renderTorus3D(canvas: HTMLCanvasElement, t: number) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.5;
  const scale = s * 0.22;
  const camDist = 4.4;

  const A = t * 1.1;
  const B = t * 0.68;
  const cA = Math.cos(A);
  const sA = Math.sin(A);
  const cB = Math.cos(B);
  const sB = Math.sin(B);

  const R1 = 0.44;
  const R2 = 1.02;
  const uSegs = 26;
  const vSegs = 40;

  const ring: Vertex3D[][] = [];
  for (let vi = 0; vi <= vSegs; vi++) {
    const phi = (vi / vSegs) * Math.PI * 2;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    const col: Vertex3D[] = [];
    for (let ui = 0; ui <= uSegs; ui++) {
      const theta = (ui / uSegs) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      const x0 = (R2 + R1 * ct) * cp;
      const y0 = R1 * st;
      const z0 = (R2 + R1 * ct) * sp;

      const nx0 = ct * cp;
      const ny0 = st;
      const nz0 = ct * sp;

      const p = rotateYX(x0, y0, z0, cB, sB, cA, sA);
      const n = rotateYX(nx0, ny0, nz0, cB, sB, cA, sA);
      col.push({ x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, shade: 0.88 });
    }
    ring.push(col);
  }

  for (let vi = 0; vi < vSegs; vi++) {
    for (let ui = 0; ui < uSegs; ui++) {
      drawQuad3D(
        buf,
        ring[vi][ui],
        ring[vi + 1][ui],
        ring[vi + 1][ui + 1],
        ring[vi][ui + 1],
        cx,
        cy,
        scale,
        camDist,
        false,
        32,
        0.45
      );
    }
  }

  commitBuffer3D(buf);
}

export function renderWireframeHeart3D(canvas: HTMLCanvasElement, t: number) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.48;
  const pulse = 1 + 0.055 * Math.sin(t * 3.2);
  const scale = s * 0.02 * pulse;
  const camDist = 48;

  const rotY = t * 0.95;
  const cY = Math.cos(rotY);
  const sY = Math.sin(rotY);
  const cX = Math.cos(0.22);
  const sX = Math.sin(0.22);

  const sampleHeart = (u: number, v: number) => {
    const su = Math.sin(u);
    const cu = Math.cos(u);
    const x0 = 16 * su * su * su * Math.sin(v);
    const y0 = 13 * cu - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u);
    const z0 = 6.5 * su * Math.cos(v);
    const p = rotateYX(x0, y0, z0, cY, sY, cX, sX);
    const lum = Math.min(1, Math.max(0.26, 0.58 + p.z / 20));
    return { x: p.x, y: p.y, z: p.z, lum };
  };

  const meridians = 16;
  const uSteps = 26;
  for (let m = 0; m < meridians; m++) {
    const v = (m / meridians) * Math.PI * 2;
    let prev = sampleHeart(0, v);
    for (let ui = 1; ui <= uSteps; ui++) {
      const curr = sampleHeart((ui / uSteps) * Math.PI, v);
      drawLine3D(buf, prev.x, prev.y, prev.z, curr.x, curr.y, curr.z, cx, cy, scale, camDist, prev.lum, curr.lum, 2);
      prev = curr;
    }
  }

  const parallels = 10;
  const vSteps = 32;
  for (let p = 1; p < parallels; p++) {
    const u = (p / parallels) * Math.PI;
    let prev = sampleHeart(u, 0);
    for (let vi = 1; vi <= vSteps; vi++) {
      const curr = sampleHeart(u, (vi / vSteps) * Math.PI * 2);
      drawLine3D(buf, prev.x, prev.y, prev.z, curr.x, curr.y, curr.z, cx, cy, scale, camDist, prev.lum, curr.lum, 2);
      prev = curr;
    }
  }

  commitBuffer3D(buf);
}

export function renderSaturn3D(canvas: HTMLCanvasElement, t: number, intensity = 1) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.5;
  const radius = s * 0.19;
  const rot = t * 0.7;
  const tiltX = 0.42;
  const tiltZ = -0.26;
  const cX = Math.cos(tiltX);
  const sX = Math.sin(tiltX);
  const cZ = Math.cos(tiltZ);
  const sZ = Math.sin(tiltZ);

  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      const nx = (px - cx) / radius;
      const ny = (py - cy) / radius;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      const lon = Math.atan2(nx, nz) + rot;
      const lat = ny;
      const bands = 0.5 + 0.5 * Math.sin(lat * 14 + Math.sin(lon * 2) * 0.35);
      const storm = Math.exp(-Math.pow((lat - 0.28) * 6, 2) - Math.pow(Math.sin(lon - 1.2) * 3, 2)) * 0.35;
      const ndotl = Math.max(0.1, nx * 0.55 - ny * 0.45 + nz * 0.7);
      const atmo = Math.pow(1 - nz, 2.2) * 0.42;
      const ringShadow = Math.abs(ny + nx * 0.18) < 0.08 && nx > -0.2 ? 0.55 : 1;
      const lum = Math.min(1, ((0.24 + bands * 0.38 + storm) * ndotl * ringShadow + atmo) * Math.min(1.3, 0.8 + intensity * 0.2));
      setPixel3D(buf, px, py, nz, lum);
    }
  }

  const ringBands: [number, number, number][] = [
    [1.32, 1.66, 0.88],
    [1.74, 2.04, 0.72]
  ];
  const segs = 72;

  for (const [rIn, rOut, base] of ringBands) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + t * 0.3;
      const a1 = ((i + 1) / segs) * Math.PI * 2 + t * 0.3;

      const pt = (ang: number, rr: number): Vertex3D => {
        const x0 = Math.cos(ang) * rr;
        const z0 = Math.sin(ang) * rr;
        const y1 = -z0 * sX;
        const z1 = z0 * cX;
        const x2 = x0 * cZ - y1 * sZ;
        const y2 = x0 * sZ + y1 * cZ;
        const shadow = z1 < 0 && Math.abs(x2) < 0.92 ? 0.28 : 1;
        return {
          x: x2,
          y: -y2,
          z: z1,
          nx: 0,
          ny: 0.85,
          nz: 0.5,
          shade: base * shadow * (0.68 + 0.32 * ((z1 + rOut) / (2 * rOut)))
        };
      };

      drawQuad3D(
        buf,
        pt(a0, rIn),
        pt(a0, rOut),
        pt(a1, rOut),
        pt(a1, rIn),
        cx,
        cy,
        radius,
        100,
        true,
        12,
        0.15
      );
    }
  }

  commitBuffer3D(buf);
}

export function renderGalaxy3D(canvas: HTMLCanvasElement, t: number, intensity = 1) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  const s = buf.size;
  const cx = s * 0.5;
  const cy = s * 0.5;
  const arms = 4;
  const count = 2100;
  const tilt = 0.58 + Math.sin(t * 0.42) * 0.1;
  const camYaw = Math.sin(t * 0.25) * 0.14;
  const cT = Math.cos(tilt);
  const sT = Math.sin(tilt);
  const cW = Math.cos(camYaw);
  const sW = Math.sin(camYaw);
  const mul = Math.min(1.25, 0.75 + intensity * 0.25);

  for (let i = 0; i < count; i++) {
    const s1 = Math.sin(i * 12.9898 + 1.3) * 43758.5453;
    const rand1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 78.233 + 4.7) * 23421.631;
    const rand2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 45.164 + 9.1) * 19283.741;
    const rand3 = s3 - Math.floor(s3);

    const isCore = i < 420;
    const arm = i % arms;
    const r = isCore ? Math.pow(rand1, 1.45) * 0.22 : 0.12 + Math.pow(rand1, 1.05) * 0.84;
    const spin = Math.log(1 + r * 4.2) * 3.1 - t * (1.15 - r * 0.45);
    const spread = isCore ? (rand2 - 0.5) * Math.PI * 2 : (rand2 - 0.5) * (0.14 + r * 0.16);
    const angle = (arm / arms) * Math.PI * 2 + spin + spread;
    const thick = (rand3 - 0.5) * (isCore ? 0.18 : 0.08 * (1 - r * 0.6));

    const x0 = Math.cos(angle) * r;
    const z0 = Math.sin(angle) * r;
    const x1 = x0 * cW + z0 * sW;
    const z1 = -x0 * sW + z0 * cW;
    const y2 = thick * cT - z1 * sT;
    const z2 = thick * sT + z1 * cT;

    const persp = 3.0 / (3.0 - z2);
    const sx = cx + x1 * s * 0.44 * persp;
    const sy = cy + y2 * s * 0.44 * persp;

    const coreGlow = Math.exp(-r * 4.2);
    const knot = rand3 > 0.88 && !isCore ? 0.24 : 0;
    const lum = Math.min(1, (0.26 + coreGlow * 0.78 + (1 - r) * 0.24 + knot) * mul);

    if (isCore || knot > 0) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx * dx + dy * dy <= 1) {
            setPixel3D(buf, sx + dx, sy + dy, z2, lum * (dx === 0 && dy === 0 ? 1 : 0.76));
          }
        }
      }
    } else if (r < 0.62) {
      setPixel3D(buf, sx, sy, z2, lum);
      setPixel3D(buf, sx + 1, sy, z2, lum * 0.72);
    } else {
      setPixel3D(buf, sx, sy, z2, lum * 0.85);
    }
  }

  commitBuffer3D(buf);
}

export function renderRoseUniverse3D(canvas: HTMLCanvasElement, t: number, intensity = 1) {
  const buf = createBuffer3D(canvas, RENDER_SIZE);
  buildRoseIntoBuffer(buf, t * 0.78);
  const s = buf.size;

  const stars = 160;
  for (let i = 0; i < stars; i++) {
    const s1 = Math.sin(i * 41.3 + 3.1) * 19283.4;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 93.7 + 7.2) * 31829.7;
    const r2 = s2 - Math.floor(s2);

    const orbitR = 0.55 + r1 * 0.65;
    const ang = r2 * Math.PI * 2 + t * (0.45 + r1 * 0.55);
    const yOff = (r1 - 0.5) * 1.1 + Math.sin(t * 1.3 + i) * 0.08;

    const x3 = Math.cos(ang) * orbitR;
    const z3 = Math.sin(ang) * orbitR;
    const persp = 4.2 / (4.2 - z3);
    const px = s * 0.5 + x3 * s * 0.34 * persp;
    const py = s * 0.46 + yOff * s * 0.32 * persp;

    const twinkle = 0.45 + 0.55 * Math.sin(t * 3.5 + i * 2.1);
    const lum = Math.min(1, twinkle * 0.94 * Math.min(1.2, 0.75 + intensity * 0.25));
    setPixel3D(buf, px, py, z3, lum);
    if (z3 > 0.2) setPixel3D(buf, px + 1, py, z3, lum * 0.75);
  }

  commitBuffer3D(buf);
}
