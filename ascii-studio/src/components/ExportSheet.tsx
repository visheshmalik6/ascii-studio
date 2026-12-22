import React, { useState } from "react";
import { Check, Code2, Copy, Download, Film, Image as ImageIcon, Share2, Video, X } from "lucide-react";
import { EXPORT_FORMATS } from "../config/presets";
import { createEngineBuffers } from "../engine/asciiEngine";
import { exportGifBlob, exportPngBlob, exportVideoBlob, shareOrDownloadBlob } from "../engine/exporter";
import { copyTextWithFallback, downloadHtmlFile, generateStandaloneHtml } from "../engine/htmlExporter";
import type { AsciiFrame, ExportFormatId, MediaSource, StudioSettings } from "../types/studio";

interface ExportSheetProps {
  open: boolean;
  onClose: () => void;
  media: MediaSource;
  frame: AsciiFrame | null;
  charAspect: number;
  settings: StudioSettings;
  onUpdate: (patch: Partial<StudioSettings>) => void;
  onStatus: (msg: string) => void;
}

export const ExportSheet: React.FC<ExportSheetProps> = ({
  open,
  onClose,
  media,
  frame,
  charAspect,
  settings,
  onUpdate,
  onStatus
}) => {
  const [busy, setBusy] = useState<"png" | "gif" | "video" | "code" | null>(null);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);

  if (!open) return null;

  const showCaptionOptions = settings.exportFormat === "story" || settings.exportFormat === "square";

  const handlePng = async () => {
    if (!frame || busy) return;
    setBusy("png");
    try {
      const blob = await exportPngBlob(frame, settings, 0);
      const res = await shareOrDownloadBlob(blob, `ascii-studio-${settings.theme}.png`, "image/png");
      if (res === "shared") onStatus("Shared PNG via device share sheet.");
      else if (res === "downloaded") onStatus("Downloaded high-res PNG.");
    } catch (err) {
      onStatus(err instanceof Error ? err.message : "PNG export failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleGif = async () => {
    if (!frame || busy) return;
    setBusy("gif");
    setProgress(0);
    try {
      const buffers = createEngineBuffers();
      const blob = await exportGifBlob(media, frame, settings, charAspect, buffers, setProgress);
      const res = await shareOrDownloadBlob(blob, `ascii-studio-${settings.theme}.gif`, "image/gif");
      if (res === "shared") onStatus("Shared animated GIF.");
      else if (res === "downloaded") onStatus("Downloaded animated GIF.");
    } catch (err) {
      onStatus(err instanceof Error ? err.message : "GIF export failed.");
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  const handleVideo = async () => {
    if (!frame || busy) return;
    setBusy("video");
    setProgress(0);
    try {
      const buffers = createEngineBuffers();
      const { blob, ext, mimeType } = await exportVideoBlob(media, frame, settings, charAspect, buffers, setProgress);
      const res = await shareOrDownloadBlob(blob, `ascii-studio-${settings.theme}.${ext}`, mimeType);
      if (res === "shared") onStatus(`Shared ${ext.toUpperCase()} video.`);
      else if (res === "downloaded") onStatus(`Downloaded ${ext.toUpperCase()} video.`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : "Video export failed.");
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  const handleCopyText = async () => {
    if (!frame) return;
    const ok = await copyTextWithFallback(frame.plainText);
    if (ok) {
      setCopied(true);
      onStatus("Copied ASCII text to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } else {
      onStatus("Clipboard access unavailable.");
    }
  };

  const handleCopyCode = async () => {
    if (!frame || busy) return;
    setBusy("code");
    try {
      const html = await generateStandaloneHtml(media, frame, settings);
      const ok = html.length <= 2_500_000 ? await copyTextWithFallback(html) : false;
      if (ok) {
        setCodeCopied(true);
        onStatus("Code copied!");
        setTimeout(() => setCodeCopied(false), 2200);
      } else {
        downloadHtmlFile(html, "ascii-studio-animation.html");
        setCodeCopied(true);
        onStatus("HTML downloaded (ready to deploy).");
        setTimeout(() => setCodeCopied(false), 2600);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#121212] border border-[#262626] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#f2f2f2]">Export & Share</h2>
            <p className="text-xs text-[#808080]">Rendered locally in your browser</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] text-[#9a9a9a] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-[#8a8a8a]">Layout & Wallpaper Size</div>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(EXPORT_FORMATS) as ExportFormatId[]).map((id) => {
              const fmt = EXPORT_FORMATS[id];
              const active = settings.exportFormat === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdate({ exportFormat: id })}
                  className={`py-2 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    active
                      ? "bg-[#f2f2f2] text-[#0a0a0a] border-[#f2f2f2]"
                      : "bg-[#0d0d0d] text-[#a3a3a3] border-[#242424] hover:text-white"
                  }`}
                >
                  {fmt.shortLabel}
                </button>
              );
            })}
          </div>

          {settings.exportFormat === "custom" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <input
                type="number"
                min={200}
                max={3840}
                value={settings.customExportWidth}
                onChange={(e) => onUpdate({ customExportWidth: Math.max(200, parseInt(e.target.value, 10) || 1600) })}
                placeholder="Width"
                className="h-8 px-2.5 rounded-lg bg-[#0d0d0d] border border-[#242424] text-xs text-[#f2f2f2]"
              />
              <input
                type="number"
                min={200}
                max={3840}
                value={settings.customExportHeight}
                onChange={(e) => onUpdate({ customExportHeight: Math.max(200, parseInt(e.target.value, 10) || 1200) })}
                placeholder="Height"
                className="h-8 px-2.5 rounded-lg bg-[#0d0d0d] border border-[#242424] text-xs text-[#f2f2f2]"
              />
            </div>
          )}
        </div>

        {showCaptionOptions && (
          <div className="p-3 rounded-xl bg-[#0d0d0d] border border-[#222222] space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="export-caption" className="text-xs font-medium text-[#8a8a8a]">
                Card Caption
              </label>
              <button
                type="button"
                onClick={() => onUpdate({ exportDateStamp: !settings.exportDateStamp })}
                className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                  settings.exportDateStamp
                    ? "bg-[#f2f2f2] text-[#0a0a0a]"
                    : "bg-[#1a1a1a] text-[#8a8a8a]"
                }`}
              >
                {settings.exportDateStamp ? "Date: On" : "Date: Off"}
              </button>
            </div>
            <input
              id="export-caption"
              type="text"
              maxLength={48}
              value={settings.exportCaption}
              onChange={(e) => onUpdate({ exportCaption: e.target.value })}
              placeholder="Optional caption for Story / Square card"
              className="w-full h-8 px-2.5 rounded-lg bg-[#141414] border border-[#262626] text-xs text-[#f2f2f2] placeholder-[#555555] focus:outline-none focus:border-[#444444]"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#8a8a8a] font-medium">Export Glow / CRT Bloom</span>
            <span className="text-[#d4d4d4] tabular-nums">{settings.exportGlow}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.exportGlow}
            onChange={(e) => onUpdate({ exportGlow: parseInt(e.target.value, 10) })}
            className="w-full studio-range"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#8a8a8a]">GIF Quality</div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#242424]">
              {(["standard", "high"] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdate({ gifQuality: q })}
                  className={`h-7 rounded-md text-xs font-medium capitalize cursor-pointer ${
                    settings.gifQuality === q
                      ? "bg-[#222222] text-[#f2f2f2]"
                      : "text-[#808080]"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#8a8a8a]">Looping</div>
            <button
              type="button"
              onClick={() => onUpdate({ gifLoop: !settings.gifLoop })}
              className="w-full h-9 px-3 rounded-lg bg-[#0d0d0d] border border-[#242424] text-xs font-medium text-[#f2f2f2] flex items-center justify-between cursor-pointer"
            >
              <span>Loop Forever</span>
              <span className="text-[#8a8a8a]">{settings.gifLoop ? "On" : "Off"}</span>
            </button>
          </div>
        </div>

        {(busy === "gif" || busy === "video") && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#a3a3a3]">
              <span>{busy === "video" ? "Recording Reels/Story video..." : "Encoding looping GIF..."}</span>
              <span>{progress}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#242424] overflow-hidden">
              <div
                className="h-full bg-[#f2f2f2] transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!frame || Boolean(busy)}
            onClick={handleVideo}
            className="h-11 px-3 rounded-xl bg-[#f2f2f2] text-[#0a0a0a] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white disabled:opacity-60 cursor-pointer"
          >
            <Video className="w-4 h-4 shrink-0" />
            <span>{busy === "video" ? `${progress}%` : "Video"}</span>
          </button>

          <button
            type="button"
            disabled={!frame || Boolean(busy)}
            onClick={handleGif}
            className="h-11 px-3 rounded-xl bg-[#1a1a1a] border border-[#2d2d2d] text-[#f2f2f2] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#242424] disabled:opacity-60 cursor-pointer"
          >
            <Film className="w-4 h-4 shrink-0" />
            <span>{busy === "gif" ? `${progress}%` : "GIF"}</span>
          </button>

          <button
            type="button"
            disabled={!frame || Boolean(busy)}
            onClick={handlePng}
            className="h-11 px-3 rounded-xl bg-[#1a1a1a] border border-[#2d2d2d] text-[#f2f2f2] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#242424] disabled:opacity-60 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>{busy === "png" ? "..." : "PNG"}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1e1e1e]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!frame}
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 text-xs text-[#a3a3a3] hover:text-white cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied!" : "Copy Text"}</span>
            </button>

            <button
              type="button"
              disabled={!frame || Boolean(busy)}
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 text-xs text-[#a3a3a3] hover:text-white cursor-pointer"
            >
              {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Code2 className="w-3.5 h-3.5" />}
              <span>{codeCopied ? "Code copied!" : "Copy Code"}</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] text-[#666666]">
            {typeof navigator.share === "function" ? (
              <>
                <Share2 className="w-3 h-3" />
                <span>Reels & Stories ready</span>
              </>
            ) : (
              <>
                <Download className="w-3 h-3" />
                <span>Direct download</span>
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
};
