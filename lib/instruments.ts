// Instruments in the Solo studio, in display order. Shared by the page and the server.
//
// Solos are written and played at concert pitch. `transpose` is how many half steps
// the sheet music is shifted so each player reads it in their instrument's key
// (e.g. a B♭ trumpet reads a whole step higher than it sounds). Guitar and bass
// guitar sound an octave below where they're written, so they shift up 12.

import { nameToStep, stepToMidi } from "./pitch.ts";

export type Instrument = {
  label: string;
  key: "C" | "B♭" | "E♭" | "F";
  clef: "treble" | "bass" | "perc";
  transpose: number; // half steps from concert pitch to written pitch
  // Default solo range for each level, as the player reads it (written pitch, e.g. "B♭3").
  // Beginner stays around an octave in the easiest register; users can change it on the staff.
  ranges: Record<Level, readonly [low: string, high: string]>;
  program: number; // General MIDI sound for playback
};

export type Level = "beginner" | "intermediate" | "advanced";

export const INSTRUMENTS = {
  flute: {
    label: "Flute", key: "C", clef: "treble", transpose: 0, program: 73,
    ranges: { beginner: ["D4", "D5"], intermediate: ["D4", "A5"], advanced: ["D4", "G6"] },
  },
  clarinet: {
    label: "Clarinet", key: "B♭", clef: "treble", transpose: 2, program: 71,
    ranges: { beginner: ["G3", "A4"], intermediate: ["E3", "C5"], advanced: ["E3", "C6"] },
  },
  "soprano-sax": {
    label: "Soprano Saxophone", key: "B♭", clef: "treble", transpose: 2, program: 64,
    ranges: { beginner: ["D4", "D5"], intermediate: ["C4", "A5"], advanced: ["C4", "C6"] },
  },
  "alto-sax": {
    label: "Alto Saxophone", key: "E♭", clef: "treble", transpose: 9, program: 65,
    ranges: { beginner: ["D4", "D5"], intermediate: ["C4", "A5"], advanced: ["C4", "E6"] },
  },
  "tenor-sax": {
    label: "Tenor Saxophone", key: "B♭", clef: "treble", transpose: 14, program: 66,
    ranges: { beginner: ["D4", "D5"], intermediate: ["C4", "A5"], advanced: ["C4", "E6"] },
  },
  "bari-sax": {
    label: "Baritone Saxophone", key: "E♭", clef: "treble", transpose: 21, program: 67,
    ranges: { beginner: ["D4", "D5"], intermediate: ["C4", "A5"], advanced: ["C4", "E6"] },
  },
  "f-horn": {
    label: "F Horn", key: "F", clef: "treble", transpose: 7, program: 60,
    ranges: { beginner: ["C4", "C5"], intermediate: ["A3", "E5"], advanced: ["G3", "G5"] },
  },
  trumpet: {
    label: "Trumpet", key: "B♭", clef: "treble", transpose: 2, program: 56,
    ranges: { beginner: ["C4", "C5"], intermediate: ["C4", "F5"], advanced: ["C4", "A5"] },
  },
  trombone: {
    label: "Trombone", key: "C", clef: "bass", transpose: 0, program: 57,
    ranges: { beginner: ["B♭2", "B♭3"], intermediate: ["F2", "D4"], advanced: ["E2", "A4"] },
  },
  baritone: {
    label: "Baritone", key: "C", clef: "bass", transpose: 0, program: 57,
    ranges: { beginner: ["B♭2", "B♭3"], intermediate: ["F2", "D4"], advanced: ["E2", "A4"] },
  },
  tuba: {
    label: "Tuba", key: "C", clef: "bass", transpose: 0, program: 58,
    ranges: { beginner: ["B♭1", "B♭2"], intermediate: ["F1", "C3"], advanced: ["D1", "F3"] },
  },
  "bass-guitar": {
    label: "Bass Guitar", key: "C", clef: "bass", transpose: 12, program: 33,
    ranges: { beginner: ["E2", "E3"], intermediate: ["E2", "C4"], advanced: ["E2", "G4"] },
  },
  guitar: {
    label: "Guitar", key: "C", clef: "treble", transpose: 12, program: 26,
    ranges: { beginner: ["E4", "E5"], intermediate: ["E3", "E5"], advanced: ["E3", "E6"] },
  },
  piano: {
    label: "Piano", key: "C", clef: "treble", transpose: 0, program: 0,
    ranges: { beginner: ["C4", "C5"], intermediate: ["C4", "G5"], advanced: ["C4", "C6"] },
  },
  drums: {
    label: "Drum Set", key: "C", clef: "perc", transpose: 0, program: 0,
    ranges: { beginner: ["C4", "C4"], intermediate: ["C4", "C4"], advanced: ["C4", "C4"] },
  },
} as const satisfies Record<string, Instrument>;

