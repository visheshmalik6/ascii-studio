export type ThemeId = "mono" | "matrix" | "rose" | "amber" | "ice" | "color";

export type DetailLevel = "soft" | "balanced" | "sharp";

export type CharacterSetId = "classic" | "blocks" | "minimal" | "binary" | "custom";

export type ExportFormatId =
  | "auto"
  | "story"
  | "square"
  | "landscape"
  | "ultrawide"
  | "mobile-wallpaper"
  | "desktop-wallpaper"
  | "custom";

export type SampleCategory =
  | "objects3d"
  | "wallpapers"
  | "portraits"
  | "pets"
  | "couples"
  | "landscapes";

export interface AnimationEffects {
  flicker: boolean;
  glitch: boolean;
  rain: boolean;
  scanlines: boolean;
  wave: boolean;
  pulse: boolean;
  drift: boolean;
  scatter: boolean;
  bloom: boolean;
  edgeDetect: boolean;
  dither: boolean;
  crt: boolean;
  chromatic: boolean;
  stars: boolean;
  snow: boolean;
  petals: boolean;
  fog: boolean;
}

export interface EffectParams {
  intensity: number;
  speed: number;
  scale: number;
  direction: number;
  opacity: number;
  frequency: number;
  density: number;
}

export interface FramingState {
  zoom: number;
  panX: number;
  panY: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface StudioSettings {
  theme: ThemeId;
  presetId: string;
  detail: DetailLevel;
  characterSet: CharacterSetId;
  customText: string;
  density: number;
  letterSpacing: number;
  fontSizeScale: number;
  brightness: number;
  contrast: number;
  cutoff: number;
  bgBrightness: number;
  autoEnhance: boolean;
  invert: boolean;
  isolateBackground: boolean;
  effects: AnimationEffects;
  effectParams: EffectParams;
  animSpeed: number;
  animIntensity: number;
  quality: "auto" | "eco" | "high";
  framing: FramingState;
  fps: number;
  exportFormat: ExportFormatId;
  customExportWidth: number;
  customExportHeight: number;
  exportGlow: number;
  exportCaption: string;
  exportDateStamp: boolean;
  gifQuality: "standard" | "high";
  gifLoop: boolean;
}

export type MediaSource =
  | { kind: "image"; element: HTMLImageElement; width: number; height: number; name: string }
  | { kind: "video"; element: HTMLVideoElement; width: number; height: number; name: string; objectUrl: string }
  | {
      kind: "webcam";
      element: HTMLVideoElement;
      stream: MediaStream;
      width: number;
      height: number;
      facingMode: "user" | "environment";
      mirrored: boolean;
    }
  | {
      kind: "procedural";
      sampleId: string;
      name: string;
      width: number;
      height: number;
      element: HTMLCanvasElement;
      renderFrame: (timeSec: number, intensity?: number) => void;
    };

export interface SampleItem {
  id: string;
  title: string;
  category: SampleCategory;
  subtitle: string;
  width: number;
  height: number;
  renderAt: (canvas: HTMLCanvasElement, timeSec: number, intensity?: number) => void;
  renderDataUrl: () => string;
}

export interface AsciiCell {
  c: number;
  r: number;
  ch: string;
  color: string;
  alpha: number;
  lum: number;
  ink: number;
}

export interface AsciiFrame {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  fontSize: number;
  cells: AsciiCell[];
  plainText: string;
}
