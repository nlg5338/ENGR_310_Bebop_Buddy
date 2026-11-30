// Small pitch helpers shared by the range picker, the API route, and the solo checker.
//
// A "step" is a white-key position on the staff, counted from middle C:
// 0 = C4, 1 = D4, 7 = C5, -1 = B3. It's what clicking a line or space on a staff gives you.

const LETTERS = "CDEFGAB";
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];

const floorDiv = (a: number, b: number) => Math.floor(a / b);
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** MIDI number of the natural note at a staff step (C4 = 60). */
export function stepToMidi(step: number): number {
  return 60 + 12 * floorDiv(step, 7) + SEMITONES[mod(step, 7)];
}

/** "C4", "F♯5", "B♭3"... from a staff step and an optional accidental (-1 flat, 1 sharp). */
export function stepName(step: number, accidental = 0): string {
  const sign = accidental === 1 ? "♯" : accidental === -1 ? "♭" : "";
  return `${LETTERS[mod(step, 7)]}${sign}${4 + floorDiv(step, 7)}`;
}

/** Staff step from a natural note name like "E6". */
export function nameToStep(name: string): number {
  const letter = LETTERS.indexOf(name[0].toUpperCase());
  const octave = Number(name.slice(1));
  return (octave - 4) * 7 + letter;
}

const FLAT_NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

/** Readable name for any MIDI note, using flats: 70 -> "B♭4". */
export function midiName(midi: number): string {
  return `${FLAT_NAMES[mod(midi, 12)]}${floorDiv(midi, 12) - 1}`;
}

/** ABC spelling for any MIDI note (flats): 60 -> "C", 72 -> "c", 58 -> "_B,". */
export function midiToAbc(midi: number): string {
  const name = FLAT_NAMES[mod(midi, 12)];
  const octave = floorDiv(midi, 12) - 1;
  const accidental = name.endsWith("♭") ? "_" : "";
  const letter = name[0];
  if (octave >= 5) return accidental + letter.toLowerCase() + "'".repeat(octave - 5);
  return accidental + letter + ",".repeat(4 - octave);
}

const ACCIDENTAL_OFFSET: Record<string, number> = { sharp: 1, flat: -1, natural: 0, dblsharp: 2, dblflat: -2 };

/**
 * MIDI number of a note as abcjs parses it (with K:C). `barAccidentals` carries
 * accidentals forward to later notes in the same bar, as ABC does.
 */
export function abcjsPitchToMidi(
  pitch: { pitch: number; accidental?: string },
  barAccidentals: Map<number, number>,
): number {
  if (pitch.accidental) barAccidentals.set(pitch.pitch, ACCIDENTAL_OFFSET[pitch.accidental] ?? 0);
  return stepToMidi(pitch.pitch) + (barAccidentals.get(pitch.pitch) ?? 0);
}
