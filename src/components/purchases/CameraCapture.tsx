"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, X } from "lucide-react";
import { Button, Notice } from "@/components/ui";

export interface CapturedPhoto {
  blob: Blob;
  url: string;
  takenAt: Date;
}

const MAX_WIDTH = 1600;
const MAX_FILE_AGE_MS = 10 * 60 * 1000; // រូបពី input ត្រូវតែថតក្នុង ១០ នាទី

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82));
}

function drawScaled(src: CanvasImageSource, w: number, h: number) {
  const scale = Math.min(1, MAX_WIDTH / w);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * ថតរូបវិក្កយបត្រផ្ទាល់ពីកាមេរ៉ាក្រោយ (getUserMedia) — មិនមានជម្រើសរើសពី Gallery។
 * Fallback: <input capture="environment"> + ពិនិត្យថារូបថ្មី (lastModified ≤ ១០ នាទី)។
 */
export function CameraCapture({ value, onChange }: { value: CapturedPhoto | null; onChange: (p: CapturedPhoto | null) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => stopStream, []);

  useEffect(() => {
    if (open && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [open]);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      fileRef.current?.click();
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      setOpen(true);
    } catch {
      setError("មិនអាចបើកកាមេរ៉ាបាន — សូមអនុញ្ញាតឱ្យប្រើកាមេរ៉ា ឬចុច «កាមេរ៉ាប្រព័ន្ធ»");
    }
  }

  function close() {
    stopStream();
    setOpen(false);
  }

  async function snap() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const blob = await canvasToJpeg(drawScaled(v, v.videoWidth, v.videoHeight));
    close();
    if (!blob) return setError("ថតរូបមិនបាន សូមព្យាយាមម្តងទៀត");
    replace({ blob, url: URL.createObjectURL(blob), takenAt: new Date() });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (Date.now() - file.lastModified > MAX_FILE_AGE_MS) {
      setError("រូបនេះចាស់ពេក — ត្រូវថតវិក្កយបត្រថ្មីពីកាមេរ៉ាប៉ុណ្ណោះ");
      return;
    }
    let blob: Blob = file;
    try {
      const bmp = await createImageBitmap(file);
      blob = (await canvasToJpeg(drawScaled(bmp, bmp.width, bmp.height))) ?? file;
    } catch {
      /* ប្រើឯកសារដើម */
    }
    replace({ blob, url: URL.createObjectURL(blob), takenAt: new Date(file.lastModified) });
  }

  function replace(p: CapturedPhoto | null) {
    if (value) URL.revokeObjectURL(value.url);
    setError(null);
    onChange(p);
  }

  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative overflow-hidden rounded-xl ring-1 ring-stone-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.url} alt="រូបវិក្កយបត្រ" className="max-h-80 w-full bg-stone-900 object-contain" />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-3 text-xs text-white">
            <span>ថតម៉ោង {value.takenAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
            <Button type="button" variant="secondary" className="min-h-9 py-1" onClick={start}>
              <RotateCcw className="h-4 w-4" /> ថតម្តងទៀត
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-300 bg-brand-50/50 px-4 py-8 text-brand-800 transition hover:bg-brand-50"
        >
          <Camera className="h-8 w-8" />
          <span className="font-semibold">ថតរូបវិក្កយបត្រ</span>
          <span className="text-xs text-brand-700/70">ត្រូវថតផ្ទាល់ — មិនអាចរើសរូបចាស់បានទេ</span>
        </button>
      )}

      <button type="button" onClick={() => fileRef.current?.click()} className="text-xs text-stone-500 underline">
        កាមេរ៉ាមិនដំណើរការ? ប្រើកាមេរ៉ាប្រព័ន្ធ
      </button>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />

      {error && <Notice tone="error">{error}</Notice>}

      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black">
          <video ref={videoRef} playsInline muted className="min-h-0 flex-1 object-contain" />
          <div className="pb-safe flex items-center justify-between px-6 py-5">
            <button type="button" onClick={close} className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-white" aria-label="បិទ">
              <X className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={snap}
              aria-label="ថត"
              className="h-[72px] w-[72px] rounded-full border-4 border-white bg-white/90 ring-4 ring-white/30 active:scale-95"
            />
            <span className="w-12" />
          </div>
        </div>
      )}
    </div>
  );
}
