import Link from "next/link";
import { PerfXWordmark } from "@/components/wordmark";

const NAV = [
  { href: "/#how", label: "Engine" },
  { href: "/#india", label: "Audience intelligence" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center" aria-label="PerfX home">
      <PerfXWordmark height={40} />
    </Link>
  );
}

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[#05060a]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Wordmark />
        <nav className="hidden items-center gap-6 text-[14px] text-muted md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-fg">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/early-access"
            className="hidden items-center gap-1.5 rounded-full border border-[#a99cff]/50 px-3 py-1.5 text-[13px] font-medium text-[#c9c1ff] transition hover:border-[#a99cff] hover:bg-[#a99cff]/10 hover:text-fg sm:inline-flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#b6f36a]" aria-hidden="true" />
            Early access
          </Link>
          {signedIn ? (
            <Link href="/home" className="btn-primary rounded-xl px-4 py-2 text-[14px] font-semibold">
              Open PerfX
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden rounded-xl px-3 py-2 text-[14px] font-medium hover:bg-stone-100 sm:block">
                Log in
              </Link>
              <Link href="/signup" className="btn-primary rounded-xl px-4 py-2 text-[14px] font-semibold">
                Request access
              </Link>
            </>
          )}
          <details className="relative md:hidden">
            <summary className="list-none rounded-xl border border-line px-3 py-2 text-[14px] [&::-webkit-details-marker]:hidden">Menu</summary>
            <div className="glass absolute right-0 mt-2 flex w-56 flex-col rounded-2xl p-2 text-[14px]">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 hover:bg-stone-100">
                  {n.label}
                </Link>
              ))}
              <Link href="/early-access" className="rounded-lg px-3 py-2 font-medium text-[#c9c1ff] hover:bg-stone-100">
                Early access
              </Link>
              {signedIn ? null : (
                <Link href="/login" className="rounded-lg px-3 py-2 hover:bg-stone-100">
                  Log in
                </Link>
              )}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

const FOOTER = [
  { title: "Product", links: [["Engine", "/#how"], ["Audience intelligence", "/#india"], ["Accuracy", "/#proof"], ["Budget", "/#savings"]] },
  { title: "Company", links: [["About", "/about"], ["Pricing", "/pricing"], ["Contact", "/contact"]] },
  { title: "Resources", links: [["Privacy and data", "/privacy"]] },
  { title: "Get started", links: [["Early access", "/early-access"], ["Request access", "/signup"], ["Log in", "/login"], ["Book a demo", "/contact"]] },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="flex flex-col gap-3">
          <Wordmark />
          <p className="max-w-xs text-[14px] leading-relaxed text-muted">Know which ad wins before you spend. Tested on a simulated Indian audience, checked against real results.</p>
        </div>
        {FOOTER.map((col) => (
          <div key={col.title} className="flex flex-col gap-2.5 text-[14px]">
            <span className="eyebrow">{col.title}</span>
            {col.links.map(([label, href]) => (
              <Link key={label} href={href} className="text-muted hover:text-fg">
                {label}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-5 text-[12px] text-faint">
          <span>© {new Date().getFullYear()} PerfX</span>
          <span>Invite-only early access. Predictions are estimates, shown with their confidence.</span>
          <Link href="/privacy" className="ml-auto hover:text-fg">
            Privacy
          </Link>
        </div>
      </div>
    </footer>
  );
}

/** Section wrapper with an eyebrow, a title and a lede. */
export function Section({ id, eyebrow, title, lede, children, className = "" }: { id?: string; eyebrow?: string; title: React.ReactNode; lede?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`mx-auto max-w-6xl scroll-mt-20 px-5 py-20 ${className}`}>
      <div data-reveal className="flex max-w-2xl flex-col gap-3">
        {eyebrow ? <span className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#3ddcff]">{eyebrow}</span> : null}
        <h2 className="text-3xl font-semibold leading-[1.1] tracking-[-0.025em] md:text-[40px]">{title}</h2>
        {lede ? <p className="text-[16px] leading-relaxed text-muted">{lede}</p> : null}
      </div>
      {children ? <div className="mt-10">{children}</div> : null}
    </section>
  );
}
