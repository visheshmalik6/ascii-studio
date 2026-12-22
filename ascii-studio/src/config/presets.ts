import type {
  AnimationEffects,
  CharacterSetId,
  DetailLevel,
  EffectParams,
  ExportFormatId,
  StudioSettings,
  ThemeId
} from "../types/studio";

export interface ThemeConfig {
  id: ThemeId;
  label: string;
  swatch: string;
  highlight: string;
  lo: [number, number, number];
  mid?: [number, number, number];
  hi: [number, number, number];
  mode: "tint" | "rose" | "matrix" | "color";
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  mono: {
    id: "mono",
    label: "Mono",
    swatch: "#f2f2f2",
    highlight: "#ffffff",
    lo: [56, 56, 56],
    hi: [250, 250, 250],
    mode: "tint"
  },
  matrix: {
    id: "matrix",
    label: "Matrix",
    swatch: "#00ff41",
    highlight: "#b8ffcc",
    lo: [0, 48, 12],
    hi: [0, 255, 65],
    mode: "matrix"
  },
  rose: {
    id: "rose",
    label: "Rose",
    swatch: "#ff6fa5",
    highlight: "#ffc4dc",
    lo: [72, 24, 44],
    mid: [230, 184, 196],
    hi: [255, 111, 165],
    mode: "rose"
  },
  amber: {
    id: "amber",
    label: "Amber",
    swatch: "#ffb000",
    highlight: "#ffe082",
    lo: [108, 64, 0],
    hi: [255, 176, 0],
    mode: "tint"
  },
  ice: {
    id: "ice",
    label: "Ice",
    swatch: "#7dd3fc",
    highlight: "#e0f2fe",
    lo: [26, 56, 94],
    hi: [125, 211, 252],
    mode: "tint"
  },
  color: {
    id: "color",
    label: "Color",
    swatch: "#7c9ce0",
    highlight: "#ffffff",
    lo: [0, 0, 0],
    hi: [255, 255, 255],
    mode: "color"
  }
};

export const CHARACTER_SETS: Record<Exclude<CharacterSetId, "custom">, { label: string; ramp: string }> = {
  classic: {
    label: "Classic ASCII",
    ramp: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
  },
  blocks: {
    label: "Dense Blocks",
    ramp: " ░▒▓█"
  },
  minimal: {
    label: "Minimal Dots",
    ramp: " .:-=+*#%@"
  },
  binary: {
    label: "Binary 0/1",
    ramp: " .01"
  }
};

export const DETAIL_PRESETS: Record<DetailLevel, { label: string; mobileCols: number; desktopCols: number }> = {
  soft: { label: "Soft", mobileCols: 80, desktopCols: 115 },
  balanced: { label: "Balanced", mobileCols: 120, desktopCols: 168 },
  sharp: { label: "Sharp", mobileCols: 165, desktopCols: 220 }
};

export const DEFAULT_EFFECTS: AnimationEffects = {
  flicker: false,
  glitch: false,
  rain: false,
  scanlines: false,
  wave: false,
  pulse: false,
  drift: false,
  scatter: false,
  bloom: false,
  edgeDetect: false,
  dither: false,
  crt: false,
  chromatic: false,
  stars: false,
  snow: false,
  petals: false,
  fog: false
};

export const DEFAULT_EFFECT_PARAMS: EffectParams = {
  intensity: 1,
  speed: 1,
  scale: 1,
  direction: 1,
  opacity: 0.85,
  frequency: 1,
  density: 1
};

export interface StudioPreset {
  id: string;
  label: string;
  description: string;
  patch: Partial<StudioSettings>;
}

