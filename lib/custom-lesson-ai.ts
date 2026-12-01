import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { beamEighthNotes } from "./beaming.ts";
import { LESSONS } from "./lessons.ts";
import { CHECK_BARS, CHORD_SPELLING } from "./line-check-ai.ts";
import { analyzeProgression, progressionText } from "./music.ts";
import { checkAbc, getClient, SOLO_MODEL, type Level } from "./solo.ts";

// The Shed's custom lessons: the AI writes a lesson on a topic the student asks for
// (or picks one itself). Its chords and example are checked in code like solos are.

export const MAX_TOPIC_LENGTH = 120;

const SURPRISE_AREAS = [
  "scales and modes",
  "the blues",
  "pentatonic ideas",
  "rhythm and phrasing",
  "motifs and development",
  "arpeggio patterns",
  "chord substitutions",
  "tension and resolution",
  "melodic shapes and contour",
  "using space and repetition",
];

// Concert-pitch range for the example (Bb3 to D6), so it reads well once transposed.
const EXAMPLE_RANGE = { low: 58, high: 86 };

const LessonSchema = z.object({
  on_topic: z.boolean().describe("False only if the request has nothing to do with music or jazz improvisation."),
  title: z.string().describe("A short lesson title by topic, e.g. 'Tritone substitution'. No key, chord or note names."),
  summary: z.string().describe("One sentence on what the student will learn."),
  explanation: z.array(z.string()).describe("2 or 3 short paragraphs teaching the idea, plain and encouraging."),
  goal: z.string().describe("One sentence: what the student's own 4-bar line must do to show they've got it. Make it checkable from note names alone (no rhythm)."),
  chords: z.array(z.string()).describe(`Exactly ${CHECK_BARS} chord symbols, one per bar, that suit the topic.`),
  example_abc: z.string().describe("Only the ABC note lines (no header). One bar per chord, chord symbols in quotes, bars separated by |, ending with |]."),
  example_note: z.string().describe("One sentence pointing out what to notice in the example, by function (e.g. 'the 3rd of each chord')."),
});

export type CustomLesson = Omit<z.infer<typeof LessonSchema>, "on_topic" | "example_abc" | "chords"> & {
  abc: string; // full ABC, concert pitch, beamed
  progression: string; // e.g. "Dm7 | G7 | Cmaj7 | Cmaj7" (concert)
};

const SYSTEM = `You are Bebop Buddy, a friendly jazz improvisation teacher. You write short, focused lessons for one topic, with a 4-bar example and a goal the student can practice by writing their own line.

${CHORD_SPELLING}

Write the example in ABC notation with these fixed settings (the app adds the header): M:4/4, L:1/8 (a plain note is an eighth, "2" a quarter, "4" a half, "8" a whole), K:C (no key signature: write every sharp or flat with ^ or _, = for naturals; accidentals last to the end of the bar). Every bar must add up to exactly 8 eighth notes. Put each chord symbol in double quotes before the first note of its bar. Use only notes, rests (z), ties (-), triplets (3abc and bar lines. Keep every note between _B, and d' (concert pitch). Write original material only.

In the title, summary, goal and example note, never name a key, chord or note: the student may read a transposed part, so describe things by function (root, 3rd, 7th, the V chord, a half step above the target). The explanation may use the example's concert-pitch names only when it says so.

If the student's request has nothing to do with music, set on_topic to false and fill the other fields briefly.`;

/**
 * Writes a lesson on `topic` (or a surprise topic if null) for the level. Checks the chords
 * and the example's rhythm and range, and asks for fixes up to 3 tries.
 */
export async function generateCustomLesson(topic: string | null, level: Level): Promise<CustomLesson | { offTopic: true }> {
  // Surprise topics get a random focus area so they vary, and skip what The Shed already teaches.
  const area = SURPRISE_AREAS[Math.floor(Math.random() * SURPRISE_AREAS.length)];
  const request = topic
    ? `Write a ${level}-level lesson on this topic the student asked for: "${topic}".`
    : `Pick a useful jazz improvisation topic for a ${level} student in the area of ${area}, and write a lesson on it. Don't repeat these lessons the student already has: ${LESSONS.map((l) => l.title).join(", ")}.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: request }];

  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await getClient().beta.messages.parse({
      model: SOLO_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(LessonSchema) },
      system: SYSTEM,
      messages,
    });
    if (response.stop_reason === "refusal") throw new Error("The AI declined this topic. Try asking another way.");
    const lesson = response.parsed_output;
    if (!lesson) throw new Error("The AI's lesson couldn't be read. Please try again.");
    if (!lesson.on_topic) return { offTopic: true };

    let problem: string | null = null;
    const result = analyzeProgression(lesson.chords.join(" | "));
    if ("unknown" in result) problem = `These chords can't be read: ${result.unknown.join(", ")}. ${CHORD_SPELLING}`;
    else if (result.analysis.bars.length !== CHECK_BARS || result.analysis.bars.some((b) => b.length !== 1)) {
      problem = `Use exactly ${CHECK_BARS} chords, one per bar.`;
    }
    const abc = `X:1\nM:4/4\nL:1/8\nQ:1/4=100\nK:C\n${lesson.example_abc.trim()}\n`;
    problem ??= checkAbc(abc, CHECK_BARS, { range: EXAMPLE_RANGE });

    if (!problem && !("unknown" in result)) {
      return {
        title: lesson.title,
        summary: lesson.summary,
        explanation: lesson.explanation.slice(0, 3),
        goal: lesson.goal,
        example_note: lesson.example_note,
        abc: beamEighthNotes(abc),
        progression: progressionText(result.analysis),
      };
    }
    messages.push(
      { role: "assistant", content: response.content },
      { role: "user", content: `That lesson has a problem: ${problem} Please fix it and send the whole lesson again.` },
    );
  }
  throw new Error("The AI couldn't write a working example for that topic. Please try again or rephrase it.");
}
