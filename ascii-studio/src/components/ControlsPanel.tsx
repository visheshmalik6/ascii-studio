import React, { useState } from "react";
import { Link2, Sliders, Sparkles, Type, Wand2 } from "lucide-react";
import { CHARACTER_SETS, DETAIL_PRESETS, STUDIO_PRESETS, THEMES } from "../config/presets";
import type { CharacterSetId, DetailLevel, EffectParams, StudioSettings, ThemeId } from "../types/studio";

interface ControlsPanelProps {
  settings: StudioSettings;
  onUpdate: (patch: Partial<StudioSettings>) => void;
  onApplyPreset: (presetId: string) => void;
  onCopyPresetLink: () => void;
}

type TabId = "look" | "text" | "tone" | "effects";

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: "look", label: "Look", icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: "text", label: "Text", icon: <Type className="w-3.5 h-3.5" /> },
  { id: "tone", label: "Tone", icon: <Sliders className="w-3.5 h-3.5" /> },
  { id: "effects", label: "Effects", icon: <Wand2 className="w-3.5 h-3.5" /> }
];

const EFFECT_GROUPS: { title: string; items: { key: keyof StudioSettings["effects"]; label: string }[] }[] = [
  {
    title: "Motion",
    items: [
      { key: "rain", label: "Digital Rain" },
      { key: "wave", label: "Wave" },
      { key: "drift", label: "Camera Drift" },
      { key: "scatter", label: "Scatter" },
      { key: "pulse", label: "Pulse" },
      { key: "flicker", label: "Flicker" },
      { key: "glitch", label: "Glitch" }
    ]
  },
  {
    title: "ASCII & Lighting",
    items: [
      { key: "edgeDetect", label: "Edge Outline" },
      { key: "dither", label: "Dithering" },
      { key: "crt", label: "CRT Mode" },
      { key: "scanlines", label: "Scanlines" },
      { key: "bloom", label: "Bloom" },
      { key: "chromatic", label: "Chromatic" }
    ]
  },
  {
    title: "Atmosphere",
    items: [
      { key: "stars", label: "Stars" },
      { key: "snow", label: "Snow" },
      { key: "petals", label: "Petals" },
      { key: "fog", label: "Mist / Fog" }
    ]
  }
];

