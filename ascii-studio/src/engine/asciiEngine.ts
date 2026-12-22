import { CHARACTER_SETS, DETAIL_PRESETS, THEMES } from "../config/presets";
import type { AsciiCell, AsciiFrame, MediaSource, StudioSettings } from "../types/studio";

const FONT = "'Courier New', ui-monospace, Menlo, monospace";
const RAIN_GLYPHS = "0123456789$+-*/=%\"'#&_(),.;:?!\\|{}<>[]^~";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const hash = (a: number, b: number, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export interface EngineBuffers {
  smoothLum: Float32Array | null;
  smoothR: Float32Array | null;
  smoothG: Float32Array | null;
  smoothB: Float32Array | null;
  contrastLo: number;
  contrastHi: number;
  cols: number;
  rows: number;
}

export function createEngineBuffers(): EngineBuffers {
  return {
    smoothLum: null,
    smoothR: null,
    smoothG: null,
    smoothB: null,
    contrastLo: 0.03,
    contrastHi: 0.97,
    cols: 0,
    rows: 0
  };
}

export function measureCharAspect(ctx: CanvasRenderingContext2D): number {
  ctx.save();
  ctx.font = `bold 20px ${FONT}`;
  const w = ctx.measureText("M").width;
  ctx.restore();
  return w > 4 && w < 20 ? clamp(w / 20, 0.48, 0.68) : 0.6;
}

export function drawMediaWithFraming(
  ctx: CanvasRenderingContext2D,
  media: MediaSource,
  w: number,
  h: number,
  rotation: 0 | 90 | 180 | 270
) {
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  if (media.kind === "webcam" && media.mirrored) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  if (rotation === 90) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(media.element, 0, 0, h, w);
  } else if (rotation === 180) {
    ctx.translate(w, h);
    ctx.rotate(Math.PI);
    ctx.drawImage(media.element, 0, 0, w, h);
  } else if (rotation === 270) {
    ctx.translate(0, h);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(media.element, 0, 0, h, w);
  } else {
    ctx.drawImage(media.element, 0, 0, w, h);
  }
  ctx.restore();
}

