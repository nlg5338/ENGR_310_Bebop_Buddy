// Theory facts for the Line Coach feature: what role each of the student's notes plays
// over its chord, and how it moves to the next note. Worked out in code so the AI's
// feedback starts from correct theory. Everything here is in the player's written key.

import { Chord, Interval, Note, Scale } from "tonal";

export const MAX_NOTES_PER_BAR = 8;

export type NoteFact = {
  note: string; // as the student wrote it, cleaned up (e.g. "B♭")
  role: string; // e.g. "3rd (guide tone)", "9th (tension)", "outside the scale"
  inChord: boolean;
  inScale: boolean;
  motion: string | null; // how it moves to the next note, e.g. "half step down into E (3rd of Cmaj7)"
};

const pretty = (n: string) => n.replace("b", "♭").replace("#", "♯");

/** Splits "F A C e" / "Bb, F#4" into note names. Returns the tokens that aren't notes, if any. */
export function parseNotes(text: string): { notes: string[] } | { invalid: string[] } {
  const tokens = text
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const invalid: string[] = [];
  const notes = tokens.map((token) => {
    const ascii = token.replace("♭", "b").replace("♯", "#");
    const n = Note.get(ascii[0].toUpperCase() + ascii.slice(1));
    if (n.empty) invalid.push(token);
    return n.pc; // pitch class: octaves don't matter for this check
  });
  return invalid.length ? { invalid } : { notes };
}

const TENSION_NAMES: Record<number, string> = { 2: "9th", 4: "11th", 6: "13th" };
const CHORD_TONE_NAMES: Record<number, string> = { 1: "root", 3: "3rd", 5: "5th", 6: "6th", 7: "7th", 9: "9th", 11: "11th", 13: "13th" };

/** Structured facts about one note over one chord (used by The Shed's lesson rules). */
export function noteInfo(note: string, symbol: string, scaleName: string) {
  const chord = Chord.get(symbol);
  const chroma = Note.chroma(note);
  const i = chord.notes.findIndex((n) => Note.chroma(n) === chroma);
  const degree = i >= 0 ? (Interval.get(chord.intervals[i]).num ?? 1) : null;
  const hasSeventh = chord.intervals.some((iv) => iv.startsWith("7"));
  return {
    chroma: chroma ?? 0,
    inChord: i >= 0,
    degree,
    guide: degree === 3 || degree === 7 || (degree === 6 && !hasSeventh),
    inScale: i >= 0 || Scale.get(scaleName).notes.some((n) => Note.chroma(n) === chroma),
  };
}

function roleOf(note: string, symbol: string, scaleName: string): Omit<NoteFact, "note" | "motion"> {
  const chord = Chord.get(symbol);
  const info = noteInfo(note, symbol, scaleName);
  if (info.degree !== null) {
    const name = CHORD_TONE_NAMES[info.degree] ?? `${info.degree}th`;
    return { role: `${name}${info.guide ? " (guide tone)" : ""}`, inChord: true, inScale: true };
  }
  if (info.inScale && chord.tonic) {
    const num = Interval.get(Interval.distance(chord.tonic, note)).num ?? 0;
    const name = TENSION_NAMES[((num - 1) % 7) + 1] ?? "scale tone";
    return { role: `${name} (tension, in the ${scaleName} scale)`, inChord: false, inScale: true };
  }
  return { role: `outside the ${scaleName} scale`, inChord: false, inScale: false };
}

function motionTo(from: string, to: string): string {
  const up = ((Note.chroma(to) ?? 0) - (Note.chroma(from) ?? 0) + 12) % 12;
  if (up === 0) return "repeats";
  const steps = up > 6 ? 12 - up : up;
  const dir = up > 6 ? "down" : "up";
  const size = ["", "half step", "whole step", "minor 3rd", "major 3rd", "4th", "tritone"][steps];
  return `${size} ${dir}`;
}

/**
 * Facts for every note, bar by bar. `bars` gives each bar's chord and scale (written key);
 * `notes` gives the student's notes for each bar, in order.
 */
export function lineFacts(bars: { symbol: string; scale: string }[], notes: string[][]): NoteFact[][] {
  const flat = notes.flatMap((barNotes, b) => barNotes.map((n) => ({ note: n, bar: b })));
  return notes.map((barNotes, b) =>
    barNotes.map((note, j) => {
      const { symbol, scale } = bars[b];
      const role = roleOf(note, symbol, scale);
      const index = flat.findIndex((f) => f.bar === b) + j;
      const next = flat[index + 1];
      let motion: string | null = null;
      if (next) {
        const nextRole = roleOf(next.note, bars[next.bar].symbol, bars[next.bar].scale);
        motion = `${motionTo(note, next.note)} to ${pretty(next.note)} (${nextRole.role.split(" (")[0]} of ${bars[next.bar].symbol})`;
        const halfStep = /^half step/.test(motion);
        if (!role.inChord && halfStep && nextRole.inChord) motion += ", a chromatic approach that resolves";
      }
      return { note: pretty(note), ...role, motion };
    }),
  );
}
