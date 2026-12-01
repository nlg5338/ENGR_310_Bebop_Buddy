"use client";

import "abcjs/abcjs-audio.css";
import { useEffect, useRef } from "react";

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
