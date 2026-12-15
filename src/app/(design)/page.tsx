import type { Metadata } from "next";
import PerfxLanding from "@/components/perfx/Landing";

export const metadata: Metadata = {
  title: "PerfX · Predict ad performance before you spend",
  description: "Synthetic Indian consumers built from India's own data. Test creatives, offers and language on your exact buyer. Fund only the winners.",
};

export default function SiteHome() {
  return <PerfxLanding />;
}
