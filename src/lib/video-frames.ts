"use client";
import { createClient } from "@/lib/supabase/client";

/** Moments we capture from every video (seconds). The first three cover the scroll decision; then middle and last. */
export const FRAME_SECONDS = [0, 0.5, 1.5, 3] as const;
const WIDTH = 540; // enough to read on-screen text, small enough to keep each AI call cheap

export type UploadedFrame = { path: string; sec: number };

function seek(video: HTMLVideoElement, t: number) {
  return new Promise<void>((resolve, reject) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.addEventListener("error", () => reject(new Error("Could not read this video")), { once: true });
    video.currentTime = t;
  });
}

/**
 * Pulls key frames (0s, 0.5s, 1.5s, 3s, middle, last) out of a video in the browser — no server video tools needed —
 * and returns them as JPEG blobs with their timestamps.
 */
export async function extractFrames(src: File | string): Promise<{ sec: number; blob: Blob }[]> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener("loadeddata", () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error("Could not read this video")), { once: true });
    });
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    const times = [...FRAME_SECONDS.filter((t) => t < Math.max(dur - 0.05, 0.01)), dur / 2, Math.max(0, dur - 0.1)]
      .map((t) => Math.round(t * 10) / 10)
      .filter((t, i, xs) => xs.indexOf(t) === i)
      .sort((a, b) => a - b);
    const scale = WIDTH / (video.videoWidth || WIDTH);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((video.videoWidth || WIDTH) * Math.min(1, scale));
    canvas.height = Math.round((video.videoHeight || WIDTH) * Math.min(1, scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not available");
    const out: { sec: number; blob: Blob }[] = [];
    for (const t of times) {
      await seek(video, t);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
      if (blob) out.push({ sec: t, blob });
    }
    return out;
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
}

/** Extracts frames and uploads them to the brand's folder in the private creatives bucket. */
export async function uploadFrames(brandId: string, src: File | string): Promise<UploadedFrame[]> {
  const frames = await extractFrames(src);
  const supabase = createClient();
  const id = crypto.randomUUID();
  const out: UploadedFrame[] = [];
  for (const f of frames) {
    const path = `${brandId}/frames/${id}-${String(f.sec).replace(".", "_")}s.jpg`;
    const { error } = await supabase.storage.from("creatives").upload(path, f.blob, { contentType: "image/jpeg" });
    if (!error) out.push({ path, sec: f.sec });
  }
  return out;
}
