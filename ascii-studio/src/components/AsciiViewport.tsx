import React, { useEffect, useRef, useState } from "react";
import { RotateCw, SplitSquareHorizontal, ZoomIn } from "lucide-react";
import {
  createEngineBuffers,
  drawAsciiFrame,
  drawMediaWithFraming,
  measureCharAspect,
  sampleAsciiFrame
} from "../engine/asciiEngine";
import type { AsciiFrame, MediaSource, StudioSettings } from "../types/studio";

interface AsciiViewportProps {
  media: MediaSource;
  settings: StudioSettings;
  paused: boolean;
  compareMode: boolean;
  onToggleCompare: () => void;
  onRotate: () => void;
  onFramingChange: (zoom: number, panX: number, panY: number) => void;
  onResetFraming: () => void;
  onFrameReady: (frame: AsciiFrame, charAspect: number) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const AsciiViewport: React.FC<AsciiViewportProps> = ({
  media,
  settings,
  paused,
  compareMode,
  onToggleCompare,
  onRotate,
  onFramingChange,
  onResetFraming,
  onFrameReady
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const buffersRef = useRef(createEngineBuffers());
  const cachedFrameRef = useRef<AsciiFrame | null>(null);
  const charAspectRef = useRef(0.6);

  const elapsedRef = useRef(0);
  const lastNowRef = useRef<number | null>(null);
  const mediaRef = useRef(media);
  const settingsRef = useRef(settings);
  const pausedRef = useRef(paused);
  const compareRef = useRef(compareMode);
  const splitRef = useRef(50);
  const onFrameReadyRef = useRef(onFrameReady);

  mediaRef.current = media;
  settingsRef.current = settings;
  pausedRef.current = paused;
  compareRef.current = compareMode;
  onFrameReadyRef.current = onFrameReady;

  const [size, setSize] = useState({ w: 600, h: 500 });
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const [splitPct, setSplitPct] = useState(50);
  const [draggingSplit, setDraggingSplit] = useState(false);
  splitRef.current = splitPct;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);

  if (!offCanvasRef.current && typeof document !== "undefined") {
    offCanvasRef.current = document.createElement("canvas");
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.floor(rect.width), h: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    elapsedRef.current = 0;
    lastNowRef.current = null;
    buffersRef.current = createEngineBuffers();
    const offCanvas = offCanvasRef.current;
    const canvas = canvasRef.current;
    if (offCanvas && canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        charAspectRef.current = measureCharAspect(ctx);
        const frame = sampleAsciiFrame(
          offCanvas,
          media,
          settingsRef.current,
          sizeRef.current.w,
          sizeRef.current.h,
          charAspectRef.current,
          buffersRef.current,
          0
        );
        if (frame) {
          cachedFrameRef.current = frame;
          onFrameReadyRef.current(frame, charAspectRef.current);
        }
      }
    }
  }, [media]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const offCanvas = offCanvasRef.current;
    if (!canvas || !offCanvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    charAspectRef.current = measureCharAspect(ctx);
    const frame = sampleAsciiFrame(
      offCanvas,
      media,
      settings,
      size.w,
      size.h,
      charAspectRef.current,
      buffersRef.current,
      elapsedRef.current
    );
    if (frame) {
      cachedFrameRef.current = frame;
      onFrameReadyRef.current(frame, charAspectRef.current);
      if (paused) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== size.w * dpr || canvas.height !== size.h * dpr) {
          canvas.width = size.w * dpr;
          canvas.height = size.h * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawAsciiFrame(ctx, frame, settings, size.w, size.h, elapsedRef.current, false);
      }
    }
  }, [media, settings, size.w, size.h, paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const offCanvas = offCanvasRef.current;
    if (!canvas || !offCanvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let mounted = true;

    const tick = (now: number) => {
      if (!mounted) return;
      const s = settingsRef.current;
      const m = mediaRef.current;
      const sz = sizeRef.current;
      const isPaused = pausedRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== sz.w * dpr || canvas.height !== sz.h * dpr) {
        canvas.width = sz.w * dpr;
        canvas.height = sz.h * dpr;
      }

      if (!isPaused) {
        if (lastNowRef.current !== null) {
          const dt = Math.min(0.1, Math.max(0, (now - lastNowRef.current) / 1000));
          elapsedRef.current += dt * s.animSpeed;
        }
        lastNowRef.current = now;
      } else {
        lastNowRef.current = null;
      }

      const t = elapsedRef.current;
      const isDynamic = m.kind === "video" || m.kind === "webcam" || m.kind === "procedural";

      if (!isPaused && isDynamic) {
        const next = sampleAsciiFrame(offCanvas, m, s, sz.w, sz.h, charAspectRef.current, buffersRef.current, t);
        if (next) {
          cachedFrameRef.current = next;
          onFrameReadyRef.current(next, charAspectRef.current);
        }
      }

      const frame = cachedFrameRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (frame) {
        drawAsciiFrame(ctx, frame, s, sz.w, sz.h, t, !isPaused);

        if (compareRef.current) {
          const splitX = (sz.w * splitRef.current) / 100;
          const gridW = frame.cols * frame.cellW;
          const gridH = frame.rows * frame.cellH;
          const ox = (sz.w - gridW) / 2;
          const oy = (sz.h - gridH) / 2;

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, splitX, sz.h);
          ctx.clip();
          ctx.fillStyle = "#0a0a0a";
          ctx.fillRect(0, 0, splitX, sz.h);

          ctx.translate(ox + gridW / 2 + s.framing.panX, oy + gridH / 2 + s.framing.panY);
          ctx.scale(s.framing.zoom, s.framing.zoom);
          ctx.translate(-gridW / 2, -gridH / 2);
          drawMediaWithFraming(ctx, m, gridW, gridH, s.framing.rotation);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = "#0a0a0a";
        ctx.fillRect(0, 0, sz.w, sz.h);
      }

      if (!document.hidden) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        lastNowRef.current = null;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (mounted && !rafId) {
        lastNowRef.current = null;
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onVisibility);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const isZoomed =
    settings.framing.zoom > 1.02 ||
    Math.abs(settings.framing.panX) > 2 ||
    Math.abs(settings.framing.panY) > 2;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#0a0a0a] overflow-hidden select-none touch-none"
      onWheel={(e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        const nextZoom = clamp(settings.framing.zoom * factor, 1, 4);
        onFramingChange(
          nextZoom,
          nextZoom === 1 ? 0 : settings.framing.panX,
          nextZoom === 1 ? 0 : settings.framing.panY
        );
      }}
      onPointerDown={(e) => {
        if (draggingSplit) return;
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointersRef.current.size === 1) {
          dragRef.current = {
            x: e.clientX,
            y: e.clientY,
            panX: settings.framing.panX,
            panY: settings.framing.panY
          };
        } else if (pointersRef.current.size === 2) {
          const pts = Array.from(pointersRef.current.values());
          pinchRef.current = {
            dist: Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
            zoom: settings.framing.zoom
          };
          dragRef.current = null;
        }
      }}
      onPointerMove={(e) => {
        if (draggingSplit) {
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setSplitPct(clamp(((e.clientX - rect.left) / rect.width) * 100, 5, 95));
          }
          return;
        }
        if (!pointersRef.current.has(e.pointerId)) return;
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointersRef.current.size === 2 && pinchRef.current) {
          const pts = Array.from(pointersRef.current.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const nextZoom = clamp(pinchRef.current.zoom * (dist / pinchRef.current.dist), 1, 4);
          onFramingChange(nextZoom, settings.framing.panX, settings.framing.panY);
        } else if (pointersRef.current.size === 1 && dragRef.current && settings.framing.zoom > 1.02) {
          const maxPan = Math.max(size.w, size.h) * 0.45 * settings.framing.zoom;
          onFramingChange(
            settings.framing.zoom,
            clamp(dragRef.current.panX + (e.clientX - dragRef.current.x), -maxPan, maxPan),
            clamp(dragRef.current.panY + (e.clientY - dragRef.current.y), -maxPan, maxPan)
          );
        }
      }}
      onPointerUp={(e) => {
        pointersRef.current.delete(e.pointerId);
        if (pointersRef.current.size < 2) pinchRef.current = null;
        if (pointersRef.current.size === 0) dragRef.current = null;
        setDraggingSplit(false);
      }}
      onPointerCancel={(e) => {
        pointersRef.current.delete(e.pointerId);
        pinchRef.current = null;
        dragRef.current = null;
        setDraggingSplit(false);
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />

      {compareMode && (
        <div
          style={{ left: `${splitPct}%` }}
          onPointerDown={(e) => {
            e.stopPropagation();
            setDraggingSplit(true);
          }}
          className="absolute inset-y-0 w-0.5 bg-white/80 cursor-ew-resize z-10 flex items-center justify-center"
        >
          <div className="w-7 h-7 rounded-full bg-[#141414] border border-white/60 flex items-center justify-center text-[10px] text-white shadow">
            ↔
          </div>
        </div>
      )}

      <div className="absolute top-3 left-3 flex items-center gap-1 p-1 rounded-lg bg-[#141414]/90 border border-[#262626] z-10">
        <button
          type="button"
          onClick={() => onFramingChange(1, 0, 0)}
          className={`h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
            settings.framing.zoom <= 1.15 ? "bg-[#f2f2f2] text-[#0a0a0a]" : "text-[#a3a3a3] hover:text-white"
          }`}
        >
          Full
        </button>
        <button
          type="button"
          onClick={() => onFramingChange(1.45, 0, Math.round(size.h * 0.14))}
          className={`h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
            settings.framing.zoom > 1.15 && settings.framing.zoom <= 1.85
              ? "bg-[#f2f2f2] text-[#0a0a0a]"
              : "text-[#a3a3a3] hover:text-white"
          }`}
        >
          Bust
        </button>
        <button
          type="button"
          onClick={() => onFramingChange(2.25, 0, Math.round(size.h * 0.28))}
          className={`h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
            settings.framing.zoom > 1.85 ? "bg-[#f2f2f2] text-[#0a0a0a]" : "text-[#a3a3a3] hover:text-white"
          }`}
        >
          Eyes
        </button>
      </div>

      <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
        {isZoomed && (
          <button
            type="button"
            onClick={onResetFraming}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#141414]/90 border border-[#262626] text-xs text-[#f2f2f2] hover:bg-[#1e1e1e] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleCompare}
          title="Before & After Comparison"
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
            compareMode
              ? "bg-[#f2f2f2] text-[#0a0a0a] border-[#f2f2f2]"
              : "bg-[#141414]/90 text-[#d4d4d4] border-[#262626] hover:text-white"
          }`}
        >
          <SplitSquareHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Compare</span>
        </button>
        <button
          type="button"
          onClick={onRotate}
          title="Rotate 90°"
          className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#141414]/90 border border-[#262626] text-[#d4d4d4] hover:text-white cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
