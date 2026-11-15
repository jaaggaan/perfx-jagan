import { createClient } from "@/lib/supabase/server";
import { getTheme } from "@/lib/theme";
import { SiteFooter, SiteHeader } from "@/components/site/site-chrome";
import { Reveal } from "@/components/site/reveal";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <div className="relative min-h-screen bg-ground">
      <div className="aurora" aria-hidden="true" />
      <div className="relative z-10">
        <SiteHeader signedIn={!!user} theme={await getTheme()} />
        <main>{children}</main>
        <SiteFooter />
      </div>
      <Reveal />
    </div>
  );
}
