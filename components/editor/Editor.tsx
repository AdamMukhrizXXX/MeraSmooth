"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import {
  cropToBlob,
  downloadBlob,
  enhanceToBlob,
  loadImage,
  upscaleToBlob,
} from "@/lib/imageops";
import { removeBackground, type RemoveBgProgress } from "@/lib/removebg";

type Tool = "crop" | "enhance" | "hd" | "bg";
type Aspect = "bebas" | "1:1" | "4:3" | "16:9" | "9:16";
type Rect = { x: number; y: number; w: number; h: number };

type Props = {
  initialBlob: Blob;
  fileNameBase: string;
  notify: (text: string, tone?: "info" | "error" | "ok") => void;
};

const ASPECTS: { value: Aspect; ratio: number | null }[] = [
  { value: "bebas", ratio: null },
  { value: "1:1", ratio: 1 },
  { value: "4:3", ratio: 4 / 3 },
  { value: "16:9", ratio: 16 / 9 },
  { value: "9:16", ratio: 9 / 16 },
];

export function Editor({ initialBlob, fileNameBase, notify }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number } | null>(null);
  const undoRef = useRef<Blob[]>([]);

  const [blob, setBlob] = useState(initialBlob);
  const [url, setUrl] = useState<string>("");
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [tool, setTool] = useState<Tool>("crop");
  const [aspect, setAspect] = useState<Aspect>("bebas");
  const [sel, setSel] = useState<Rect | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [hasAlpha, setHasAlpha] = useState(false);
  const [adj, setAdj] = useState({ brightness: 1, contrast: 1, saturation: 1, sharpen: 0 });

  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  useEffect(() => {
    let alive = true;
    loadImage(url).then((img) => {
      if (!alive) return;
      imgRef.current = img;
      setDims({ w: img.naturalWidth, h: img.naturalHeight });
    }).catch((e) => notify((e as Error).message, "error"));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const drawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.filter =
      tool === "enhance"
        ? `brightness(${adj.brightness}) contrast(${adj.contrast}) saturate(${adj.saturation})`
        : "none";
    ctx.drawImage(img, 0, 0);
    ctx.filter = "none";
  }, [adj, tool]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview, dims]);

  function pushUndo(current: Blob) {
    undoRef.current.push(current);
    if (undoRef.current.length > 6) undoRef.current.shift();
  }

  function undo() {
    const prev = undoRef.current.pop();
    if (!prev) {
      notify("Tiada lagi langkah untuk undur", "info");
      return;
    }
    setBlob(prev);
    setHasAlpha(false);
    setAdj({ brightness: 1, contrast: 1, saturation: 1, sharpen: 0 });
    setSel(null);
  }

  function canvasBox(): { left: number; top: number; scale: number } | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    return { left: r.left, top: r.top, scale: canvas.width / r.width };
  }

  function onPointerDown(e: React.PointerEvent) {
    if (tool !== "crop" || aspect !== "bebas") return;
    const box = canvasBox();
    if (!box) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    dragRef.current = { startX: (e.clientX - box.left) * box.scale, startY: (e.clientY - box.top) * box.scale };
    setSel({ x: dragRef.current.startX, y: dragRef.current.startY, w: 0, h: 0 });
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    const box = canvasBox();
    if (!drag || !box) return;
    const cx = (e.clientX - box.left) * box.scale;
    const cy = (e.clientY - box.top) * box.scale;
    setSel({
      x: Math.min(drag.startX, cx),
      y: Math.min(drag.startY, cy),
      w: Math.abs(cx - drag.startX),
      h: Math.abs(cy - drag.startY),
    });
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  function applyAspect(a: Aspect) {
    setAspect(a);
    const img = imgRef.current;
    const found = ASPECTS.find((x) => x.value === a);
    if (!img || !found?.ratio) {
      setSel(a === "bebas" ? null : sel);
      return;
    }
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    let cw = w;
    let ch = w / found.ratio;
    if (ch > h) {
      ch = h;
      cw = h * found.ratio;
    }
    setSel({ x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch });
  }

  async function applyCrop() {
    const img = imgRef.current;
    if (!img || !sel || sel.w < 8 || sel.h < 8) {
      notify("Lukis pilihan potong dahulu atau pilih nisbah", "info");
      return;
    }
    setBusy("Memotong...");
    try {
      pushUndo(blob);
      const clamped = {
        x: Math.max(0, Math.min(sel.x, img.naturalWidth - 1)),
        y: Math.max(0, Math.min(sel.y, img.naturalHeight - 1)),
        w: Math.min(sel.w, img.naturalWidth - Math.max(0, sel.x)),
        h: Math.min(sel.h, img.naturalHeight - Math.max(0, sel.y)),
      };
      const out = await cropToBlob(img, clamped.x, clamped.y, clamped.w, clamped.h);
      setBlob(out);
      setSel(null);
      setAspect("bebas");
      notify("Gambar dipotong", "ok");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function applyEnhance() {
    const img = imgRef.current;
    if (!img) return;
    setBusy("Meningkatkan gambar...");
    try {
      pushUndo(blob);
      if (adj.sharpen > 0 && img.naturalWidth * img.naturalHeight > 12_000_000) {
        notify("Ketajaman dilangkau: gambar melebihi 12 megapiksel", "info");
      }
      const out = await enhanceToBlob(img, adj);
      setBlob(out);
      setAdj({ brightness: 1, contrast: 1, saturation: 1, sharpen: 0 });
      notify("Penambahbaikan diterapkan", "ok");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function upscale(target: number, label: string) {
    const img = imgRef.current;
    if (!img) return;
    setBusy(`Menampilkan ke ${label}...`);
    try {
      pushUndo(blob);
      const out = await upscaleToBlob(img, target);
      setBlob(out);
      notify(`Siap: ${label}`, "ok");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function runRemoveBg() {
    setBusy("Menyediakan model...");
    try {
      pushUndo(blob);
      const onProgress = (p: RemoveBgProgress) => {
        setBusy(
          p.stage === "load"
            ? `Memuat turun model: ${p.percent}%`
            : `Memproses latar belakang: ${p.percent}%`,
        );
      };
      const out = await removeBackground(blob, onProgress);
      setBlob(out);
      setHasAlpha(true);
      notify("Latar belakang dibuang (PNG)", "ok");
    } catch (err) {
      undoRef.current.pop();
      notify(`Buang BG gagal: ${(err as Error).message}`, "error");
    } finally {
      setBusy(null);
    }
  }

  const selStyle = sel && canvasRef.current
    ? {
        left: `${(sel.x / canvasRef.current.width) * 100}%`,
        top: `${(sel.y / canvasRef.current.height) * 100}%`,
        width: `${(sel.w / canvasRef.current.width) * 100}%`,
        height: `${(sel.h / canvasRef.current.height) * 100}%`,
      }
    : null;

  return (
    <section aria-label="Editor gambar" className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <div className="kaca-cair kaca relative grid min-h-[40dvh] place-items-center overflow-hidden p-3">
        {busy ? (
          <p className="px-6 py-4 text-sm" role="status" aria-live="polite">
            {busy}
          </p>
        ) : (
          <div
            className="relative touch-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <canvas
              ref={canvasRef}
              className="max-h-[52dvh] w-auto max-w-full rounded-lg bg-[repeating-conic-gradient(#1a2430_0_25%,#131c26_0_50%)] bg-[length:24px_24px]"
              style={{ aspectRatio: dims.w && dims.h ? `${dims.w} / ${dims.h}` : undefined }}
            />
            {tool === "crop" && selStyle && (
              <div
                className="pointer-events-none absolute border-2 border-[var(--color-sinar)] bg-[var(--color-sinar)]/15"
                style={selStyle}
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </div>

      <p className="text-center text-xs text-[var(--color-teks-dim)] tabular-nums">
        {dims.w} × {dims.h} px {hasAlpha ? "· PNG lutsinar" : ""}
      </p>

      <Segmented<Tool>
        label="Alat editor"
        value={tool}
        onChange={setTool}
        options={[
          { value: "crop", label: "Potong" },
          { value: "enhance", label: "Pertingkat" },
          { value: "hd", label: "HD 2K/4K" },
          { value: "bg", label: "Buang BG" },
        ]}
      />

      {tool === "crop" && (
        <div className="kaca space-y-3 p-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Nisbah potongan">
            {ASPECTS.map((a) => (
              <button
                key={a.value}
                type="button"
                onClick={() => applyAspect(a.value)}
                aria-pressed={aspect === a.value}
                className={`min-h-11 rounded-xl px-3 text-sm font-medium ${
                  aspect === a.value
                    ? "bg-[var(--color-sinar)] text-[#1a0b06]"
                    : "bg-white/10 hover:bg-white/20"
                }`}
              >
                {a.value === "bebas" ? "Bebas (seret)" : a.value}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={applyCrop}
            disabled={Boolean(busy)}
            className="min-h-11 w-full rounded-xl bg-[var(--color-sinar)] font-semibold text-[#1a0b06] hover:bg-[var(--color-sinar-dim)] disabled:opacity-50"
          >
            Terapkan potongan
          </button>
        </div>
      )}

      {tool === "enhance" && (
        <div className="kaca space-y-3 p-4">
          {(
            [
              ["brightness", "Kecerahan", 0.5, 1.6, 0.05],
              ["contrast", "Kontras", 0.5, 1.6, 0.05],
              ["saturation", "Ketepuan", 0, 2, 0.05],
              ["sharpen", "Ketajaman (semasa terap)", 0, 1, 0.1],
            ] as const
          ).map(([key, label, min, max, step]) => (
            <div key={key} className="flex items-center gap-3">
              <label htmlFor={`adj-${key}`} className="w-44 text-sm">
                {label}
              </label>
              <input
                id={`adj-${key}`}
                type="range"
                min={min}
                max={max}
                step={step}
                value={adj[key]}
                onChange={(e) => setAdj((s) => ({ ...s, [key]: Number(e.target.value) }))}
                className="h-8 flex-1 accent-[var(--color-sinar)]"
              />
              <span className="w-12 text-right text-xs tabular-nums">{adj[key].toFixed(2)}</span>
            </div>
          ))}
          <button
            type="button"
            onClick={applyEnhance}
            disabled={Boolean(busy)}
            className="min-h-11 w-full rounded-xl bg-[var(--color-sinar)] font-semibold text-[#1a0b06] hover:bg-[var(--color-sinar-dim)] disabled:opacity-50"
          >
            Terapkan pertingkat
          </button>
        </div>
      )}

      {tool === "hd" && (
        <div className="kaca grid gap-2 p-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => upscale(2560, "2K HD")}
            disabled={Boolean(busy)}
            className="min-h-12 rounded-xl bg-white/10 font-semibold hover:bg-white/20 disabled:opacity-50"
          >
            Naik ke 2K HD
          </button>
          <button
            type="button"
            onClick={() => upscale(3840, "4K HD")}
            disabled={Boolean(busy)}
            className="min-h-12 rounded-xl bg-white/10 font-semibold hover:bg-white/20 disabled:opacity-50"
          >
            Naik ke 4K HD
          </button>
          <p className="sm:col-span-2 px-1 text-xs text-[var(--color-teks-dim)]">
            Peningkatan resolusi dilakukan bertahap dalam browser, tanpa muat naik ke pelayan.
          </p>
        </div>
      )}

      {tool === "bg" && (
        <div className="kaca space-y-3 p-4">
          <p className="text-sm text-[var(--color-teks-dim)]">
            Model RMBG-1.4 dimuat turun sekali ke browser (kira-kira 40 MB) dan diproses pada peranti anda.
          </p>
          <button
            type="button"
            onClick={runRemoveBg}
            disabled={Boolean(busy)}
            className="min-h-12 w-full rounded-xl bg-[var(--color-sinar)] font-semibold text-[#1a0b06] hover:bg-[var(--color-sinar-dim)] disabled:opacity-50"
          >
            Buang latar belakang
          </button>
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={undo}
          disabled={Boolean(busy)}
          className="kaca min-h-11 flex-1 px-4 text-sm font-medium hover:bg-white/15 disabled:opacity-40"
        >
          Undur
        </button>
        <button
          type="button"
          onClick={() => downloadBlob(blob, `${fileNameBase}.${hasAlpha ? "png" : "jpg"}`)}
          disabled={Boolean(busy)}
          className="kaca min-h-11 flex-1 px-4 text-sm font-medium hover:bg-white/15 disabled:opacity-40"
        >
          Muat turun
        </button>
      </div>
    </section>
  );
}
