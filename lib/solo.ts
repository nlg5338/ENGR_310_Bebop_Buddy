import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import abcjs from "abcjs";
import { z } from "zod";
import { beamEighthNotes } from "./beaming.ts";
import { DRUM_KIT, INSTRUMENTS, type InstrumentId } from "./instruments.ts";
import { abcjsPitchToMidi, midiName, midiToAbc } from "./pitch.ts";
import { isUnrestricted, NOTE_VALUES, noteValueFor, type RhythmRules } from "./rhythm.ts";
import { SUGGESTIONS, type SuggestionId } from "./suggestions.ts";
import type { Analysis } from "./music";

// Change this one line to switch models (e.g. "claude-sonnet-5-5" to halve the cost).
export const SOLO_MODEL = "claude-opus-5-5";

export const LEVELS = {
  beginner: "Simple, singable phrases: mostly chord tones, land on guide tones (3rds and 7ths) on beat 1, leave space with rests.",
  intermediate: "Mix longer notes with eighth-note lines, add chromatic approach notes and passing tones, connect guide tones smoothly between chords.",
  advanced: "Flowing bebop eighth-note lines with enclosures, chromatic passing tones, an occasional triplet, and phrases that cross bar lines.",
} as const;

const DRUM_LEVELS: Record<Level, string> = {
  beginner: "Keep steady time on the ride cymbal with hi-hat (foot) on 2 and 4, and add simple snare and kick answers, with one short fill at the end.",
  intermediate: "Mix time-keeping with short fills on snare and toms, place kick and snare accents to mark where the chords change, and use an occasional triplet.",
  advanced: "A melodic solo that moves around the kit: phrases that cross bar lines, triplet fills across the toms, syncopated kick and snare figures, and a crash to mark the top of the form.",
};

export type Level = keyof typeof LEVELS;

const SoloSchema = z.object({
  abc_body: z
    .string()
    .describe("Only the ABC note lines (no X:, M:, L:, K: header lines). One bar per chord bar, separated by |, ending with |]."),
  explanation: z.string().describe("2–4 sentences on what the solo does over these changes."),
  practice_tips: z.array(z.string()).describe("2–3 short, specific practice tips for this solo."),
});

export type Solo = z.infer<typeof SoloSchema> & { abc: string };

const SYSTEM_PROMPT = `You are Bebop Buddy, a friendly jazz improvisation teacher. You write short original example solos for students and explain them in plain, encouraging language.

Write the solo in ABC notation with these fixed settings, which the app adds as the header: M:4/4, L:1/8 (so a plain note is an eighth note, "2" is a quarter, "4" is a half, "8" is a whole), K:C (no key signature: write every sharp or flat with ^ or _ and use = for naturals; accidentals last until the end of the bar).

Rules for the ABC:
- Exactly one bar of music per bar of chords, in order, and every bar must add up to exactly 4 beats (8 eighth-note units). Count carefully. A triplet (3abc takes the time of 2 eighth notes.
- Put each chord symbol in double quotes right before the first note of the beat where that chord starts, e.g. "Dm7"d2 f2 "G7"B2 d2.
- Use only notes, rests (z), ties (-), triplets, and bar lines. No slurs, ornaments, grace notes, or lyrics.
- Separate bars with | and end the final bar with |].
- Write the music as original material. Never quote a melody from an existing song.

In the explanation and tips, refer to the specific chords and notes in this progression.

Always write pitches at concert pitch (how they sound), in the octave the instrument plays. The app transposes the sheet music for B♭, E♭, and F instruments, so never transpose it yourself.

For drum set, write a drum solo instead of a melody: use only the drum notes you're given (several can sound together, like [F^f]2), keep the same bar and chord-symbol rules so the drummer can follow the form, and explain the solo in terms of the form and the drums, not scales.`;

let client: Anthropic | null = null;
export const getClient = () => (client ??= new Anthropic());

function buildPrompt(
  analysis: Analysis,
  instrument: InstrumentId,
  level: Level,
  suggestions: SuggestionId[],
  range: MidiRange,
  rhythm: RhythmRules,
  restShare: number,
): string {
  // The student's picks from the suggestion chips; these take priority over the level guidance.
  const requests =
    (suggestions.length
      ? `\n\nThe student asked for these changes (follow them, even over the level guidance):\n${suggestions
          .map((id) => `- ${SUGGESTIONS[id].instruction}`)
          .join("\n")}`
      : "") +
    rhythmPrompt(rhythm) +
    restPrompt(restShare, analysis.bars.length);

  if (instrument === "drums") {
    const form = analysis.bars
      .map((bar, i) => `Bar ${i + 1}: ${bar.map((c) => c.symbol).join(" then ")}`)
      .join("\n");
    const kit = DRUM_KIT.map((d) => `${d.note} = ${d.name}`).join(", ");
    return `Write a ${analysis.bars.length}-bar example drum set solo over this form at ${level} level, in a medium swing feel.

Drum notes to use (and no others): ${kit}.

Level guidance: ${DRUM_LEVELS[level]}${requests}

The form (put each chord symbol where it starts, like a lead sheet):
${form}`;
  }

  const bars = analysis.bars
    .map((bar, i) => {
      const chords = bar
        .map((c) => `${c.symbol} (scale: ${c.scale} = ${c.scaleNotes.join(" ")}; chord tones: ${c.chordTones.join(" ")}; guide tones: ${c.guideTones.join(" ")})`)
        .join(" then ");
      return `Bar ${i + 1}: ${chords}${bar.length > 1 ? " (each chord gets 2 beats)" : ""}`;
    })
    .join("\n");

  const inst = INSTRUMENTS[instrument];
  return `Write a ${analysis.bars.length}-bar example solo for ${inst.label} at ${level} level.

The student's comfortable range is ${midiName(range.low)} to ${midiName(range.high)} (concert pitch), which is ${midiToAbc(range.low)} to ${midiToAbc(range.high)} in ABC (C = middle C, c = the C above, C, = the C below). Every note must stay inside this range; use the whole range when it helps the line.

Level guidance: ${LEVELS[level]}${requests}

The progression, with the correct theory for each chord (use these notes):
${bars}`;
}

