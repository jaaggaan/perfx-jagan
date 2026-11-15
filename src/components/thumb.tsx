/* eslint-disable @next/next/no-img-element */
export function Thumb({ url, kind, name, size = "md" }: { url?: string; kind: string; name: string; size?: "sm" | "md" | "tall" }) {
  const cls = size === "sm" ? "h-12 w-12 rounded-lg" : size === "tall" ? "aspect-[4/5] w-full rounded-xl" : "aspect-square w-full rounded-xl";
  if (!url)
    return (
      <div className={`${cls} flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-indigo-50 to-stone-100 text-[11px] text-faint`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          {kind === "video" ? <path d="M8 5v14l11-7z" /> : <><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>}
        </svg>
        {size === "sm" ? null : <span className="capitalize">{kind}</span>}
      </div>
    );
  if (kind === "video") return <video src={url} className={`${cls} bg-black object-cover`} muted playsInline preload="metadata" aria-label={name} />;
  return <img src={url} alt={name} className={`${cls} bg-stone-100 object-cover`} />;
}
