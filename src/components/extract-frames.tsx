"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setCreativeFrames } from "@/app/actions/creative";
import { uploadFrames } from "@/lib/video-frames";

/** For videos uploaded before frames existed: read key frames from the stored video, save them, re-tag. */
export function ExtractFramesButton({ creativeId, brandId, videoUrl, hasFrames }: { creativeId: string; brandId: string; videoUrl: string; hasFrames: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setError(null);
    try {
      const { frames, motion } = await uploadFrames(brandId, videoUrl);
      if (!frames.length) throw new Error("No frames could be read from this video");
      await setCreativeFrames({ id: creativeId, frames, motion });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-1">
      <button type="button" onClick={run} disabled={busy} className="h-9 rounded-xl border border-line px-3 text-[13px] font-medium hover:border-line-strong disabled:opacity-50">
        {busy ? "Reading frames…" : hasFrames ? "Re-read key frames" : "Read key frames"}
      </button>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
