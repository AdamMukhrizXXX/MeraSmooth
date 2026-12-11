export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Gambar gagal dimuatkan"));
    img.src = src;
  });
  return img;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function cropToBlob(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw));
  canvas.height = Math.max(1, Math.round(sh));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas tidak tersedia"));
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvasToBlob(canvas);
}

export function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.95): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal menghasilkan imej"))), "image/jpeg", quality),
  );
}

function sharpen(canvas: HTMLCanvasElement, amount: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (w * h > 12_000_000) return;
  const data = ctx.getImageData(0, 0, w, h);
  const src = data.data;
  const out = new Uint8ClampedArray(src.length);
  const c = 1 + 4 * amount;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const center = src[i + ch];
        const around =
          src[i - 4 + ch] +
          src[i + 4 + ch] +
          src[i - w * 4 + ch] +
          src[i + w * 4 + ch];
        out[i + ch] = Math.max(0, Math.min(255, c * center - amount * around));
      }
      out[i + 3] = src[i + 3];
    }
  }
  ctx.putImageData(new ImageData(out, w, h), 0, 0);
}

export async function enhanceToBlob(
  img: HTMLImageElement,
  adj: { brightness: number; contrast: number; saturation: number; sharpen: number },
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia");
  ctx.filter = `brightness(${adj.brightness}) contrast(${adj.contrast}) saturate(${adj.saturation})`;
  ctx.drawImage(img, 0, 0);
  ctx.filter = "none";
  if (adj.sharpen > 0) sharpen(canvas, adj.sharpen);
  return canvasToBlob(canvas);
}

export async function upscaleToBlob(img: HTMLImageElement, targetLongEdge: number): Promise<Blob> {
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  let source: HTMLImageElement | HTMLCanvasElement = img;
  const currentLong = Math.max(sw, sh);
  if (currentLong >= targetLongEdge) {
    throw new Error("Gambar sudah mencapai atau melebihi resolusi sasaran");
  }
  while (Math.max(sw, sh) < targetLongEdge) {
    const scale = Math.min(1.6, targetLongEdge / Math.max(sw, sh));
    const nw = Math.round(sw * scale);
    const nh = Math.round(sh * scale);
    const canvas = document.createElement("canvas");
    canvas.width = nw;
    canvas.height = nh;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, nw, nh);
    source = canvas;
    sw = nw;
    sh = nh;
  }
  if (source instanceof HTMLCanvasElement && Math.max(sw, sh) <= 12_000_000) {
    sharpen(source, 0.35);
  }
  if (!(source instanceof HTMLCanvasElement)) throw new Error("Sumber imej tidak sah");
  return canvasToBlob(source);
}
