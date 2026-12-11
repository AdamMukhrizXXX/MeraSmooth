"use client";

import { useEffect, useState } from "react";

export type ToastMsg = { id: number; text: string; tone: "info" | "error" | "ok" };

let nextId = 1;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  function push(text: string, tone: ToastMsg["tone"] = "info") {
    const id = nextId++;
    setToasts((t) => [...t, { id, text, tone }]);
  }

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => setToasts((t) => t.slice(1)), 3800);
    return () => clearTimeout(timer);
  }, [toasts]);

  return { toasts, push };
}

export function ToastStack({ toasts }: { toasts: ToastMsg[] }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-3">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`kaca-cair kaca max-w-sm px-4 py-2.5 text-sm ${
            t.tone === "error" ? "border-[#ff8f76]/60 text-[#ffd9cf]" : t.tone === "ok" ? "text-[#d9ffe9]" : ""
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
