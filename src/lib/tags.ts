/**
 * Ad tag list v1 (founder, 18 Nov 2026). Locked before the back-test so every ad is described the same way.
 * Values are plain strings (Discovery groups past results by them). Keep old keys (hook, format, angle, offer,
 * language, faces, on_screen_text, cta) so earlier tags still work.
 */
export const TAG_LIST_VERSION = "tags-1.0";

export type TagField = { key: string; label: string; group: string; values: string };

export const TAG_FIELDS: TagField[] = [
  // Hook (first 1.5–3 seconds)
  { key: "hook", label: "Hook", group: "Hook", values: "the opening hook in a few words" },
  { key: "first_frame", label: "First frame shows", group: "Hook", values: "face | product | text | scene | mixed" },
  { key: "motion", label: "Motion in first second", group: "Hook", values: "yes | no" },
  { key: "pattern_break", label: "Pattern break", group: "Hook", values: "yes | no (something unexpected that stops the scroll)" },
  // Visual
  { key: "focal_points", label: "Focal points", group: "Visual", values: "1 | 2 | 3+" },
  { key: "contrast", label: "Colour contrast", group: "Visual", values: "low | medium | high" },
  { key: "clutter", label: "Clutter", group: "Visual", values: "low | medium | high" },
  { key: "product_early", label: "Product visible by 1.5s", group: "Visual", values: "yes | no" },
  { key: "faces", label: "People", group: "Visual", values: "none | face-to-camera | people | creator" },
  { key: "people_age", label: "People's age band", group: "Visual", values: "none | under 25 | 25-40 | 40+ | mixed" },
  { key: "setting", label: "Setting", group: "Visual", values: "metro | small town | home | studio | outdoor | none" },
  // Text on screen
  { key: "on_screen_text", label: "On-screen text", group: "Text", values: "main text visible, or none" },
  { key: "headline_words", label: "Headline words", group: "Text", values: "number of words in the biggest on-screen line" },
  { key: "readable_small", label: "Readable on a small phone", group: "Text", values: "yes | no" },
  { key: "captions", label: "Captions", group: "Text", values: "yes | no" },
  // Message
  { key: "angle", label: "Angle", group: "Message", values: "price | quality | trust | convenience | problem_solution | aspiration | social_proof | festive | emotion | status | other" },
  { key: "offer", label: "Offer", group: "Message", values: "none | % off | flat ₹ off | free gift | BOGO | COD | free delivery | other" },
  { key: "price_shown", label: "Price shown", group: "Message", values: "the ₹ price shown, or none" },
  { key: "proof", label: "Proof / trust", group: "Message", values: "none | reviews | rating | ugc | founder | expert | made in india | cod/returns" },
  // Language
  { key: "language", label: "Language", group: "Language", values: "English | Hindi | Hinglish | <regional> | none" },
  { key: "tone", label: "Tone", group: "Language", values: "casual | premium | urgent | funny | emotional | informative" },
  // Format
  { key: "format", label: "Format", group: "Format", values: "static | reel | carousel | ugc | demo | testimonial | other" },
  { key: "length_sec", label: "Length (sec)", group: "Format", values: "video length in seconds, or none for static" },
  { key: "aspect", label: "Aspect ratio", group: "Format", values: "9:16 | 4:5 | 1:1 | 16:9" },
  { key: "sound_needed", label: "Needs sound", group: "Format", values: "yes | no" },
  // CTA
  { key: "cta", label: "CTA", group: "CTA", values: "call to action, or none" },
  { key: "cta_position", label: "CTA position", group: "CTA", values: "early | end | throughout | none" },
  { key: "urgency", label: "Urgency", group: "CTA", values: "yes | no" },
  // Brand
  { key: "logo_timing", label: "Logo timing", group: "Brand", values: "first 1.5s | later | none" },
];

export const TAG_KEYS = TAG_FIELDS.map((f) => f.key);

/** Tags with a fixed list of values (B19 miss patterns). Free-text tags like the hook line are left out. */
export const CATEGORICAL_TAG_KEYS = TAG_FIELDS.filter((f) => f.values.includes("|") && !["hook", "headline_words", "length_sec"].includes(f.key)).map((f) => f.key);
export const TAG_LABEL: Record<string, string> = Object.fromEntries(TAG_FIELDS.map((f) => [f.key, f.label]));
