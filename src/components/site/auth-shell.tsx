import Link from "next/link";
import type { ReactNode } from "react";
import { PeopleGlobe } from "@/components/site/people-globe";
import { CursorNetwork } from "@/components/site/cursor-network";
import { ThemeToggle, type Theme } from "@/components/theme-toggle";
import { Wordmark } from "@/components/site/site-chrome";

/** Split layout for login and sign-up: product stage on the left, form on the right. */
export function AuthShell({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-wrap overflow-hidden bg-ground">
      <section data-theme="dark" className="relative min-h-[380px] flex-[1_1_560px] overflow-hidden bg-[#07080c] text-fg">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(800px_600px_at_50%_45%,rgba(139,123,255,0.22),transparent_65%),radial-gradient(500px_400px_at_20%_90%,rgba(61,220,255,0.16),transparent_60%)]" aria-hidden="true" />
        <PeopleGlobe className="absolute inset-x-[4%] bottom-[22%] top-[4%]" />
        <div className="absolute inset-x-10 bottom-10 flex flex-col gap-3 md:inset-x-12 md:bottom-12">
          <span className="text-[13px] uppercase tracking-[0.1em] text-cyan-ink">Know before you spend</span>
          <p className="max-w-[540px] text-3xl font-semibold leading-[1.08] tracking-[-0.025em] md:text-[40px]">Test your ads on a simulated Indian audience before a rupee goes live.</p>
        </div>
      </section>
      <section className="flex flex-[1_1_480px] flex-col border-l border-line bg-sidebar px-6 py-8 backdrop-blur-2xl">
        <div className="mx-auto flex w-full max-w-[400px] items-center gap-3">
          <Wordmark />
          <span className="ml-auto">
            <ThemeToggle initial={theme} compact />
          </span>
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 items-center py-10">
          <div className="w-full">{children}</div>
        </div>
        <div className="mx-auto w-full max-w-[400px] text-[13px] text-stone-500">
          <Link href="/" className="hover:text-fg">
            ← Back to the site
          </Link>
        </div>
      </section>
      <CursorNetwork />
    </main>
  );
}