export function sampleAsciiFrame(
  offCanvas: HTMLCanvasElement,
  media: MediaSource,
  settings: StudioSettings,
  stageW: number,
  stageH: number,
  charAspect: number,
  buffers: EngineBuffers,
  timeSec = 0
): AsciiFrame | null {
  const isStream = media.kind === "video" || media.kind === "webcam";
  if (isStream && media.element.readyState < 2) return null;
  if (media.kind === "procedural") {
    media.renderFrame(timeSec, settings.animIntensity);
  }

  const rotated = settings.framing.rotation === 90 || settings.framing.rotation === 270;
  const srcW = rotated ? media.height : media.width;
  const srcH = rotated ? media.width : media.height;
  if (!srcW || !srcH) return null;

  const imgAspect = srcW / srcH;
  const isNarrow = stageW <= 640;
  const padX = isNarrow ? Math.max(8, stageW * 0.025) : Math.max(20, stageW * 0.04);
  const padY = isNarrow ? Math.max(12, stageH * 0.025) : Math.max(20, stageH * 0.04);
  const maxW = Math.max(120, stageW - padX * 2);
  const maxH = Math.max(120, stageH - padY * 2);

  let portraitH = maxH;
  let portraitW = portraitH * imgAspect;
  if (portraitW > maxW) {
    portraitW = maxW;
    portraitH = portraitW / imgAspect;
  }

  const detail = DETAIL_PRESETS[settings.detail];
  const qualityMul = settings.quality === "eco" ? 0.72 : settings.quality === "high" ? 1.15 : 1;
  const baseCols = isNarrow ? detail.mobileCols : detail.desktopCols;
  const cols = clamp(Math.round(baseCols * settings.density * qualityMul), 36, 260);
  const effAspect = charAspect * settings.letterSpacing;
  const rows = clamp(Math.round((cols * effAspect) / imgAspect), 18, 320);

  const cellW = Math.min(portraitW / cols, (portraitH / rows) * effAspect);
  const cellH = cellW / effAspect;
  const fontSize = Math.max(2.5, cellH * 1.06 * settings.fontSizeScale);

  offCanvas.width = cols;
  offCanvas.height = rows;
  const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });
  if (!offCtx) return null;

  drawMediaWithFraming(offCtx, media, cols, rows, settings.framing.rotation);
  const px = offCtx.getImageData(0, 0, cols, rows).data;

  const size = cols * rows;
  const sizeChanged = buffers.cols !== cols || buffers.rows !== rows || !buffers.smoothLum;
  if (sizeChanged) {
    buffers.cols = cols;
    buffers.rows = rows;
    buffers.smoothLum = new Float32Array(size);
    buffers.smoothR = new Float32Array(size);
    buffers.smoothG = new Float32Array(size);
    buffers.smoothB = new Float32Array(size);
  }

  const sLum = buffers.smoothLum!;
  const sR = buffers.smoothR!;
  const sG = buffers.smoothG!;
  const sB = buffers.smoothB!;

  const lumRaw = new Float32Array(size);
  const stride = cols + 1;
  const prefix = new Float32Array((cols + 1) * (rows + 1));

  for (let r = 0; r < rows; r++) {
    let rowSum = 0;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const j = idx * 4;
      const l = (0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2]) / 255;
      lumRaw[idx] = l;
      rowSum += l;
      prefix[(r + 1) * stride + (c + 1)] = prefix[r * stride + (c + 1)] + rowSum;
    }
  }

  const rx = Math.max(2, Math.round(cols * 0.025));
  const ry = Math.max(2, Math.round(rows * 0.02));
  const localMean = (c: number, r: number) => {
    const x0 = Math.max(0, c - rx);
    const x1 = Math.min(cols - 1, c + rx);
    const y0 = Math.max(0, r - ry);
    const y1 = Math.min(rows - 1, r + ry);
    const sum =
      prefix[(y1 + 1) * stride + (x1 + 1)] -
      prefix[y0 * stride + (x1 + 1)] -
      prefix[(y1 + 1) * stride + x0] +
      prefix[y0 * stride + x0];
    return sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
  };

  let bgMask: Uint8Array | null = null;
  if (settings.isolateBackground) {
    bgMask = new Uint8Array(size);
    const stack: number[] = [];
    const isBg = (c: number, r: number) => {
      const idx = r * cols + c;
      const j = idx * 4;
      if (px[j + 3] < 200) return true;
      const sat = Math.max(px[j], px[j + 1], px[j + 2]) - Math.min(px[j], px[j + 1], px[j + 2]);
      return (lumRaw[idx] > 0.84 && sat < 30) || lumRaw[idx] < Math.max(0.05, settings.cutoff * 0.9);
    };
    for (let c = 0; c < cols; c++) stack.push(c, 0, c, rows - 1);
    for (let r = 0; r < rows; r++) stack.push(0, r, cols - 1, r);
    while (stack.length) {
      const r = stack.pop()!;
      const c = stack.pop()!;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const idx = r * cols + c;
      if (bgMask[idx] || !isBg(c, r)) continue;
      bgMask[idx] = 1;
      stack.push(c + 1, r, c - 1, r, c, r + 1, c, r - 1);
    }
  }

  const blend = isStream && !sizeChanged ? 0.35 : 1;
  let frameMin = 1;
  let frameMax = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const j = idx * 4;
      const base = lumRaw[idx];
      let enhanced = clamp(base + (base - localMean(c, r)) * 1.4, 0, 1);

      if (settings.effects.edgeDetect && c > 0 && c < cols - 1 && r > 0 && r < rows - 1) {
        const gx = Math.abs(lumRaw[idx + 1] - lumRaw[idx - 1]);
        const gy = Math.abs(lumRaw[idx + cols] - lumRaw[idx - cols]);
        enhanced = clamp(Math.hypot(gx, gy) * 3.2 * settings.effectParams.intensity, 0, 1);
      }

      sLum[idx] = blend === 1 ? enhanced : sLum[idx] + (enhanced - sLum[idx]) * blend;
      sR[idx] = blend === 1 ? px[j] : sR[idx] + (px[j] - sR[idx]) * blend;
      sG[idx] = blend === 1 ? px[j + 1] : sG[idx] + (px[j + 1] - sG[idx]) * blend;
      sB[idx] = blend === 1 ? px[j + 2] : sB[idx] + (px[j + 2] - sB[idx]) * blend;

      if (sLum[idx] < frameMin) frameMin = sLum[idx];
      if (sLum[idx] > frameMax) frameMax = sLum[idx];
    }
  }

  if (isStream && !sizeChanged) {
    buffers.contrastLo += (frameMin - buffers.contrastLo) * 0.08;
    buffers.contrastHi += (frameMax - buffers.contrastHi) * 0.08;
  } else {
    const sorted = Float32Array.from(sLum).sort();
    buffers.contrastLo = sorted[Math.floor(sorted.length * 0.02)] ?? 0;
    buffers.contrastHi = sorted[Math.floor(sorted.length * 0.98)] ?? 1;
  }

  const span = Math.max(0.14, buffers.contrastHi - buffers.contrastLo);
  const theme = THEMES[settings.theme];
  const customChars = settings.customText.replace(/\s+/g, "");
  const useCustom = customChars.length > 0 || settings.characterSet === "custom";
  const rampKey = settings.characterSet === "custom" ? "classic" : settings.characterSet;
  const ramp = CHARACTER_SETS[rampKey].ramp;

  const bayer = [0, 0.5, 0.75, 0.25];
  const cells: AsciiCell[] = [];
  const lines: string[] = [];

  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (bgMask && bgMask[idx]) {
        line += " ";
        continue;
      }

      let lum = clamp((sLum[idx] - buffers.contrastLo) / span, 0, 1);
      if (settings.autoEnhance) {
        const lifted = Math.pow(lum, 0.84);
        const sCurve = lifted * lifted * (3 - 2 * lifted);
        lum = clamp(lifted * 0.35 + sCurve * 0.65, 0, 1);
      }
      lum = clamp((lum - 0.5) * settings.contrast + 0.5 + settings.brightness, 0, 1);
      if (settings.effects.dither) {
        const dVal = bayer[(r % 2) * 2 + (c % 2)];
        lum = clamp(lum + (dVal - 0.375) * 0.24 * settings.effectParams.intensity, 0, 1);
      }
      if (settings.invert) lum = 1 - lum;

      if (lum < settings.cutoff) {
        line += " ";
        continue;
      }

      const ink = clamp(0.18 + 0.82 * Math.pow(lum, 0.88), 0, 1);
      const ch = useCustom && customChars.length > 0
        ? customChars[(r * cols + c) % customChars.length]
        : ramp[clamp(Math.round(ink * (ramp.length - 1)), 0, ramp.length - 1)];

      line += ch;

      let color: string;
      if (theme.mode === "tint" || theme.mode === "matrix") {
        const [r0, g0, b0] = theme.lo;
        const [r1, g1, b1] = theme.hi;
        color = `rgb(${Math.round(r0 + (r1 - r0) * ink)},${Math.round(g0 + (g1 - g0) * ink)},${Math.round(b0 + (b1 - b0) * ink)})`;
      } else if (theme.mode === "rose" && theme.mid) {
        const [r0, g0, b0] = theme.lo;
        const [r1, g1, b1] = theme.mid;
        const [r2, g2, b2] = theme.hi;
        const t = ink < 0.55 ? ink / 0.55 : (ink - 0.55) / 0.45;
        const [ax, ay, az] = ink < 0.55 ? [r0, g0, b0] : [r1, g1, b1];
        const [bx, by, bz] = ink < 0.55 ? [r1, g1, b1] : [r2, g2, b2];
        color = `rgb(${Math.round(ax + (bx - ax) * t)},${Math.round(ay + (by - ay) * t)},${Math.round(az + (bz - az) * t)})`;
      } else {
        const R = sR[idx];
        const G = sG[idx];
        const B = sB[idx];
        const grey = (R + G + B) / 3;
        const sat = 1.35;
        const cr = grey + (R - grey) * sat;
        const cg = grey + (G - grey) * sat;
        const cb = grey + (B - grey) * sat;
        const m = Math.max(cr, cg, cb, 1);
        const val = 115 + ink * 140;
        color = `rgb(${clamp((cr / m) * val, 0, 255) | 0},${clamp((cg / m) * val, 0, 255) | 0},${clamp((cb / m) * val, 0, 255) | 0})`;
      }

      const alpha = useCustom && customChars.length > 0 ? 0.25 + 0.75 * ink : 1;
      cells.push({ c, r, ch, color, alpha, lum, ink });
    }
    lines.push(line);
  }

  return {
    cols,
    rows,
    cellW,
    cellH,
    fontSize,
    cells,
    plainText: lines.join("\n")
  };
}

