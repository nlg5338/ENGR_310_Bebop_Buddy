"use client";

import { useState } from "react";
import { PICKER_SPAN, type Accidental, type StepRange } from "@/lib/instruments";
import { stepName } from "@/lib/pitch";

// A clickable staff for choosing the lowest and highest notes of a solo.
// Click a line or space to set the selected end; the other end is picked next.

const HALF_SPACE = 6; // vertical distance between neighboring steps (line -> space)
const PAD_Y = 18;
const WIDTH = 340;
const STAFF_LEFT = 12;
const LOW_X = 150;
const HIGH_X = 250;

// Staff lines (as steps from middle C) for each clef.
const LINES = {
  treble: [2, 4, 6, 8, 10], // E4 G4 B4 D5 F5
  bass: [-10, -8, -6, -4, -2], // G2 B2 D3 F3 A3
} as const;

type Clef = "treble" | "bass";

const ACCIDENTALS: { value: Accidental; symbol: string; name: string }[] = [
  { value: -1, symbol: "♭", name: "Flat" },
  { value: 0, symbol: "♮", name: "Natural" },
  { value: 1, symbol: "♯", name: "Sharp" },
];

export function RangeStaff({ clef, range, onChange }: {
  clef: Clef;
  range: StepRange;
  onChange: (range: StepRange) => void;
}) {
  const [editing, setEditing] = useState<"low" | "high">("low");
  const [hover, setHover] = useState<number | null>(null);

  const span = PICKER_SPAN[clef];
  const height = (span.high - span.low) * HALF_SPACE + PAD_Y * 2;
  const y = (step: number) => PAD_Y + (span.high - step) * HALF_SPACE;
  const lines = LINES[clef];
  const bottom = lines[0];
  const top = lines[lines.length - 1];

  function stepAt(event: React.MouseEvent<SVGSVGElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const svgY = ((event.clientY - rect.top) / rect.height) * height;
    const step = span.high - Math.round((svgY - PAD_Y) / HALF_SPACE);
    return Math.min(span.high, Math.max(span.low, step));
  }

  // Sets one end of the range (as a natural note), keeping low below high and at least a 5th apart.
  function setEnd(end: "low" | "high", step: number) {
    let { low, high, lowAcc, highAcc } = range;
    if (end === "low") [low, lowAcc] = [step, 0];
    else [high, highAcc] = [step, 0];
    if (low > high) [low, high, lowAcc, highAcc] = [high, low, highAcc, lowAcc];
    if (high - low < 4) {
      if (end === "low") high = Math.min(span.high, low + 4);
      else low = Math.max(span.low, high - 4);
    }
    onChange({ low, high, lowAcc, highAcc });
  }

  function setAccidental(end: "low" | "high", accidental: Accidental) {
    onChange(end === "low" ? { ...range, lowAcc: accidental } : { ...range, highAcc: accidental });
  }

  function handleClick(event: React.MouseEvent<SVGSVGElement>) {
    setEnd(editing, stepAt(event));
    setEditing(editing === "low" ? "high" : "low");
  }

  // Short ledger lines for a note above or below the staff.
  function ledgers(step: number, x: number) {
    const steps: number[] = [];
    for (let s = bottom - 2; s >= step; s -= 2) steps.push(s);
    for (let s = top + 2; s <= step; s += 2) steps.push(s);
    return steps.map((s) => (
      <line key={`${x}-${s}`} x1={x - 13} x2={x + 13} y1={y(s)} y2={y(s)} className="staff-line" />
    ));
  }

  function note(step: number, x: number, className: string, accidental: Accidental = 0) {
    return (
      <g className={className}>
        {ledgers(step, x)}
        {accidental !== 0 && (
          <text x={x - 22} y={y(step) + 6} className="accidental">
            {accidental === 1 ? "♯" : "♭"}
          </text>
        )}
        <ellipse cx={x} cy={y(step)} rx={8} ry={5.5} transform={`rotate(-20 ${x} ${y(step)})`} />
      </g>
    );
  }

  return (
    <div className="range-picker">
      <div className="range-ends">
        {(["low", "high"] as const).map((end) => (
          <div key={end} className={`range-end${editing === end ? " range-end-on" : ""}`}>
            <button type="button" className="range-end-label" onClick={() => setEditing(end)}>
              {end === "low" ? "Lowest" : "Highest"}: <strong>{stepName(range[end], range[`${end}Acc`])}</strong>
            </button>
            <span className="acc-toggle" role="group" aria-label={`${end === "low" ? "Lowest" : "Highest"} note accidental`}>
              {ACCIDENTALS.map(({ value, symbol, name }) => (
                <button
                  key={value}
                  type="button"
                  className={range[`${end}Acc`] === value ? "acc-on" : ""}
                  aria-pressed={range[`${end}Acc`] === value}
                  aria-label={name}
                  onClick={() => setAccidental(end, value)}
                >
                  {symbol}
                </button>
              ))}
            </span>
            <button
              type="button"
              className="nudge"
              aria-label={`Move ${end === "low" ? "lowest" : "highest"} note down`}
              onClick={() => setEnd(end, Math.max(span.low, range[end] - 1))}
            >
              ▼
            </button>
            <button
              type="button"
              className="nudge"
              aria-label={`Move ${end === "low" ? "lowest" : "highest"} note up`}
              onClick={() => setEnd(end, Math.min(span.high, range[end] + 1))}
            >
              ▲
            </button>
          </div>
        ))}
      </div>

      <svg
        className="range-staff"
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`Range from ${stepName(range.low, range.lowAcc)} to ${stepName(range.high, range.highAcc)}. Click the staff to set the ${editing === "low" ? "lowest" : "highest"} note.`}
        onClick={handleClick}
        onMouseMove={(e) => setHover(stepAt(e))}
        onMouseLeave={() => setHover(null)}
      >
        {/* Shaded band showing the chosen range */}
        <rect
          x={LOW_X - 20}
          width={HIGH_X - LOW_X + 40}
          y={y(range.high) - HALF_SPACE}
          height={y(range.low) - y(range.high) + HALF_SPACE * 2}
          rx={6}
          className="range-band"
        />

        {lines.map((s) => (
          <line key={s} x1={STAFF_LEFT} x2={WIDTH - 8} y1={y(s)} y2={y(s)} className="staff-line" />
        ))}
        <text
          x={STAFF_LEFT + 2}
          y={clef === "treble" ? y(bottom) + 14 : y(top) + 30}
          className={clef === "treble" ? "clef clef-treble" : "clef clef-bass"}
        >
          {clef === "treble" ? "𝄞" : "𝄢"}
        </text>

        {note(range.low, LOW_X, "range-note", range.lowAcc)}
        {note(range.high, HIGH_X, "range-note", range.highAcc)}
        <text x={LOW_X} y={y(range.low) + 22} className="range-note-name">{stepName(range.low, range.lowAcc)}</text>
        <text x={HIGH_X} y={y(range.high) - 14} className="range-note-name">{stepName(range.high, range.highAcc)}</text>

        {hover !== null && (
          <>
            {note(hover, editing === "low" ? LOW_X : HIGH_X, "ghost-note")}
            <text x={editing === "low" ? LOW_X + 30 : HIGH_X + 30} y={y(hover) + 4} className="ghost-name">
              {stepName(hover)}
            </text>
          </>
        )}
      </svg>
      <p className="hint range-hint">
        Click the staff to set your <strong>{editing === "low" ? "lowest" : "highest"}</strong> note, or use ▼ ▲.
      </p>
    </div>
  );
}
