import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { NoteFact } from "./line-check.ts";
import { analyzeProgression, progressionText, type Analysis } from "./music.ts";
import { getClient, SOLO_MODEL, type Level } from "./solo.ts";

// The two AI steps of Line Coach: suggest a short progression, then review the
// notes the student chose over it. Uses the same model and safety fallback as solos.

export const CHECK_BARS = 4;

const PROGRESSION_LEVELS: Record<Level, string> = {
  beginner: "a simple major-key ii–V–I or I–vi–ii–V in a key with 0–2 sharps or flats, using only m7, 7 and maj7 chords",
  intermediate: "a major or minor ii–V–I, a turnaround with a secondary dominant, or a minor ii–V–i (m7b5, 7b9, m6 allowed), in any common jazz key",
  advanced: "something harmonically richer, such as a tritone substitution, a backdoor ii–V, altered dominants, or a chromatic ii–V chain",
};

// The title and tip must not name keys, chords or notes: the student may play a B♭, E♭
// or F instrument and see the chords transposed, so only function words stay correct.
const ProgressionSchema = z.object({
  title: z.string().describe("A short friendly name by function only, e.g. 'Major ii–V–I' or 'Minor turnaround'. No key, chord or note names."),
  chords: z.array(z.string()).describe(`Exactly ${CHECK_BARS} chord symbols, one per bar, e.g. ["Gm7","C7","Fmaj7","Fmaj7"].`),
  tip: z.string().describe("One short sentence (under 25 words) on what to aim for, using only functions like 'the 3rd of the V chord'. No key, chord or note names."),
});

/** How the AI must spell chords so the app's theory library can read them. */
export const CHORD_SPELLING =
  "Spell chords exactly in this style so the app can read them: a root (C, F#, Bb...) plus one of maj7, m7, 7, m7b5, dim7, m6, 6, mMaj7, 7b9, 7#9, 7#11, 7b13, 7#5, 7sus4, maj9, m9, 9, 13. Never use ø, +, parentheses, slashes or 'alt'.";

async function ask<T extends z.ZodType>(schema: T, system: string, content: string): Promise<z.infer<T>> {
  const response = await getClient().beta.messages.parse({
    model: SOLO_MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error("The AI declined this request. Please try again.");
  if (!response.parsed_output) throw new Error("The AI's answer couldn't be read. Please try again.");
  return response.parsed_output;
}

/** Asks the AI for a 4-bar progression and checks every chord is one the app understands. */
export async function generateProgression(level: Level): Promise<{ title: string; tip: string; analysis: Analysis }> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const p = await ask(
      ProgressionSchema,
      `You are Bebop Buddy, a friendly jazz teacher. You pick short chord progressions for students to practice choosing notes over. ${CHORD_SPELLING}`,
      `Give me a ${CHECK_BARS}-bar progression for a ${level} student: ${PROGRESSION_LEVELS[level]}. One chord per bar. Pick a different key or progression than the most obvious ii–V–I in C. In the title and tip, never name a key, chord or note (the student may read a transposed part); describe things by function instead.`,
    );
    const result = analyzeProgression(p.chords.join(" | "));
    if (!("unknown" in result) && result.analysis.bars.length === CHECK_BARS && result.analysis.bars.every((b) => b.length === 1)) {
      return { title: p.title, tip: p.tip, analysis: result.analysis };
    }
  }
  throw new Error("The AI suggested chords the app couldn't read. Please try again.");
}

const RATINGS = ["strong", "good", "tension", "avoid"] as const;
export type Rating = (typeof RATINGS)[number];

const ReviewSchema = z.object({
  bars: z.array(
    z.object({
      notes: z.array(
        z.object({
          rating: z.enum(RATINGS),
          comment: z.string().describe("One short sentence about this note in this spot."),
        }),
      ),
      summary: z.string().describe("One sentence about the bar as a whole, including the order of the notes."),
    }),
  ),
  overall: z.string().describe("2–3 encouraging sentences about the whole line."),
  try_next: z
    .string()
    .describe("A full sentence with one specific practice idea for this student, e.g. 'Replay bar 4 starting on the 3rd and step down to the root.' Never leave this blank or write a placeholder."),
  goal_met: z.boolean().describe("Whether the line meets the lesson goal. If there is no lesson goal, true."),
  goal_feedback: z.string().describe("One or two sentences on the lesson goal: what met it, or exactly what to change. Empty if there is no lesson goal."),
});

export type Review = z.infer<typeof ReviewSchema>;

const REVIEW_SYSTEM = `You are Bebop Buddy, a friendly, encouraging jazz improvisation teacher. A student picked notes to play over a chord progression, one bar per chord, in the order they'd play them. You give feedback on each note and on the order.

Ratings:
- strong: a chord tone that sounds right where it is, especially a guide tone (3rd or 7th) on a strong spot or a smooth resolution.
- good: works well, such as a scale tone or a tension (9th, 11th, 13th) that fits the chord.
- tension: adds color or clashes a little, but works if it resolves; say where it should go.
- avoid: clashes with the chord here and doesn't resolve; say what to play instead.

The theory facts you're given were worked out by code and are correct; base your feedback on them. Comment on the order: the first note of each bar, step-wise motion, leaps, and how the last note of a bar leads into the next chord. Speak to the student as "you", name notes exactly as they wrote them (their instrument's key), and keep each note comment to one short sentence. Always end with a specific practice idea in try_next.`;

/**
 * Asks the AI to review the student's notes, and (for a custom Shed lesson) whether they meet
 * the lesson's goal. Retries once if the answer doesn't line up with the notes.
 */
export async function reviewLine(analysis: Analysis, instrumentLabel: string, facts: NoteFact[][], goal?: string): Promise<Review> {
  const lines = facts
    .map((bar, b) => {
      const chord = analysis.bars[b][0];
      const notes = bar.map((f, i) => `  ${i + 1}. ${f.note}: ${f.role}${f.motion ? `; then ${f.motion}` : ""}`).join("\n");
      return `Bar ${b + 1}, ${chord.symbol} (scale ${chord.scale}: ${chord.scaleNotes.join(" ")}; guide tones ${chord.guideTones.join(" ")}):\n${notes}`;
    })
    .join("\n\n");
  const prompt = `Instrument: ${instrumentLabel}. Progression (as written for this instrument): ${progressionText(analysis)}.

The student's notes, in order, with theory facts:

${lines}

${goal ? `Lesson goal the student is practicing: "${goal}" Judge whether the line meets it (goal_met) and explain in goal_feedback.` : "There is no lesson goal: set goal_met to true and goal_feedback to an empty string."}

Give one rating and comment per note, in the same order, with exactly ${facts.length} bars and these note counts per bar: ${facts.map((b) => b.length).join(", ")}.`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const review = await ask(ReviewSchema, REVIEW_SYSTEM, prompt);
    const lined = review.bars.length === facts.length && review.bars.every((b, i) => b.notes.length === facts[i].length);
    if (lined) return review;
  }
  throw new Error("The AI's feedback didn't match your notes. Please try again.");
}
