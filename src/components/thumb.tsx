/* eslint-disable @next/next/no-img-element */
export function Thumb({ url, kind, name, size = "md" }: { url?: string; kind: string; name: string; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "h-12 w-12" : "aspect-square w-full";
  if (!url) return <div className={`${cls} flex items-center justify-center rounded bg-stone-100 text-xs text-stone-400`}>{kind}</div>;
  if (kind === "video") return <video src={url} className={`${cls} rounded bg-black object-cover`} muted playsInline preload="metadata" />;
  return <img src={url} alt={name} className={`${cls} rounded bg-stone-100 object-cover`} />;
}
