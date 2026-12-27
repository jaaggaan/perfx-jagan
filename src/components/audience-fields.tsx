"use client";
import { useState } from "react";
import { CAMPAIGN_TYPES, type CampaignType } from "@/lib/config";
import { META_INTERESTS } from "@/lib/personas/schema";
import { B2B_INDUSTRIES, B2B_SIZES } from "@/lib/personas/skeleton";
import { SECTORS, SECTOR_KEYS, isSector } from "@/lib/personas/sectors";
import type { Target } from "@/lib/engine/audience";
import { RE_POOL } from "@/lib/personas/re-skeleton";

const pct = (x: number) => Math.round(x * 100);

/** Campaign type sets the default audience mix and repeat views; every value stays editable. */
const B2B_ROLES = ["Founder / owner", "Marketing head / CMO", "Performance marketing manager", "Brand manager", "Business head", "E-commerce / D2C manager", "Sales head"];

function Checks({ title, name, items, chosen }: { title: string; name: string; items: string[]; chosen?: string[] }) {
  return (
    <div className="text-sm">
      <span className="text-xs text-stone-500">{title}</span>
      <div className="flex flex-col gap-1 pt-1">
        {items.map((i) => <label key={i} className="flex items-center gap-1.5 text-xs"><input type="checkbox" name={name} value={i} defaultChecked={chosen?.includes(i)} /> {i}</label>)}
      </div>
    </div>
  );
}