export type MidiRange = { low: number; high: number };

// Hidden rule: about 30% of every solo's length is rests, so lines have room to breathe.
// The "more space" / "busier" suggestions move the target; the checker allows ± REST_TOLERANCE.
const DEFAULT_REST_SHARE = 0.3;
const MORE_REST_SHARE = 0.45;
const LESS_REST_SHARE = 0.15;
const REST_TOLERANCE = 0.075;

/** The share of the solo (by time) that should be rests, based on the student's suggestions. */
export function restShareFor(suggestions: SuggestionId[]): number {
  if (suggestions.some((id) => id === "more-space" || id === "drums-space")) return MORE_REST_SHARE;
  if (suggestions.some((id) => id === "busier" || id === "drums-busier")) return LESS_REST_SHARE;
  return DEFAULT_REST_SHARE;
}

function restPrompt(share: number, bars: number): string {
  const beats = bars * 4;
  const restBeats = Math.round(beats * share * 2) / 2;
  return `\n\nRests: about ${Math.round(share * 100)}% of the solo's length must be rests, about ${restBeats} of its ${beats} beats (between ${Math.round((share - REST_TOLERANCE) * 100)}% and ${Math.round((share + REST_TOLERANCE) * 100)}%). Spread them out as breaths between phrases rather than one long gap. Count them before answering.`;
}

/** The prompt text for the student's allowed note values (empty when nothing is restricted). */
function rhythmPrompt(rules: RhythmRules): string {
  if (isUnrestricted(rules)) return "";
  const values = rules.values.map((id) => `${NOTE_VALUES[id].label.toLowerCase()} (ABC length ${NOTE_VALUES[id].abc})`);
  return `\n\nNote values: use ONLY these note lengths for notes: ${values.join(", ")}. ${
    rules.triplets ? "Eighth-note triplets are also allowed." : "No triplets."
  } Rests can be any length. This rule comes before the level guidance and the student's other requests.`;
}

/**
 * Adds up each bar's length and, if given, checks every note is inside the range,
 * uses an allowed note value, and that the share of rests is near the target.
 * Returns a problem description, or null if the ABC is valid.
 */
