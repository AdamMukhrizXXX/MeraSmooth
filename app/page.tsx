"use client";

import { useCallback, useEffect, useState } from "react";
import { CameraView } from "@/components/camera/CameraView";
import { Editor } from "@/components/editor/Editor";
import { AnimatedContent } from "@/components/reactbits/AnimatedContent";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ToastStack, useToasts } from "@/components/ui/Toast";
import { deleteShot, getShotBlob, listShots, putShot, type Shot } from "@/lib/db";

type View = "kamera" | "galeri" | "editor";

export default function Page() {
  const { toasts, push } = useToasts();
  const [view, setView] = useState<View>("kamera");
  const [shots, setShots] = useState<Shot[]>([]);
  const [editBlob, setEditBlob] = useState<Blob | null>(null);
  const [editName, setEditName] = useState("merasmooth");
  const [editKey, setEditKey] = useState(0);

  const refreshShots = useCallback(async () => {
    try {
      setShots(await listShots());
    } catch {
      push("Galeri tidak dapat dibaca", "error");
    }
  }, [push]);

  useEffect(() => {
    if (view === "galeri") refreshShots();
  }, [view, refreshShots]);

  async function handleCapture(blob: Blob, width: number, height: number) {
    try {
      await putShot(blob, width, height);
    } catch {
      push("Gambar gagal disimpan ke galeri", "error");
    }
  }

  async function openInEditor(shot: Shot) {
    const blob = await getShotBlob(shot.id);
    if (!blob) {
      push("Gambar tidak dijumpai", "error");
      return;
    }
    setEditBlob(blob);
    setEditName(`merasmooth-${shot.id}`);
    setEditKey((k) => k + 1);
    setView("editor");
  }

  function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditBlob(file);
    setEditName(file.name.replace(/\.[^.]+$/, "") || "merasmooth");
    setEditKey((k) => k + 1);
    setView("editor");
    e.target.value = "";
  }

  const tabs: { key: View; label: string }[] = [
    { key: "kamera", label: "Kamera" },
    { key: "galeri", label: "Galeri" },
    { key: "editor", label: "Editor" },
  ];

  return (
    <main className="flex min-h-dvh flex-col">
      <ToastStack toasts={toasts} />

      <div className="flex-1">
        {view === "kamera" && <CameraView onCapture={handleCapture} notify={push} />}

        {view === "galeri" && (
          <section aria-label="Galeri gambar" className="mx-auto w-full max-w-3xl space-y-4 p-4">
            {shots.length === 0 ? (
              <AnimatedContent>
                <GlassPanel cair className="grid place-items-center gap-3 p-8 text-center">
                  <h2 className="text-lg font-semibold">Galeri masih kosong</h2>
                  <p className="max-w-xs text-sm text-[var(--color-teks-dim)]">
                    Rakam gambar dalam tab Kamera, atau muat naik gambar sedia ada untuk diedit.
                  </p>
                  <label className="kaca min-h-11 rounded-xl px-4 py-2.5 text-sm font-medium hover:bg-white/15">
                    Muat naik gambar
                    <input type="file" accept="image/*" className="sr-only" onChange={onUpload} />
                  </label>
                </GlassPanel>
              </AnimatedContent>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shots.map((s) => (
                  <li key={s.id}>
                    <GalleryItem shot={s} onOpen={() => openInEditor(s)} onDelete={() => void refreshShots()} notify={push} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {view === "editor" &&
          (editBlob ? (
            <Editor key={editKey} initialBlob={editBlob} fileNameBase={editName} notify={push} />
          ) : (
            <section aria-label="Editor gambar" className="mx-auto w-full max-w-3xl p-4">
              <GlassPanel cair className="grid place-items-center gap-3 p-8 text-center">
                <h2 className="text-lg font-semibold">Tiada gambar dipilih</h2>
                <p className="max-w-xs text-sm text-[var(--color-teks-dim)]">
                  Pilih gambar dari galeri atau muat naik fail untuk mula memotong, memertingkat atau membuang latar belakang.
                </p>
                <label className="kaca min-h-11 rounded-xl px-4 py-2.5 text-sm font-medium hover:bg-white/15">
                  Muat naik gambar
                  <input type="file" accept="image/*" className="sr-only" onChange={onUpload} />
                </label>
              </GlassPanel>
            </section>
          ))}
      </div>

      <nav aria-label="Navigasi utama" className="sticky bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <GlassPanel className="mx-auto flex max-w-md gap-1 p-1.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-current={view === t.key ? "page" : undefined}
              onClick={() => setView(t.key)}
              className={`min-h-11 flex-1 rounded-xl text-sm font-semibold transition-colors ${
                view === t.key
                  ? "bg-[var(--color-sinar)] text-[#1a0b06]"
                  : "text-[var(--color-teks-dim)] hover:bg-white/10 hover:text-[var(--color-teks)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </GlassPanel>
      </nav>
    </main>
  );
}

function GalleryItem({
  shot,
  onOpen,
  onDelete,
  notify,
}: {
  shot: Shot;
  onOpen: () => void;
  onDelete: () => void;
  notify: (text: string, tone?: "info" | "error" | "ok") => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    getShotBlob(shot.id).then((blob) => {
      if (!alive || !blob) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [shot.id]);

  return (
    <GlassPanel className="overflow-hidden">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full"
        aria-label={`Buka gambar ${shot.id} dalam editor`}
      >
        {src ? (
          <img
            src={src}
            alt={`Gambar ${shot.id}`}
            width={shot.width}
            height={shot.height}
            loading="lazy"
            className="aspect-square w-full object-cover"
          />
        ) : (
          <div className="grid aspect-square w-full place-items-center bg-white/5">
            <span className="text-xs text-[var(--color-teks-dim)]">Memuat...</span>
          </div>
        )}
      </button>
      <div className="flex items-center justify-between px-2 py-1.5">
        <span className="text-[11px] tabular-nums text-[var(--color-teks-dim)]">
          {shot.width}×{shot.height}
        </span>
        {confirming ? (
          <span className="flex gap-1">
            <button
              type="button"
              onClick={async () => {
                try {
                  await deleteShot(shot.id);
                } catch {
                  notify("Padam gagal", "error");
                }
                onDelete();
              }}
              className="min-h-8 rounded-lg bg-[var(--color-sinar)] px-2 text-xs font-semibold text-[#1a0b06]"
            >
              Padam
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-8 rounded-lg bg-white/10 px-2 text-xs"
            >
              Batal
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Padam gambar ${shot.id}`}
            className="min-h-8 rounded-lg px-2 text-xs text-[var(--color-teks-dim)] hover:bg-white/10 hover:text-[var(--color-teks)]"
          >
            Padam
          </button>
        )}
      </div>
    </GlassPanel>
  );
}
