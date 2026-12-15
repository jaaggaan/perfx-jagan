"use client";

import DitherVeil from "./DitherVeil";

// Dithered hero image from the PerfX dashboard design.
export default function HeroVeil() {
  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-2xl" style={{ minHeight: 360 }}>
      <DitherVeil
        src="https://images.unsplash.com/photo-1737071371043-761e02b1ef95?q=80&w=1400&auto=format&fit=crop"
        pattern="floyd"
        pixelSize={2}
        inkColor="#120f17"
        paperColor="#f4f1ea"
        revealRadius={200}
        softness={0.6}
        linger={1}
      />
    </div>
  );
}