export function checkAbc(
  abc: string,
  expectedBars: number,
  { range, rhythm, restShare }: { range?: MidiRange; rhythm?: RhythmRules; restShare?: number } = {},
): string | null {
  const tune = abcjs.parseOnly(abc)[0];
  if (tune.warnings?.length) return `ABC syntax problem: ${tune.warnings[0].replace(/<[^>]+>/g, "")}`;

  const barLengths: number[] = [];
  const outOfRange: string[] = [];
  const wrongValues: string[] = [];
  let barAccidentals = new Map<number, number>();
  let current = 0;
  let restTime = 0;
  let tripletLeft = 0;
  let tripletMultiplier = 1;

  for (const line of tune.lines) {
    for (const el of line.staff?.[0]?.voices?.[0] ?? []) {
      if (el.el_type === "bar") {
        if (current > 0) barLengths.push(current);
        current = 0;
        barAccidentals = new Map();
      } else if (el.el_type === "note" && el.duration) {
        if (range && "pitches" in el && el.pitches && !("rest" in el && el.rest)) {
          for (const pitch of el.pitches) {
            const midi = abcjsPitchToMidi(pitch, barAccidentals);
            if (midi < range.low || midi > range.high) outOfRange.push(`${midiName(midi)} in bar ${barLengths.length + 1}`);
          }
        }
        // abcjs sets these on the first note of a triplet, but its typings omit them.
        const triplet = el as { startTriplet?: number; tripletMultiplier?: number };
        if (triplet.startTriplet) {
          tripletLeft = triplet.startTriplet;
          tripletMultiplier = triplet.tripletMultiplier ?? 1;
        }
        // Allowed note values apply to notes, not rests.
        if (rhythm && !("rest" in el && el.rest)) {
          const bar = barLengths.length + 1;
          if (tripletLeft > 0) {
            if (!rhythm.triplets) wrongValues.push(`a triplet in bar ${bar}`);
          } else {
            const value = noteValueFor(el.duration);
            if (!value || !rhythm.values.includes(value)) {
              wrongValues.push(`${value ? NOTE_VALUES[value].label.toLowerCase() : "an unusual length"} in bar ${bar}`);
            }
          }
        }
        const length = el.duration * (tripletLeft > 0 ? tripletMultiplier : 1);
        current += length;
        if ("rest" in el && el.rest) restTime += length;
        if (tripletLeft > 0) tripletLeft--;
      }
    }
  }
  if (current > 0) barLengths.push(current);

  if (barLengths.length !== expectedBars) {
    return `Expected ${expectedBars} bars but found ${barLengths.length}.`;
  }
  const wrong = barLengths.findIndex((len) => Math.abs(len - 1) > 0.001);
  if (wrong >= 0) {
    return `Bar ${wrong + 1} adds up to ${barLengths[wrong] * 8} eighth notes instead of 8.`;
  }
  if (range && outOfRange.length > 0) {
    return `These notes are outside the student's range of ${midiName(range.low)} to ${midiName(range.high)} (concert pitch, ${midiToAbc(range.low)} to ${midiToAbc(range.high)} in ABC): ${outOfRange.slice(0, 6).join(", ")}. Move them inside the range.`;
  }
  if (rhythm && wrongValues.length > 0) {
    const allowed = rhythm.values.map((id) => NOTE_VALUES[id].label.toLowerCase()).join(", ");
    return `These notes use note values the student turned off: ${[...new Set(wrongValues)].slice(0, 6).join(", ")}. Use only ${allowed}${rhythm.triplets ? ", and eighth-note triplets" : ""} for notes (rests can be any length).`;
  }
  if (restShare !== undefined) {
    // Each bar is one whole note long, so the total length is the number of bars.
    const share = restTime / expectedBars;
    if (Math.abs(share - restShare) > REST_TOLERANCE + 1e-9) {
      const beats = (n: number) => Math.round(n * 4 * 2) / 2;
      return `Rests make up ${Math.round(share * 100)}% of the solo (${beats(restTime)} of ${expectedBars * 4} beats), but they should be about ${Math.round(restShare * 100)}% (about ${beats(restShare * expectedBars)} beats). ${
        share < restShare ? "Add more rests between phrases" : "Use fewer or shorter rests"
      }, keeping every bar exactly 4 beats.`;
    }
  }
  return null;
}

function toAbc(body: string, instrument: InstrumentId, tempo: number): string {
  const { clef, label } = INSTRUMENTS[instrument];
  // Drums: tell abcjs which drum sound (and x note head for cymbals) each staff position means.
  const drumMap =
    clef === "perc"
      ? DRUM_KIT.map((d) => `%%percmap ${d.note} ${d.sound}${d.head ? ` ${d.head}` : ""}\n`).join("")
      : "";
  const clefParam = clef === "treble" ? "" : ` clef=${clef}`;
  return `X:1\nT:Bebop Buddy solo\nC:${label}\nM:4/4\nL:1/8\nQ:1/4=${tempo}\n${drumMap}K:C${clefParam}\n${body.trim()}\n`;
}

const MAX_ATTEMPTS = 3;

/** Asks Claude for a solo, checks it, and asks for fixes (up to MAX_ATTEMPTS tries) if it's invalid. */
export async function generateSolo(
  analysis: Analysis,
  instrument: InstrumentId,
  level: Level,
  tempo: number,
  suggestions: SuggestionId[],
  range: MidiRange, // concert pitch
  rhythm: RhythmRules,
): Promise<Solo> {
  const restShare = restShareFor(suggestions);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: buildPrompt(analysis, instrument, level, suggestions, range, rhythm, restShare) },
  ];
  // Drum notes are staff positions for drums, not pitches, so there's no range to check.
  const checkRange = instrument === "drums" ? undefined : range;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const response = await getClient().beta.messages.parse({
      model: SOLO_MODEL,
      max_tokens: 16000,
      // If a safety check ever declines, retry on Anthropic's recommended fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(SoloSchema) },
      system: SYSTEM_PROMPT,
      messages,
    });

    if (response.stop_reason === "refusal") {
      throw new Error("The AI declined to write this solo. Try a different progression.");
    }
    const parsed = response.parsed_output;
    if (!parsed) throw new Error("The AI's answer couldn't be read. Please try again.");

    const abc = toAbc(parsed.abc_body, instrument, tempo);
    const problem = checkAbc(abc, analysis.bars.length, { range: checkRange, rhythm, restShare });
    if (!problem) return { ...parsed, abc: beamEighthNotes(abc) };

    // Show Claude what was wrong and let it fix the solo.
    messages.push(
      { role: "assistant", content: response.content },
      { role: "user", content: `That solo has a problem: ${problem} Please fix it and send the full corrected solo.` },
    );
  }

  throw new Error(`The AI couldn't fit the solo to your range and note values after ${MAX_ATTEMPTS} tries. Please try again, or allow a few more note values or a wider range.`);
}
