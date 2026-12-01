// The Shed: a step-by-step lesson path from chord tones to bebop lines. Each lesson has
// an explanation, a worked example (ABC, concert pitch, ii–V–I in C), and a rule the
// student's own line must pass. Rules are checked in code, so passing is exact and free.

import { Chord, Note } from "tonal";
import { noteInfo } from "./line-check.ts";

export type Lesson = {
  id: string;
  title: string;
  summary: string;
  explanation: string[];
  rule: string; // what the student's line must do to pass
  example: string; // ABC body over Dm7 | G7 | Cmaj7 | Cmaj7 (concert)
  exampleNote: string;
};

export const LESSONS: Lesson[] = [
  {
    id: "chord-tones",
    title: "Chord tones",
    summary: "Outline each chord with its root, 3rd, 5th and 7th.",
    explanation: [
      "Every jazz chord is built from four notes: the root, 3rd, 5th and 7th. These are the chord tones, and they always sound right over their chord.",
      "Playing only chord tones (an arpeggio) is the fastest way to make the harmony audible in your line. It's the foundation every other lesson builds on.",
    ],
    rule: "Use only chord tones (root, 3rd, 5th, 7th), with at least 2 notes in every bar except the last.",
    example: '"Dm7"D2F2 A2c2 | "G7"B2d2 f2d2 | "Cmaj7"c2e2 g2b2 | "Cmaj7"c8 |]',
    exampleNote: "Each bar climbs through its chord: D-F-A-C, B-D-F, C-E-G-B.",
  },
  {
    id: "guide-tones",
    title: "Start on a guide tone",
    summary: "Begin each bar on the 3rd or 7th, the notes that define the chord.",
    explanation: [
      "The 3rd and 7th are called guide tones. They tell the listener whether a chord is major, minor or dominant, so landing on them makes the changes obvious.",
      "Root and 5th are safe but plain. Starting a bar on a guide tone instantly sounds more like jazz.",
    ],
    rule: "Start every bar on the chord's 3rd or 7th, and keep every note inside the chord's scale.",
    example: '"Dm7"F2A2 c2A2 | "G7"B2d2 f2d2 | "Cmaj7"e2g2 b2g2 | "Cmaj7"e8 |]',
    exampleNote: "Every bar starts on the 3rd: F over Dm7, B over G7, E over Cmaj7.",
  },
  {
    id: "guide-tone-lines",
    title: "Guide-tone lines",
    summary: "Connect guide tones between chords by a half or whole step.",
    explanation: [
      "In a ii–V–I, the 7th of each chord falls by a half step to the 3rd of the next: C (7th of Dm7) to B (3rd of G7), then F (7th of G7) to E (3rd of Cmaj7).",
      "Ending a bar on a guide tone and stepping into the next bar's guide tone creates a smooth line that walks through the changes. This is called a guide-tone line.",
    ],
    rule: "Start every bar on a 3rd or 7th, and move into it from the previous bar's last note by a half or whole step.",
    example: '"Dm7"F2A2 G2c2 | "G7"B2G2 A2F2 | "Cmaj7"E2G2 B2c2 | "Cmaj7"B8 |]',
    exampleNote: "Bar endings step into the next 3rd or 7th: C to B, F to E, C to B.",
  },
  {
    id: "approach-notes",
    title: "Chromatic approach notes",
    summary: "Slide into a chord tone from a half step away.",
    explanation: [
      "A chromatic approach note is a note outside the scale, a half step above or below a chord tone, that resolves straight into it.",
      "On its own the approach note clashes, but because it resolves immediately the ear hears tension and release. This is one of the most common sounds in bebop.",
    ],
    rule: "Use at least 2 chromatic approach notes: a note outside the scale that moves a half step into a chord tone.",
    example: '"Dm7"^C2D2 ^G2A2 | "G7"^A2B2 ^c2d2 | "Cmaj7"^D2E2 ^F2G2 | "Cmaj7"c8 |]',
    exampleNote: "C♯ into D, G♯ into A, A♯ into B, C♯ into D, D♯ into E, F♯ into G.",
  },
  {
    id: "enclosures",
    title: "Enclosures",
    summary: "Surround a target note from above and below before landing on it.",
    explanation: [
      "An enclosure plays a note just above the target and a note just below it (or the other way around), then lands on the target, which is usually a chord tone.",
      "The note above is often from the scale and the note below a chromatic half step. Enclosures make arrivals feel strong and are all over Charlie Parker's lines.",
    ],
    rule: "Play at least one enclosure: a note a half or whole step above a chord tone and a note a half or whole step below it (in either order), then the chord tone.",
    example: '"Dm7"G2E2 F2A2 | "G7"c2^A2 B2d2 | "Cmaj7"F2^D2 E2G2 | "Cmaj7"c8 |]',
    exampleNote: "G and E enclose F; C and A♯ enclose B; F and D♯ enclose E.",
  },
  {
    id: "bebop-scale",
    title: "The bebop scale",
    summary: "Add a passing note on dominant chords so chord tones land on the beat.",
    explanation: [
      "The bebop dominant scale is the mixolydian scale with one extra note: the major 7th, played between the root and the ♭7.",
      "With eight notes instead of seven, a descending run of eighth notes from the root puts a chord tone on every beat: root, ♭7, 5th, 3rd. That's what makes bebop lines swing so smoothly.",
    ],
    rule: "Over a dominant 7th chord, play the root, the major 7th and the ♭7 in a row (going down or up).",
    example: '"Dm7"F2A2 c2e2 | "G7"g^f=fe dcBA | "Cmaj7"G2E2 G2B2 | "Cmaj7"c8 |]',
    exampleNote: "Over G7: G, F♯ (the passing major 7th), F, then E-D-C-B-A, with chord tones on the beats.",
  },
];