/** -1 = flat, 0 = natural, 1 = sharp. */
export type Accidental = -1 | 0 | 1;

/** A range as staff steps in written pitch (see lib/pitch.ts), each end with an optional sharp or flat. */
export type StepRange = { low: number; high: number; lowAcc: Accidental; highAcc: Accidental };

/** "B♭3" -> staff step and accidental. */
function parseWritten(name: string): { step: number; acc: Accidental } {
  const acc: Accidental = /[♭b]/.test(name.slice(1)) ? -1 : /[♯#]/.test(name) ? 1 : 0;
  return { step: nameToStep(name[0] + name.replace(/^[A-G][♭b♯#]?/, "")), acc };
}

export function defaultRange(id: InstrumentId, level: Level = "intermediate"): StepRange {
  const [low, high] = INSTRUMENTS[id].ranges[level].map(parseWritten);
  return { low: low.step, high: high.step, lowAcc: low.acc, highAcc: high.acc };
}

/** Concert-pitch MIDI range (what the AI writes) from a written staff range. */
export function concertMidiRange(id: InstrumentId, range: StepRange): { low: number; high: number } {
  const { transpose } = INSTRUMENTS[id];
  return {
    low: stepToMidi(range.low) + range.lowAcc - transpose,
    high: stepToMidi(range.high) + range.highAcc - transpose,
  };
}

// The staff positions the range picker offers (written pitch): the staff plus
// about four ledger lines above and below.
export const PICKER_SPAN = {
  treble: { low: nameToStep("C3"), high: nameToStep("C7") },
  bass: { low: nameToStep("E1"), high: nameToStep("E5") },
} as const;

/** Keeps a range on the picker's staff, at least a 5th wide, low below high. */
export function cleanRange(id: InstrumentId, value: unknown, level: Level = "intermediate"): StepRange {
  const clef = INSTRUMENTS[id].clef;
  if (clef === "perc") return defaultRange(id, level);
  const v = value as Partial<StepRange> | null;
  const span = PICKER_SPAN[clef];
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= span.low && (n as number) <= span.high;
  const acc = (a: unknown): Accidental => (a === -1 || a === 1 ? a : 0);
  if (!v || !ok(v.low) || !ok(v.high) || v.high - v.low < 4) return defaultRange(id, level);
  return { low: v.low, high: v.high, lowAcc: acc(v.lowAcc), highAcc: acc(v.highAcc) };
}

export type InstrumentId = keyof typeof INSTRUMENTS;

export const DEFAULT_INSTRUMENT: InstrumentId = "alto-sax";

/** Every instrument except drum set (for features about pitches and notes). */
export const MELODIC_INSTRUMENTS = (Object.keys(INSTRUMENTS) as InstrumentId[]).filter((id) => id !== "drums");

export function isInstrument(id: unknown): id is InstrumentId {
  return typeof id === "string" && id in INSTRUMENTS;
}

// Drum set notation: where each drum sits on the staff (ABC note), its sound, and note head.
export const DRUM_KIT = [
  { note: "F", name: "kick drum", sound: "acoustic-bass-drum", head: "" },
  { note: "c", name: "snare", sound: "acoustic-snare", head: "" },
  { note: "e", name: "high tom", sound: "high-tom", head: "" },
  { note: "d", name: "mid tom", sound: "low-mid-tom", head: "" },
  { note: "A", name: "floor tom", sound: "high-floor-tom", head: "" },
  { note: "^g", name: "closed hi-hat", sound: "closed-hi-hat", head: "x" },
  { note: "D", name: "hi-hat with foot (pedal)", sound: "pedal-hi-hat", head: "x" },
  { note: "^f", name: "ride cymbal", sound: "ride-cymbal-1", head: "x" },
  { note: "^a", name: "crash cymbal", sound: "crash-cymbal-1", head: "x" },
] as const;
