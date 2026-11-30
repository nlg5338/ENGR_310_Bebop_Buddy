// Note values a student can allow in their solos. Shared by the page and the server.
// `duration` is in whole notes (how abcjs reports it); `abc` is the length suffix with L:1/8.

export type NoteValue = {
  label: string;
  symbol: string;
  duration: number;
  abc: string;
};

export const NOTE_VALUES = {
  whole: { label: "Whole", symbol: "𝅝", duration: 1, abc: "8" },
  half: { label: "Half", symbol: "𝅗𝅥", duration: 0.5, abc: "4" },
  "dotted-half": { label: "Dotted half", symbol: "𝅗𝅥.", duration: 0.75, abc: "6" },
  quarter: { label: "Quarter", symbol: "𝅘𝅥", duration: 0.25, abc: "2" },
  "dotted-quarter": { label: "Dotted quarter", symbol: "𝅘𝅥.", duration: 0.375, abc: "3" },
  eighth: { label: "Eighth", symbol: "𝅘𝅥𝅮", duration: 0.125, abc: "(no number)" },
  "dotted-eighth": { label: "Dotted eighth", symbol: "𝅘𝅥𝅮.", duration: 0.1875, abc: "3/2" },
  sixteenth: { label: "Sixteenth", symbol: "𝅘𝅥𝅯", duration: 0.0625, abc: "/2" },
  "dotted-sixteenth": { label: "Dotted sixteenth", symbol: "𝅘𝅥𝅯.", duration: 0.09375, abc: "3/4" },
} as const satisfies Record<string, NoteValue>;

export type NoteValueId = keyof typeof NOTE_VALUES;

/** Which note values are allowed, plus whether eighth-note triplets are. */
export type RhythmRules = { values: NoteValueId[]; triplets: boolean };

const ALL_VALUES = Object.keys(NOTE_VALUES) as NoteValueId[];

export const DEFAULT_RHYTHM: RhythmRules = { values: ALL_VALUES, triplets: true };

// Picking a level in the Solo studio switches the toggles to its template.
// Users can still change individual toggles afterwards.
export const LEVEL_RHYTHM: Record<"beginner" | "intermediate" | "advanced", RhythmRules> = {
  beginner: { values: ["whole", "half", "quarter"], triplets: false },
  intermediate: {
    values: ["whole", "half", "dotted-half", "quarter", "dotted-quarter", "eighth"],
    triplets: false,
  },
  advanced: DEFAULT_RHYTHM,
};

/** True when the rules are exactly a level's template (in any order). */
export function matchesTemplate(rules: RhythmRules, template: RhythmRules): boolean {
  return (
    rules.triplets === template.triplets &&
    rules.values.length === template.values.length &&
    template.values.every((id) => rules.values.includes(id))
  );
}

/** Keeps known, usable values; falls back to everything if none are left. */
export function cleanRhythm(value: unknown): RhythmRules {
  const v = value as Partial<RhythmRules> | null;
  const values = Array.isArray(v?.values)
    ? ALL_VALUES.filter((id) => (v.values as unknown[]).includes(id))
    : DEFAULT_RHYTHM.values;
  return {
    values: values.length > 0 ? values : DEFAULT_RHYTHM.values,
    triplets: typeof v?.triplets === "boolean" ? v.triplets : true,
  };
}

/** True when nothing is restricted, so the prompt doesn't need to mention it. */
export function isUnrestricted(rules: RhythmRules): boolean {
  return rules.triplets && ALL_VALUES.every((id) => rules.values.includes(id));
}

/** The note value with this length (in whole notes), if it's one of ours. */
export function noteValueFor(duration: number): NoteValueId | undefined {
  return (Object.keys(NOTE_VALUES) as NoteValueId[]).find(
    (id) => Math.abs(NOTE_VALUES[id].duration - duration) < 1e-6,
  );
}