/** Free accounts can open this many lessons; the rest of the path is Pro. */
export const FREE_LESSONS = 2;

export function lessonIndex(id: string): number {
  return LESSONS.findIndex((l) => l.id === id);
}

/** Practice keys for ii–V–I (concert pitch). */
export const PRACTICE_KEYS = [
  { key: "C", chords: "Dm7 | G7 | Cmaj7 | Cmaj7" },
  { key: "F", chords: "Gm7 | C7 | Fmaj7 | Fmaj7" },
  { key: "B♭", chords: "Cm7 | F7 | Bbmaj7 | Bbmaj7" },
  { key: "E♭", chords: "Fm7 | Bb7 | Ebmaj7 | Ebmaj7" },
];

type Bar = { symbol: string; scale: string; chordTones: string[]; guideTones: string[] };

/** Signed distance in half steps from a to b, the short way around (-6..6). */
function dist(a: string, b: string): number {
  const d = (((Note.chroma(b) ?? 0) - (Note.chroma(a) ?? 0)) % 12 + 12) % 12;
  return d > 6 ? d - 12 : d;
}

const pretty = (n: string) => n.replace("b", "♭").replace("#", "♯");
const names = (notes: string[]) => notes.map(pretty).join(" or ");

/**
 * Checks a student's line (notes per bar, in their written key) against a lesson's rule.
 * Returns whether it passed and, if not, specific messages about what to fix.
 */
