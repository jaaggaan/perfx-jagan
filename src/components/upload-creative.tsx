"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createCreative } from "@/app/actions/creative";

export function UploadCreative({ brandId }: { brandId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    const kind = String(fd.get("kind")) as "image" | "video" | "carousel";
    const common = {
      description: String(fd.get("description") ?? ""),
      headline: String(fd.get("headline") ?? ""),
      primary_text: String(fd.get("primary_text") ?? ""),
      offer: String(fd.get("offer") ?? ""),
      language: String(fd.get("language") ?? ""),
    };
    try {
      const supabase = createClient();
      if (!files.length) throw new Error("Choose at least one file");
      for (const file of files) {
        const safe = file.name.replace(/[^\w.-]+/g, "_");
        const path = `${brandId}/${crypto.randomUUID()}-${safe}`;
        const { error: upErr } = await supabase.storage.from("creatives").upload(path, file, { contentType: file.type });
        if (upErr) throw upErr;
        const name = files.length === 1 && fd.get("name") ? String(fd.get("name")) : file.name.replace(/\.[^.]+$/, "");
        await createCreative({ name, kind, file_path: path, ...common });
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-ink hover:bg-indigo-700">
        Upload creatives
      </button>
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <form onSubmit={onSubmit} className="w-full max-w-lg space-y-3 rounded-2xl border border-white/10 bg-panel p-6 shadow-2xl">
        <h2 className="text-base font-semibold">Upload creatives</h2>
        <input type="file" name="files" multiple accept="image/*,video/*" className="text-sm" />
        <p className="text-xs text-stone-500">
          Name each file exactly like the ad name in Meta so past results link automatically. With one file you can set the name below.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label><span className="label">Name (single file)</span><input name="name" className="input" /></label>
          <label>
            <span className="label">Kind</span>
            <select name="kind" className="input">
              <option value="image">Image</option>
              <option value="video">Video / Reel</option>
              <option value="carousel">Carousel</option>
            </select>
          </label>
        </div>
        <label className="block">
          <span className="label">What the ad shows (needed for videos)</span>
          <textarea name="description" rows={2} className="input" placeholder="First 3 seconds, who is on screen, text shown, product, offer…" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label><span className="label">Headline</span><input name="headline" className="input" /></label>
          <label><span className="label">Offer</span><input name="offer" className="input" placeholder="e.g. 20% off, free gift" /></label>
          <label><span className="label">Language</span><input name="language" className="input" placeholder="Hinglish" /></label>
          <label><span className="label">Caption / primary text</span><input name="primary_text" className="input" /></label>
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="rounded-md px-3 py-2 text-sm text-stone-600">Cancel</button>
          <button disabled={busy} className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-ink disabled:opacity-50">
            {busy ? "Uploading and tagging…" : "Upload"}
          </button>
        </div>
      </form>
    </div>
  );
}
