// "Backed by Digimuse" strip for the public home page.
// Logos are the brands Digimuse has worked with, served from digimuse.in (same list as its "Brand experience" section).
// Shown as solid white (filter) so every logo is one colour; logos with solid backgrounds
// (Epic Hospitality, Prajna, Croma, Monocle Group) are left out because they render as white blocks.
// Wording says the team has worked with these brands; it must not imply they use PerfX.

const LOGO_BASE = "https://www.digimuse.in/assets/logos/";

const LOGOS: [name: string, file: string][] = [
  ["Amazon", "amazon.webp"],
  ["Godrej", "godrej.webp"],
  ["Schneider Electric", "schneider-electric.webp"],
  ["Emaar", "emaar.webp"],
  ["MuscleBlaze", "muscleblaze.webp"],
  ["Sattva", "sattva.png"],
  ["Rapido", "rapido.webp"],
  ["Casagrand", "casagrand.webp"],
  ["City Centre", "city-centre.webp"],
  ["Migrate World", "migrate-world.webp"],
  ["Surf", "surf.webp"],
  ["The Haus", "the-haus.webp"],
  ["Miri Homes", "miri-homes.webp"],
  ["Sneha Fresh Chicken", "sneha.webp"],
  ["Sheltons", "sheltons.webp"],
  ["Reliance", "reliance.webp"],
  ["DLF", "dlf.webp"],
  ["DAMAC", "damac.webp"],
  ["Purplle", "purplle.svg"],
  ["Wint Wealth", "wint-wealth.svg"],
  ["Renee", "renee.webp"],
  ["BlazeMaster", "blazemaster.webp"],
  ["Umego", "umego.webp"],
  ["FOMO", "fomo.webp"],
  ["Trikala", "trikala.webp"],
  ["Wellme Pipes", "wellme-pipes.webp"],
  ["Soulbite", "soulbite.webp"],
  ["Wellness Chaupaal", "wellness-chaupaal.webp"],
  ["Pentagon Press", "pentagon-press.webp"],
  ["AMS BridgeBlue", "ams-bridgeblue.webp"],
];

function Row({ items, reverse = false, hidden = false }: { items: typeof LOGOS; reverse?: boolean; hidden?: boolean }) {
  // The list is rendered twice so the -50% marquee loops seamlessly.
  const loop = [...items, ...items];
  return (
    <div className="flex w-max gap-3 motion-safe:animate-[marquee_60s_linear_infinite] hover:[animation-play-state:paused]" style={reverse ? { animationDirection: "reverse" } : undefined} aria-hidden={hidden || undefined}>
      {loop.map(([name, file], k) => (
        <div key={`${file}-${k}`} className="flex h-16 w-40 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.03] px-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- external static logos; next/image would need remotePatterns */}
          <img src={LOGO_BASE + file} alt={k < items.length && !hidden ? name : ""} loading="lazy" decoding="async" className="max-h-10 max-w-full object-contain brightness-0 invert" />
        </div>
      ))}
    </div>
  );
}

export function BackedByDigimuse() {
  const half = Math.ceil(LOGOS.length / 2);
  return (
    <section id="backed-by" className="mx-auto max-w-6xl px-5 py-14" aria-labelledby="backed-by-title">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#b6f36a]">Backed by</span>
        <h2 id="backed-by-title" className="text-2xl font-semibold tracking-[-0.02em] md:text-[32px]">
          <a href="https://www.digimuse.in" target="_blank" rel="noopener noreferrer" className="hover:underline">
            Digimuse
          </a>
        </h2>
        <p className="max-w-xl text-[14.5px] text-muted">Built by the team behind 100+ brands across India and globally.</p>
      </div>
      <div className="relative mt-8 flex flex-col gap-3 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
        <Row items={LOGOS.slice(0, half)} />
        <Row items={LOGOS.slice(half)} reverse />
      </div>
    </section>
  );
}
