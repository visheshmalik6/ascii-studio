import { DEFAULT_EFFECTS, DETAIL_PRESETS, STUDIO_PRESETS, THEMES } from "../config/presets";
import type { DetailLevel, StudioSettings, ThemeId } from "../types/studio";

export function encodePresetUrl(settings: StudioSettings): string {
  const url = new URL(window.location.href);
  const params = new URLSearchParams();
  params.set("t", settings.theme);
  params.set("p", settings.presetId);
  params.set("det", settings.detail);
  params.set("cut", settings.cutoff.toFixed(2));
  if (settings.autoEnhance) params.set("enh", "1");
  if (settings.customText.trim()) params.set("txt", settings.customText.trim());
  const activeEffects = Object.entries(settings.effects)
    .filter(([, on]) => on)
    .map(([key]) => key);
  if (activeEffects.length > 0) params.set("fx", activeEffects.join(","));
  url.search = params.toString();
  return url.toString();
}

export function decodePresetParams(search: string): Partial<StudioSettings> | null {
  const params = new URLSearchParams(search);
  if (!params.has("t") && !params.has("p") && !params.has("det") && !params.has("txt") && !params.has("fx")) {
    return null;
  }

  const patch: Partial<StudioSettings> = {};
  const theme = params.get("t") as ThemeId | null;
  if (theme && THEMES[theme]) patch.theme = theme;

  const presetId = params.get("p");
  if (presetId && STUDIO_PRESETS.some((p) => p.id === presetId)) {
    patch.presetId = presetId;
  }

  const detail = params.get("det") as DetailLevel | null;
  if (detail && DETAIL_PRESETS[detail]) patch.detail = detail;

  const cut = params.get("cut");
  if (cut !== null) {
    const val = parseFloat(cut);
    if (!Number.isNaN(val) && val >= 0 && val <= 0.65) patch.cutoff = val;
  }

  if (params.get("enh") === "1") patch.autoEnhance = true;

  const txt = params.get("txt");
  if (txt !== null) patch.customText = txt.slice(0, 64);

  const fx = params.get("fx");
  if (fx !== null) {
    const keys = new Set(fx.split(","));
    patch.effects = {
      ...DEFAULT_EFFECTS,
      flicker: keys.has("flicker"),
      glitch: keys.has("glitch"),
      rain: keys.has("rain"),
      scanlines: keys.has("scanlines"),
      wave: keys.has("wave"),
      pulse: keys.has("pulse"),
      drift: keys.has("drift"),
      scatter: keys.has("scatter"),
      bloom: keys.has("bloom"),
      edgeDetect: keys.has("edgeDetect"),
      dither: keys.has("dither"),
      crt: keys.has("crt"),
      chromatic: keys.has("chromatic"),
      stars: keys.has("stars"),
      snow: keys.has("snow"),
      petals: keys.has("petals"),
      fog: keys.has("fog")
    };
  }

  return patch;
}
