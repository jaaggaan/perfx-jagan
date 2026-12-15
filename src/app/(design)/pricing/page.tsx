import type { Metadata } from "next";
import PricingSection from "@/components/perfx/PricingSection";

export const metadata: Metadata = { title: "Pricing · PerfX", description: "Early-access plans for Indian brands and agencies." };

// Pricing page in the PerfX design (opened from the landing's Pricing button in a new tab).
export default function PricingPage() {
  return (
    <main className="relative">
      <a href="/" className="absolute left-6 top-6 z-10 text-[14px] text-[#DBE0EB]/70 hover:text-[#DBE0EB]">
        ← Back to home
      </a>
      <PricingSection />
    </main>
  );
}
