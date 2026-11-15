import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { SideNav, BrandSelect } from "@/components/nav";
import { switchBrand } from "@/app/actions/workspace";
import { ROLES } from "@/lib/config";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  if (!ctx.workspace) redirect("/welcome");

  const options = [
    ...ctx.brands.map((b) => ({ value: `${ctx.workspace!.id}:${b.id}`, label: b.name })),
    { value: `${ctx.workspace.id}:new`, label: "+ Add a brand" },
  ];
  const current = ctx.brand ? `${ctx.workspace.id}:${ctx.brand.id}` : `${ctx.workspace.id}:new`;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col gap-5 border-r border-stone-200 bg-stone-100/70 p-4 print:hidden">
        <div>
          <div className="text-lg font-semibold tracking-tight">PerfX</div>
          <div className="text-xs text-stone-500">{ctx.workspace.name}</div>
        </div>
        <div>
          <div className="label">Brand</div>
          <BrandSelect options={options} current={current} action={switchBrand} />
        </div>
        <SideNav isAdmin={ctx.isAdmin} />
        <div className="mt-auto space-y-2 text-xs text-stone-500">
          <div className="rounded-md bg-amber-50 px-2 py-1.5 text-amber-800">Pre-V0 · test audience only</div>
          <div className="truncate">{ctx.email}</div>
          <div>{ROLES[ctx.workspace.role]}</div>
          <form action="/auth/signout" method="post">
            <button className="text-stone-600 underline">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-8 print:px-0 print:py-0">{children}</main>
    </div>
  );
}
