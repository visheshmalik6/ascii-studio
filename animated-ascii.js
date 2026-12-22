(() => {
  "use strict";

  const BG_RAMP = " .,:;~-";
  const SCRAMBLE = "!<>-_\\/[]{}=+*^?#%@$&01";
  const MATRIX_GLYPHS = "0123456789$+-*/=%\"'#&_(),.;:?!\\|{}<>[]^~";
  const FONT = "'Courier New', ui-monospace, Menlo, monospace";
  const REVEAL_SECONDS = 3.0;
  const CANVAS_BG = "#0a0a0a";
  const CANVAS_BACKDROP = "#1d1d1d";
  const CANVAS_DUST = "rgba(255,255,255,0.18)";
  const CARD_BORDER = "#222222";

  const STYLES = {
    mono: {
      highlight: "#ffffff",
      lo: [64, 64, 64],
      hi: [250, 250, 250],
      mode: "tint"
    },
    matrix: {
      highlight: "#b8ffcc",
      lo: [0, 52, 14],
      hi: [0, 255, 65],
      mode: "matrix"
    },
    rose: {
      highlight: "#ffb8d2",
      lo: [72, 26, 46],
      mid: [230, 184, 196],
      hi: [255, 111, 165],
      mode: "rose"
    },
    amber: {
      highlight: "#ffe082",
      lo: [122, 75, 0],
      hi: [255, 176, 0],
      mode: "tint"
    },
    ice: {
      highlight: "#e0f2fe",
      lo: [30, 58, 95],
      hi: [125, 211, 252],
      mode: "tint"
    },
    color: {
      highlight: "#ffffff",
      mode: "color"
    }
  };

  const DETAILS = {
    soft: {
      label: "Soft",
      mobileCols: 90,
      desktopCols: 130,
      ramp: "  .,:;~-+*=o0#"
    },
    balanced: {
      label: "Balanced",
      mobileCols: 130,
      desktopCols: 180,
      ramp: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
    },
    sharp: {
      label: "Sharp",
      mobileCols: 175,
      desktopCols: 240,
      ramp: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
    }
  };

  const STYLE_KEYS = Object.keys(STYLES);

  const reduceMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let reduceMotion = reduceMotionQuery.matches;

  const stageEl = document.getElementById("stage");
  const canvas = document.getElementById("portrait");
  const ctx = canvas.getContext("2d");
  const welcome = document.getElementById("welcome");
  const dropOverlay = document.getElementById("drop-overlay");
  const toast = document.getElementById("toast");
  const controlBar = document.getElementById("control-bar");
  const morePopover = document.getElementById("more-popover");
  const btnResetView = document.getElementById("btn-reset-view");

  const picker = document.getElementById("picker");
  const welcomePicker = document.getElementById("welcome-picker");
  const welcomeCam = document.getElementById("welcome-cam");
  const sampleChips = Array.from(document.querySelectorAll(".sample-chip[data-sample]"));
  const stylePills = Array.from(document.querySelectorAll(".pill[data-style]"));
  const detailBtns = Array.from(document.querySelectorAll(".seg-btn[data-detail]"));
  const ratioBtns = Array.from(document.querySelectorAll(".seg-btn[data-ratio]"));
  const customTextInput = document.getElementById("custom-text");
  const cutoffRange = document.getElementById("cutoff-range");
  const btnCam = document.getElementById("btn-cam");
  const btnPlay = document.getElementById("btn-play");
  const iconPause = document.getElementById("icon-pause");
  const iconPlay = document.getElementById("icon-play");
  const playLabel = document.getElementById("play-label");
  const btnReplay = document.getElementById("btn-replay");
  const btnMore = document.getElementById("btn-more");
  const btnRotate = document.getElementById("btn-rotate");
  const btnPng = document.getElementById("btn-png");
  const btnGif = document.getElementById("btn-gif");
  const gifLabel = document.getElementById("gif-label");

  let settings = window.PORTRAIT_SETTINGS || {};
  const savedStyle = localStorage.getItem("ascii-style");
  let styleName = STYLES[savedStyle] ? savedStyle : "mono";
  const savedDetail = localStorage.getItem("ascii-detail");
  let detailName = DETAILS[savedDetail] ? savedDetail : "balanced";
  const savedRatio = localStorage.getItem("ascii-ratio");
  let exportRatio = ["auto", "9:16", "1:1"].includes(savedRatio) ? savedRatio : "auto";

  let customText = "";
  let cutoff = 0;
  let rotation = 0;
  let paused = false;
  let renderingGif = false;
  let moreOpen = false;

  const view = { zoom: 1, panX: 0, panY: 0 };

  let media = null;
  let activeObjectUrl = null;
  let cells = [];
  let grid = [];
  let eyes = [];
  let cols = 0;
  let rows = 0;
  let cellW = 0;
  let cellH = 0;
  let offsetX = 0;
  let offsetY = 0;
  let stage = { x: 0, y: 0, w: 0, h: 0 };
  let bg = { cols: 0, rows: 0, w: 0, h: 0, skip: null };
  let mouseRadius = 160;
  let grain = null;
  let charAspect = 0.6;

  let smoothLum = null;
  let smoothR = null;
  let smoothG = null;
  let smoothB = null;
  let contrastLo = 0;
  let contrastHi = 1;

  const offCanvas = document.createElement("canvas");
  const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });

  let startTime = performance.now();
  let pausedElapsed = 0;
  let rafId = 0;
  let dragDepth = 0;
  let toastTimer = 0;

  const mouse = { x: 0, y: 0, sx: 0, sy: 0, active: false, presence: 0 };
  const gaze = { x: 0, y: 0 };
  const ripples = [];
  const dust = Array.from({ length: 65 }, () => ({
    x: Math.random(),
    y: Math.random(),
    s: 0.2 + Math.random() * 0.75,
    p: Math.random() * 6.28
  }));

  const pointers = new Map();
  let dragStart = null;
  let pinchStart = null;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const hash = (a, b, c = 0) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };

  const pointInPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };

  function measureCharAspect() {
    ctx.save();
    ctx.font = `bold 20px ${FONT}`;
    const w = ctx.measureText("M").width;
    ctx.restore();
    if (w > 4 && w < 20) {
      charAspect = clamp(w / 20, 0.48, 0.68);
    }
  }

  function showToast(msg) {
    clearTimeout(toastTimer);
    if (!msg) {
      toast.hidden = true;
      toast.textContent = "";
      return;
    }
    toast.textContent = msg;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  function resetView() {
    view.zoom = 1;
    view.panX = 0;
    view.panY = 0;
    updateControls();
    if (paused || reduceMotion) renderOnce();
  }

  function updateControls() {
    if (controlBar) controlBar.hidden = !media;
    if (morePopover) morePopover.hidden = !media || !moreOpen;

    for (const pill of stylePills) {
      const active = pill.dataset.style === styleName;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-pressed", String(active));
    }

    for (const btn of detailBtns) {
      btn.classList.toggle("is-active", btn.dataset.detail === detailName);
    }

    for (const btn of ratioBtns) {
      btn.classList.toggle("is-active", btn.dataset.ratio === exportRatio);
    }

    if (btnCam) btnCam.classList.toggle("is-active", Boolean(media && media.stream));
    if (btnMore) {
      btnMore.classList.toggle("is-active", moreOpen);
      btnMore.setAttribute("aria-expanded", String(moreOpen));
    }

    if (btnPlay) {
      btnPlay.classList.toggle("is-active", paused);
      btnPlay.setAttribute("aria-label", paused ? "Play" : "Pause");
    }
    if (iconPause) iconPause.hidden = paused;
    if (iconPlay) iconPlay.hidden = !paused;
    if (playLabel) playLabel.textContent = paused ? "Play" : "Pause";

    if (btnGif) btnGif.disabled = renderingGif;
    if (gifLabel) gifLabel.textContent = renderingGif ? "Rendering..." : "GIF";

    if (btnResetView) {
      const zoomed = Boolean(media && (view.zoom > 1.02 || Math.abs(view.panX) > 2 || Math.abs(view.panY) > 2));
      btnResetView.hidden = !zoomed;
    }
  }

  function initGrain() {
    if (grain) return;
    const gCanvas = document.createElement("canvas");
    gCanvas.width = gCanvas.height = 160;
    const g = gCanvas.getContext("2d");
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grain = ctx.createPattern(gCanvas, "repeat");
  }

  function syncCanvasSize() {
    const rect = stageEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, Math.floor(rect.width));
    const H = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stage = { x: 0, y: 0, w: W, h: H };
  }

  function drawMediaRotated(targetCtx, targetW, targetH) {
    targetCtx.save();
    targetCtx.imageSmoothingQuality = "high";
    if (media.mirror) {
      targetCtx.translate(targetW, 0);
      targetCtx.scale(-1, 1);
    }
    if (rotation === 90) {
      targetCtx.translate(targetW, 0);
      targetCtx.rotate(Math.PI / 2);
      targetCtx.drawImage(media.el, 0, 0, targetH, targetW);
    } else if (rotation === 180) {
      targetCtx.translate(targetW, targetH);
      targetCtx.rotate(Math.PI);
      targetCtx.drawImage(media.el, 0, 0, targetW, targetH);
    } else if (rotation === 270) {
      targetCtx.translate(0, targetH);
      targetCtx.rotate(-Math.PI / 2);
      targetCtx.drawImage(media.el, 0, 0, targetH, targetW);
    } else {
      targetCtx.drawImage(media.el, 0, 0, targetW, targetH);
    }
    targetCtx.restore();
  }

  function styleCell(cell) {
    const preset = STYLES[styleName];
    const ramp = DETAILS[detailName].ramp;
    const textSeed = customText.replace(/\s+/g, "");
    const n = clamp((cell.lum - 0.03) / 0.94, 0, 1);
    const ink = (0.18 + 0.82 * Math.pow(n, 0.85)) * (0.45 + 0.55 * cell.fade);
    cell.ink = ink;

    if (cell.lum < cutoff) {
      cell.ch = " ";
      return;
    }

    if (textSeed.length > 0) {
      cell.ch = textSeed[(cell.r * cols + cell.c) % textSeed.length];
    } else {
      cell.ch = cell.wisp || ramp[clamp(Math.round(ink * (ramp.length - 1)), 0, ramp.length - 1)];
    }

    if (preset.mode === "tint" || preset.mode === "matrix") {
      const [r0, g0, b0] = preset.lo;
      const [r1, g1, b1] = preset.hi;
      const r = Math.round(r0 + (r1 - r0) * ink);
      const g = Math.round(g0 + (g1 - g0) * ink);
      const b = Math.round(b0 + (b1 - b0) * ink);
      cell.color = `rgb(${r},${g},${b})`;
      return;
    }

    if (preset.mode === "rose") {
      const [r0, g0, b0] = preset.lo;
      const [r1, g1, b1] = preset.mid;
      const [r2, g2, b2] = preset.hi;
      const t = ink < 0.55 ? ink / 0.55 : (ink - 0.55) / 0.45;
      const [ax, ay, az] = ink < 0.55 ? [r0, g0, b0] : [r1, g1, b1];
      const [bx, by, bz] = ink < 0.55 ? [r1, g1, b1] : [r2, g2, b2];
      const r = Math.round(ax + (bx - ax) * t);
      const g = Math.round(ay + (by - ay) * t);
      const b = Math.round(az + (bz - az) * t);
      cell.color = `rgb(${r},${g},${b})`;
      return;
    }

    const grey = (cell.R + cell.G + cell.B) / 3;
    const sat = 1.35;
    let r = grey + (cell.R - grey) * sat;
    let g = grey + (cell.G - grey) * sat;
    let b = grey + (cell.B - grey) * sat;
    const m = Math.max(r, g, b, 1);
    const value = 120 + ink * 135;
    r = clamp((r / m) * value, 0, 255) | 0;
    g = clamp((g / m) * value, 0, 255) | 0;
    b = clamp((b / m) * value, 0, 255) | 0;
    cell.color = `rgb(${r},${g},${b})`;
  }

  function applyStyle() {
    for (const cell of cells) styleCell(cell);
    initGrain();
    updateControls();
    if (paused || reduceMotion || !cells.length) renderOnce();
  }

  function build() {
    syncCanvasSize();
    if (!media) return;
    measureCharAspect();

    const detail = DETAILS[detailName];
    const isNarrow = stage.w <= 640;
    const padX = isNarrow ? Math.max(6, stage.w * 0.02) : Math.max(24, stage.w * 0.05);
    const padTop = isNarrow ? Math.max(28, stage.h * 0.04) : Math.max(28, stage.h * 0.05);
    const padBottom = isNarrow ? Math.max(102, stage.h * 0.14) : Math.max(82, stage.h * 0.11);
    const maxW = Math.max(120, stage.w - padX * 2);
    const maxH = Math.max(120, stage.h - padTop - padBottom);

    const rotated = rotation === 90 || rotation === 270;
    const srcW = rotated ? media.h : media.w;
    const srcH = rotated ? media.w : media.h;
    const imgAspect = srcW / srcH;

    let portraitH = maxH;
    let portraitW = portraitH * imgAspect;
    if (portraitW > maxW) {
      portraitW = maxW;
      portraitH = portraitW / imgAspect;
    }

    const targetCols = isNarrow ? detail.mobileCols : detail.desktopCols;
    cols = clamp(targetCols, 40, 280);
    rows = clamp(Math.round((cols * charAspect) / imgAspect), 20, 360);

    cellW = Math.min(portraitW / cols, (portraitH / rows) * charAspect);
    cellH = cellW / charAspect;
    offsetX = stage.x + (stage.w - cols * cellW) / 2;
    offsetY = stage.y + padTop + (maxH - rows * cellH) / 2;
    mouseRadius = Math.max(80, Math.min(stage.w, stage.h) * 0.18);

    offCanvas.width = cols;
    offCanvas.height = rows;
    drawMediaRotated(offCtx, cols, rows);
    const px = offCtx.getImageData(0, 0, cols, rows).data;

    smoothLum = new Float32Array(cols * rows);
    smoothR = new Float32Array(cols * rows);
    smoothG = new Float32Array(cols * rows);
    smoothB = new Float32Array(cols * rows);

    const lumRaw = new Float32Array(cols * rows);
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

    const rx = Math.max(2, Math.round(cols * 0.03));
    const ry = Math.max(2, Math.round(rows * 0.02));
    const localMean = (c, r) => {
      const x0 = Math.max(0, c - rx);
      const x1 = Math.min(cols - 1, c + rx);
      const y0 = Math.max(0, r - ry);
      const y1 = Math.min(rows - 1, r + ry);
      const sum = prefix[(y1 + 1) * stride + (x1 + 1)]
        - prefix[y0 * stride + (x1 + 1)]
        - prefix[(y1 + 1) * stride + x0]
        + prefix[y0 * stride + x0];
      return sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
    };

    const isBackdrop = (c, r) => {
      const idx = r * cols + c;
      const j = idx * 4;
      if (px[j + 3] < 200) return true;
      const sat = Math.max(px[j], px[j + 1], px[j + 2]) - Math.min(px[j], px[j + 1], px[j + 2]);
      return lumRaw[idx] > 0.84 && sat < 28;
    };

    const bgMask = new Uint8Array(cols * rows);
    const stack = [];
    for (let c = 0; c < cols; c++) stack.push(c, 0, c, rows - 1);
    for (let r = 0; r < rows; r++) stack.push(0, r, cols - 1, r);
    while (stack.length) {
      const r = stack.pop();
      const c = stack.pop();
      if (c < 0 || r < 0 || c >= cols || r >= rows || bgMask[r * cols + c] || !isBackdrop(c, r)) continue;
      bgMask[r * cols + c] = 1;
      stack.push(c + 1, r, c - 1, r, c, r + 1, c, r - 1);
    }
    const bgAt = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? r < rows : bgMask[r * cols + c]);

    const hand = settings.hand && settings.hand.length > 2 ? settings.hand : null;
    const fingers = (settings.fingers || []).map((line) => line.map(([x, y]) => [x * cols, y * rows]));
    const distToLine = (c, r, pts) => {
      let best = 1e9;
      let bestU = 0;
      let total = 0;
      let run = 0;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy;
        const len = Math.sqrt(len2) || 1;
        const k = clamp(((c - ax) * dx + (r - ay) * dy) / (len2 || 1), 0, 1);
        const d = Math.hypot((ax + dx * k - c) * charAspect, ay + dy * k - r);
        if (d < best) {
          best = d;
          bestU = (run + k * len) / (total || 1);
        }
        run += len;
      }
      return [best, bestU];
    };

    const face = settings.face || { x: 0.5, y: 0.35, w: 0.22, h: 0.28 };
    const fcx = face.x * cols;
    const fcy = face.y * rows;
    const scatterSpan = Math.max(stage.w, stage.h) * 0.55;
    cells = [];
    grid = Array.from({ length: rows }, () => new Array(cols).fill(null));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const i = idx * 4;
        const R = px[i];
        const G = px[i + 1];
        const B = px[i + 2];
        const base = lumRaw[idx];
        const detailVal = base - localMean(c, r);
        const lum = clamp(base + detailVal * 1.85, 0, 1);
        smoothLum[idx] = lum;
        smoothR[idx] = R;
        smoothG[idx] = G;
        smoothB[idx] = B;

        if (bgAt(c, r)) continue;

        const inHand = hand && pointInPoly(c / cols, r / rows, hand);
        const ang = hash(c, r, 13) * Math.PI * 2;
        const rad = (0.2 + hash(c, r, 19) * 0.8) * scatterSpan;
        const cell = {
          c,
          r,
          idx,
          R,
          G,
          B,
          lum,
          sx: Math.cos(ang) * rad,
          sy: Math.sin(ang) * rad
        };

        const fd = Math.hypot((c - fcx) / (face.w * cols), (r - fcy) / (face.h * rows));
        const onBody = (settings.body || []).some((poly) => pointInPoly(c / cols, r / rows, poly));
        cell.hair = fd > 1 && lum < 0.33 && !onBody ? clamp((fd - 1) * 1.4, 0, 1) * smooth(fcy - face.h * rows, rows * 0.7, r) : 0;
        cell.body = r / rows;
        cell.delay = 0.25 + clamp(fd / 3.2, 0, 1) * (REVEAL_SECONDS - 1.2) + hash(c, r) * 0.45;
        cell.seed = hash(r, c, 7);

        if (inHand && fingers.length) {
          let d1 = 1e9;
          let d2 = 1e9;
          let best = -1;
          let along = 0;
          fingers.forEach((line, fi) => {
            const [d, u] = distToLine(c, r, line);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              best = fi;
              along = u;
            } else if (d < d2) {
              d2 = d;
            }
          });
          if (d1 < 2.2) {
            cell.finger = best;
            cell.along = along;
            cell.crease = d2 - d1 < 0.6;
            cell.core = d1 < 0.7;
          }
        }

        if (cell.hair) {
          const strand = Math.floor((c + Math.sin(r * 0.08) * 2.5) / 1.5);
          cell.sPhase = hash(strand, 1) * 6.283;
          cell.sSpeed = 0.6 + hash(strand, 2) * 0.8;
          cell.strand = strand;
          cell.windSide = smooth(face.x - 0.05, face.x + 0.3, c / cols);
        }

        cells.push(cell);
        grid[r][c] = cell;
      }
    }

    bg.h = Math.max(8, cellH * 2.6);
    bg.w = bg.h * charAspect;
    bg.cols = Math.ceil(stage.w / bg.w);
    bg.rows = Math.ceil(stage.h / bg.h);
    bg.skip = new Uint8Array(bg.cols * bg.rows);
    for (let r = 0; r < bg.rows; r++) {
      for (let c = 0; c < bg.cols; c++) {
        const gc = Math.floor((stage.x + (c + 0.5) * bg.w - offsetX) / cellW);
        const gr = Math.floor((stage.y + (r + 0.5) * bg.h - offsetY) / cellH);
        if (grid[gr] && grid[gr][gc]) bg.skip[r * bg.cols + c] = 1;
      }
    }

    const sorted = cells.map((k) => k.lum).sort((a, b) => a - b);
    contrastLo = sorted[Math.floor(sorted.length * 0.02)] || 0;
    contrastHi = sorted[Math.floor(sorted.length * 0.98)] || 1;
    const span = Math.max(0.12, contrastHi - contrastLo);
    for (const k of cells) {
      k.lum = clamp((k.lum - contrastLo) / span, 0, 1);
    }

    const FEATHER = Math.max(2, Math.round(40 / cellH));
    const dist = new Float32Array(cols * rows).fill(FEATHER);
    const queue = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (bgMask[i]) {
          dist[i] = 0;
          queue.push(i);
        } else {
          const edge = Math.min(c + 1, cols - c, r + 1, rows - r);
          if (edge < FEATHER) {
            dist[i] = edge;
            queue.push(i);
          }
        }
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      const c = i % cols;
      const r = (i / cols) | 0;
      const d = dist[i] + 1;
      if (d >= FEATHER) continue;
      for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1]) {
        if (j >= 0 && dist[j] > d) {
          dist[j] = d;
          queue.push(j);
        }
      }
    }

    for (const k of cells) {
      const f = smooth(0, FEATHER, dist[k.r * cols + k.c]);
      k.fade = f;
      if (k.hair) {
        const loose = f < 0.9;
        const active = hash(k.strand, 4) > 0.75 || (loose && hash(k.strand, 5) > 0.4);
        k.sAmp = active ? (0.6 + hash(k.strand, 3) * 0.9) * (0.3 + 0.7 * k.windSide) : 0.08;
      }
    }

    if (media.type === "image") addFlyaways(scatterSpan);
    applyStyle();
    buildEyes();
  }

  function addFlyaways(scatterSpan) {
    const SUB = 3;
    const w = cols * SUB;
    const h = rows * SUB;
    const hi = document.createElement("canvas");
    hi.width = w;
    hi.height = h;
    const hctx = hi.getContext("2d", { willReadFrequently: true });
    drawMediaRotated(hctx, w, h);
    const d = hctx.getImageData(0, 0, w, h).data;
    const dark = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const j = i * 4;
      if (d[j + 3] < 128) continue;
      if ((0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) / 255 < 0.8) dark[i] = 1;
    }
    const face = settings.face || { x: 0.5 };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c]) continue;
        let touching = false;
        for (let y = r - 1; y <= r + 1 && !touching; y++) {
          for (let x = c - 1; x <= c + 1; x++) {
            if (grid[y]?.[x]) {
              touching = true;
              break;
            }
          }
        }
        if (touching) continue;
        let n = 0;
        let R = 0;
        let G = 0;
        let B = 0;
        for (let y = r * SUB; y < (r + 1) * SUB; y++) {
          for (let x = c * SUB; x < (c + 1) * SUB; x++) {
            const i = y * w + x;
            if (dark[i]) {
              n++;
              R += d[i * 4];
              G += d[i * 4 + 1];
              B += d[i * 4 + 2];
            }
          }
        }
        const cover = n / (SUB * SUB);
        if (cover < 0.08 || cover > 0.55) continue;
        let m = 0;
        let sx = 0;
        let sy = 0;
        let sxx = 0;
        let syy = 0;
        let sxy = 0;
        for (let y = (r - 1) * SUB; y < (r + 2) * SUB; y++) {
          for (let x = (c - 1) * SUB; x < (c + 2) * SUB; x++) {
            if (x < 0 || y < 0 || x >= w || y >= h || !dark[y * w + x]) continue;
            const X = x * charAspect;
            const Y = y;
            m++;
            sx += X;
            sy += Y;
            sxx += X * X;
            syy += Y * Y;
            sxy += X * Y;
          }
        }
        const mx = sx / m;
        const my = sy / m;
        const cxx = sxx / m - mx * mx;
        const cyy = syy / m - my * my;
        const cxy = sxy / m - mx * my;
        const angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
        const spread = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy) / (cxx + cyy + 1e-6);
        let ch = "~";
        if (spread > 0.35) {
          const a = ((angle % Math.PI) + Math.PI) % Math.PI;
          ch = a < Math.PI / 8 || a > (7 * Math.PI) / 8 ? "-" : a < (3 * Math.PI) / 8 ? "\\" : a < (5 * Math.PI) / 8 ? "|" : "/";
        }
        const strand = Math.floor((c + Math.sin(r * 0.08) * 2.5) / 1.5);
        const ang = hash(c, r, 13) * Math.PI * 2;
        const rad = (0.2 + hash(c, r, 19) * 0.8) * scatterSpan;
        cells.push({
          c,
          r,
          idx: r * cols + c,
          R: R / n,
          G: G / n,
          B: B / n,
          lum: 0.3,
          wisp: ch,
          sx: Math.cos(ang) * rad,
          sy: Math.sin(ang) * rad,
          fade: clamp(cover * 2.2, 0.25, 0.85),
          hair: 1,
          strand,
          body: r / rows,
          sPhase: hash(strand, 1) * 6.283,
          sSpeed: 0.6 + hash(strand, 2) * 0.8,
          sAmp: (0.7 + hash(strand, 3) * 0.8) * (0.4 + 0.6 * smooth(face.x - 0.05, face.x + 0.3, c / cols)),
          delay: 0.25 + (REVEAL_SECONDS - 1.2) + hash(c, r) * 0.45,
          seed: hash(r, c, 7)
        });
      }
    }
  }

  function updateVideoFrame() {
    if (!media || media.type !== "video" || media.el.readyState < 2 || !cells.length) return;
    drawMediaRotated(offCtx, cols, rows);
    const px = offCtx.getImageData(0, 0, cols, rows).data;

    let minLum = 1;
    let maxLum = 0;
    const blend = 0.35;

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const p = cell.idx * 4;
      const r = px[p];
      const g = px[p + 1];
      const b = px[p + 2];
      const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const sl = smoothLum[cell.idx] + (rawLum - smoothLum[cell.idx]) * blend;
      smoothLum[cell.idx] = sl;
      smoothR[cell.idx] += (r - smoothR[cell.idx]) * blend;
      smoothG[cell.idx] += (g - smoothG[cell.idx]) * blend;
      smoothB[cell.idx] += (b - smoothB[cell.idx]) * blend;

      if (sl < minLum) minLum = sl;
      if (sl > maxLum) maxLum = sl;
    }

    contrastLo += (minLum - contrastLo) * 0.08;
    contrastHi += (maxLum - contrastHi) * 0.08;
    const span = Math.max(0.12, contrastHi - contrastLo);

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      cell.lum = clamp((smoothLum[cell.idx] - contrastLo) / span, 0, 1);
      cell.R = smoothR[cell.idx];
      cell.G = smoothG[cell.idx];
      cell.B = smoothB[cell.idx];
      styleCell(cell);
    }
  }

  function buildEyes() {
    eyes = (settings.eyes || []).map((e) => {
      const cx = e.x * cols;
      const cy = e.y * rows;
      const rx = (e.w * cols) / 2;
      const ry = Math.max((e.h * rows) / 2, 1.5);
      const list = [];
      for (let r = Math.floor(cy - ry); r <= Math.ceil(cy + ry); r++) {
        for (let c = Math.floor(cx - rx); c <= Math.ceil(cx + rx); c++) {
          const cell = grid[r] && grid[r][c];
          if (!cell) continue;
          const u = (c - cx) / rx;
          const v = (r - cy) / ry;
          if (u * u + v * v <= 1) {
            cell.eye = { u, v };
            list.push(cell);
          }
        }
      }
      const lid = grid[Math.round(cy - ry - 1.5)]?.[Math.round(cx)] || list[0];
      for (const cell of list) cell.eye.lid = lid;
      return { cells: list, cx, cy, rx, ry };
    });
  }

  function blinkAmount(t) {
    const period = 4.2;
    const n = Math.floor(t / period);
    const local = t - n * period - hash(n, 3) * 1.5;
    const one = (x) => (x > 0 && x < 0.22 ? Math.sin((x / 0.22) * Math.PI) : 0);
    return Math.max(one(local), hash(n, 9) > 0.7 ? one(local - 0.3) : 0);
  }

  function matrixCellVisual(cell, t, motion) {
    const speed = 15 + hash(cell.c, 31) * 20;
    const phase = hash(cell.c, 37) * (rows + 36);
    const trail = Math.max(12, rows * 0.14) + hash(cell.c, 41) * (rows * 0.1);
    const span = rows + trail * 1.3;
    const head = (t * speed * motion + phase) % span;
    const dist = head - cell.r;

    if (dist >= 0 && dist < trail) {
      const rain = 1 - dist / trail;
      if (dist < 1.6) {
        const gIdx = Math.floor(t * 14 + cell.seed * 60) % MATRIX_GLYPHS.length;
        return {
          ch: customText.trim() ? cell.ch : MATRIX_GLYPHS[gIdx],
          color: "#b8ffcc",
          highlight: 0.75 * cell.fade
        };
      }
      const cycleTick = Math.floor(t * 8 + cell.seed * 40);
      const ch = !customText.trim() && hash(cell.c, cell.r, cycleTick) > 0.65
        ? MATRIX_GLYPHS[Math.floor(hash(cell.r, cell.c, cycleTick) * MATRIX_GLYPHS.length)]
        : cell.ch;
      const gVal = Math.round(clamp(55 + cell.ink * 120 + rain * 85, 0, 255));
      const rVal = Math.round(rain * 18);
      const bVal = Math.round(14 + rain * 50);
      return {
        ch,
        color: `rgb(${rVal},${gVal},${bVal})`,
        highlight: rain * 0.22 * cell.fade
      };
    }

    const gVal = Math.round(32 + cell.ink * 145);
    return {
      ch: cell.ch,
      color: `rgb(0,${gVal},${Math.round(8 + cell.ink * 28)})`,
      highlight: 0
    };
  }

  function drawBackdrop(t, motion) {
    const S = stage;
    ctx.font = `${bg.h * 0.95}px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = CANVAS_BACKDROP;
    const tm = t * motion;
    const fade = reduceMotion ? 1 : smooth(0, 1.2, t);
    for (let r = 0; r < bg.rows; r++) {
      for (let c = 0; c < bg.cols; c++) {
        if (bg.skip[r * bg.cols + c]) continue;
        const n = Math.sin(c * 0.09 + tm * 0.35) + Math.sin(r * 0.15 - tm * 0.25 + c * 0.03) + Math.sin((c + r) * 0.05 + tm * 0.2);
        const v = (n + 3) / 6;
        if (v < 0.32) continue;
        ctx.globalAlpha = fade * clamp((v - 0.32) * 0.4, 0, 0.24);
        ctx.fillText(BG_RAMP[clamp(Math.floor(v * BG_RAMP.length), 1, BG_RAMP.length - 1)], S.x + c * bg.w, S.y + r * bg.h);
      }
    }
    ctx.globalAlpha = 1;

    if (!reduceMotion) {
      ctx.fillStyle = CANVAS_DUST;
      for (const d of dust) {
        const x = S.x + ((d.x + t * 0.004 * d.s) % 1) * S.w;
        const y = S.y + ((d.y - t * 0.006 * d.s + 1) % 1) * S.h + Math.sin(t * 0.5 + d.p) * 6;
        ctx.fillRect(x, y, d.s * 1.5, d.s * 1.5);
      }
    }
  }

  function renderPortraitCells(targetCtx, t, motion, ox, oy, cw, chScale, useTransforms, cropZoom = 1, cropPanX = 0, cropPanY = 0) {
    const preset = STYLES[styleName];
    const face = settings.face || { x: 0.5, y: 0.35 };
    const eyeY = eyes.length ? eyes[0].cy / rows : face.y;
    const intro = reduceMotion || !useTransforms ? 1 : easeOut(t / (REVEAL_SECONDS + 1.2));
    const fx = ox + face.x * cols * cw;
    const fy = oy + (eyeY + (face.y - eyeY) * intro) * rows * chScale;
    const zoom = (useTransforms
      ? (1 + (1 - intro) * 0.45 * motion) * (1 + motion * 0.03 * smooth(REVEAL_SECONDS, REVEAL_SECONDS + 5, t) * (0.5 - 0.5 * Math.cos(t * 0.14)))
      : 1) * cropZoom;
    const driftX = useTransforms ? Math.sin(t * 0.21) * 5 * motion : 0;
    const driftY = useTransforms ? Math.cos(t * 0.17) * 4 * motion : 0;
    const breathe = useTransforms ? Math.sin(t * 1.25) * motion : 0;

    const cx = ox + (cols * cw) / 2;
    const cy = oy + (rows * chScale) / 2;

    targetCtx.save();
    targetCtx.translate(cx + cropPanX, cy + cropPanY);
    targetCtx.scale(cropZoom, cropZoom);
    targetCtx.translate(-cx, -cy);

    if (useTransforms) {
      const autoZoom = (1 + (1 - intro) * 0.45 * motion) * (1 + motion * 0.03 * smooth(REVEAL_SECONDS, REVEAL_SECONDS + 5, t) * (0.5 - 0.5 * Math.cos(t * 0.14)));
      targetCtx.translate(fx + driftX, fy + driftY);
      targetCtx.scale(autoZoom, autoZoom);
      targetCtx.translate(-fx, -fy);
    }

    const toWorld = (sx, sy) => {
      const ux = (sx - cx - cropPanX) / cropZoom + cx;
      const uy = (sy - cy - cropPanY) / cropZoom + cy;
      return [(ux - fx - driftX) / (zoom / cropZoom) + fx, (uy - fy - driftY) / (zoom / cropZoom) + fy];
    };
    const [mx, my] = toWorld(mouse.sx, mouse.sy);
    const R = mouseRadius / (zoom || 1);
    const pres = reduceMotion || !useTransforms ? 0 : mouse.presence;

    const eyeMidX = ox + (eyes.length ? eyes.reduce((s, e) => s + e.cx, 0) / eyes.length : 0) * cw;
    const eyeMidY = oy + (eyes.length ? eyes[0].cy : 0) * chScale;
    const wanderX = Math.sin(t * 0.4) * 0.4 * motion;
    const wanderY = Math.sin(t * 0.3) * 0.2 * motion;
    const targetX = wanderX + (clamp((mx - eyeMidX) / 300, -1, 1) - wanderX) * pres;
    const targetY = wanderY + (clamp((my - eyeMidY) / 300, -1, 1) - wanderY) * pres;
    if (useTransforms) {
      gaze.x += (targetX - gaze.x) * 0.08;
      gaze.y += (targetY - gaze.y) * 0.08;
    }

    const blink = motion ? blinkAmount(t) : 0;
    const wind = settings.wind || { x: 1, y: 0 };
    const chestX = ox + cols * cw * 0.5;

    const rippleWorld = useTransforms
      ? ripples.map((rp) => {
          const [x, y] = toWorld(rp.x, rp.y);
          return { x, y, age: t - rp.t };
        })
      : [];

    const fontSize = Math.max(2.5, chScale * 1.08);
    targetCtx.font = `bold ${fontSize}px ${FONT}`;
    targetCtx.textBaseline = "top";
    let lastColor = "";
    let lastAlpha = -1;
    const highlights = [];
    const isMatrix = styleName === "matrix";
    const hasCustomText = customText.trim().length > 0;

    for (const cell of cells) {
      if (cell.ch === " ") continue;
      const p = reduceMotion || !useTransforms ? 1 : (t - cell.delay) / 0.85;
      if (p <= 0) continue;

      let ch = cell.ch;
      let color = cell.color;
      let alpha = hasCustomText ? cell.fade * (0.22 + 0.78 * cell.ink) : cell.fade;
      let x = ox + cell.c * cw;
      let y = oy + cell.r * chScale;
      let highlight = 0;

      if (isMatrix) {
        const mv = matrixCellVisual(cell, t, motion || 1);
        ch = mv.ch;
        color = mv.color;
        highlight = mv.highlight;
      }

      if (p < 1) {
        const e = easeOut(p);
        x += cell.sx * (1 - e);
        y += cell.sy * (1 - e);
        alpha *= e;
        ch = SCRAMBLE[Math.floor(t * 28 + cell.seed * 100) % SCRAMBLE.length];
      }

      const lower = smooth(0.45, 1, cell.body);
      y -= breathe * 3.0 * lower;
      x += (x - chestX) * 0.006 * breathe * lower + Math.sin(t * 0.55) * 1.4 * lower * motion * (useTransforms ? 1 : 0);

      if (cell.hair && motion) {
        const w = cell.hair * motion * cell.sAmp;
        const sp = cell.sSpeed;
        const ph = cell.sPhase;
        const gust = Math.pow(0.5 + 0.5 * Math.sin(t * sp + ph - cell.r * 0.09), 2);
        const flutter = Math.sin(t * sp * 3.1 + cell.r * 0.35 + ph * 2) * 0.25;
        x += (wind.x * gust * 2.4 + flutter) * w * cw;
        y += wind.y * gust * 2.4 * w * chScale * 0.6;
      }

      if (cell.finger !== undefined && p >= 1) {
        if (cell.crease) {
          ch = ":";
          alpha *= 0.5;
        } else {
          if (cell.core && !isMatrix && !hasCustomText) ch = "@";
          const wave = (t * 0.7 - cell.finger * 0.18) % 2.5;
          const glint = 1 - Math.abs(wave * 1.6 - cell.along) * 4;
          highlight = Math.max(highlight, cell.core ? 0.22 : 0.08, glint > 0 ? glint * 0.8 : 0);
        }
      }

      if (cell.eye && p >= 1) {
        const src = grid[cell.r - Math.round(gaze.y)]?.[cell.c - Math.round(gaze.x * 2)];
        if (src && src.eye && Math.abs(cell.eye.u) < 0.85 && !isMatrix && !hasCustomText) {
          ch = src.ch;
          color = src.color;
        }
        const lidLine = -1 + 2.2 * blink;
        if (cell.eye.v < lidLine - 0.35) {
          ch = cell.eye.lid.ch;
          if (!isMatrix) color = cell.eye.lid.color;
        } else if (cell.eye.v < lidLine + 0.35 && blink > 0.05) {
          ch = "-";
          color = CANVAS_BACKDROP;
        }
      }

      if (pres > 0.01) {
        const dx = x - mx;
        const dy = y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          const d = Math.sqrt(d2) || 1;
          const f = Math.pow(1 - d2 / (R * R), 2) * pres;
          const wave = Math.sin(d * 0.09 - t * 6);
          const push = wave * f * 4.5 * motion;
          x += (dx / d) * push;
          y += (dy / d) * push;
          highlight = Math.max(highlight, Math.max(0, wave) * f * 0.5);
        }
      }

      for (const rp of rippleWorld) {
        const radius = rp.age * 420;
        const rdx = x - rp.x;
        const rdy = y - rp.y;
        const rd = Math.hypot(rdx, rdy);
        const band = 1 - Math.abs(rd - radius) / 50;
        if (band > 0) {
          const k = band * band * (1 - rp.age / 2.5);
          x += (rdx / (rd || 1)) * k * 10;
          y += (rdy / (rd || 1)) * k * 10;
          highlight = Math.max(highlight, k);
        }
      }

      if (p >= 1 && motion && hash(cell.c, cell.r, Math.floor(t * 4)) > 0.996) {
        highlight = Math.max(highlight, 0.45);
      }

      const qAlpha = Math.round(alpha * 50) / 50;
      if (color !== lastColor) {
        targetCtx.fillStyle = color;
        lastColor = color;
      }
      if (qAlpha !== lastAlpha) {
        targetCtx.globalAlpha = qAlpha;
        lastAlpha = qAlpha;
      }
      targetCtx.fillText(ch, x, y);
      if (highlight > 0.04) highlights.push(ch, x, y, highlight * cell.fade);
    }

    if (highlights.length) {
      targetCtx.fillStyle = preset.highlight;
      for (let i = 0; i < highlights.length; i += 4) {
        targetCtx.globalAlpha = Math.min(1, highlights[i + 3] * 0.72);
        targetCtx.fillText(highlights[i], highlights[i + 1], highlights[i + 2]);
      }
    }
    targetCtx.globalAlpha = 1;
    targetCtx.restore();
  }

  function drawFrame(now) {
    const t = paused ? pausedElapsed : (now - startTime) / 1000;
    if (!paused && media && (media.type === "video" || media.type === "webcam")) updateVideoFrame();

    const motion = reduceMotion || paused ? 0 : 1;
    const S = stage;

    ctx.fillStyle = CANVAS_BG;
    ctx.fillRect(0, 0, S.w, S.h);
    if (!cells.length) return;

    mouse.sx += (mouse.x - mouse.sx) * 0.14;
    mouse.sy += (mouse.y - mouse.sy) * 0.14;
    mouse.presence += ((mouse.active ? 1 : 0) - mouse.presence) * 0.06;

    drawBackdrop(t, motion);

    for (let i = ripples.length - 1; i >= 0; i--) {
      if (t - ripples[i].t > 2.5) ripples.splice(i, 1);
    }

    renderPortraitCells(ctx, t, motion, offsetX, offsetY, cellW, cellH, true, view.zoom, view.panX, view.panY);

    if (grain) {
      ctx.save();
      ctx.globalAlpha = 0.022;
      ctx.globalCompositeOperation = "overlay";
      ctx.fillStyle = grain;
      ctx.fillRect(S.x, S.y, S.w, S.h);
      ctx.restore();
    }
  }

  function loop(now) {
    rafId = 0;
    if (document.hidden || paused || !cells.length) return;
    drawFrame(now);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId || document.hidden || paused || !cells.length) return;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function renderOnce() {
    drawFrame(performance.now());
  }

  function revokeActiveUrl() {
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
  }

  function cleanupMedia() {
    stopLoop();
    if (media && media.stream) {
      media.stream.getTracks().forEach((tr) => tr.stop());
    }
    if (media && (media.type === "video" || media.type === "webcam")) {
      media.el.pause();
      media.el.srcObject = null;
      media.el.removeAttribute("src");
      media.el.load();
    }
    revokeActiveUrl();
  }

  function loadImageSrc(src, newSettings, objectUrl = null) {
    const img = new Image();
    img.onload = () => {
      cleanupMedia();
      activeObjectUrl = objectUrl;
      media = { type: "image", el: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
      if (newSettings) settings = newSettings;
      rotation = 0;
      view.zoom = 1;
      view.panX = 0;
      view.panY = 0;
      paused = false;
      pausedElapsed = 0;
      startTime = performance.now();
      if (welcome) welcome.hidden = true;
      build();
      updateControls();
      renderOnce();
      startLoop();
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      showToast("Unable to load this image.");
    };
    img.src = src;
  }

  function loadVideoFile(file, newSettings) {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = "auto";

    video.onloadeddata = () => {
      video.onloadeddata = null;
      cleanupMedia();
      activeObjectUrl = url;
      media = { type: "video", el: video, w: video.videoWidth || 640, h: video.videoHeight || 480 };
      if (newSettings) settings = newSettings;
      rotation = 0;
      view.zoom = 1;
      view.panX = 0;
      view.panY = 0;
      paused = false;
      pausedElapsed = 0;
      startTime = performance.now();
      if (welcome) welcome.hidden = true;
      build();
      updateControls();
      video.play().catch(() => {});
      renderOnce();
      startLoop();
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      showToast("Unable to load this video.");
    };
    video.src = url;
  }

  async function startCamera() {
    if (media && media.stream) {
      cleanupMedia();
      media = null;
      cells = [];
      moreOpen = false;
      if (welcome) welcome.hidden = false;
      updateControls();
      renderOnce();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Camera is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });

      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.srcObject = stream;

      await new Promise((resolve) => {
        video.onloadedmetadata = () => resolve();
      });
      await video.play().catch(() => {});

      cleanupMedia();
      const base = window.PORTRAIT_SETTINGS || {};
      settings = { face: base.face || { x: 0.5, y: 0.42, w: 0.18, h: 0.28 }, wind: base.wind };
      media = {
        type: "webcam",
        el: video,
        stream,
        mirror: true,
        w: video.videoWidth || 640,
        h: video.videoHeight || 480
      };
      rotation = 0;
      view.zoom = 1;
      view.panX = 0;
      view.panY = 0;
      paused = false;
      pausedElapsed = 0;
      startTime = performance.now();
      if (welcome) welcome.hidden = true;
      build();
      updateControls();
      renderOnce();
      startLoop();
    } catch {
      showToast("Camera permission denied or unavailable.");
    }
  }

  function generateSampleDataUrl(kind) {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 600;
    const g = c.getContext("2d");

    g.fillStyle = "#080808";
    g.fillRect(0, 0, 480, 600);

    if (kind === "portrait") {
      const bg = g.createRadialGradient(240, 230, 30, 240, 250, 240);
      bg.addColorStop(0, "#242424");
      bg.addColorStop(1, "#080808");
      g.fillStyle = bg;
      g.fillRect(0, 0, 480, 600);

      g.fillStyle = "#181818";
      g.beginPath();
      g.ellipse(240, 560, 195, 160, 0, Math.PI, Math.PI * 2);
      g.fill();

      const head = g.createRadialGradient(215, 200, 18, 240, 240, 155);
      head.addColorStop(0, "#f5f5f5");
      head.addColorStop(0.55, "#8d8d8d");
      head.addColorStop(1, "#222222");
      g.fillStyle = head;
      g.beginPath();
      g.ellipse(240, 245, 118, 152, 0, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = "#121212";
      g.beginPath();
      g.ellipse(192, 222, 22, 11, 0, 0, Math.PI * 2);
      g.ellipse(288, 222, 22, 11, 0, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(195, 220, 4, 0, Math.PI * 2);
      g.arc(291, 220, 4, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = "#262626";
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(240, 232);
      g.lineTo(234, 286);
      g.lineTo(250, 290);
      g.stroke();

      g.strokeStyle = "#1e1e1e";
      g.lineWidth = 8;
      g.beginPath();
      g.arc(240, 322, 34, 0.2, Math.PI - 0.2);
      g.stroke();
    } else if (kind === "eyes") {
      const glow = g.createRadialGradient(240, 300, 20, 240, 300, 220);
      glow.addColorStop(0, "#d8d8d8");
      glow.addColorStop(0.6, "#3a3a3a");
      glow.addColorStop(1, "#080808");
      g.fillStyle = glow;
      g.fillRect(0, 170, 480, 260);

      for (const ex of [148, 332]) {
        g.fillStyle = "#0a0a0a";
        g.beginPath();
        g.ellipse(ex, 300, 68, 36, 0, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = "#e8e8e8";
        g.beginPath();
        g.ellipse(ex, 300, 56, 28, 0, 0, Math.PI * 2);
        g.fill();

        const iris = g.createRadialGradient(ex, 300, 4, ex, 300, 26);
        iris.addColorStop(0, "#050505");
        iris.addColorStop(0.55, "#404040");
        iris.addColorStop(1, "#111111");
        g.fillStyle = iris;
        g.beginPath();
        g.arc(ex, 300, 25, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = "#ffffff";
        g.beginPath();
        g.arc(ex + 9, 291, 6, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      const rim = g.createRadialGradient(290, 240, 40, 240, 280, 260);
      rim.addColorStop(0, "#ffffff");
      rim.addColorStop(0.5, "#606060");
      rim.addColorStop(1, "#080808");
      g.fillStyle = rim;
      g.fillRect(0, 0, 480, 600);

      g.fillStyle = "#101010";
      g.beginPath();
      g.ellipse(230, 560, 180, 150, 0, Math.PI, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(225, 240, 108, 140, -0.06, 0, Math.PI * 2);
      g.fill();
    }

    return c.toDataURL("image/png");
  }

  function loadSample(kind) {
    const base = window.PORTRAIT_SETTINGS || {};
    const sampleSettings = { face: base.face || { x: 0.5, y: 0.42, w: 0.22, h: 0.28 }, wind: base.wind };
    loadImageSrc(generateSampleDataUrl(kind), sampleSettings);
  }

  function loadFile(file) {
    if (!file) return;
    const base = window.PORTRAIT_SETTINGS || {};
    const freshSettings = { face: base.face || { x: 0.5, y: 0.42, w: 0.18, h: 0.28 }, wind: base.wind };

    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      loadImageSrc(url, freshSettings, url);
      return;
    }

    if (file.type.startsWith("video/")) {
      loadVideoFile(file, freshSettings);
      return;
    }

    showToast("Please choose an image or video file.");
  }

  function setStyle(name) {
    if (!STYLES[name] || styleName === name) return;
    styleName = name;
    localStorage.setItem("ascii-style", styleName);
    applyStyle();
  }

  function cycleStyle() {
    const idx = (STYLE_KEYS.indexOf(styleName) + 1) % STYLE_KEYS.length;
    setStyle(STYLE_KEYS[idx]);
  }

  function setDetail(name) {
    if (!DETAILS[name] || detailName === name) return;
    detailName = name;
    localStorage.setItem("ascii-detail", detailName);
    if (media) {
      build();
      renderOnce();
    } else {
      updateControls();
    }
  }

  function setRatio(ratio) {
    if (!["auto", "9:16", "1:1"].includes(ratio)) return;
    exportRatio = ratio;
    localStorage.setItem("ascii-ratio", exportRatio);
    updateControls();
  }

  function rotatePortrait() {
    if (!media) return;
    rotation = (rotation + 90) % 360;
    build();
    renderOnce();
  }

  function togglePlay() {
    if (!media) return;
    if (paused) {
      paused = false;
      startTime = performance.now() - pausedElapsed * 1000;
      if (media.type === "video" || media.type === "webcam") media.el.play().catch(() => {});
      updateControls();
      startLoop();
    } else {
      pausedElapsed = (performance.now() - startTime) / 1000;
      paused = true;
      if (media.type === "video" || media.type === "webcam") media.el.pause();
      stopLoop();
      updateControls();
      renderOnce();
    }
  }

  function replayReveal() {
    if (!media) return;
    paused = false;
    pausedElapsed = 0;
    startTime = performance.now();
    if (media.type === "video" || media.type === "webcam") media.el.play().catch(() => {});
    updateControls();
    renderOnce();
    startLoop();
  }

  function computeExportLayout(longSide) {
    const gridW = cols * cellW;
    const gridH = rows * cellH;
    const padRatio = 0.09;
    let cardW;
    let cardH;

    if (exportRatio === "9:16") {
      cardH = longSide;
      cardW = Math.round((longSide * 9) / 16);
    } else if (exportRatio === "1:1") {
      cardW = longSide;
      cardH = longSide;
    } else {
      const s = longSide / Math.max(gridW, gridH, 1);
      const pw = Math.round(gridW * s);
      const ph = Math.round(gridH * s);
      const pad = Math.round(Math.max(pw, ph) * padRatio);
      return {
        cardW: pw + pad * 2,
        cardH: ph + pad * 2,
        ox: pad,
        oy: pad,
        cw: cellW * s,
        ch: cellH * s,
        scale: s
      };
    }

    const pad = Math.round(Math.min(cardW, cardH) * padRatio);
    const availW = cardW - pad * 2;
    const availH = cardH - pad * 2;
    const s = Math.min(availW / Math.max(gridW, 1), availH / Math.max(gridH, 1));
    const pw = gridW * s;
    const ph = gridH * s;
    return {
      cardW,
      cardH,
      ox: (cardW - pw) / 2,
      oy: (cardH - ph) / 2,
      cw: cellW * s,
      ch: cellH * s,
      scale: s
    };
  }

  async function shareOrDownload(blob, filename, mimeType, successMsg) {
    const file = new File([blob], filename, { type: mimeType });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      try {
        await navigator.share({ files: [file], title: "ASCII Portrait" });
        showToast(successMsg);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.download = filename;
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(successMsg);
  }

  function exportPng() {
    if (!cells.length) return;
    const layout = computeExportLayout(1440);
    const out = document.createElement("canvas");
    out.width = layout.cardW;
    out.height = layout.cardH;
    const octx = out.getContext("2d");

    octx.fillStyle = CANVAS_BG;
    octx.fillRect(0, 0, layout.cardW, layout.cardH);

    const frameInset = Math.round(Math.min(layout.cardW, layout.cardH) * 0.035);
    octx.strokeStyle = CARD_BORDER;
    octx.lineWidth = 2;
    octx.strokeRect(frameInset, frameInset, layout.cardW - frameInset * 2, layout.cardH - frameInset * 2);

    const panRatioX = (view.panX / Math.max(cols * cellW, 1)) * (cols * layout.cw);
    const panRatioY = (view.panY / Math.max(rows * cellH, 1)) * (rows * layout.ch);

    octx.save();
    octx.beginPath();
    octx.rect(frameInset, frameInset, layout.cardW - frameInset * 2, layout.cardH - frameInset * 2);
    octx.clip();

    const tNow = paused ? pausedElapsed : (performance.now() - startTime) / 1000;
    renderPortraitCells(octx, tNow, 0, layout.ox, layout.oy, layout.cw, layout.ch, false, view.zoom, panRatioX, panRatioY);
    octx.restore();

    out.toBlob((blob) => {
      if (blob) shareOrDownload(blob, `ascii-portrait-${styleName}.png`, "image/png", "Saved high-res PNG.");
    }, "image/png");
  }

  function buildGifPalette() {
    const pal = new Uint8Array(256 * 3);
    let idx = 0;
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          pal[idx++] = Math.round(r * 51);
          pal[idx++] = Math.round(g * 51);
          pal[idx++] = Math.round(b * 51);
        }
      }
    }
    for (let i = 0; i < 40; i++) {
      const v = Math.round((i / 39) * 255);
      pal[idx++] = v;
      pal[idx++] = v;
      pal[idx++] = v;
    }
    return pal;
  }

  function quantizeFrame(rgba, width, height) {
    const out = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < out.length; i++, p += 4) {
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      if (Math.abs(r - g) < 8 && Math.abs(g - b) < 8) {
        out[i] = 216 + Math.min(39, Math.round((r / 255) * 39));
      } else {
        const ri = Math.min(5, Math.round(r / 51));
        const gi = Math.min(5, Math.round(g / 51));
        const bi = Math.min(5, Math.round(b / 51));
        out[i] = ri * 36 + gi * 6 + bi;
      }
    }
    return out;
  }

  function lzwEncode(indices) {
    const out = [];
    const clearCode = 256;
    const eoiCode = 257;
    let codeSize = 9;
    let nextCode = 258;
    const dict = new Int32Array(4096 * 256);
    dict.fill(-1);

    let bitBuf = 0;
    let bitCount = 0;
    let block = [];

    const writeBits = (code, len) => {
      bitBuf |= code << bitCount;
      bitCount += len;
      while (bitCount >= 8) {
        block.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
        if (block.length === 255) {
          out.push(255, ...block);
          block = [];
        }
      }
    };

    const resetDict = () => {
      dict.fill(-1);
      codeSize = 9;
      nextCode = 258;
    };

    writeBits(clearCode, codeSize);
    let prefix = indices[0];

    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const slot = (prefix << 8) | k;
      const hit = dict[slot];
      if (hit !== -1) {
        prefix = hit;
      } else {
        writeBits(prefix, codeSize);
        if (nextCode < 4096) {
          dict[slot] = nextCode++;
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          writeBits(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }

    writeBits(prefix, codeSize);
    writeBits(eoiCode, codeSize);
    if (bitCount > 0) {
      block.push(bitBuf & 0xff);
    }
    if (block.length > 0) {
      out.push(block.length, ...block);
    }
    out.push(0);
    return out;
  }

  function encodeGif(frames, width, height, delayCs) {
    const pal = buildGifPalette();
    const bytes = [
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
      width & 0xff, (width >> 8) & 0xff,
      height & 0xff, (height >> 8) & 0xff,
      0xf7, 0x00, 0x00
    ];

    for (let i = 0; i < pal.length; i++) bytes.push(pal[i]);

    bytes.push(
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00
    );

    for (const indices of frames) {
      bytes.push(
        0x21, 0xf9, 0x04, 0x00,
        delayCs & 0xff, (delayCs >> 8) & 0xff,
        0x00, 0x00,
        0x2c, 0x00, 0x00, 0x00, 0x00,
        width & 0xff, (width >> 8) & 0xff,
        height & 0xff, (height >> 8) & 0xff,
        0x00,
        0x08
      );
      const lzw = lzwEncode(indices);
      for (let i = 0; i < lzw.length; i++) bytes.push(lzw[i]);
    }

    bytes.push(0x3b);
    return new Blob([new Uint8Array(bytes)], { type: "image/gif" });
  }

  async function exportGif() {
    if (!cells.length || renderingGif) return;
    renderingGif = true;
    updateControls();

    const layout = computeExportLayout(400);
    const gCanvas = document.createElement("canvas");
    gCanvas.width = layout.cardW;
    gCanvas.height = layout.cardH;
    const gCtx = gCanvas.getContext("2d", { willReadFrequently: true });

    const panRatioX = (view.panX / Math.max(cols * cellW, 1)) * (cols * layout.cw);
    const panRatioY = (view.panY / Math.max(rows * cellH, 1)) * (rows * layout.ch);

    const totalFrames = 22;
    const dt = 0.1;
    const baseT = Math.max(REVEAL_SECONDS + 0.5, (performance.now() - startTime) / 1000);
    const indexedFrames = [];

    for (let f = 0; f < totalFrames; f++) {
      const simT = baseT + f * dt;
      if (media && (media.type === "video" || media.type === "webcam")) updateVideoFrame();

      gCtx.fillStyle = CANVAS_BG;
      gCtx.fillRect(0, 0, layout.cardW, layout.cardH);
      renderPortraitCells(gCtx, simT, 1, layout.ox, layout.oy, layout.cw, layout.ch, false, view.zoom, panRatioX, panRatioY);

      const rgba = gCtx.getImageData(0, 0, layout.cardW, layout.cardH).data;
      indexedFrames.push(quantizeFrame(rgba, layout.cardW, layout.cardH));

      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    const blob = encodeGif(indexedFrames, layout.cardW, layout.cardH, 10);
    renderingGif = false;
    updateControls();
    await shareOrDownload(blob, `ascii-portrait-${styleName}.gif`, "image/gif", "Downloaded looping GIF.");
  }

  const setMouse = (clientX, clientY) => {
    const rect = stageEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (!mouse.active && mouse.presence < 0.05) {
      mouse.sx = x;
      mouse.sy = y;
    }
    mouse.x = x;
    mouse.y = y;
    mouse.active = true;
  };

  window.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    if (dropOverlay) dropOverlay.hidden = false;
  });

  window.addEventListener("dragover", (e) => e.preventDefault());

  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && dropOverlay) dropOverlay.hidden = true;
  });

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    if (dropOverlay) dropOverlay.hidden = true;
    loadFile(e.dataTransfer.files[0]);
  });

  const handlePicker = (input) => {
    if (!input) return;
    input.addEventListener("change", () => {
      const file = input.files[0];
      input.value = "";
      loadFile(file);
    });
  };
  handlePicker(picker);
  handlePicker(welcomePicker);

  if (welcomeCam) welcomeCam.addEventListener("click", startCamera);
  if (btnCam) btnCam.addEventListener("click", startCamera);

  for (const chip of sampleChips) {
    chip.addEventListener("click", () => loadSample(chip.dataset.sample));
  }

  for (const pill of stylePills) {
    pill.addEventListener("click", () => setStyle(pill.dataset.style));
  }
  for (const btn of detailBtns) {
    btn.addEventListener("click", () => setDetail(btn.dataset.detail));
  }
  for (const btn of ratioBtns) {
    btn.addEventListener("click", () => setRatio(btn.dataset.ratio));
  }

  if (customTextInput) {
    customTextInput.addEventListener("input", () => {
      customText = customTextInput.value;
      applyStyle();
    });
  }

  if (cutoffRange) {
    cutoffRange.addEventListener("input", () => {
      cutoff = parseFloat(cutoffRange.value) || 0;
      applyStyle();
    });
  }

  if (btnMore) {
    btnMore.addEventListener("click", () => {
      moreOpen = !moreOpen;
      updateControls();
    });
  }

  if (btnResetView) btnResetView.addEventListener("click", resetView);
  if (btnPlay) btnPlay.addEventListener("click", togglePlay);
  if (btnReplay) btnReplay.addEventListener("click", replayReveal);
  if (btnRotate) btnRotate.addEventListener("click", rotatePortrait);
  if (btnPng) btnPng.addEventListener("click", exportPng);
  if (btnGif) btnGif.addEventListener("click", exportGif);

  canvas.addEventListener("wheel", (e) => {
    if (!media) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    view.zoom = clamp(view.zoom * factor, 1, 4);
    if (view.zoom === 1) {
      view.panX = 0;
      view.panY = 0;
    }
    updateControls();
    if (paused || reduceMotion) renderOnce();
  }, { passive: false });

  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest("#control-bar, #more-popover, #welcome, #toast, #btn-reset-view")) return;
    if (moreOpen) {
      moreOpen = false;
      updateControls();
    }

    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragStart = { x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY, moved: false };
    } else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStart = { dist: Math.max(10, dist), zoom: view.zoom };
      dragStart = null;
    }

    setMouse(e.clientX, e.clientY);
  });

  window.addEventListener("pointermove", (e) => {
    setMouse(e.clientX, e.clientY);
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2 && pinchStart) {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      view.zoom = clamp(pinchStart.zoom * (dist / pinchStart.dist), 1, 4);
      updateControls();
      if (paused || reduceMotion) renderOnce();
    } else if (pointers.size === 1 && dragStart && media) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 4) dragStart.moved = true;
      if (dragStart.moved && view.zoom > 1.02) {
        const maxPan = Math.max(stage.w, stage.h) * 0.45 * view.zoom;
        view.panX = clamp(dragStart.panX + dx, -maxPan, maxPan);
        view.panY = clamp(dragStart.panY + dy, -maxPan, maxPan);
        updateControls();
        if (paused || reduceMotion) renderOnce();
      }
    }
  });

  const endPointer = (e) => {
    if (pointers.size === 1 && dragStart && !dragStart.moved && media) {
      const rect = stageEl.getBoundingClientRect();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        t: paused ? pausedElapsed : (performance.now() - startTime) / 1000
      });
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (pointers.size === 0) dragStart = null;
  };

  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);
  document.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("blur", () => { mouse.active = false; });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "m") cycleStyle();
    else if (k === "q" || (e.shiftKey && k === "r")) rotatePortrait();
    else if (k === " " || k === "p") {
      e.preventDefault();
      togglePlay();
    } else if (k === "r") replayReveal();
    else if (k === "s") exportPng();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopLoop();
      if (media && (media.type === "video" || media.type === "webcam")) media.el.pause();
    } else {
      if (media && (media.type === "video" || media.type === "webcam") && !paused) media.el.play().catch(() => {});
      startLoop();
    }
  });

  reduceMotionQuery.addEventListener("change", (e) => {
    reduceMotion = e.matches;
    if (cells.length) renderOnce();
  });

  let resizeTimer;
  window.addEventListener("resize", () => {
    syncCanvasSize();
    if (cells.length) renderOnce();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      build();
      if (cells.length) renderOnce();
    }, 150);
  });

  syncCanvasSize();
  applyStyle();
  if (window.PORTRAIT_SRC) {
    loadImageSrc(window.PORTRAIT_SRC);
  } else if (welcome) {
    welcome.hidden = false;
  }
})();
