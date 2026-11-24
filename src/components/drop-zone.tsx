"use client";
import { useEffect, useRef, useState } from "react";

/** B18 (24 Nov 2026): one drop zone for every creative upload (Ad Creative modal + Brand → Competitors). */
export const ACCEPTED = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "video/mp4": "video",
  "video/quicktime": "video",
} as const;
const EXT: Record<string, keyof typeof ACCEPTED> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" };
/** No app-level limit existed before B18, so this is the Supabase Storage default per file (50 MB). */
export const MAX_MB = 50;

export type Kind = "image" | "video" | "carousel";
export type PickedFile = { id: string; file: File; name: string; kind: Kind; url: string };

function typeOf(f: File): keyof typeof ACCEPTED | null {
  if (f.type in ACCEPTED) return f.type as keyof typeof ACCEPTED;
  return EXT[f.name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}

export function DropZone({ files, onChange, disabled }: { files: PickedFile[]; onChange: (f: PickedFile[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const latest = useRef(files);
  useEffect(() => { latest.current = files; }, [files]);
  // Free preview URLs when the modal closes
  useEffect(() => () => latest.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  function add(list: FileList | null) {
    if (!list?.length) return;
    const ok: PickedFile[] = [];
    const bad: string[] = [];
    for (const file of Array.from(list)) {
      const t = typeOf(file);
      if (!t) bad.push(`${file.name}: not a supported type (JPG, PNG, WEBP, MP4, MOV)`);
      else if (file.size > MAX_MB * 1024 * 1024) bad.push(`${file.name}: too big (${(file.size / 1048576).toFixed(0)} MB, max ${MAX_MB} MB)`);
      else ok.push({ id: crypto.randomUUID(), file, name: file.name.replace(/\.[^.]+$/, ""), kind: ACCEPTED[t], url: URL.createObjectURL(file) });
    }
    setErrors(bad);
    if (ok.length) onChange([...files, ...ok]);
  }

  function update(id: string, patch: Partial<PickedFile>) {
    onChange(files.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }
  function remove(id: string) {
    const f = files.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    onChange(files.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) add(e.dataTransfer.files); }}
        className={`rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${over ? "border-violet bg-violet/10" : "border-line hover:border-line-strong"}`}
      >
        <p className="text-sm">
          Drag images or videos here, or{" "}
          <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="btn-primary ml-1 inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50">
            Upload from computer
          </button>
        </p>
        <p className="mt-2 text-xs text-faint">JPG, PNG, WEBP, MP4, MOV · up to {MAX_MB} MB each · select several at once</p>
        <input ref={input} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>
      {errors.length ? (
        <ul role="alert" className="space-y-0.5 text-xs text-red-400">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
      ) : null}
      {files.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 p-2">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black/40">
                {f.kind === "video" || f.file.type.startsWith("video/") ? (
                  <video src={`${f.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.url} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <input value={f.name} onChange={(e) => update(f.id, { name: e.target.value })} aria-label="Ad name" className="input h-9 w-full text-sm" />
              </div>
              <div className="w-32 shrink-0">
              <select value={f.kind} onChange={(e) => update(f.id, { kind: e.target.value as Kind })} aria-label="Kind" className="input h-9 w-full text-sm">
                <option value="image">Image</option>
                <option value="video">Video</option>
                <option value="carousel">Carousel</option>
              </select>
              </div>
              <button type="button" onClick={() => remove(f.id)} disabled={disabled} aria-label={`Remove ${f.name}`} className="h-9 w-9 shrink-0 rounded-lg text-lg text-muted hover:bg-white/5 hover:text-fg">×</button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
