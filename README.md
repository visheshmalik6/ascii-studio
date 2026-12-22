# ASCII Studio

Turn photos, looping videos, and live webcam feeds into customizable, animated ASCII art portraits, 3D objects, and live wallpapers—100% locally in your browser.

No accounts, no backend servers, no paid APIs, and **your media never leaves your device**.

---

## Features

- **Media Inputs**
  - Upload **photos** (`image/*`) or **clip/paste** images straight from the clipboard (`Ctrl+V` / `Cmd+V`).
  - Upload **videos** (`video/*`) with stabilized contrast normalization and smooth looping playback.
  - **Live Webcam** mode with mirrored preview and front/rear camera switching.
  - Built-in **3D Objects & Live Wallpapers** (Rotating Rose, Lily Bouquet, Chrome Sphere, 3D Torus, Wireframe Heart, Saturn, Rotating Galaxy, 3D Rose Universe, Geometric Infinity, and full-screen animated scenes).

- **6 Portrait Themes (Matte `#0a0a0a` Canvas)**
  - **Mono**, **Matrix**, **Rose**, **Amber**, **Ice**, and **Color** (RGB sampled from your media).
  - One-tap **Presets** (`Classic`, `Cyberpunk`, `Dreamy`, `Retro`, `Frozen`, `Spectrum`) plus shareable preset URLs.

- **Creative Controls**
  - **Name / Custom Text Portraits**: Build portraits from repeating names, words, or phrases.
  - **Detail & Character Sets**: Switch between `Soft`, `Balanced`, and `Sharp` densities and multiple character ramps.
  - **Image Tuning**: Brightness, contrast, cutoff/background isolation, auto-enhance portrait, and invert.
  - **Framing**: Pinch/scroll zoom, drag to pan, 90-degree rotation, and quick framing (`Full`, `Bust`, `Eyes`).
  - **Composable Effects**: Digital rain, flicker, glitch, scanlines, wave, pulse, and before/after comparison slider.

- **Exports & Standalone HTML**
  - **PNG** (high-resolution, with optional 9:16 Story, 1:1 Square, 16:9, Mobile & Desktop wallpaper layouts, glow, and caption card).
  - **Animated GIF** (`gifenc` client-side encoding).
  - **Video** (`.mp4` / `.webm` via `MediaRecorder`).
  - **Copy Code (Standalone HTML)**: Exports a completely self-contained `index.html` (embedded CSS/JS/data, zero external dependencies) for photos, uploaded videos, and 3D animations—ready to open locally or deploy directly to GitHub Pages or Vercel.
  - **Native Web Share** support on mobile browsers.

---

## Tech Stack

- **React 19** + **TypeScript** + **Vite 6** + **Tailwind CSS v4**
- **Lucide Icons** + **gifenc**
- **HTML5 Canvas API** + **Web Share API** + **MediaRecorder**

---

## Getting Started

```bash
cd ascii-studio
npm install
npm run dev
```

### Build & Lint

```bash
cd ascii-studio
npm run build
npm run lint
```

The production build is output to `ascii-studio/dist/` and can be deployed directly to **Vercel**, **GitHub Pages**, **Netlify**, or any static host.

---

## Project Structure

```text
.
├── ascii-studio/          # Main React + TypeScript + Vite web application
│   ├── public/            # PWA manifest, icons, and service worker
│   └── src/
│       ├── components/    # Landing view, Editor canvas, Control sheets, Export modal
│       ├── config/        # Themes, character sets, and presets
│       ├── data/          # Procedural 3D objects, Z-buffer pipeline, and wallpapers
│       ├── engine/        # ASCII sampler, media loader, GIF/video/PNG & HTML exporters
│       └── hooks/         # Studio state, history, and persistence
├── index.html             # Legacy standalone vanilla JS prototype
├── animated-ascii.js      # Legacy vanilla renderer
└── style.css              # Legacy styles
```

---

## Privacy

All image, video, and webcam processing runs entirely client-side in your browser. Preferences are stored locally in `localStorage` and can be cleared at any time from the editor.

## License

See [LICENSE](./LICENSE).
