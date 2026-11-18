import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The audience SEES the ad (founder, 18 Nov 2026): images are sent as images, videos as key frames
 * (0s, 0.5s, 1.5s, 3s, middle, last) extracted in the browser at upload. Text-only description is the
 * fallback when there is no file (e.g. Score API options, or a video uploaded before frames existed).
 */

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];
/** Claude's per-image limit is 5 MB; stay under it. */
const MAX_BYTES = 4_500_000;
/** Most frames sent per video (keeps cost per persona call bounded). */
const MAX_FRAMES = 6;

export type Frame = { path: string; sec: number };
export type CreativeMedia = { blocks: Anthropic.ContentBlockParam[]; note: string | null; transcript: string | null };

type CreativeRow = { id: string; kind: string; file_path: string | null; frames?: Frame[] | null; transcript?: string | null };

function mediaType(file: Blob, path: string): ImageType | null {
  const t = file.type as ImageType;
  if (IMAGE_TYPES.includes(t)) return t;
  const ext = path.toLowerCase().split(".").pop();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return null;
}

async function imageBlock(path: string): Promise<Anthropic.ImageBlockParam | null> {
  const { data: file } = await createAdminClient().storage.from("creatives").download(path);
  if (!file || file.size > MAX_BYTES) return null;
  const type = mediaType(file, path);
  if (!type) return null;
  return { type: "image", source: { type: "base64", media_type: type, data: Buffer.from(await file.arrayBuffer()).toString("base64") } };
}

/** Builds the image blocks for one creative. Never throws: on any problem it returns no blocks (text fallback). */
export async function loadCreativeMedia(c: CreativeRow): Promise<CreativeMedia> {
  const transcript = c.transcript?.trim() || null;
  try {
    if ((c.kind === "image" || c.kind === "carousel") && c.file_path) {
      const b = await imageBlock(c.file_path);
      return { blocks: b ? [b] : [], note: b ? "The ad image is attached above." : null, transcript };
    }
    if (c.kind === "video") {
      const frames = (Array.isArray(c.frames) ? c.frames : []).slice(0, MAX_FRAMES);
      const blocks: Anthropic.ContentBlockParam[] = [];
      const secs: number[] = [];
      for (const f of frames) {
        const b = await imageBlock(f.path);
        if (!b) continue;
        blocks.push({ type: "text", text: `Frame at ${f.sec}s:` }, b);
        secs.push(f.sec);
      }
      if (blocks.length)
        return {
          blocks,
          note: `This is a video. Key frames are attached above (${secs.map((s) => `${s}s`).join(", ")}); the first frames are what they see in the first 1.5–3 seconds while scrolling.`,
          transcript,
        };
    }
  } catch {
    // fall through to text-only
  }
  return { blocks: [], note: null, transcript };
}

/** Loads media for several creatives at once (one storage read per file, shared by every persona call in a step). */
export async function loadMediaFor(creativeIds: string[]) {
  const out = new Map<string, CreativeMedia>();
  const ids = [...new Set(creativeIds.filter(Boolean))];
  if (!ids.length) return out;
  const { data } = await createAdminClient().from("creatives").select("*").in("id", ids);
  await Promise.all(((data ?? []) as CreativeRow[]).map(async (c) => out.set(c.id, await loadCreativeMedia(c))));
  return out;
}
