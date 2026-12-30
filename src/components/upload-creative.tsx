"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createCreative } from "@/app/actions/creative";
import { addCompetitorInline } from "@/app/actions/competitors";
import { uploadFrames, type UploadedFrame } from "@/lib/video-frames";
import { DropZone, type PickedFile } from "@/components/drop-zone";

type CompetitorOpt = { id: string; name: string };
const NEW = "__new__";

export function UploadCreative({
  brandId,
  competitors = [],
  competitorId,
  canAddCompetitor = false,
  lockCompetitor = false,
  triggerLabel = "Upload creatives",
  triggerClassName = "btn-primary inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold",
}: {
  brandId: string;
  competitors?: CompetitorOpt[];
  competitorId?: string;
  /** Only roles that can edit the brand can add a competitor (B18). */
  canAddCompetitor?: boolean;
  /** Brand → Competitors → "Upload their ads": the owner is fixed to that competitor. */
  lockCompetitor?: boolean;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [comps, setComps] = useState(competitors);
  const preset = comps.some((c) => c.id === competitorId) ? competitorId! : "";
  const [open, setOpen] = useState(Boolean(preset) && !lockCompetitor);
  const [owner, setOwner] = useState(preset);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  // Inline "+ Add new competitor"
  const [adding, setAdding] = useState(false);
  const [nc, setNc] = useState({ name: "", instagram: "", website: "" });
  const [ncErr, setNcErr] = useState<string | null>(null);
  const [ncBusy, setNcBusy] = useState(false);

  const isComp = Boolean(owner);
  const ownerName = comps.find((c) => c.id === owner)?.name;

  function close() {
    setOpen(false);
    setFiles([]);
    setError(null);
    setAdding(false);
    if (!lockCompetitor) setOwner(preset);
  }

  async function saveCompetitor() {
    setNcBusy(true);
    setNcErr(null);
    try {
      const res = await addCompetitorInline(nc);
      if ("error" in res && res.error) return setNcErr(res.error);
      if ("competitor" in res && res.competitor) {
        setComps((c) => [...c, res.competitor!]);
        setOwner(res.competitor.id);
        setAdding(false);
        setNc({ name: "", instagram: "", website: "" });
      }
    } catch (e) {
      setNcErr(e instanceof Error ? e.message : String(e));
    } finally {
      setNcBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (adding) return setError("Save or cancel the new competitor first.");
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const common = {
      description: String(fd.get("description") ?? ""),
      headline: String(fd.get("headline") ?? ""),
      primary_text: String(fd.get("primary_text") ?? ""),
      offer: String(fd.get("offer") ?? ""),
      language: String(fd.get("language") ?? ""),
      transcript: String(fd.get("transcript") ?? ""),
      competitor_id: owner || undefined,
      source_url: owner ? String(fd.get("source_url") ?? "") : undefined,
    };
    try {
      if (!files.length) throw new Error("Add at least one file.");
      if (files.some((f) => !f.name.trim())) throw new Error("Every file needs a name.");
      const supabase = createClient();
      for (const [i, f] of files.entries()) {
        // Videos: pull key frames in the browser so the audience sees the first seconds, not just a description
        let frames: UploadedFrame[] = [];
        let motion = "";
        const isVideo = f.kind === "video";
        if (isVideo) {
          setStatus(`Reading key frames (${i + 1}/${files.length})…`);
          const read = await uploadFrames(brandId, f.file).catch(() => ({ frames: [] as UploadedFrame[], motion: "" }));
          frames = read.frames;
          motion = read.motion;
        }
        setStatus(`Uploading and tagging (${i + 1}/${files.length})…`);
        const safe = f.file.name.replace(/[^\w.-]+/g, "_");
        const path = `${brandId}/${crypto.randomUUID()}-${safe}`;
        const { error: upErr } = await supabase.storage.from("creatives").upload(path, f.file, { contentType: f.file.type || undefined });
        if (upErr) throw upErr;
        await createCreative({ name: f.name.trim(), kind: f.kind, file_path: path, frames, motion, ...common });
      }
      setFiles([]);
      close();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={triggerClassName}>
        {triggerLabel}
      </button>
    );

  const details = (
    <>
      <label className="block">
        <span className="label">What the ad shows (optional)</span>
        <textarea name="description" rows={2} className="input" placeholder="Optional: the audience sees the image, or key frames of a video (0s, 0.5s, 1.5s, 3s, middle, end)." />
      </label>
      <label className="block">
        <span className="label">Spoken words / voiceover (videos, optional)</span>
        <textarea name="transcript" rows={2} className="input" placeholder="What is said in the video, if anything. Most people scroll with sound off." />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label><span className="label">Headline</span><input name="headline" className="input" /></label>
        <label><span className="label">Caption / primary text</span><input name="primary_text" className="input" /></label>
        <label><span className="label">Language</span><input name="language" className="input" placeholder="Hinglish" /></label>
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <form onSubmit={onSubmit} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-line bg-panel p-6 text-left shadow-2xl">
        <h2 className="text-base font-semibold">{lockCompetitor && ownerName ? `Upload ${ownerName}'s ads` : "Upload creatives"}</h2>

        {!lockCompetitor && (comps.length || canAddCompetitor) ? (
          <label className="block">
            <span className="label">Whose ads are these?</span>
            <select
              value={adding ? NEW : owner}
              onChange={(e) => {
                if (e.target.value === NEW) { setAdding(true); setNcErr(null); }
                else { setAdding(false); setOwner(e.target.value); }
              }}
              className="input"
            >
              <option value="">Our brand&apos;s ads</option>
              {comps.map((c) => <option key={c.id} value={c.id}>Competitor: {c.name}</option>)}
              {canAddCompetitor ? <option value={NEW}>+ Add new competitor</option> : null}
            </select>
          </label>
        ) : null}

        {adding ? (
          <div className="space-y-3 rounded-xl border border-violet/40 bg-violet/5 p-3">
            <p className="text-xs text-muted">New competitor. You can set how well-known they are and edit details later in Brand → Competitors.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label><span className="label">Name *</span><input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} maxLength={80} className="input" placeholder="e.g. Mamaearth" autoFocus /></label>
              <label><span className="label">Instagram</span><input value={nc.instagram} onChange={(e) => setNc({ ...nc, instagram: e.target.value })} className="input" placeholder="@handle" /></label>
              <label><span className="label">Website</span><input value={nc.website} onChange={(e) => setNc({ ...nc, website: e.target.value })} className="input" placeholder="brand.com" /></label>
            </div>
            {ncErr ? <p className="text-xs text-red-400">{ncErr}</p> : null}
            <div className="flex gap-2">
              <button type="button" disabled={ncBusy || !nc.name.trim()} onClick={saveCompetitor} className="btn-primary h-9 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50">
                {ncBusy ? "Saving…" : "Save competitor"}
              </button>
              <button type="button" onClick={() => { setAdding(false); setNcErr(null); }} className="h-9 rounded-lg px-3 text-[13px] text-muted hover:bg-white/5">Cancel</button>
            </div>
          </div>
        ) : null}

        {isComp && !adding ? (
          <p className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-xs">
            Screenshot or download their ad from Meta&apos;s Ad Library, then upload it here. It is kept private and used only for testing.
          </p>
        ) : null}

        <DropZone files={files} onChange={setFiles} disabled={busy} />
        {!isComp ? (
          <p className="text-xs text-faint">Name each file exactly like the ad name in Meta so past results link automatically.</p>
        ) : null}

        {isComp ? (
          <>
            <label className="block"><span className="label">Ad Library link (optional, for your records)</span><input name="source_url" className="input" placeholder="https://www.facebook.com/ads/library/?id=…" /></label>
            <label className="block"><span className="label">Offer</span><input name="offer" className="input" placeholder="e.g. 20% off, free gift" /></label>
            <details className="rounded-xl border border-line px-3 py-2">
              <summary className="cursor-pointer text-sm text-muted">More details (optional)</summary>
              <div className="mt-3 space-y-3">{details}</div>
            </details>
          </>
        ) : (
          <>
            <label className="block"><span className="label">Offer</span><input name="offer" className="input" placeholder="e.g. 20% off, free gift" /></label>
            {details}
          </>
        )}

        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} disabled={busy} className="h-10 rounded-xl px-4 text-sm text-muted hover:bg-white/5">Cancel</button>
          <button disabled={busy || !files.length} className="btn-primary h-10 rounded-xl px-4 text-sm font-semibold disabled:opacity-50">
            {busy ? status ?? "Uploading and tagging…" : files.length > 1 ? `Upload ${files.length} files` : "Upload"}
          </button>
        </div>
      </form>
    </div>
  );
}
