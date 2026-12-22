import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  Code2,
  Download,
  Loader2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  SwitchCamera,
  Undo2,
  Upload,
  X
} from "lucide-react";
import { AsciiViewport } from "./components/AsciiViewport";
import { ControlsPanel } from "./components/ControlsPanel";
import { ExportSheet } from "./components/ExportSheet";
import { LandingView } from "./components/LandingView";
import { PrivacyModal } from "./components/PrivacyModal";
import { DEFAULT_EFFECTS, DEFAULT_EFFECT_PARAMS, DEFAULT_SETTINGS, STUDIO_PRESETS } from "./config/presets";
import { copyTextWithFallback, downloadHtmlFile, generateStandaloneHtml } from "./engine/htmlExporter";
import { createProceduralSampleSource, loadFileSource, releaseMediaSource, startWebcamSource } from "./engine/mediaLoader";
import { useStudioHistory } from "./hooks/useStudioHistory";
import type { AsciiFrame, MediaSource, SampleItem, StudioSettings } from "./types/studio";
import { decodePresetParams, encodePresetUrl } from "./utils/presetUrl";

const STORAGE_KEY = "ascii-studio-settings-v1";

function loadSavedSettings(): StudioSettings {
  let base = DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudioSettings>;
      base = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        effects: { ...DEFAULT_EFFECTS, ...(parsed.effects ?? {}) },
        effectParams: { ...DEFAULT_EFFECT_PARAMS, ...(parsed.effectParams ?? {}) },
        framing: { ...DEFAULT_SETTINGS.framing, ...(parsed.framing ?? {}) }
      };
    }
  } catch {
  }
  const fromUrl = decodePresetParams(window.location.search);
  if (fromUrl) {
    return {
      ...base,
      ...fromUrl,
      effects: { ...base.effects, ...(fromUrl.effects ?? {}) }
    };
  }
  return base;
}

