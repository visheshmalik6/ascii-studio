import type { MediaSource, SampleItem } from "../types/studio";

export function createProceduralSampleSource(sample: SampleItem): MediaSource {
  const canvas = document.createElement("canvas");
  canvas.width = sample.width;
  canvas.height = sample.height;
  sample.renderAt(canvas, 0);
  return {
    kind: "procedural",
    sampleId: sample.id,
    name: sample.title,
    width: sample.width,
    height: sample.height,
    element: canvas,
    renderFrame: (timeSec: number, intensity = 1) => sample.renderAt(canvas, timeSec, intensity)
  };
}

export function releaseMediaSource(source: MediaSource | null) {
  if (!source) return;
  if (source.kind === "webcam") {
    source.stream.getTracks().forEach((track) => track.stop());
    source.element.pause();
    source.element.srcObject = null;
  } else if (source.kind === "video") {
    source.element.pause();
    source.element.removeAttribute("src");
    source.element.load();
    URL.revokeObjectURL(source.objectUrl);
  }
}

export function loadImageFromUrl(url: string, name: string): Promise<MediaSource> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        kind: "image",
        element: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        name
      });
    };
    img.onerror = () => reject(new Error("Could not load this image."));
    img.src = url;
  });
}

export async function loadFileSource(file: File): Promise<MediaSource> {
  if (file.type.startsWith("image/")) {
    const url = URL.createObjectURL(file);
    try {
      const source = await loadImageFromUrl(url, file.name);
      URL.revokeObjectURL(url);
      return source;
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  if (file.type.startsWith("video/")) {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = "auto";

    return new Promise((resolve, reject) => {
      video.onloadeddata = () => {
        video.onloadeddata = null;
        video.play().catch(() => {});
        resolve({
          kind: "video",
          element: video,
          width: video.videoWidth || 640,
          height: video.videoHeight || 480,
          name: file.name,
          objectUrl: url
        });
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not load this video file."));
      };
      video.src = url;
    });
  }

  throw new Error("Unsupported file type. Please choose a photo or video.");
}

export async function startWebcamSource(facingMode: "user" | "environment"): Promise<MediaSource> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Camera access is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false
  });

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.srcObject = stream;

  await new Promise<void>((resolve) => {
    video.onloadedmetadata = () => resolve();
  });
  await video.play().catch(() => {});

  return {
    kind: "webcam",
    element: video,
    stream,
    width: video.videoWidth || 640,
    height: video.videoHeight || 480,
    facingMode,
    mirrored: facingMode === "user"
  };
}