export const STUDIO_PRESETS: StudioPreset[] = [
  {
    id: "classic",
    label: "Classic",
    description: "Crisp monochrome editorial",
    patch: {
      theme: "mono",
      detail: "balanced",
      characterSet: "classic",
      contrast: 1.15,
      brightness: 0,
      effects: { ...DEFAULT_EFFECTS }
    }
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    description: "Digital rain & CRT scanlines",
    patch: {
      theme: "matrix",
      detail: "sharp",
      characterSet: "classic",
      contrast: 1.25,
      brightness: 0.04,
      effects: { ...DEFAULT_EFFECTS, flicker: true, glitch: true, rain: true, scanlines: true }
    }
  },
  {
    id: "dreamy",
    label: "Dreamy",
    description: "Soft rose tones & gentle wave",
    patch: {
      theme: "rose",
      detail: "soft",
      characterSet: "minimal",
      contrast: 1.05,
      brightness: 0.05,
      effects: { ...DEFAULT_EFFECTS, wave: true, pulse: true, bloom: true }
    }
  },
  {
    id: "retro",
    label: "Retro",
    description: "Warm CRT amber & bloom",
    patch: {
      theme: "amber",
      detail: "balanced",
      characterSet: "classic",
      contrast: 1.2,
      brightness: 0,
      effects: { ...DEFAULT_EFFECTS, flicker: true, scanlines: true, crt: true }
    }
  },
  {
    id: "frozen",
    label: "Frozen",
    description: "Cool cyan & drifting snow",
    patch: {
      theme: "ice",
      detail: "sharp",
      characterSet: "classic",
      contrast: 1.15,
      brightness: 0.03,
      effects: { ...DEFAULT_EFFECTS, pulse: true, snow: true }
    }
  },
  {
    id: "spectrum",
    label: "Spectrum",
    description: "True-color sampled characters",
    patch: {
      theme: "color",
      detail: "balanced",
      characterSet: "classic",
      contrast: 1.15,
      brightness: 0.05,
      effects: { ...DEFAULT_EFFECTS }
    }
  }
];

export const EXPORT_FORMATS: Record<
  ExportFormatId,
  { label: string; shortLabel: string; width: number; height: number; aspect?: number }
> = {
  auto: { label: "Auto Fit", shortLabel: "Auto", width: 1440, height: 1440 },
  story: { label: "9:16 Story", shortLabel: "9:16", width: 1080, height: 1920, aspect: 9 / 16 },
  square: { label: "1:1 Square", shortLabel: "1:1", width: 1440, height: 1440, aspect: 1 },
  landscape: { label: "16:9 Desktop", shortLabel: "16:9", width: 1920, height: 1080, aspect: 16 / 9 },
  ultrawide: { label: "21:9 Ultrawide", shortLabel: "21:9", width: 2560, height: 1080, aspect: 21 / 9 },
  "mobile-wallpaper": { label: "Mobile Wallpaper", shortLabel: "Phone", width: 1170, height: 2532, aspect: 1170 / 2532 },
  "desktop-wallpaper": { label: "Desktop Wallpaper", shortLabel: "4K Desk", width: 2560, height: 1440, aspect: 16 / 9 },
  custom: { label: "Custom Size", shortLabel: "Custom", width: 1600, height: 1200, aspect: 4 / 3 }
};

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: "mono",
  presetId: "classic",
  detail: "balanced",
  characterSet: "classic",
  customText: "",
  density: 1,
  letterSpacing: 1,
  fontSizeScale: 1,
  brightness: 0,
  contrast: 1.15,
  cutoff: 0.06,
  bgBrightness: 0,
  autoEnhance: false,
  invert: false,
  isolateBackground: false,
  effects: { ...DEFAULT_EFFECTS },
  effectParams: { ...DEFAULT_EFFECT_PARAMS },
  animSpeed: 1,
  animIntensity: 1,
  quality: "auto",
  framing: {
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0
  },
  fps: 12,
  exportFormat: "auto",
  customExportWidth: 1600,
  customExportHeight: 1200,
  exportGlow: 0,
  exportCaption: "",
  exportDateStamp: false,
  gifQuality: "standard",
  gifLoop: true
};