export function drawAsciiFrame(
  ctx: CanvasRenderingContext2D,
  frame: AsciiFrame,
  settings: StudioSettings,
  canvasW: number,
  canvasH: number,
  timeSec: number,
  animate: boolean,
  offsetXOverride?: number,
  offsetYOverride?: number,
  scaleOverride = 1
) {
  const bgVal = Math.max(10, Math.min(34, Math.round(10 + settings.bgBrightness * 24)));
  ctx.fillStyle = `rgb(${bgVal},${bgVal},${bgVal})`;
  ctx.fillRect(0, 0, canvasW, canvasH);

  const gridW = frame.cols * frame.cellW * scaleOverride;
  const gridH = frame.rows * frame.cellH * scaleOverride;
  const ox = offsetXOverride ?? (canvasW - gridW) / 2;
  const oy = offsetYOverride ?? (canvasH - gridH) / 2;
  const cx = ox + gridW / 2;
  const cy = oy + gridH / 2;

  const fx = settings.effects;
  const ep = settings.effectParams;
  const effT = timeSec * ep.speed;
  const driftX = animate && fx.drift ? Math.sin(effT * 0.7) * 14 * ep.intensity : 0;
  const driftY = animate && fx.drift ? Math.cos(effT * 0.55) * 10 * ep.intensity : 0;

  ctx.save();
  ctx.translate(cx + settings.framing.panX * scaleOverride + driftX, cy + settings.framing.panY * scaleOverride + driftY);
  ctx.scale(settings.framing.zoom, settings.framing.zoom);
  ctx.translate(-cx, -cy);

  const cw = frame.cellW * scaleOverride;
  const chH = frame.cellH * scaleOverride;
  const fontSize = Math.max(2.2, frame.fontSize * scaleOverride);
  ctx.font = `bold ${fontSize}px ${FONT}`;
  ctx.textBaseline = "top";

  const isMatrix = settings.theme === "matrix";
  const rainActive = animate && (fx.rain || isMatrix);
  const pulseMul = animate && fx.pulse ? 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(effT * 2.4 * ep.frequency)) : 1;
  const glitchTick = Math.floor(effT * 9 * ep.frequency);

  let lastColor = "";
  let lastAlpha = -1;

  for (let i = 0; i < frame.cells.length; i++) {
    const cell = frame.cells[i];
    let ch = cell.ch;
    if (ch === " ") continue;

    let x = ox + cell.c * cw;
    let y = oy + cell.r * chH;
    let color = cell.color;
    let alpha = cell.alpha * pulseMul * ep.opacity;

    if (animate && fx.wave) {
      x += Math.sin(effT * 2.6 * ep.frequency + cell.r * 0.18 * ep.scale) * cw * 0.55 * ep.intensity * ep.direction;
      y += Math.cos(effT * 2.1 * ep.frequency + cell.c * 0.14 * ep.scale) * chH * 0.3 * ep.intensity;
    }

    if (animate && fx.scatter) {
      const sAmt = Math.sin(effT * 1.8 + cell.c * 0.1) * ep.intensity;
      x += (hash(cell.c, cell.r, 3) - 0.5) * cw * 2.5 * sAmt;
      y += (hash(cell.c, cell.r, 7) - 0.5) * chH * 2.5 * sAmt;
    }

    if (animate && fx.glitch) {
      const band = Math.floor(cell.r / 4);
      const gChance = hash(band, glitchTick, 19);
      if (gChance > 1 - 0.08 * ep.intensity) {
        x += (hash(band, glitchTick, 23) - 0.5) * cw * 6.5 * ep.intensity;
        if (gChance > 0.96) {
          ch = RAIN_GLYPHS[Math.floor(hash(cell.c, cell.r, glitchTick) * RAIN_GLYPHS.length)];
        }
      }
    }

    if (animate && fx.flicker) {
      const f = hash(cell.c, cell.r, Math.floor(effT * 12));
      if (f > 1 - 0.06 * ep.intensity) alpha *= 0.35;
    }

    if (rainActive) {
      const speed = (15 + hash(cell.c, 31) * 20) * ep.speed;
      const phase = hash(cell.c, 37) * (frame.rows + 30);
      const trail = Math.max(10, frame.rows * 0.14 * ep.scale);
      const span = frame.rows + trail * 1.3;
      const head = (timeSec * speed * ep.direction + phase + span * 10) % span;
      const dist = head - cell.r;

      if (dist >= 0 && dist < trail) {
        const rain = 1 - dist / trail;
        if (dist < 1.5) {
          color = THEMES[settings.theme].highlight;
          if (!settings.customText.trim()) {
            ch = RAIN_GLYPHS[Math.floor(timeSec * 14 + cell.c * 7) % RAIN_GLYPHS.length];
          }
        } else if (isMatrix) {
          const gVal = Math.round(clamp(55 + cell.ink * 120 + rain * 85, 0, 255));
          color = `rgb(${Math.round(rain * 18)},${gVal},${Math.round(14 + rain * 50)})`;
        } else {
          alpha = Math.min(1, alpha + rain * 0.35 * ep.intensity);
        }
      }
    }

    if (animate && (fx.scanlines || fx.crt) && cell.r % 2 === 1) {
      alpha *= fx.crt ? 0.42 : 0.58;
    }

    if (animate && fx.bloom && cell.ink > 0.72) {
      alpha = Math.min(1, alpha * 1.2);
    }

    if (fx.chromatic && cell.c % 3 === 0) {
      ctx.globalAlpha = clamp(alpha * 0.45, 0, 1);
      ctx.fillStyle = "#ff4d6d";
      ctx.fillText(ch, x - cw * 0.35 * ep.intensity, y);
      ctx.fillStyle = "#38bdf8";
      ctx.fillText(ch, x + cw * 0.35 * ep.intensity, y);
    }

    const qAlpha = Math.round(clamp(alpha, 0, 1) * 50) / 50;
    if (color !== lastColor) {
      ctx.fillStyle = color;
      lastColor = color;
    }
    if (qAlpha !== lastAlpha) {
      ctx.globalAlpha = qAlpha;
      lastAlpha = qAlpha;
    }
    ctx.fillText(ch, x, y);
  }

  if (animate && fx.stars) {
    const starCount = Math.round(45 * ep.density);
    ctx.fillStyle = THEMES[settings.theme].highlight;
    for (let s = 0; s < starCount; s++) {
      const sx = hash(s, 11) * canvasW;
      const sy = hash(s, 17) * canvasH;
      const tw = 0.25 + 0.75 * Math.abs(Math.sin(effT * 2.5 + s));
      ctx.globalAlpha = tw * 0.6 * ep.opacity;
      ctx.fillText(".", sx, sy);
    }
  }

  if (animate && fx.snow) {
    const snowCount = Math.round(40 * ep.density);
    ctx.fillStyle = "#e5e5e5";
    for (let s = 0; s < snowCount; s++) {
      const sx = (hash(s, 21) * canvasW + Math.sin(effT + s) * 16) % canvasW;
      const sy = (hash(s, 29) * canvasH + effT * (28 + (s % 15))) % canvasH;
      ctx.globalAlpha = 0.55 * ep.opacity;
      ctx.fillText("*", sx, sy);
    }
  }

  if (animate && fx.petals) {
    const petalCount = Math.round(24 * ep.density);
    ctx.fillStyle = "#ff8fb8";
    for (let s = 0; s < petalCount; s++) {
      const sx = (hash(s, 41) * canvasW + effT * 22 * ep.direction + Math.sin(effT * 2 + s) * 18 + canvasW) % canvasW;
      const sy = (hash(s, 47) * canvasH + effT * 26) % canvasH;
      ctx.globalAlpha = 0.7 * ep.opacity;
      ctx.fillText(s % 2 === 0 ? "~" : "*", sx, sy);
    }
  }

  if (animate && fx.fog) {
    ctx.fillStyle = THEMES[settings.theme].highlight;
    for (let f = 0; f < 5; f++) {
      const fy = canvasH * (0.2 + f * 0.16) + Math.sin(effT * 0.7 + f) * 12;
      ctx.globalAlpha = 0.04 * ep.intensity * ep.opacity;
      ctx.fillRect(0, fy, canvasW, canvasH * 0.08 * ep.scale);
    }
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}
