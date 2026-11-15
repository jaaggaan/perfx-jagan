"use client";
import { useState } from "react";
import { CAMPAIGN_TYPES, type CampaignType } from "@/lib/config";
import { META_INTERESTS } from "@/lib/personas/schema";

const pct = (x: number) => Math.round(x * 100);

/** Campaign type sets the default audience mix and repeat views; every value stays editable. */
export function AudienceFields() {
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

      <div>
        <span className="label">Target audience</span>
        <div className="grid gap-3 md:grid-cols-4">
          <label className="block text-sm"><span className="text-xs text-stone-500">Age from</span><input name="age_min" type="number" min={13} max={80} placeholder="18" className="input" /></label>
          <label className="block text-sm"><span className="text-xs text-stone-500">Age to</span><input name="age_max" type="number" min={13} max={90} placeholder="65" className="input" /></label>
          <div className="text-sm">
            <span className="text-xs text-stone-500">Gender</span>
            <div className="flex gap-3 pt-2">
              <label className="flex items-center gap-1"><input type="checkbox" name="gender" value="F" /> Women</label>
              <label className="flex items-center gap-1"><input type="checkbox" name="gender" value="M" /> Men</label>
            </div>
          </div>
          <div className="text-sm">
            <span className="text-xs text-stone-500">City tier</span>
            <div className="flex gap-3 pt-2">
              {["Tier 1", "Tier 2", "Tier 3"].map((t) => <label key={t} className="flex items-center gap-1"><input type="checkbox" name="tier" value={t} /> {t.replace("Tier ", "T")}</label>)}
            </div>
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <div className="text-sm">
            <span className="text-xs text-stone-500">Interests (Meta categories; any of)</span>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1">
              {META_INTERESTS.map((i) => <label key={i} className="flex items-center gap-1 text-xs"><input type="checkbox" name="interest" value={i} /> {i}</label>)}
            </div>
          </div>
          <label className="block text-sm"><span className="text-xs text-stone-500">Languages (comma-separated, any of)</span><input name="languages" placeholder="e.g. Hindi, Tamil" className="input" /></label>
          <label className="block text-sm"><span className="text-xs text-stone-500">Min household income (₹/month)</span><input name="income_min" type="number" min={0} step={5000} placeholder="e.g. 50000" className="input" /></label>
        </div>
        <p className="mt-1 text-xs text-stone-500">Leave blank for everyone. If we have too few people for a narrow audience, we add more before the run starts.</p>
      </div>
    </div>
  );
}
