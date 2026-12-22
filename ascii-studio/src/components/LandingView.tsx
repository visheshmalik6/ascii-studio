import React, { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Search, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { DEFAULT_SETTINGS } from "../config/presets";
import { SAMPLE_GALLERY } from "../data/samples";
import { createEngineBuffers, drawAsciiFrame, measureCharAspect, sampleAsciiFrame } from "../engine/asciiEngine";
import { createProceduralSampleSource } from "../engine/mediaLoader";
import type { SampleCategory, SampleItem } from "../types/studio";

interface LandingViewProps {
  onSelectFile: (file: File) => void;
  onStartCamera: () => void;
  onSelectSample: (sample: SampleItem) => void;
  onOpenPrivacy: () => void;
}

const CATEGORIES: { id: SampleCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "objects3d", label: "3D Worlds & Objects" },
  { id: "wallpapers", label: "Live Wallpapers" },
  { id: "portraits", label: "Portraits" },
  { id: "pets", label: "Cats & Dogs" },
  { id: "couples", label: "Couples" },
  { id: "landscapes", label: "Landscapes" }
];

export const LandingView: React.FC<LandingViewProps> = ({
  onSelectFile,
  onStartCamera,
  onSelectSample,
  onOpenPrivacy
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const heroCanvasRef = useRef<HTMLCanvasElement>(null);
  const thumbCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const visibleIdsRef = useRef<Set<string>>(new Set());
  const [activeCat, setActiveCat] = useState<SampleCategory | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SAMPLE_GALLERY.filter((s) => {
      if (activeCat !== "all" && s.category !== activeCat) return false;
      if (!q) return true;
      return s.title.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q);
    });
  }, [activeCat, query]);

  useEffect(() => {
    const visibleIds = visibleIdsRef.current;
    for (const s of filtered.slice(0, 8)) {
      visibleIds.add(s.id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.sampleId;
          if (!id) continue;
          if (entry.isIntersecting) visibleIds.add(id);
          else visibleIds.delete(id);
        }
      },
      { threshold: 0.02 }
    );

    for (const sample of filtered) {
      const el = thumbCanvasRefs.current[sample.id];
      if (el) observer.observe(el);
    }

    return () => {
      observer.disconnect();
      visibleIds.clear();
    };
  }, [filtered]);

  useEffect(() => {
    const heroCanvas = heroCanvasRef.current;
    if (!heroCanvas) return;
    const ctx = heroCanvas.getContext("2d");
    if (!ctx) return;

    const sphereSample = SAMPLE_GALLERY[0];
    const source = createProceduralSampleSource(sphereSample);
    const offCanvas = document.createElement("canvas");
    const buffers = createEngineBuffers();
    const charAspect = measureCharAspect(ctx);
    const previewSettings = { ...DEFAULT_SETTINGS, detail: "soft" as const, density: 0.78 };

    const W = 280;
    const H = 280;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    heroCanvas.width = W * dpr;
    heroCanvas.height = H * dpr;

    let rafId = 0;
    let mounted = true;
    let elapsed = 0;
    let lastNow: number | null = null;
    let thumbAccum = 0;

    for (const sample of filtered) {
      const tc = thumbCanvasRefs.current[sample.id];
      if (tc) sample.renderAt(tc, 0.6, 1);
    }

    const tick = (now: number) => {
      if (!mounted) return;
      if (lastNow !== null) {
        const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
        elapsed += dt;
        thumbAccum += dt;
      }
      lastNow = now;

      const frame = sampleAsciiFrame(offCanvas, source, previewSettings, W, H, charAspect, buffers, elapsed);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (frame) {
        drawAsciiFrame(ctx, frame, previewSettings, W, H, elapsed, true);
      }

      if (thumbAccum >= 0.05) {
        thumbAccum = 0;
        for (const sample of filtered) {
          if (!visibleIdsRef.current.has(sample.id)) continue;
          const tc = thumbCanvasRefs.current[sample.id];
          if (tc) sample.renderAt(tc, elapsed, 1);
        }
      }

      if (!document.hidden) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        lastNow = null;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (mounted && !rafId) {
        lastNow = null;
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
  }, [filtered]);

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-[#f2f2f2] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#161616] border border-[#262626] font-mono text-xs font-bold text-[#f2f2f2]">
            @#
          </span>
          <span className="text-sm font-semibold tracking-tight">ASCII Studio</span>
        </div>
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="inline-flex items-center gap-1.5 text-xs text-[#8a8a8a] hover:text-[#f2f2f2] transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>100% Local & Private</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-10 flex flex-col gap-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-[#141414] border border-[#242424] text-xs text-[#a3a3a3]">
              <Sparkles className="w-3.5 h-3.5 text-[#f2f2f2]" />
              <span>No sign-up · 3D & Live Wallpapers · Offline ready</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.08] text-[#f5f5f5]">
              Turn moments into character art.
            </h1>

            <p className="text-base sm:text-lg text-[#9a9a9a] max-w-xl leading-relaxed">
              Transform photos, videos, and 3D scenes into mesmerizing ASCII portraits and live wallpapers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[#f2f2f2] text-[#0a0a0a] text-sm font-medium hover:bg-white transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload photo or video</span>
              </button>

              <button
                type="button"
                onClick={onStartCamera}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-[#141414] border border-[#262626] text-[#f2f2f2] text-sm font-medium hover:bg-[#1e1e1e] transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Use camera</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onSelectFile(file);
                }}
              />
            </div>

            <p className="text-xs text-[#666666]">
              Or drag & drop or paste (Ctrl+V) any photo or looping video.
            </p>
          </div>

          <div className="lg:col-span-5">
            <button
              type="button"
              onClick={() => onSelectSample(SAMPLE_GALLERY[0])}
              className="w-full text-left rounded-2xl bg-[#0d0d0d] border border-[#222222] hover:border-[#383838] p-4 sm:p-5 flex flex-col items-center justify-center transition-colors cursor-pointer"
            >
              <canvas
                ref={heroCanvasRef}
                className="w-[240px] h-[240px] sm:w-[280px] sm:h-[280px] block"
                aria-label="Live rotating 3D ASCII Chrome Sphere"
              />
              <div className="mt-3 w-full flex items-center justify-between text-[11px] text-[#737373] border-t border-[#1e1e1e] pt-3">
                <span>Live 3D Chrome Sphere · Tap to customize</span>
                <span>MP4 · GIF · HTML</span>
              </div>
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-5 pb-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-[#f2f2f2]">3D Objects & Live Wallpapers</h2>
              <p className="text-xs text-[#808080]">Click any live animated scene to customize and export</p>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search scenes & objects..."
                className="w-full h-9 pl-8 pr-3 rounded-full bg-[#121212] border border-[#242424] text-xs text-[#f2f2f2] placeholder-[#666666] focus:outline-none focus:border-[#444444]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  activeCat === cat.id
                    ? "bg-[#f2f2f2] text-[#0a0a0a]"
                    : "bg-[#141414] text-[#8a8a8a] border border-[#242424] hover:text-[#f2f2f2]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {filtered.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectSample(sample)}
                className="group text-left rounded-xl bg-[#111111] border border-[#222222] hover:border-[#3a3a3a] overflow-hidden transition-colors cursor-pointer"
              >
                <div className="aspect-[4/3] w-full bg-[#0a0a0a] overflow-hidden flex items-center justify-center">
                  <canvas
                    ref={(el) => {
                      thumbCanvasRefs.current[sample.id] = el;
                    }}
                    data-sample-id={sample.id}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3">
                  <div className="text-xs font-medium text-[#f2f2f2] truncate">{sample.title}</div>
                  <div className="text-[11px] text-[#737373] truncate">{sample.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
