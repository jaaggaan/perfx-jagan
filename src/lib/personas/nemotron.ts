/**
 * NVIDIA Nemotron-Personas-India (CC BY 4.0, census-2011-grounded synthetic adults) as life notes for new people.
 * Read through Hugging Face's public rows API, so the 9 GB dataset is never downloaded. Each PerfX skeleton
 * (sampled from our own Meta-audience tables) is paired with a Nemotron person of the same sex, similar age,
 * same state and same urban/rural setting; their hobbies, food, travel and career notes ground the life story.
 * 🔴 Religion and caste are not allowed in PerfX personas: background fields that carry them are never used,
 * and any sentence naming one is dropped from the notes we do use.
 */
import type { Skeleton } from "./skeleton";

export const NEMOTRON_SOURCE = "nvidia/Nemotron-Personas-India";
const ROWS_API = "https://datasets-server.huggingface.co/rows";
const PAGE = 100;
export const NEMOTRON_ROWS = 1_000_000; // en_IN split

export type NemotronRow = {
  uuid: string;
  sex: string;
  age: string | number;
  state: string;
  zone: string;
  district: string;
  occupation: string;
  education_level: string;
  persona: string;
  professional_persona: string;
  sports_persona: string;
  arts_persona: string;
  travel_persona: string;
  culinary_persona: string;
  hobbies_and_interests: string;
  career_goals_and_ambitions: string;
};

/** One page of 100 people from the English split. */
export async function fetchNemotronPage(offset: number): Promise<NemotronRow[]> {
  const url = `${ROWS_API}?dataset=${encodeURIComponent(NEMOTRON_SOURCE)}&config=default&split=en_IN&offset=${offset}&length=${PAGE}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const body = (await res.json()) as { rows: { row: NemotronRow }[] };
      return body.rows.map((r) => r.row);
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1))); // rate limited or index warming up
  }
  throw new Error(`Nemotron rows API failed at offset ${offset}`);
}

const BLOCKED = /\b(hindu|hinduism|muslim|islam|islamic|christian|christianity|sikh|sikhism|jain|jainism|buddhist|buddhism|parsi|zoroastrian|jewish|church|mosque|masjid|temple|gurdwara|caste|brahmin|dalit|kshatriya|vaishya|shudra|scheduled caste|scheduled tribe|obc|namaz|puja|pooja|quran|bible|gita|religio\w*|devout|pilgrimage|qawwali)\b/i;

/** Drops every sentence that names a religion, caste or worship practice. */
export function scrub(text: string | null | undefined) {
  return String(text ?? "")
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s && !BLOCKED.test(s))
    .join(" ")
    .trim();
}

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, "")}…` : t);

/** Short, scrubbed life notes for the build prompt (~250 tokens). The name in them is the dataset's, not ours. */
export function lifeNotes(r: NemotronRow) {
  const parts = [
    ["work", r.professional_persona],
    ["free time", r.hobbies_and_interests],
    ["food", r.culinary_persona],
    ["travel", r.travel_persona],
    ["sport", r.sports_persona],
    ["goals", r.career_goals_and_ambitions],
  ]
    .map(([k, v]) => [k, clip(scrub(v), 220)] as const)
    .filter(([, v]) => v.length > 20);
  return parts.map(([k, v]) => `${k}: ${v}`).join(" | ");
}

const STATE_ALIAS: Record<string, string> = { "NCT of Delhi": "Delhi", "Delhi (NCT)": "Delhi", Orissa: "Odisha", Pondicherry: "Puducherry", Uttaranchal: "Uttarakhand" };
const normState = (s: string) => STATE_ALIAS[s] ?? s;

/**
 * Pool of fetched Nemotron people; `match` hands each skeleton the closest unused person
 * (same sex, same urban/rural, same state if possible, nearest age within 4 years), or null.
 */
export class NemotronPool {
  private rows: NemotronRow[] = [];
  constructor(private used: Set<string>) {}

  add(rows: NemotronRow[]) {
    for (const r of rows) if (!this.used.has(r.uuid) && r.age && r.sex) this.rows.push(r);
  }

  get size() {
    return this.rows.length;
  }

  match(s: Skeleton): NemotronRow | null {
    if (s.tier === "Overseas") return null;
    const sex = s.gender === "F" ? "Female" : "Male";
    const zone = s.tier === "Rural" ? "Rural" : "Urban";
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i];
      if (r.sex !== sex || r.zone !== zone) continue;
      const gap = Math.abs(Number(r.age) - s.age);
      if (gap > 4) continue;
      const score = gap + (normState(r.state) === s.state ? 0 : 10);
      if (score < bestScore) {
        best = i;
        bestScore = score;
        if (score === 0) break;
      }
    }
    if (best < 0) return null;
    const [r] = this.rows.splice(best, 1);
    this.used.add(r.uuid);
    return r;
  }
}
