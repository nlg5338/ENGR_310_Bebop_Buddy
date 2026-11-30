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
  // Default comfortable solo range as the player reads it (written pitch, natural notes).
  // Users can change it on the staff in the Solo studio.
  range: readonly [low: string, high: string];
  program: number; // General MIDI sound for playback
};

export const INSTRUMENTS = {
  flute: { label: "Flute", key: "C", clef: "treble", transpose: 0, range: ["D4", "G6"], program: 73 },
  clarinet: { label: "Clarinet", key: "B♭", clef: "treble", transpose: 2, range: ["G3", "C6"], program: 71 },
  "soprano-sax": { label: "Soprano Saxophone", key: "B♭", clef: "treble", transpose: 2, range: ["C4", "C6"], program: 64 },
  "alto-sax": { label: "Alto Saxophone", key: "E♭", clef: "treble", transpose: 9, range: ["C4", "E6"], program: 65 },
  "tenor-sax": { label: "Tenor Saxophone", key: "B♭", clef: "treble", transpose: 14, range: ["C4", "E6"], program: 66 },
  "bari-sax": { label: "Baritone Saxophone", key: "E♭", clef: "treble", transpose: 21, range: ["C4", "E6"], program: 67 },
  "f-horn": { label: "F Horn", key: "F", clef: "treble", transpose: 7, range: ["C4", "G5"], program: 60 },
  trumpet: { label: "Trumpet", key: "B♭", clef: "treble", transpose: 2, range: ["C4", "A5"], program: 56 },
  trombone: { label: "Trombone", key: "C", clef: "bass", transpose: 0, range: ["F2", "A4"], program: 57 },
  baritone: { label: "Baritone", key: "C", clef: "bass", transpose: 0, range: ["F2", "A4"], program: 57 },
  tuba: { label: "Tuba", key: "C", clef: "bass", transpose: 0, range: ["C2", "C4"], program: 58 },
  "bass-guitar": { label: "Bass Guitar", key: "C", clef: "bass", transpose: 12, range: ["E2", "G4"], program: 33 },
  guitar: { label: "Guitar", key: "C", clef: "treble", transpose: 12, range: ["A3", "E6"], program: 26 },
  piano: { label: "Piano", key: "C", clef: "treble", transpose: 0, range: ["C4", "C6"], program: 0 },
  drums: { label: "Drum Set", key: "C", clef: "perc", transpose: 0, range: ["C4", "C4"], program: 0 },
} as const satisfies Record<string, Instrument>;

/** A range as staff steps in written pitch (see lib/pitch.ts). */
/** -1 = flat, 0 = natural, 1 = sharp. */
export type Accidental = -1 | 0 | 1;

/** A range as staff steps in written pitch (see lib/pitch.ts), each end with an optional sharp or flat. */
export type StepRange = { low: number; high: number; lowAcc: Accidental; highAcc: Accidental };

export function defaultRange(id: InstrumentId): StepRange {
  const [low, high] = INSTRUMENTS[id].range;
  return { low: nameToStep(low), high: nameToStep(high), lowAcc: 0, highAcc: 0 };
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
export function cleanRange(id: InstrumentId, value: unknown): StepRange {
  const clef = INSTRUMENTS[id].clef;
  if (clef === "perc") return defaultRange(id);
  const v = value as Partial<StepRange> | null;
  const span = PICKER_SPAN[clef];
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= span.low && (n as number) <= span.high;
  const acc = (a: unknown): Accidental => (a === -1 || a === 1 ? a : 0);
  if (!v || !ok(v.low) || !ok(v.high) || v.high - v.low < 4) return defaultRange(id);
  return { low: v.low, high: v.high, lowAcc: acc(v.lowAcc), highAcc: acc(v.highAcc) };
}

export type InstrumentId = keyof typeof INSTRUMENTS;

export const DEFAULT_INSTRUMENT: InstrumentId = "alto-sax";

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