export function checkLesson(lessonId: string, bars: Bar[], notes: string[][]): { passed: boolean; messages: string[] } {
  const messages: string[] = [];
  const flat = notes.flatMap((barNotes, b) => barNotes.map((note) => ({ note, bar: b, info: noteInfo(note, bars[b].symbol, bars[b].scale) })));

  const requireGuideStarts = () => {
    notes.forEach((barNotes, b) => {
      const first = barNotes[0];
      if (first && !noteInfo(first, bars[b].symbol, bars[b].scale).guide) {
        messages.push(`Bar ${b + 1} starts on ${pretty(first)}. Start on ${names(bars[b].guideTones)}, the 3rd or 7th of ${bars[b].symbol}.`);
      }
    });
  };
  const requireInScale = () => {
    flat.forEach(({ note, bar, info }) => {
      if (!info.inScale) messages.push(`Bar ${bar + 1}: ${pretty(note)} is outside the ${bars[bar].scale} scale. Keep this line inside the scale.`);
    });
  };

  switch (lessonId) {
    case "chord-tones":
      notes.forEach((barNotes, b) => {
        if (b < notes.length - 1 && barNotes.length < 2) messages.push(`Bar ${b + 1}: play at least 2 notes.`);
      });
      flat.forEach(({ note, bar, info }) => {
        if (!info.inChord) {
          messages.push(`Bar ${bar + 1}: ${pretty(note)} isn't a chord tone of ${bars[bar].symbol} (${bars[bar].chordTones.map(pretty).join(" ")}).`);
        }
      });
      break;

    case "guide-tones":
      requireGuideStarts();
      requireInScale();
      break;

    case "guide-tone-lines":
      requireGuideStarts();
      requireInScale();
      for (let b = 1; b < notes.length; b++) {
        const last = notes[b - 1].at(-1);
        const first = notes[b][0];
        if (last && first && Math.abs(dist(last, first)) > 2) {
          messages.push(`Into bar ${b + 1}: ${pretty(last)} to ${pretty(first)} is a leap. Step into ${bars[b].symbol} by a half or whole step (for example ${names(bars[b].guideTones)}).`);
        }
      }
      break;

    case "approach-notes": {
      let count = 0;
      for (let i = 0; i < flat.length - 1; i++) {
        const [x, y] = [flat[i], flat[i + 1]];
        if (!x.info.inScale && Math.abs(dist(x.note, y.note)) === 1 && y.info.inChord) count++;
      }
      if (count < 2) {
        messages.push(`You have ${count} chromatic approach note${count === 1 ? "" : "s"}; use at least 2. Put a note outside the scale a half step before a chord tone, like ${pretty(Note.transpose(bars[0].chordTones[0], "-2m"))} into ${bars[0].chordTones[0]}.`);
      }
      break;
    }

    case "enclosures": {
      const isEnclosure = (x: string, y: string, t: string) => {
        const [a, b] = [dist(t, x), dist(t, y)];
        return (a >= 1 && a <= 2 && b <= -1 && b >= -2) || (a <= -1 && a >= -2 && b >= 1 && b <= 2);
      };
      const found = flat.some((t, i) => i >= 2 && t.info.inChord && isEnclosure(flat[i - 2].note, flat[i - 1].note, t.note));
      if (!found) {
        const target = bars[0].guideTones[0];
        messages.push(`No enclosure yet. Try a note just above a chord tone, then just below it, then the chord tone itself, like ${pretty(Note.transpose(target, "2M"))} ${pretty(Note.transpose(target, "-2m"))} ${pretty(target)} in bar 1.`);
      }
      break;
    }

    case "bebop-scale": {
      const dominantBars = bars.map((bar, b) => ({ bar, b })).filter(({ bar }) => {
        const iv = Chord.get(bar.symbol).intervals;
        return iv.includes("3M") && iv.includes("7m");
      });
      const found = dominantBars.some(({ bar, b }) => {
        const root = Chord.get(bar.symbol).tonic ?? "";
        const ns = notes[b];
        return ns.some((n, i) => {
          if (i < 1 || i >= ns.length - 1) return false;
          const [prev, next] = [ns[i - 1], ns[i + 1]];
          const majorSeventh = dist(root, n) === -1;
          return majorSeventh && ((dist(root, prev) === 0 && dist(root, next) === -2) || (dist(root, prev) === -2 && dist(root, next) === 0));
        });
      });
      if (!found) {
        const { bar } = dominantBars[0] ?? { bar: bars[1] };
        const root = Chord.get(bar.symbol).tonic ?? "";
        messages.push(`Over ${bar.symbol}, play the root, the major 7th and the ♭7 in a row: ${pretty(root)} ${pretty(Note.transpose(root, "-2m"))} ${pretty(Note.transpose(root, "-2M"))}.`);
      }
      break;
    }
  }

  return { passed: messages.length === 0, messages: [...new Set(messages)].slice(0, 6) };
}
