import "server-only";
import { graph } from "./graph";

/** Ad accounts and Pages the connected Meta user can use. Errors return empty lists. */
export async function listAccountsAndPages(token: string) {
  const [acc, pages] = await Promise.all([
    graph<{ data: { id: string; name: string; currency?: string; account_status?: number }[] }>("me/adaccounts", token, { params: { fields: "name,currency,account_status", limit: 100 } }).catch(() => ({ data: [] })),
    graph<{ data: { id: string; name: string }[] }>("me/accounts", token, { params: { fields: "name", limit: 100 } }).catch(() => ({ data: [] })),
  ]);
  return { accounts: acc.data ?? [], pages: pages.data ?? [] };
}

/** Lead forms on the brand's Page and pixels on its ad account, for the launch form. */
export async function listLaunchAssets(token: string, pageId: string | null, adAccountId: string | null) {
  const [forms, pixels] = await Promise.all([
    pageId ? graph<{ data: { id: string; name: string; status?: string }[] }>(`${pageId}/leadgen_forms`, token, { params: { fields: "name,status", limit: 50 } }).catch(() => ({ data: [] })) : { data: [] },
    adAccountId ? graph<{ data: { id: string; name: string }[] }>(`${adAccountId}/adspixels`, token, { params: { fields: "name", limit: 50 } }).catch(() => ({ data: [] })) : { data: [] },
  ]);
  return { forms: (forms.data ?? []).filter((f) => !f.status || f.status === "ACTIVE"), pixels: pixels.data ?? [] };
}
