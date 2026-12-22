import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { EXPORT_FORMATS } from "../config/presets";
import type { AsciiFrame, MediaSource, StudioSettings } from "../types/studio";
import { drawAsciiFrame, type EngineBuffers, sampleAsciiFrame } from "./asciiEngine";

function computeExportDimensions(frame: AsciiFrame, settings: StudioSettings, maxLong: number) {
  const fmt = EXPORT_FORMATS[settings.exportFormat];
  const gridW = frame.cols * frame.cellW;
  const gridH = frame.rows * frame.cellH;
  const padRatio = 0.08;
  const hasFooter =
    (settings.exportFormat === "story" || settings.exportFormat === "square") &&
    (settings.exportCaption.trim().length > 0 || settings.exportDateStamp);

  if (settings.exportFormat === "auto") {
    const scale = maxLong / Math.max(gridW, gridH, 1);
    const pw = Math.round(gridW * scale);
    const ph = Math.round(gridH * scale);
    const pad = Math.round(Math.max(pw, ph) * padRatio);
    return {
      width: pw + pad * 2,
      height: ph + pad * 2,
      ox: pad,
      oy: pad,
      scale,
      footerH: 0
    };
  }

  const aspect =
    settings.exportFormat === "custom"
      ? Math.max(200, settings.customExportWidth) / Math.max(200, settings.customExportHeight)
      : fmt.aspect || 1;

  const width = aspect >= 1 ? maxLong : Math.round(maxLong * aspect);
  const height = aspect >= 1 ? Math.round(maxLong / aspect) : maxLong;
  const pad = Math.round(Math.min(width, height) * padRatio);
  const footerH = hasFooter ? Math.round(height * 0.09) : 0;
  const availW = width - pad * 2;
  const availH = height - pad * 2 - footerH;
  const scale = Math.min(availW / Math.max(gridW, 1), availH / Math.max(gridH, 1));
  const pw = gridW * scale;
  const ph = gridH * scale;
  return {
    width,
    height,
    ox: (width - pw) / 2,
    oy: pad + (availH - ph) / 2,
    scale,
    footerH
  };
}

function applyGlowAndCaption(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  glowCanvas: HTMLCanvasElement | null,
  settings: StudioSettings,
  width: number,
  height: number,
  footerH: number
) {
  if (settings.exportGlow > 0 && glowCanvas) {
    const gCtx = glowCanvas.getContext("2d");
    if (gCtx) {
      if (glowCanvas.width !== width || glowCanvas.height !== height) {
        glowCanvas.width = width;
        glowCanvas.height = height;
      }
      gCtx.clearRect(0, 0, width, height);
      const blurPx = Math.max(2, Math.round(Math.min(width, height) * 0.012 * (settings.exportGlow / 100)));
      gCtx.filter = `blur(${blurPx}px)`;
      gCtx.drawImage(sourceCanvas, 0, 0);
      gCtx.filter = "none";

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = (settings.exportGlow / 100) * 0.7;
      ctx.drawImage(glowCanvas, 0, 0);
      ctx.restore();
    }
  }

  if (footerH > 0) {
    const caption = settings.exportCaption.trim();
    const dateStr = settings.exportDateStamp
      ? new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
      : "";
    const textY = height - footerH * 0.55;
    const baseSize = Math.max(11, Math.round(width * 0.026));
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (caption) {
      ctx.fillStyle = "#e5e5e5";
      ctx.font = `500 ${baseSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillText(caption, width / 2, dateStr ? textY - baseSize * 0.55 : textY, width * 0.84);
    }
    if (dateStr) {
      ctx.fillStyle = "#787878";
      ctx.font = `400 ${Math.max(10, Math.round(baseSize * 0.78))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillText(dateStr, width / 2, caption ? textY + baseSize * 0.65 : textY, width * 0.84);
    }
    ctx.restore();
  }
}

export async function exportPngBlob(
  frame: AsciiFrame,
  settings: StudioSettings,
  timeSec: number
): Promise<Blob> {
  const fmt = EXPORT_FORMATS[settings.exportFormat];
  const targetLong = Math.max(fmt.width, fmt.height, 1440);
  const layout = computeExportDimensions(frame, settings, targetLong);

  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  drawAsciiFrame(ctx, frame, settings, layout.width, layout.height, timeSec, false, layout.ox, layout.oy, layout.scale);

  const glowCanvas = settings.exportGlow > 0 ? document.createElement("canvas") : null;
  applyGlowAndCaption(ctx, canvas, glowCanvas, settings, layout.width, layout.height, layout.footerH);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to generate PNG."));
    }, "image/png");
  });
}