export function AudienceFields({ defaults }: { defaults?: Target }) {
  const d = defaults ?? {};

  const [type, setType] = useState<CampaignType>("prospecting");
  const c = CAMPAIGN_TYPES[type];
  const [mix, setMix] = useState({ cold: pct(c.mix.cold), warm: pct(c.mix.warm), past_buyer: pct(c.mix.past_buyer) });
  const total = mix.cold + mix.warm + mix.past_buyer;

  return (
    <div className="space-y-5">
      <div>
        <span className="label">Campaign type</span>
        <div className="grid gap-2 md:grid-cols-3">
          {(Object.keys(CAMPAIGN_TYPES) as CampaignType[]).map((k) => (
            <label key={k} className="flex cursor-pointer gap-2.5 rounded-2xl border border-line p-3 text-sm transition hover:border-line-strong has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50">
              <input
                type="radio"
                name="campaign_type"
                value={k}
                checked={type === k}
                onChange={() => {
                  setType(k);
                  const m = CAMPAIGN_TYPES[k].mix;
                  setMix({ cold: pct(m.cold), warm: pct(m.warm), past_buyer: pct(m.past_buyer) });
                }}
              />
              <span>
                <span className="font-medium">{CAMPAIGN_TYPES[k].label}</span>
                <span className="block text-xs text-stone-500">{CAMPAIGN_TYPES[k].description}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <span className="label">Audience mix (%)</span>
        <div className="grid grid-cols-3 gap-2 text-sm">
          {([
            ["cold", "Cold (never engaged)"],
            ["warm", "Warm (visited / watched / carted)"],
            ["past_buyer", "Past buyers"],
          ] as const).map(([k, label]) => (
            <label key={k} className="block">
              <span className="text-xs text-stone-500">{label}</span>
              <input
                name={`mix_${k}`}
                type="number"
                min={0}
                max={100}
                value={mix[k]}
                onChange={(e) => setMix({ ...mix, [k]: Math.max(0, Number(e.target.value)) })}
                className="input"
              />
            </label>
          ))}
        </div>
        <p className={`mt-1 text-xs ${total === 100 ? "text-stone-500" : "text-amber-700"}`}>
          {total === 100 ? "" : `Adds up to ${total}%; it will be scaled to 100%. `}
          Repeat views for {c.label.toLowerCase()}: {pct(c.exposures[0])}% see the ad for the first time, {pct(c.exposures[1])}% for the 2nd, {pct(c.exposures[2])}% for the 3rd+ (fatigue applied). Starting guesses, to be replaced by your Meta numbers.
        </p>
      </div>

      <TargetFields defaults={d} note="Filled from your Brand page. Change it for this run only if needed." />
    </div>
  );
}

/** The ideal-customer fields, used on the Brand page and (pre-filled) in the simulation wizard. */
export function TargetFields({ defaults, note }: { defaults?: Target; note?: string }) {
  const d = defaults ?? {};
  const [kind, setKind] = useState<"b2c" | "b2b">(d.customer_type === "b2b" ? "b2b" : "b2c");
  return (
    <div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="label mb-0">Who you&apos;re selling to</span>
          {note ? <span className="text-xs text-faint">{note}</span> : null}
        </div>
        <div className="mt-2 inline-flex rounded-xl border border-line p-1 text-sm">
          {(["b2c", "b2b"] as const).map((k) => (
            <label key={k} className={`cursor-pointer rounded-lg px-3 py-1.5 ${kind === k ? "bg-indigo-600 font-semibold text-ink" : "text-muted hover:text-fg"}`}>
              <input type="radio" name="customer_type" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {k === "b2c" ? "Consumers (B2C)" : "Businesses (B2B)"}
            </label>
          ))}
        </div>
        {d.description ? <input type="hidden" name="icp_description" value={d.description} /> : null}
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <label className="block text-sm"><span className="text-xs text-stone-500">Age from</span><input name="age_min" type="number" min={13} max={80} defaultValue={d.age_min} placeholder="18" className="input" /></label>
          <label className="block text-sm"><span className="text-xs text-stone-500">Age to</span><input name="age_max" type="number" min={13} max={90} defaultValue={d.age_max} placeholder="65" className="input" /></label>
          <div className="text-sm">
            <span className="text-xs text-stone-500">Gender</span>
            <div className="flex gap-3 pt-2">
              <label className="flex items-center gap-1"><input type="checkbox" name="gender" value="F" defaultChecked={d.genders?.includes("F")} /> Women</label>
              <label className="flex items-center gap-1"><input type="checkbox" name="gender" value="M" defaultChecked={d.genders?.includes("M")} /> Men</label>
            </div>
          </div>
          <div className="text-sm">
            <span className="text-xs text-stone-500">City tier</span>
            <div className="flex gap-3 pt-2">
              {["Tier 1", "Tier 2", "Tier 3", "Rural"].map((t) => <label key={t} className="flex items-center gap-1"><input type="checkbox" name="tier" value={t} defaultChecked={d.tiers?.includes(t)} /> {t.replace("Tier ", "T")}</label>)}
            </div>
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {kind === "b2c" ? (
            <label className="block text-sm">
              <span className="text-xs text-stone-500">Industry (which of our real audience pools to use)</span>
              <select
                name="industry_type"
                defaultValue={d.industry === RE_POOL ? RE_POOL : d.sector && isSector(d.sector) ? d.sector : d.sector === "none" ? "none" : "auto"}
                className="input"
              >
                <option value="auto">Auto: detect from the ad</option>
                <option value="none">General consumers: no particular industry</option>
                <option value={RE_POOL}>Real estate: people in the market for property</option>
                {SECTOR_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {SECTORS[k].label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block text-sm">
            <span className="text-xs text-stone-500">Where they live (Meta location; comma-separated, blank = all India)</span>
            <input name="locations" defaultValue={d.locations?.join(", ")} placeholder="e.g. Jharkhand, Bengaluru, UAE, NRI" className="input" />
          </label>
        </div>
        {kind === "b2b" ? (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <Checks title="Role (any of)" name="role" items={B2B_ROLES} chosen={d.roles} />
            <Checks title="Company size by turnover (any of)" name="company_size" items={[...B2B_SIZES]} chosen={d.company_sizes} />
            <Checks title="Industry (any of)" name="industry" items={[...B2B_INDUSTRIES]} chosen={d.industries} />
          </div>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
            <div className="text-sm">
              <span className="text-xs text-stone-500">Interests (Meta categories; any of)</span>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1">
                {META_INTERESTS.map((i) => <label key={i} className="flex items-center gap-1 text-xs"><input type="checkbox" name="interest" value={i} defaultChecked={d.interests?.includes(i)} /> {i}</label>)}
              </div>
            </div>
            <label className="block text-sm"><span className="text-xs text-stone-500">Languages (comma-separated, any of)</span><input name="languages" defaultValue={d.languages?.join(", ")} placeholder="e.g. Hindi, Tamil" className="input" /></label>
            <label className="block text-sm"><span className="text-xs text-stone-500">Min household income (₹/month)</span><input name="income_min" type="number" min={0} step={5000} defaultValue={d.income_min} placeholder="e.g. 50000" className="input" /></label>
          </div>
        )}
        <p className="mt-2 text-xs text-stone-500">PerfX builds an audience of people like your customer from Indian population data and shows them your ads in a simulated feed.</p>
      </div>
  );
}
