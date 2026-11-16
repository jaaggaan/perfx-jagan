import { createClient } from "@/lib/supabase/server";
import { SiteFooter, SiteHeader } from "@/components/site/site-chrome";
import { Reveal } from "@/components/site/reveal";
import { CursorNetwork } from "@/components/site/cursor-network";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <div data-theme="dark" className="relative min-h-screen bg-[#05060a] text-fg [&_h1]:text-balance [&_h2]:text-balance [&_h3]:text-balance [&_p]:text-pretty">
      <div className="aurora" aria-hidden="true" />
      <div className="relative z-10">
        <SiteHeader signedIn={!!user} />
        <main>{children}</main>
        <SiteFooter />
      </div>
      <Reveal />
      <CursorNetwork />
    </div>
  );
}