export async function exportGifBlob(
  media: MediaSource,
  frame: AsciiFrame,
  settings: StudioSettings,
  charAspect: number,
  buffers: EngineBuffers,
  onProgress: (pct: number) => void
): Promise<Blob> {
  const longSide = settings.gifQuality === "high" ? 540 : 400;
  const layout = computeExportDimensions(frame, settings, longSide);

  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas context unavailable.");

  const glowCanvas = settings.exportGlow > 0 ? document.createElement("canvas") : null;
  const offCanvas = document.createElement("canvas");
  const fps = Math.max(6, Math.min(20, settings.fps));
  const durationSec = 2.2;
  const totalFrames = Math.max(12, Math.round(fps * durationSec));
  const delayMs = Math.round(1000 / fps);
  const dt = 1 / fps;

  const gif = GIFEncoder();
  const isDynamic = media.kind === "video" || media.kind === "webcam" || media.kind === "procedural";
  let currentFrame = frame;

  for (let i = 0; i < totalFrames; i++) {
    if (isDynamic) {
      const sampled = sampleAsciiFrame(offCanvas, media, settings, layout.width, layout.height, charAspect, buffers, i * dt);
      if (sampled) currentFrame = sampled;
    }

    drawAsciiFrame(
      ctx,
      currentFrame,
      settings,
      layout.width,
      layout.height,
      i * dt,
      true,
      layout.ox,
      layout.oy,
      layout.scale
    );

    applyGlowAndCaption(ctx, canvas, glowCanvas, settings, layout.width, layout.height, layout.footerH);

    const { data } = ctx.getImageData(0, 0, layout.width, layout.height);
    const palette = quantize(data, 128);
    const index = applyPalette(data, palette);

    gif.writeFrame(index, layout.width, layout.height, {
      palette,
      delay: delayMs,
      repeat: i === 0 ? (settings.gifLoop ? 0 : -1) : undefined
    });

    onProgress(Math.round(((i + 1) / totalFrames) * 100));
    await new Promise((r) => setTimeout(r, 0));
  }

  gif.finish();
  return new Blob([new Uint8Array(gif.bytes())], { type: "image/gif" });
}

export async function exportVideoBlob(
  media: MediaSource,
  frame: AsciiFrame,
  settings: StudioSettings,
  charAspect: number,
  buffers: EngineBuffers,
  onProgress: (pct: number) => void
): Promise<{ blob: Blob; ext: "mp4" | "webm"; mimeType: string }> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Video recording is not supported in this browser.");
  }

  const candidates = [
    { mime: "video/mp4;codecs=avc1", ext: "mp4" as const },
    { mime: "video/mp4", ext: "mp4" as const },
    { mime: "video/webm;codecs=vp9", ext: "webm" as const },
    { mime: "video/webm;codecs=vp8", ext: "webm" as const },
    { mime: "video/webm", ext: "webm" as const }
  ];
  const chosen = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
  if (!chosen) {
    throw new Error("No supported video recording format found.");
  }

  const layout = computeExportDimensions(frame, settings, 960);
  const evenW = layout.width % 2 === 0 ? layout.width : layout.width - 1;
  const evenH = layout.height % 2 === 0 ? layout.height : layout.height - 1;

  const canvas = document.createElement("canvas");
  canvas.width = evenW;
  canvas.height = evenH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  const glowCanvas = settings.exportGlow > 0 ? document.createElement("canvas") : null;
  const offCanvas = document.createElement("canvas");
  const fps = Math.max(12, Math.min(30, settings.fps));
  const durationMs = 3500;
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: 3_500_000
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const isDynamic = media.kind === "video" || media.kind === "webcam" || media.kind === "procedural";
  let currentFrame = frame;

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error("Video recording failed."));
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve({
        blob: new Blob(chunks, { type: chosen.mime }),
        ext: chosen.ext,
        mimeType: chosen.mime
      });
    };

    recorder.start(100);
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      if (isDynamic) {
        const sampled = sampleAsciiFrame(offCanvas, media, settings, evenW, evenH, charAspect, buffers, elapsed / 1000);
        if (sampled) currentFrame = sampled;
      }

      drawAsciiFrame(ctx, currentFrame, settings, evenW, evenH, elapsed / 1000, true, layout.ox, layout.oy, layout.scale);
      applyGlowAndCaption(ctx, canvas, glowCanvas, settings, evenW, evenH, layout.footerH);

      onProgress(Math.min(100, Math.round((elapsed / durationMs) * 100)));

      if (elapsed < durationMs) {
        requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(tick);
  });
}

export async function shareOrDownloadBlob(
  blob: Blob,
  filename: string,
  mimeType: string
): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], filename, { type: mimeType });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({
        files: [file],
        title: "ASCII Studio Portrait",
        text: "Created with ASCII Studio"
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
