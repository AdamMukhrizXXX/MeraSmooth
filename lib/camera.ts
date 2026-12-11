export type ZoomCaps = { min: number; max: number; step: number } | null;

export type CameraCaps = {
  zoom: ZoomCaps;
  torch: boolean;
  exposure: boolean;
};

type TrackWithCaps = MediaStreamTrack & {
  getCapabilities?: () => Record<string, unknown>;
};

function numRange(v: unknown): ZoomCaps {
  if (
    v &&
    typeof v === "object" &&
    typeof (v as { min?: unknown }).min === "number" &&
    typeof (v as { max?: unknown }).max === "number"
  ) {
    const r = v as { min: number; max: number; step?: number };
    if (r.max > r.min) return { min: r.min, max: r.max, step: r.step ?? 0.1 };
  }
  return null;
}

export function readCaps(track: MediaStreamTrack | null): CameraCaps {
  const t = track as TrackWithCaps | null;
  if (!t || typeof t.getCapabilities !== "function") {
    return { zoom: null, torch: false, exposure: false };
  }
  let caps: Partial<Record<string, unknown>> = {};
  try {
    caps = (t.getCapabilities() ?? {}) as Partial<Record<string, unknown>>;
  } catch {
    caps = {};
  }
  return {
    zoom: numRange(caps.zoom),
    torch: "torch" in caps,
    exposure: "exposureMode" in caps,
  };
}

export async function applyZoom(track: MediaStreamTrack | null, value: number): Promise<boolean> {
  if (!track) return false;
  try {
    await track.applyConstraints({ advanced: [{ zoom: value } as unknown as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

export async function applyTorch(track: MediaStreamTrack | null, on: boolean): Promise<boolean> {
  if (!track) return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

export async function applyExposureAuto(track: MediaStreamTrack | null): Promise<boolean> {
  if (!track) return false;
  try {
    await track.applyConstraints({
      advanced: [
        { exposureMode: "continuous" } as unknown as MediaTrackConstraintSet,
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export async function grabFrame(
  video: HTMLVideoElement,
  digitalZoom: number,
): Promise<{ blob: Blob; width: number; height: number } | null> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const cropW = Math.round(vw / digitalZoom);
  const cropH = Math.round(vh / digitalZoom);
  const sx = Math.round((vw - cropW) / 2);
  const sy = Math.round((vh - cropH) / 2);
  const canvas = document.createElement("canvas");
  canvas.width = cropW;
  canvas.height = cropH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.95));
  if (!blob) return null;
  return { blob, width: cropW, height: cropH };
}
