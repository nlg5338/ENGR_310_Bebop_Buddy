// A plain module (not "use client"), so server and browser rendering both get the real function.

import { defaultRange, INSTRUMENTS, type InstrumentId } from "@/lib/instruments";
import { stepToMidi } from "@/lib/pitch";

const EXAMPLE_CENTER = 72; // lesson examples sit around concert C5

/**
 * How far to shift a lesson example's written part: the instrument's transposition, plus whole
 * octaves so it sits in the middle of the instrument's range (e.g. down two for trombone).
 */
export function partShift(id: InstrumentId): number {
  const { transpose } = INSTRUMENTS[id];
  const range = defaultRange(id, "intermediate");
  const center = (stepToMidi(range.low) + stepToMidi(range.high)) / 2;
  return transpose + 12 * Math.round((center - (EXAMPLE_CENTER + transpose)) / 12);
}