export function App() {
  const { state: settings, set: setSettings, undo, redo, reset, canUndo, canRedo } =
    useStudioHistory<StudioSettings>(loadSavedSettings());

  const [media, setMedia] = useState<MediaSource | null>(null);
  const [paused, setPaused] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const copyingCodeRef = useRef(false);

  const activeFrameRef = useRef<AsciiFrame | null>(null);
  const charAspectRef = useRef(0.6);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
    }
  }, [settings]);

  useEffect(() => {
    return () => {
      releaseMediaSource(media);
    };
  }, [media]);

  const updateSettings = useCallback(
    (patch: Partial<StudioSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    [setSettings]
  );

  const applyPreset = useCallback(
    (presetId: string) => {
      const preset = STUDIO_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setSettings((prev) => ({
        ...prev,
        ...preset.patch,
        presetId,
        effects: { ...prev.effects, ...(preset.patch.effects ?? {}) }
      }));
    },
    [setSettings]
  );

  const handleSelectFile = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const next = await loadFileSource(file);
      setMedia(next);
      setPaused(false);
      setCompareMode(false);
      setSettings((prev) => ({
        ...prev,
        framing: { zoom: 1, panX: 0, panY: 0, rotation: 0 }
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not open this file.";
      setError(msg);
      showToast(msg);
    } finally {
      setLoading(false);
    }
  }, [setSettings, showToast]);

  const handleSelectSample = useCallback((sample: SampleItem) => {
    setError(null);
    const next = createProceduralSampleSource(sample);
    setMedia(next);
    setPaused(false);
    setCompareMode(false);
    setSettings((prev) => ({
      ...prev,
      framing: { zoom: 1, panX: 0, panY: 0, rotation: 0 }
    }));
  }, [setSettings]);

  const handleStartCamera = useCallback(async (facing: "user" | "environment" = "user") => {
    setLoading(true);
    setError(null);
    try {
      const next = await startWebcamSource(facing);
      setMedia(next);
      setPaused(false);
      setCompareMode(false);
      setSettings((prev) => ({
        ...prev,
        framing: { zoom: 1, panX: 0, panY: 0, rotation: 0 }
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Camera permission denied or unavailable.";
      setError(msg);
      showToast(msg);
    } finally {
      setLoading(false);
    }
  }, [setSettings, showToast]);

  const handleSwitchCamera = useCallback(() => {
    if (!media || media.kind !== "webcam") return;
    const nextFacing = media.facingMode === "user" ? "environment" : "user";
    handleStartCamera(nextFacing);
  }, [media, handleStartCamera]);

  const handleRotate = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      framing: {
        ...prev.framing,
        rotation: ((prev.framing.rotation + 90) % 360) as 0 | 90 | 180 | 270
      }
    }));
  }, [setSettings]);

  const handleFramingChange = useCallback(
    (zoom: number, panX: number, panY: number) => {
      setSettings((prev) => ({
        ...prev,
        framing: { ...prev.framing, zoom, panX, panY }
      }), false);
    },
    [setSettings]
  );

  const handleResetFraming = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      framing: { ...prev.framing, zoom: 1, panX: 0, panY: 0 }
    }));
  }, [setSettings]);

  const handleFrameReady = useCallback((frame: AsciiFrame, charAspect: number) => {
    activeFrameRef.current = frame;
    charAspectRef.current = charAspect;
  }, []);

  const handleClearSettings = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    reset(DEFAULT_SETTINGS);
    showToast("Saved settings cleared.");
  }, [reset, showToast]);

  const handleCopyPresetLink = useCallback(async () => {
    try {
      const link = encodePresetUrl(settings);
      await navigator.clipboard.writeText(link);
      showToast("Preset link copied to clipboard.");
    } catch {
      showToast("Could not copy preset link.");
    }
  }, [settings, showToast]);

  const handleCopyCode = useCallback(async () => {
    if (!media || !activeFrameRef.current || copyingCodeRef.current) return;
    copyingCodeRef.current = true;
    try {
      const html = await generateStandaloneHtml(media, activeFrameRef.current, settings);
      const ok = html.length <= 2_500_000 ? await copyTextWithFallback(html) : false;
      if (ok) {
        setCodeCopied(true);
        showToast("Code copied!");
        window.setTimeout(() => setCodeCopied(false), 2200);
      } else {
        downloadHtmlFile(html, "ascii-studio-animation.html");
        setCodeCopied(true);
        showToast("HTML downloaded (ready to deploy).");
        window.setTimeout(() => setCodeCopied(false), 2600);
      }
    } finally {
      copyingCodeRef.current = false;
    }
  }, [media, settings, showToast]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleSelectFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleSelectFile]);

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      setDragOver(true);
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDragOver(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) handleSelectFile(file);
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [handleSelectFile]);

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-[#f2f2f2]">
      {!media ? (
        <LandingView
          onSelectFile={handleSelectFile}
          onStartCamera={() => handleStartCamera("user")}
          onSelectSample={handleSelectSample}
          onOpenPrivacy={() => setPrivacyOpen(true)}
        />
      ) : (
        <div className="h-dvh flex flex-col bg-[#0a0a0a]">
          <header className="h-13 shrink-0 px-3 sm:px-5 border-b border-[#1e1e1e] bg-[#0d0d0d] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setMedia(null);
                  setMobileSheetOpen(false);
                }}
                title="Back to gallery"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#151515] border border-[#242424] text-xs font-medium text-[#d4d4d4] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Studio</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#151515] border border-[#242424] text-xs font-medium text-[#d4d4d4] hover:text-white cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Upload</span>
              </button>

              <button
                type="button"
                onClick={() => handleStartCamera("user")}
                title="Camera"
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  media.kind === "webcam"
                    ? "bg-[#222222] border-[#444444] text-white"
                    : "bg-[#151515] border-[#242424] text-[#d4d4d4] hover:text-white"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Camera</span>
              </button>

              {media.kind === "webcam" && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  title="Switch Front / Rear Camera"
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#151515] border border-[#242424] text-[#d4d4d4] hover:text-white cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                </button>
              )}

              {(media.kind === "video" || media.kind === "webcam" || media.kind === "procedural" || Object.values(settings.effects).some(Boolean) || settings.theme === "matrix") && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  title={paused ? "Play" : "Pause"}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#151515] border border-[#242424] text-[#d4d4d4] hover:text-white cursor-pointer"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={undo}
                title="Undo"
                className="h-8 w-8 rounded-lg bg-[#151515] border border-[#242424] text-[#d4d4d4] hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={redo}
                title="Redo"
                className="h-8 w-8 rounded-lg bg-[#151515] border border-[#242424] text-[#d4d4d4] hover:text-white disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => reset(DEFAULT_SETTINGS)}
                title="Reset all settings"
                className="hidden sm:flex h-8 w-8 rounded-lg bg-[#151515] border border-[#242424] text-[#d4d4d4] hover:text-white items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPrivacyOpen(true)}
                title="Privacy & Local Storage"
                className="hidden sm:flex h-8 w-8 rounded-lg bg-[#151515] border border-[#242424] text-[#8a8a8a] hover:text-white items-center justify-center cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleCopyCode}
                title="Copy Standalone HTML Code"
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#151515] border border-[#242424] text-xs font-medium text-[#d4d4d4] hover:text-white cursor-pointer"
              >
                {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Code2 className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{codeCopied ? "Code copied!" : "Copy Code"}</span>
              </button>

              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#f2f2f2] text-[#0a0a0a] text-xs font-semibold hover:bg-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            </div>
          </header>

          <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
            <div className="flex-1 min-h-0 relative">
              <AsciiViewport
                media={media}
                settings={settings}
                paused={paused}
                compareMode={compareMode}
                onToggleCompare={() => setCompareMode((m) => !m)}
                onRotate={handleRotate}
                onFramingChange={handleFramingChange}
                onResetFraming={handleResetFraming}
                onFrameReady={handleFrameReady}
              />
            </div>

            <aside className="hidden lg:block w-80 shrink-0 border-l border-[#1e1e1e] bg-[#0f0f0f]">
              <ControlsPanel
                settings={settings}
                onUpdate={updateSettings}
                onApplyPreset={applyPreset}
                onCopyPresetLink={handleCopyPresetLink}
              />
            </aside>
          </div>

          <div className="lg:hidden shrink-0 border-t border-[#1e1e1e] bg-[#0d0d0d] px-3 py-2 flex items-center justify-between gap-2 pb-[max(8px,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="flex-1 h-10 rounded-xl bg-[#161616] border border-[#262626] text-xs font-medium text-[#f2f2f2] flex items-center justify-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Customize</span>
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="flex-1 h-10 rounded-xl bg-[#f2f2f2] text-[#0a0a0a] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export</span>
            </button>
          </div>

          {mobileSheetOpen && (
            <div className="lg:hidden fixed inset-0 z-40 bg-black/70 flex flex-col justify-end">
              <div className="h-[62dvh] rounded-t-2xl bg-[#0f0f0f] border-t border-[#262626] flex flex-col overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#1e1e1e] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#f2f2f2]">Customize Artwork</span>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="w-7 h-7 rounded-lg bg-[#1a1a1a] text-[#a3a3a3] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 min-h-0">
                  <ControlsPanel
                    settings={settings}
                    onUpdate={updateSettings}
                    onApplyPreset={applyPreset}
                    onCopyPresetLink={handleCopyPresetLink}
                  />
                </div>
              </div>
            </div>
          )}

          <ExportSheet
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            media={media}
            frame={activeFrameRef.current}
            charAspect={charAspectRef.current}
            settings={settings}
            onUpdate={updateSettings}
            onStatus={showToast}
          />
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) handleSelectFile(file);
        }}
      />

      <PrivacyModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        onClearSettings={handleClearSettings}
      />

      {loading && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center">
          <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#141414] border border-[#262626] text-xs font-medium text-[#f2f2f2]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading media...</span>
          </div>
        </div>
      )}

      {dragOver && (
        <div className="fixed inset-3 z-50 rounded-2xl border border-dashed border-[#666666] bg-[#0a0a0a]/85 flex items-center justify-center pointer-events-none">
          <span className="text-sm font-medium text-[#f2f2f2]">Drop photo or video to open in ASCII Studio</span>
        </div>
      )}

      {(toast || error) && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#161616] border border-[#2c2c2c] text-xs text-[#f2f2f2] shadow-lg">
          {toast ?? error}
        </div>
      )}
    </div>
  );
}

export default App;
