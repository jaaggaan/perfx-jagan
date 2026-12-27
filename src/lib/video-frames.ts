"use client";
import { createClient } from "@/lib/supabase/client";

/**
 * Moments we capture from every video (seconds): the first three seconds decide the scroll, then middle and last.
 * 17 Dec 2026: 1s and 2s added (7 frames sent, up from 6) so the ad reader sees how the opening changes.
 */
export const FRAME_SECONDS = [0, 0.5, 1, 2, 3] as const;
const WIDTH = 540; // enough to read on-screen text, small enough to keep each AI call cheap
const MOTION_W = 48;
const MOTION_H = 27;
/** Mean grey-level change (0–255) between two samples: at or above CUT is a scene cut, at or above MOVE is movement. */
export const CUT = 40;
export const MOVE = 6;

export type UploadedFrame = { path: string; sec: number };
export type MotionSample = { t: number; diff: number };

/**
 * Plain-words motion note from the samples (pure, no browser needed). First three seconds are grouped into runs
 * (still / moving / cut); the whole video gives the number of scene cuts and the average shot length.
 */
export function summariseMotion(samples: MotionSample[], duration: number): string {
  if (samples.length < 2 || !(duration > 0)) return "";
  const label = (d: number) => (d >= CUT ? "cut" : d >= MOVE ? "moving" : "still");
  const segs: { from: number; to: number; l: string }[] = [];
  for (const s of samples.filter((x) => x.t > 0 && x.t <= 3.001)) {
    const l = label(s.diff);
    const last = segs[segs.length - 1];
    if (last && last.l === l && l !== "cut") last.to = s.t;
    else segs.push({ from: s.t, to: s.t, l });
  }
  const early = segs.map((s) => (s.l === "cut" ? `cut at ${s.from}s` : `${s.l} from ${s.from}s to ${s.to}s`)).join("; ");
  const cuts = samples.filter((s) => s.t > 0 && s.diff >= CUT).map((s) => s.t);
  const shot = duration / (cuts.length + 1);
  const list = cuts.length ? ` (at ${cuts.slice(0, 8).map((t) => `${t}s`).join(", ")}${cuts.length > 8 ? ", …" : ""})` : "";
  return `Motion measured from the video itself: first 3 seconds: ${early || "no measurable change"}. Scene cuts in the whole video: ${cuts.length}${list}; average shot about ${shot.toFixed(1)}s over ${duration.toFixed(1)}s.`;
}

function seek(video: HTMLVideoElement, t: number) {
  return new Promise<void>((resolve, reject) => {
    // Already there: seeking to the current time fires no "seeked" event, so don't wait for one
    if (Math.abs(video.currentTime - t) < 0.01 && video.readyState >= 2) return resolve();
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.addEventListener("error", () => reject(new Error("Could not read this video")), { once: true });
    video.currentTime = t;
  });
}

/** Motion samples: every 0.25s for the first 3 seconds, then evenly, at most ~120 samples in all. */
function motionTimes(dur: number) {
  const early = Array.from({ length: 12 }, (_, i) => (i + 1) * 0.25);
  const step = Math.max(0.25, (dur - 3) / 120);
  const rest: number[] = [];
  for (let t = 3.25; t < dur - 0.05; t += step) rest.push(Math.round(t * 100) / 100);
  return [...early, ...rest];
}

/**
 * Pulls key frames and measures motion in the browser (no server video tools, no AI). Returns the JPEG frames with
 * their timestamps, and a plain-words motion note for the ad reader.
 */
export async function extractFrames(src: File | string): Promise<{ frames: { sec: number; blob: Blob }[]; motion: string }> {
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
    const frameTimes = [...FRAME_SECONDS.filter((t) => t < Math.max(dur - 0.05, 0.01)), dur / 2, Math.max(0, dur - 0.1)]
      .map((t) => Math.round(t * 10) / 10)
      .filter((t, i, xs) => xs.indexOf(t) === i);
    const mTimes = motionTimes(dur);
    const frameSet = new Set(frameTimes);
    const mSet = new Set(mTimes);
    const all = [...new Set([...frameTimes, ...mTimes])].sort((a, b) => a - b);

    const scale = WIDTH / (video.videoWidth || WIDTH);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((video.videoWidth || WIDTH) * Math.min(1, scale));
    canvas.height = Math.round((video.videoHeight || WIDTH) * Math.min(1, scale));
    const ctx = canvas.getContext("2d");
    const small = document.createElement("canvas");
    small.width = MOTION_W;
    small.height = MOTION_H;
    const sctx = small.getContext("2d", { willReadFrequently: true });
    if (!ctx || !sctx) throw new Error("Canvas not available");

    const out: { sec: number; blob: Blob }[] = [];
    const samples: MotionSample[] = [];
    let prev: Float32Array | null = null;
    for (const t of all) {
      await seek(video, t);
      if (frameSet.has(t)) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
        if (blob) out.push({ sec: t, blob });
      }
      if (mSet.has(t)) {
        sctx.drawImage(video, 0, 0, MOTION_W, MOTION_H);
        const px = sctx.getImageData(0, 0, MOTION_W, MOTION_H).data;
        const grey = new Float32Array(MOTION_W * MOTION_H);
        for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
        let diff = 0;
        if (prev) for (let i = 0; i < grey.length; i++) diff += Math.abs(grey[i] - prev[i]);
        samples.push({ t, diff: prev ? diff / grey.length : 0 });
        prev = grey;
      }
    }
    return { frames: out, motion: summariseMotion(samples, dur) };
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
}

/** Extracts frames and uploads them to the brand's folder in the private creatives bucket. */
export async function uploadFrames(brandId: string, src: File | string): Promise<{ frames: UploadedFrame[]; motion: string }> {
  const { frames, motion } = await extractFrames(src);
  const supabase = createClient();
  const id = crypto.randomUUID();
  const out: UploadedFrame[] = [];
  for (const f of frames) {
    const path = `${brandId}/frames/${id}-${String(f.sec).replace(".", "_")}s.jpg`;
    const { error } = await supabase.storage.from("creatives").upload(path, f.blob, { contentType: "image/jpeg" });
    if (!error) out.push({ path, sec: f.sec });
  }
  return { frames: out, motion };
}
