"use client";

import { useEffect, useRef, useState } from "react";
import { ShinyText } from "@/components/reactbits/ShinyText";
import { Segmented } from "@/components/ui/Segmented";
import { applyExposureAuto, applyTorch, applyZoom, grabFrame, readCaps, type CameraCaps } from "@/lib/camera";

export type LightMode = "auto" | "off" | "on";

type Props = {
  onCapture: (blob: Blob, width: number, height: number) => void;
  notify: (text: string, tone?: "info" | "error" | "ok") => void;
};

const PRESETS = [1, 2, 5, 10];

export function CameraView({ onCapture, notify }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const animRef = useRef<number | null>(null);
  const zoomRef = useRef(1);
  const targetRef = useRef(1);
  const hwRef = useRef(false);

  const [status, setStatus] = useState<"starting" | "live" | "denied" | "error">("starting");
  const [errMsg, setErrMsg] = useState("");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [caps, setCaps] = useState<CameraCaps>({ zoom: null, torch: false, exposure: false });
  const [maxZoom, setMaxZoom] = useState(10);
  const [zoomDisplay, setZoomDisplay] = useState(1);
  const [cssZoom, setCssZoom] = useState(1);
  const [light, setLight] = useState<LightMode>("auto");
  const [saving, setSaving] = useState(false);

  async function startCamera(mode: "environment" | "user") {
    setStatus("starting");
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 3840 }, height: { ideal: 2160 } },
        audio: false,
      });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      const c = readCaps(track);
      setCaps(c);
      const max = c.zoom ? Math.min(10, c.zoom.max) : 10;
      setMaxZoom(max);
      targetRef.current = 1;
      zoomRef.current = 1;
      setZoomDisplay(1);
      setCssZoom(1);
      hwRef.current = Boolean(c.zoom);
      setStatus("live");
    } catch (err) {
      const e = err as DOMException;
      if (e?.name === "NotAllowedError") {
        setStatus("denied");
        setErrMsg("Kebenaran kamera ditolak. Benarkan akses kamera dalam tetapan browser, kemudian cuba lagi.");
      } else {
        setStatus("error");
        setErrMsg(e?.message || "Kamera tidak dapat dimulakan pada peranti ini.");
      }
    }
  }

  function stopCamera() {
    if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    animRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    trackRef.current = null;
  }

  useEffect(() => {
    startCamera(facing);
    return stopCamera;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing]);

  useEffect(() => {
    let last = -1;
    const tick = () => {
      const cur = zoomRef.current;
      const target = targetRef.current;
      const next = Math.abs(target - cur) < 0.01 ? target : cur + (target - cur) * 0.14;
      if (next !== cur) {
        zoomRef.current = next;
        if (hwRef.current) applyZoom(trackRef.current, next);
        else setCssZoom(next);
      }
      const shown = Math.round(next * 10) / 10;
      if (shown !== last) {
        last = shown;
        setZoomDisplay(shown);
      }
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || status !== "live") return;
    if (light === "on") {
      if (!caps.torch) notify("Lampu kilat tidak disokong kamera ini", "error");
      else applyTorch(track, true).then((ok) => !ok && notify("Lampu kilat gagal dihidupkan", "error"));
    } else if (caps.torch) {
      applyTorch(track, false);
    }
    if (light === "auto") {
      if (!caps.exposure) notify("Mod Auto guna pengiraan pendedahan lalai kamera", "info");
      else applyExposureAuto(track);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light, status]);

  function setZoomTarget(v: number) {
    targetRef.current = Math.min(maxZoom, Math.max(1, Math.round(v * 10) / 10));
  }

  async function capture() {
    if (status !== "live" || saving) return;
    setSaving(true);
    try {
      const video = videoRef.current;
      if (!video) throw new Error("Video belum sedia");
      const frame = await grabFrame(video, hwRef.current ? 1 : zoomRef.current);
      if (!frame) throw new Error("Bingkai tidak dapat ditangkap");
      onCapture(frame.blob, frame.width, frame.height);
      notify("Gambar disimpan ke galeri", "ok");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Kamera" className="relative flex h-full flex-col">
      <div className="relative mx-auto w-full max-w-3xl flex-1 overflow-hidden rounded-b-[1.75rem]">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="h-full w-full bg-black object-cover transition-transform duration-100"
          style={hwRef.current ? undefined : { transform: `scale(${cssZoom})` }}
        />

        {status === "starting" && (
          <div className="absolute inset-0 grid place-items-center bg-black/60">
            <p className="kaca px-5 py-3 text-sm" role="status">
              Memulakan kamera...
            </p>
          </div>
        )}

        {(status === "denied" || status === "error") && (
          <div className="absolute inset-0 grid place-items-center bg-black/70 px-6">
            <div className="kaca-cair kaca max-w-sm p-5 text-center">
              <h2 className="text-lg font-semibold">
                {status === "denied" ? "Akses kamera ditolak" : "Kamera bermasalah"}
              </h2>
              <p className="mt-2 text-sm text-[var(--color-teks-dim)]">{errMsg}</p>
              <button
                type="button"
                onClick={() => startCamera(facing)}
                className="mt-4 min-h-11 rounded-xl bg-[var(--color-sinar)] px-5 font-semibold text-[#1a0b06] hover:bg-[var(--color-sinar-dim)]"
              >
                Cuba lagi
              </button>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-4">
          <span className="kaca pointer-events-auto px-3 py-1.5 text-xs font-semibold">
            <ShinyText>MeraSmooth Camera Plus</ShinyText>
          </span>
          <span className="kaca pointer-events-auto px-3 py-1.5 text-xs tabular-nums" aria-live="polite">
            {zoomDisplay.toFixed(1)}x {hwRef.current ? "" : "digital"}
          </span>
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl space-y-3 p-4 pb-2">
        <div className="flex items-center gap-3">
          <div className="kaca min-h-11 flex-1 px-3 py-1">
            <label htmlFor="zoom-slider" className="sr-only">
              Aras zum, 1 hingga {maxZoom.toFixed(0)} kali
            </label>
            <input
              id="zoom-slider"
              key={`${facing}-${maxZoom}`}
              type="range"
              min={1}
              max={maxZoom}
              step={0.1}
              defaultValue={1}
              onChange={(e) => setZoomTarget(Number(e.target.value))}
              className="h-8 w-full accent-[var(--color-sinar)]"
            />
          </div>
          <div className="flex gap-1.5">
            {PRESETS.filter((p) => p <= maxZoom).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setZoomTarget(p)}
                className="kaca min-h-11 min-w-11 px-2.5 text-sm font-semibold tabular-nums hover:bg-white/15"
              >
                {p}x
              </button>
            ))}
          </div>
        </div>

        <Segmented<LightMode>
          label="Mod pencahayaan"
          value={light}
          onChange={setLight}
          options={[
            { value: "auto", label: "Auto" },
            { value: "off", label: "Off" },
            { value: "on", label: "On" },
          ]}
        />

        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
            disabled={status !== "live"}
            className="kaca min-h-12 rounded-2xl px-4 text-sm font-medium hover:bg-white/15 disabled:opacity-40"
          >
            Tukar kamera
          </button>

          <button
            type="button"
            onClick={capture}
            disabled={status !== "live" || saving}
            aria-label="Rakam gambar"
            className="grid h-18 w-18 place-items-center rounded-full border-4 border-white/70 bg-[var(--color-sinar)] shadow-lg transition-transform active:scale-90 disabled:opacity-50"
          >
            <span className="h-12 w-12 rounded-full bg-[var(--color-sinar)] ring-2 ring-[#1a0b06]/30" />
          </button>

          <span className="kaca min-h-12 rounded-2xl px-4 py-3 text-xs text-[var(--color-teks-dim)]">
            {caps.torch ? "Kilat sedia" : "Tiada kilat"}
          </span>
        </div>
      </div>
    </section>
  );
}
