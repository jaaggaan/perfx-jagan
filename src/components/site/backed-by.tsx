// "Backed by Digimuse" strip for the public home page.
// Logos are the brands Digimuse has worked with, copied from the digimuse-website repo (public/assets/logos) into public/clients.
// Shown as solid white (filter) so every logo is one colour; logos with solid backgrounds
// (Epic Hospitality, Prajna, Croma, Monocle Group) are left out because they render as white blocks,
// and Pentagon Press, DAMAC, Surf, FOMO, Trikala, Miri Homes, Reliance, Sheltons because their source
// files are noisy or too small to read. Add them back once clean transparent files exist.
// Wording says the team has worked with these brands; it must not imply they use PerfX.

const LOGO_BASE = "/clients/";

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
  ["The Haus", "the-haus.webp"],
  ["Sneha Fresh Chicken", "sneha.webp"],
  ["DLF", "dlf.webp"],
  ["Purplle", "purplle.svg"],
  ["Wint Wealth", "wint-wealth.svg"],
  ["Renee", "renee.webp"],
  ["BlazeMaster", "blazemaster.webp"],
  ["Umego", "umego.webp"],
  ["Wellme Pipes", "wellme-pipes.webp"],
  ["Soulbite", "soulbite.webp"],
  ["Wellness Chaupaal", "wellness-chaupaal.webp"],
  ["AMS BridgeBlue", "ams-bridgeblue.webp"],
];

function Row({ items, reverse = false, hidden = false }: { items: typeof LOGOS; reverse?: boolean; hidden?: boolean }) {
  // The list is rendered twice so the -50% marquee loops seamlessly.
  const loop = [...items, ...items];
  return (
    <div className="flex w-max gap-3 motion-safe:animate-[marquee_60s_linear_infinite] hover:[animation-play-state:paused]" style={reverse ? { animationDirection: "reverse" } : undefined} aria-hidden={hidden || undefined}>
      {loop.map(([name, file], k) => (
        <div key={`${file}-${k}`} className="flex h-20 w-48 shrink-0 items-center justify-center rounded-xl border border-line bg-white px-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- external static logos; next/image would need remotePatterns */}
          <img src={LOGO_BASE + file} alt={k < items.length && !hidden ? name : ""} loading="lazy" decoding="async" className="max-h-12 max-w-full object-contain opacity-75 brightness-0" />
        </div>
      ))}
    </div>
  );
}

export function BackedByDigimuse() {
  const half = Math.ceil(LOGOS.length / 2);
  return (
    <section id="backed-by" className="mx-auto max-w-6xl px-5 py-14" aria-labelledby="backed-by-title">
      <div className="flex flex-col items-center text-center">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#006b5f]">Backed by</span>
        <h2 id="backed-by-title" className="mt-1.5">
          <a href="https://www.digimuse.in" target="_blank" rel="noopener noreferrer" className="block transition-opacity hover:opacity-80">
            {/* eslint-disable-next-line @next/next/no-img-element -- static SVG wordmark */}
            <img src="/brand/digimuse-logo-white.svg" alt="Digimuse" width={174} height={50} className="h-10 w-auto brightness-0 md:h-[50px]" />
          </a>
        </h2>
        <p className="mt-4 max-w-xl text-[14.5px] text-muted">Brand experience of Digimuse across 100+ brands in India and globally.</p>
      </div>
      <div className="relative mt-8 flex flex-col gap-3 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
        <Row items={LOGOS.slice(0, half)} />
        <Row items={LOGOS.slice(half)} reverse />
      </div>
    </section>
  );
}
