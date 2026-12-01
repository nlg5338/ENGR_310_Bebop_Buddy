"use client";

import "abcjs/abcjs-audio.css";
import { useEffect, useRef } from "react";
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

/**
 * Renders ABC as sheet music with a play bar. `transpose` shifts only the written part
 * (abcjs keeps playback at the original pitch), so a B♭ player can read their own key.
 */
export function SheetMusic({ abc, transpose, program }: { abc: string; transpose: number; program: number }) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const abcjs = (await import("abcjs")).default;
      if (cancelled || !sheetRef.current || !playerRef.current) return;
      const [visualObj] = abcjs.renderAbc(sheetRef.current, abc, {
        responsive: "resize",
        add_classes: true,
        paddingtop: 0,
        visualTranspose: transpose,
      });
      if (!abcjs.synth.supportsAudio()) return;

      const sheet = sheetRef.current;
      const cursor = {
        onEvent(event: { elements?: HTMLElement[][] }) {
          sheet.querySelectorAll(".playing").forEach((el) => el.classList.remove("playing"));
          event.elements?.flat().forEach((el) => el.classList.add("playing"));
        },
        onFinished() {
          sheet.querySelectorAll(".playing").forEach((el) => el.classList.remove("playing"));
        },
      };
      const controller = new abcjs.synth.SynthController();
      controller.load(playerRef.current, cursor, { displayPlay: true, displayProgress: true, displayLoop: true, displayWarp: true });
      await controller.setTune(visualObj, false, { program, chordprog: 0, bassprog: 32 });
    })();
    return () => {
      cancelled = true;
    };
  }, [abc, transpose, program]);

  return (
    <>
      <div ref={sheetRef} className="sheet" />
      <div ref={playerRef} className="player" />
    </>
  );
}
