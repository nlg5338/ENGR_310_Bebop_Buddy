"use client";

import { useEffect, useState } from "react";
import { DEFAULT_INSTRUMENT, INSTRUMENTS, isInstrument, type InstrumentId } from "@/lib/instruments";
import type { NoteFact } from "@/lib/line-check";
import { progressionText, transposeAnalysis, type Analysis } from "@/lib/music";

type Level = "beginner" | "intermediate" | "advanced";
type Rating = "strong" | "good" | "tension" | "avoid";
type Review = {
  bars: { notes: { rating: Rating; comment: string }[]; summary: string }[];
  overall: string;
  try_next: string;
};
type Progression = { title: string; tip: string; analysis: Analysis };

const LEVEL_NAMES: Record<Level, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const RATING_LABELS: Record<Rating, string> = { strong: "Strong", good: "Good", tension: "Tension", avoid: "Avoid" };
const LEVEL_KEY = "bebop-buddy-level"; // shared with the Solo studio
const MELODIC = (Object.keys(INSTRUMENTS) as InstrumentId[]).filter((id) => id !== "drums");

export function LineCoachStudio() {
  const [instrument, setInstrument] = useState<InstrumentId>(DEFAULT_INSTRUMENT);
  const [level, setLevel] = useState<Level>("beginner");
  const [progression, setProgression] = useState<Progression | null>(null);
  const [notes, setNotes] = useState<string[]>(["", "", "", ""]);
  const [showHints, setShowHints] = useState(false);
  const [loading, setLoading] = useState<"progression" | "check" | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ review: Review; facts: NoteFact[][] } | null>(null);
  const [remaining, setRemaining] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LEVEL_KEY);
      // Reading the saved level after the first render keeps server and browser HTML the same.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved === "beginner" || saved === "intermediate" || saved === "advanced") setLevel(saved);
    } catch {
      // Storage unavailable: start at Beginner.
    }
    fetch("/api/solo")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setRemaining(data.remaining ?? null))
      .catch(() => {});
  }, []);

  // The chords as this player reads them (B♭, E♭ and F instruments see them transposed).
  const written = progression ? transposeAnalysis(progression.analysis, INSTRUMENTS[instrument].transpose) : null;

  async function getProgression() {
    setLoading("progression");
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/check/progression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setProgression(data);
      setNotes(["", "", "", ""]);
      setShowHints(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(null);
    }
  }

  async function checkNotes(event: React.FormEvent) {
    event.preventDefault();
    if (!progression) return;
    setLoading("check");
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progression: progressionText(progression.analysis), instrument, notes }),
      });
      const data = await res.json();
      if ("remaining" in data) setRemaining(data.remaining);
      if (!res.ok) {
        if (res.status === 429) setRemaining(0);
        throw new Error(data.error ?? "Something went wrong.");
      }
      setResult({ review: data.review, facts: data.facts });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="studio">
      <section className="card studio-form">
        <div className="studio-options check-options">
          <label className="field">
            <span>Instrument</span>
            <select
              value={instrument}
              onChange={(e) => {
                if (!isInstrument(e.target.value)) return;
                setInstrument(e.target.value);
                setResult(null); // notes are read in the instrument's key, so old feedback no longer applies
              }}
            >
              {MELODIC.map((id) => (
                <option key={id} value={id}>{INSTRUMENTS[id].label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Level</span>
            <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              {(Object.keys(LEVEL_NAMES) as Level[]).map((id) => (
                <option key={id} value={id}>{LEVEL_NAMES[id]}</option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" className="btn btn-primary" onClick={getProgression} disabled={loading !== null}>
          {loading === "progression" ? "Buddy is picking chords…" : progression ? "Give me a new progression" : "Give me a progression"}
        </button>
        {error && !progression && <div className="form-error">{error}</div>}
      </section>

      {progression && written && (
        <form className="card" onSubmit={checkNotes}>
          <h2 className="studio-heading">{progression.title}</h2>
          <p className="lead check-tip">{progression.tip}</p>
          {INSTRUMENTS[instrument].transpose % 12 !== 0 && (
            <p className="hint">Chords are shown in {INSTRUMENTS[instrument].key} for {INSTRUMENTS[instrument].label}. Type your notes as you&apos;d read them.</p>
          )}

          <div className="check-bars">
            {written.bars.map((bar, b) => (
              <label key={b} className="check-bar">
                <span className="check-bar-num">Bar {b + 1}</span>
                <strong className="check-chord">{bar[0].symbol}</strong>
                {showHints && (
                  <small className="check-hint">
                    {bar[0].scale}: {bar[0].scaleNotes.join(" ")} · guide tones {bar[0].guideTones.join(" ")}
                  </small>
                )}
                <input
                  value={notes[b]}
                  onChange={(e) => setNotes(notes.map((n, i) => (i === b ? e.target.value : n)))}
                  placeholder="e.g. F A C E"
                  aria-label={`Your notes for bar ${b + 1}, ${bar[0].symbol}`}
                  required
                />
              </label>
            ))}
          </div>
          <p className="hint">
            List the notes you&apos;d play over each chord, in order (up to 8 per bar). Use letter names like F, Bb, C#.{" "}
            <button type="button" className="link-button" onClick={() => setShowHints(!showHints)}>
              {showHints ? "Hide hints" : "Show hints"}
            </button>
          </p>

          <button type="submit" className="btn btn-primary" disabled={loading !== null || remaining === 0}>
            {loading === "check" ? "Buddy is listening…" : "Check my notes"}
          </button>
          {remaining === null && <p className="hint">⭐ Pro: unlimited checks.</p>}
          {typeof remaining === "number" && (
            <p className="hint">
              {remaining > 0 ? `${remaining} free AI use${remaining === 1 ? "" : "s"} left today (shared with the Solo studio). ` : "No free AI uses left today. "}
              <a href="/dashboard">Go Pro</a> for unlimited.
            </p>
          )}
          {error && <div className="form-error">{error}</div>}
        </form>
      )}

      {result && written && (
        <section className="card">
          <h2 className="studio-heading">Buddy&apos;s feedback</h2>
          <p className="solo-explanation">{result.review.overall}</p>

          {result.review.bars.map((bar, b) => (
            <div key={b} className="feedback-bar">
              <h3>
                Bar {b + 1}: <span className="check-chord">{written.bars[b][0].symbol}</span>
              </h3>
              <ol className="feedback-notes">
                {bar.notes.map((n, i) => (
                  <li key={i} className={`feedback-note rating-${n.rating}`}>
                    <span className="note-chip">
                      <strong>{result.facts[b][i]?.note}</strong>
                      <em>{RATING_LABELS[n.rating]}</em>
                    </span>
                    <span>
                      {n.comment}
                      <small>{result.facts[b][i]?.role}</small>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="feedback-summary">{bar.summary}</p>
            </div>
          ))}

          {/* Only show a real suggestion (the AI once returned a placeholder word here). */}
          {(result.review.try_next ?? "").trim().split(/\s+/).length >= 4 && (
            <div className="next-step">
              <strong>Try next:</strong> {result.review.try_next}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