export const ControlsPanel: React.FC<ControlsPanelProps> = ({
  settings,
  onUpdate,
  onApplyPreset,
  onCopyPresetLink
}) => {
  const [tab, setTab] = useState<TabId>("look");

  const updateParam = (key: keyof EffectParams, value: number) => {
    onUpdate({
      effectParams: { ...settings.effectParams, [key]: value }
    });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="grid grid-cols-4 gap-1 p-1 bg-[#0e0e0e] border-b border-[#222222]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              tab === t.id
                ? "bg-[#1e1e1e] text-[#f2f2f2]"
                : "text-[#808080] hover:text-[#d4d4d4]"
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === "look" && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8a8a8a]">Color Theme</div>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(THEMES) as ThemeId[]).map((id) => {
                  const theme = THEMES[id];
                  const active = settings.theme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdate({ theme: id })}
                      className={`flex items-center gap-2 h-9 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? "bg-[#1d1d1d] border-[#484848] text-[#f2f2f2]"
                          : "bg-[#111111] border-[#222222] text-[#9a9a9a] hover:text-[#f2f2f2]"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: theme.swatch }}
                      />
                      <span className="truncate">{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8a8a8a]">Studio Presets</div>
              <div className="grid grid-cols-2 gap-2">
                {STUDIO_PRESETS.map((preset) => {
                  const active = settings.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset.id)}
                      className={`text-left p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        active
                          ? "bg-[#1d1d1d] border-[#484848] text-[#f2f2f2]"
                          : "bg-[#111111] border-[#222222] text-[#a3a3a3] hover:text-[#f2f2f2]"
                      }`}
                    >
                      <div className="text-xs font-medium">{preset.label}</div>
                      <div className="text-[11px] text-[#737373] truncate">{preset.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8a8a8a]">Detail Level</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#222222]">
                {(Object.keys(DETAIL_PRESETS) as DetailLevel[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => onUpdate({ detail: level })}
                    className={`h-8 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      settings.detail === level
                        ? "bg-[#222222] text-[#f2f2f2]"
                        : "text-[#808080] hover:text-[#d4d4d4]"
                    }`}
                  >
                    {DETAIL_PRESETS[level].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8a8a8a]">Rendering Quality</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0d0d0d] border border-[#222222]">
                {(["eco", "auto", "high"] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdate({ quality: q })}
                    className={`h-8 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                      settings.quality === q
                        ? "bg-[#222222] text-[#f2f2f2]"
                        : "text-[#808080] hover:text-[#d4d4d4]"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onCopyPresetLink}
              className="w-full h-9 px-3 rounded-lg bg-[#141414] border border-[#262626] hover:border-[#3a3a3a] text-xs font-medium text-[#e5e5e5] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Copy Preset Link</span>
            </button>
          </>
        )}

        {tab === "text" && (
          <>
            <div className="space-y-2">
              <label htmlFor="name-portrait-input" className="block text-xs font-medium text-[#8a8a8a]">
                Name Portrait / Custom Phrase
              </label>
              <input
                id="name-portrait-input"
                type="text"
                maxLength={64}
                value={settings.customText}
                onChange={(e) => onUpdate({ customText: e.target.value })}
                placeholder="Type a name, word, or sentence..."
                className="w-full h-9 px-3 rounded-lg bg-[#0d0d0d] border border-[#262626] text-xs text-[#f2f2f2] placeholder-[#555555] focus:outline-none focus:border-[#555555]"
              />
              <p className="text-[11px] text-[#666666]">
                Leave empty to use the selected character set.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8a8a8a]">Character Set</div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(CHARACTER_SETS) as Exclude<CharacterSetId, "custom">[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdate({ characterSet: id, customText: "" })}
                    className={`h-9 px-3 rounded-lg border text-xs font-medium text-left cursor-pointer transition-colors ${
                      settings.characterSet === id && !settings.customText.trim()
                        ? "bg-[#1d1d1d] border-[#484848] text-[#f2f2f2]"
                        : "bg-[#111111] border-[#222222] text-[#9a9a9a] hover:text-[#f2f2f2]"
                    }`}
                  >
                    {CHARACTER_SETS[id].label}
                  </button>
                ))}
              </div>
            </div>

            <SliderControl
              label="Density"
              value={settings.density}
              min={0.6}
              max={1.35}
              step={0.05}
              display={`${Math.round(settings.density * 100)}%`}
              onChange={(v) => onUpdate({ density: v })}
            />

            <SliderControl
              label="Character Spacing"
              value={settings.letterSpacing}
              min={0.85}
              max={1.3}
              step={0.02}
              display={`${settings.letterSpacing.toFixed(2)}x`}
              onChange={(v) => onUpdate({ letterSpacing: v })}
            />

            <SliderControl
              label="Font Size"
              value={settings.fontSizeScale}
              min={0.8}
              max={1.3}
              step={0.02}
              display={`${Math.round(settings.fontSizeScale * 100)}%`}
              onChange={(v) => onUpdate({ fontSizeScale: v })}
            />
          </>
        )}

        {tab === "tone" && (
          <>
            <ToggleControl
              label="Auto-Enhance Portrait"
              description="Lift shadows & preserve facial catchlights"
              checked={settings.autoEnhance}
              onChange={(v) => onUpdate({ autoEnhance: v })}
            />

            <SliderControl
              label="Brightness"
              value={settings.brightness}
              min={-0.35}
              max={0.35}
              step={0.02}
              display={`${settings.brightness >= 0 ? "+" : ""}${Math.round(settings.brightness * 100)}%`}
              onChange={(v) => onUpdate({ brightness: v })}
            />

            <SliderControl
              label="Contrast"
              value={settings.contrast}
              min={0.6}
              max={2.0}
              step={0.05}
              display={`${settings.contrast.toFixed(2)}x`}
              onChange={(v) => onUpdate({ contrast: v })}
            />

            <SliderControl
              label="Background Cutoff"
              value={settings.cutoff}
              min={0}
              max={0.6}
              step={0.01}
              display={`${Math.round(settings.cutoff * 100)}%`}
              onChange={(v) => onUpdate({ cutoff: v })}
            />

            <SliderControl
              label="Background Tone"
              value={settings.bgBrightness}
              min={0}
              max={0.5}
              step={0.02}
              display={`${Math.round(settings.bgBrightness * 100)}%`}
              onChange={(v) => onUpdate({ bgBrightness: v })}
            />

            <div className="space-y-2 pt-1">
              <ToggleControl
                label="Isolate Subject"
                description="Drop connected outer backdrop"
                checked={settings.isolateBackground}
                onChange={(v) => onUpdate({ isolateBackground: v })}
              />
              <ToggleControl
                label="Invert Brightness"
                description="Swap light and shadow characters"
                checked={settings.invert}
                onChange={(v) => onUpdate({ invert: v })}
              />
            </div>
          </>
        )}

        {tab === "effects" && (
          <>
            <SliderControl
              label="Animation Speed"
              value={settings.animSpeed}
              min={0.25}
              max={2.5}
              step={0.05}
              display={`${settings.animSpeed.toFixed(2)}x`}
              onChange={(v) => onUpdate({ animSpeed: v })}
            />

            <SliderControl
              label="Scene Intensity"
              value={settings.animIntensity}
              min={0.4}
              max={1.6}
              step={0.05}
              display={`${Math.round(settings.animIntensity * 100)}%`}
              onChange={(v) => onUpdate({ animIntensity: v })}
            />

            {EFFECT_GROUPS.map((group) => (
              <div key={group.title} className="space-y-2">
                <div className="text-xs font-medium text-[#8a8a8a]">{group.title}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {group.items.map(({ key, label }) => {
                    const active = settings.effects[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          onUpdate({
                            effects: { ...settings.effects, [key]: !active }
                          })
                        }
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium text-left truncate cursor-pointer transition-colors ${
                          active
                            ? "bg-[#1d1d1d] border-[#484848] text-[#f2f2f2]"
                            : "bg-[#111111] border-[#222222] text-[#9a9a9a] hover:text-[#f2f2f2]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="pt-2 border-t border-[#1e1e1e] space-y-3">
              <div className="text-xs font-medium text-[#8a8a8a]">Effect Tuning</div>
              <SliderControl
                label="Effect Intensity"
                value={settings.effectParams.intensity}
                min={0.2}
                max={2.0}
                step={0.05}
                display={`${Math.round(settings.effectParams.intensity * 100)}%`}
                onChange={(v) => updateParam("intensity", v)}
              />
              <SliderControl
                label="Effect Speed"
                value={settings.effectParams.speed}
                min={0.25}
                max={2.5}
                step={0.05}
                display={`${settings.effectParams.speed.toFixed(2)}x`}
                onChange={(v) => updateParam("speed", v)}
              />
              <SliderControl
                label="Scale / Frequency"
                value={settings.effectParams.scale}
                min={0.5}
                max={2.0}
                step={0.05}
                display={`${settings.effectParams.scale.toFixed(2)}x`}
                onChange={(v) => {
                  onUpdate({
                    effectParams: { ...settings.effectParams, scale: v, frequency: v }
                  });
                }}
              />
              <SliderControl
                label="Particle Density"
                value={settings.effectParams.density}
                min={0.3}
                max={2.0}
                step={0.1}
                display={`${Math.round(settings.effectParams.density * 100)}%`}
                onChange={(v) => updateParam("density", v)}
              />
              <SliderControl
                label="Effect Opacity"
                value={settings.effectParams.opacity}
                min={0.35}
                max={1.0}
                step={0.05}
                display={`${Math.round(settings.effectParams.opacity * 100)}%`}
                onChange={(v) => updateParam("opacity", v)}
              />
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8a8a8a] font-medium">Direction</span>
                <button
                  type="button"
                  onClick={() => updateParam("direction", settings.effectParams.direction > 0 ? -1 : 1)}
                  className="px-2.5 py-1 rounded-md bg-[#141414] border border-[#262626] text-[#e5e5e5] cursor-pointer"
                >
                  {settings.effectParams.direction > 0 ? "Forward" : "Reverse"}
                </button>
              </div>
              <SliderControl
                label="GIF Frame Rate"
                value={settings.fps}
                min={8}
                max={20}
                step={1}
                display={`${settings.fps} fps`}
                onChange={(v) => onUpdate({ fps: v })}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="text-[#8a8a8a] font-medium">{label}</span>
      <span className="text-[#d4d4d4] tabular-nums">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full studio-range"
    />
  </div>
);

interface ToggleControlProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}

const ToggleControl: React.FC<ToggleControlProps> = ({
  label,
  description,
  checked,
  onChange
}) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between p-2.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#333333] text-left cursor-pointer"
  >
    <div>
      <div className="text-xs font-medium text-[#f2f2f2]">{label}</div>
      <div className="text-[11px] text-[#737373]">{description}</div>
    </div>
    <div
      className={`w-9 h-5 rounded-full p-0.5 transition-colors ${
        checked ? "bg-[#f2f2f2]" : "bg-[#262626]"
      }`}
    >
      <div
        className={`w-4 h-4 rounded-full transition-transform ${
          checked ? "translate-x-4 bg-[#0a0a0a]" : "translate-x-0 bg-[#8a8a8a]"
        }`}
      />
    </div>
  </button>
);
