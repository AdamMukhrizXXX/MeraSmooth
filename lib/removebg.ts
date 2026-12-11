export type RemoveBgProgress = { stage: "load" | "run"; percent: number };

const MODEL = "briaai/RMBG-1.4";
const CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1";

type RawImageLike = { width: number; height: number; data: Uint8ClampedArray; channels: number };
type TensorLike = { data: Float32Array; dims: number[] };

type Session = {
  model: (input: Record<string, unknown>) => Promise<TensorLike>;
  processor: (input: Record<string, unknown>) => Promise<{ pixel_values: unknown }>;
  RawImage: { fromBlob: (b: Blob) => Promise<RawImageLike> };
};

type TransformersModule = {
  env: { allowLocalModels: boolean };
  AutoModel: {
    from_pretrained: (
      id: string,
      cfg: { dtype: string; progress_callback?: (p: { status: string; progress?: number }) => void },
    ) => Promise<Session["model"]>;
  };
  AutoProcessor: {
    from_pretrained: (
      id: string,
      cfg: { progress_callback?: (p: RemoveBgProgress) => void },
    ) => Promise<Session["processor"]>;
  };
  RawImage: Session["RawImage"];
};

let sessionPromise: Promise<Session> | null = null;

export function resetRemoveBgSession() {
  sessionPromise = null;
}

export async function loadRemoveBgModel(onProgress: (p: RemoveBgProgress) => void): Promise<Session> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      onProgress({ stage: "load", percent: 0 });
      const mod = (await import(
        /* webpackIgnore: true */ /* turbopackIgnore: true */ CDN
      )) as unknown as TransformersModule;
      mod.env.allowLocalModels = false;
      const model = await mod.AutoModel.from_pretrained(MODEL, {
        dtype: "q8",
        progress_callback: (p) => {
          if (p.status === "progress" && typeof p.progress === "number") {
            onProgress({ stage: "load", percent: Math.min(99, Math.round(p.progress)) });
          }
        },
      });
      onProgress({ stage: "load", percent: 99 });
      const processor = await mod.AutoProcessor.from_pretrained(MODEL, { progress_callback: onProgress });
      return { model, processor, RawImage: mod.RawImage };
    })().catch((err) => {
      sessionPromise = null;
      throw err;
    });
  }
  return sessionPromise;
}

export async function removeBackground(
  blob: Blob,
  onProgress: (p: RemoveBgProgress) => void,
): Promise<Blob> {
  const session = await loadRemoveBgModel(onProgress);
  onProgress({ stage: "run", percent: 10 });
  const image = await session.RawImage.fromBlob(blob);
  const { pixel_values } = await session.processor({ input: image });
  onProgress({ stage: "run", percent: 30 });
  const output = await session.model({ pixel_values });
  const mask = output.data;
  const mh = output.dims[2] ?? 0;
  const mw = output.dims[3] ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx || !mh || !mw) throw new Error("Canvas tidak tersedia");
  const out = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    const my = Math.min(mh - 1, Math.round((y / canvas.height) * mh));
    for (let x = 0; x < canvas.width; x++) {
      const mx = Math.min(mw - 1, Math.round((x / canvas.width) * mw));
      const alpha = mask[my * mw + mx];
      const di = (y * canvas.width + x) * 4;
      const si = (y * canvas.width + x) * image.channels;
      out.data[di] = image.data[si];
      out.data[di + 1] = image.data[si + 1];
      out.data[di + 2] = image.data[si + 2];
      out.data[di + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(out, 0, 0);
  onProgress({ stage: "run", percent: 100 });
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal menghasilkan PNG"))), "image/png"),
  );
}
