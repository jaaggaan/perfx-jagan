"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/home", label: "Home" },
  { href: "/discovery", label: "Discovery" },
  { href: "/simulations", label: "Simulations" },
  { href: "/creative", label: "Ad Creative" },
  { href: "/deploy", label: "Deploy" },
  { href: "/ledger", label: "Ledger" },
  { href: "/brand", label: "Brand" },
  { href: "/settings", label: "Settings" },
];

export function SideNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const tabs = isAdmin ? [...TABS, { href: "/admin", label: "Admin" }] : TABS;
  return (
    <nav className="flex flex-col gap-0.5">
      {tabs.map((t) => {
        const active = path === t.href || path.startsWith(t.href + "/");
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`rounded-md px-3 py-2 text-sm ${active ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-200/60"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BrandSelect({
  options,
  current,
  action,
}: {
  options: { value: string; label: string }[];
  current: string;
  action: (formData: FormData) => void | Promise<void>;
}) {
  return (
    <form action={action}>
      <select
        name="brand"
        defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </form>
  );
}
