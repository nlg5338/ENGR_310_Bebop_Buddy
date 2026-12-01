"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { beamEighthNotes } from "@/lib/beaming";
import { defaultRange, INSTRUMENTS, isInstrument, type InstrumentId } from "@/lib/instruments";
import { FREE_LESSONS, lessonIndex, LESSONS, PRACTICE_KEYS } from "@/lib/lessons";
import { analyzeProgression, transposeAnalysis } from "@/lib/music";
import { stepToMidi } from "@/lib/pitch";
import { SheetMusic } from "../sheet-music";

type Rating = "strong" | "good" | "tension" | "avoid";
type Feedback = { bars: { notes: { rating: Rating; comment: string }[] }[]; overall: string };

const INSTRUMENT_KEY = "bebop-buddy-shed-instrument";
const MELODIC = (Object.keys(INSTRUMENTS) as InstrumentId[]).filter((id) => id !== "drums");
const EXAMPLE_CENTER = 72; // the examples sit around concert C5

/**
 * How far to shift the example's written part: the instrument's transposition, plus whole
 * octaves so it sits in the middle of the instrument's range (e.g. down two for trombone).
 */
function displayShift(id: InstrumentId): number {
  const { transpose } = INSTRUMENTS[id];
  const range = defaultRange(id, "intermediate");
  const center = (stepToMidi(range.low) + stepToMidi(range.high)) / 2;
  return transpose + 12 * Math.round((center - (EXAMPLE_CENTER + transpose)) / 12);
}

export function LessonView({ lessonId }: { lessonId: string }) {
  const index = lessonIndex(lessonId);
  const lesson = LESSONS[index];
  const nextLesson = LESSONS[index + 1];

  const [progress, setProgress] = useState<{ completed: string[]; pro: boolean } | null>(null);
  const [instrument, setInstrument] = useState<InstrumentId>("alto-sax");
  const [keyIndex, setKeyIndex] = useState(0);
  const [notes, setNotes] = useState(["", "", "", ""]);
  const [showHints, setShowHints] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ passed: boolean; messages: string[] } | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [askingBuddy, setAskingBuddy] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(INSTRUMENT_KEY);
      // Reading saved settings after the first render keeps server and browser HTML the same.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (isInstrument(saved) && saved !== "drums") setInstrument(saved);
    } catch {
      // Storage unavailable: use the default instrument.
    }
    fetch("/api/shed")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setProgress(data))
      .catch(() => {});
  }, []);

  const locked = index >= FREE_LESSONS && progress !== null && !progress.pro;
  const passed = progress?.completed.includes(lesson.id) ?? false;

  const inst = INSTRUMENTS[instrument];
  const clef = inst.clef === "bass" ? " clef=bass" : "";
  const exampleAbc = beamEighthNotes(`X:1\nM:4/4\nL:1/8\nQ:1/4=100\nK:C${clef}\n${lesson.example}\n`);

  const practice = PRACTICE_KEYS[keyIndex];
  const concert = analyzeProgression(practice.chords);
  const written = "unknown" in concert ? null : transposeAnalysis(concert.analysis, inst.transpose);

  function changeInstrument(id: string) {
    if (!isInstrument(id) || id === "drums") return;
    setInstrument(id);
    setResult(null);
    setFeedback(null);
    try {
      localStorage.setItem(INSTRUMENT_KEY, id);
    } catch {
      // Storage unavailable.
    }
  }

  async function checkLine(event: React.FormEvent) {
    event.preventDefault();
    setChecking(true);
    setError("");
    setResult(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/shed/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.id, keyIndex, instrument, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setResult(data);
      if (data.passed && progress && !progress.completed.includes(lesson.id)) {
        setProgress({ ...progress, completed: [...progress.completed, lesson.id] });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setChecking(false);
    }
  }

  // Optional detailed feedback from Buddy, using Line Coach (counts as one AI use).
  async function askBuddy() {
    setAskingBuddy(true);
    setError("");
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progression: practice.chords, instrument, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setFeedback(data.review);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setAskingBuddy(false);
    }
  }

  return (
    <div className="studio">
      <section className="card">
        {lesson.explanation.map((p) => (
          <p key={p} className="lesson-paragraph">{p}</p>
        ))}
        <div className="lesson-rule">
          <strong>Your goal</strong>
          <p>{lesson.rule}</p>
        </div>
        {passed && <p className="lesson-passed-note">✓ You&apos;ve passed this lesson. Practice it in another key anytime.</p>}
      </section>

      {locked ? (
        <section className="card lesson-locked">
          <h2 className="studio-heading">🔒 Part of Pro</h2>
          <p>
            The first {FREE_LESSONS} lessons are free. Go Pro to unlock the full path, from approach notes and
            enclosures to the bebop scale.
          </p>
          <Link href="/dashboard" className="btn btn-primary">Upgrade on your dashboard</Link>
        </section>
      ) : (
        <>
          <section className="card">
            <div className="lesson-example-head">
              <h2 className="studio-heading">Hear it</h2>
              <label className="field">
                <span>Instrument</span>
                <select value={instrument} onChange={(e) => changeInstrument(e.target.value)}>
                  {MELODIC.map((id) => (
                    <option key={id} value={id}>{INSTRUMENTS[id].label}</option>
                  ))}
                </select>
              </label>
            </div>
            <SheetMusic abc={exampleAbc} transpose={displayShift(instrument)} program={inst.program} />
            <p className="hint">{lesson.exampleNote} (Note names are in concert pitch; the music is written for {inst.label}.)</p>
          </section>

          {written && (
            <form className="card" onSubmit={checkLine}>
              <h2 className="studio-heading">Your turn</h2>
              <div className="lesson-keys">
                <span className="hint">ii–V–I in</span>
                {PRACTICE_KEYS.map((k, i) => (
                  <button
                    key={k.key}
                    type="button"
                    className={`chip${i === keyIndex ? " chip-on" : ""}`}
                    onClick={() => {
                      setKeyIndex(i);
                      setResult(null);
                      setFeedback(null);
                    }}
                  >
                    {k.key}
                  </button>
                ))}
                <span className="hint">(concert key)</span>
              </div>

              <div className="check-bars">
                {written.bars.map((bar, b) => (
                  <label key={b} className="check-bar">
                    <span className="check-bar-num">Bar {b + 1}</span>
                    <strong className="check-chord">{bar[0].symbol}</strong>
                    {showHints && (
                      <small className="check-hint">
                        Chord tones {bar[0].chordTones.join(" ")} · guide tones {bar[0].guideTones.join(" ")}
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
                {inst.transpose % 12 !== 0 && `Chords are shown in ${inst.key} for ${inst.label}; type notes as you'd read them. `}
                <button type="button" className="link-button" onClick={() => setShowHints(!showHints)}>
                  {showHints ? "Hide hints" : "Show hints"}
                </button>
              </p>

              <button type="submit" className="btn btn-primary" disabled={checking}>
                {checking ? "Checking…" : "Check my line"}
              </button>
              {error && <div className="form-error">{error}</div>}

              {result && (
                <div className={`lesson-result${result.passed ? " is-passed" : ""}`}>
                  {result.passed ? (
                    <>
                      <strong>✓ Lesson passed!</strong>
                      <p>Your line does exactly what this lesson asks.</p>
                      {nextLesson ? (
                        <Link href={`/shed/${nextLesson.id}`} className="btn btn-primary">
                          Next: {nextLesson.title} →
                        </Link>
                      ) : (
                        <p>That&apos;s the whole path. You&apos;re playing bebop lines now! 🎷</p>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>Not quite yet</strong>
                      <ul>
                        {result.messages.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  <button type="button" className="link-button" onClick={askBuddy} disabled={askingBuddy}>
                    {askingBuddy ? "Buddy is listening…" : "Ask Buddy for note-by-note feedback (uses 1 AI use)"}
                  </button>
                </div>
              )}

              {feedback && (
                <div className="lesson-feedback">
                  <p>{feedback.overall}</p>
                  {feedback.bars.map((bar, b) => (
                    <ol key={b} className="feedback-notes">
                      {bar.notes.map((n, i) => (
                        <li key={i} className={`feedback-note rating-${n.rating}`}>
                          <span className="note-chip">
                            <strong>{notes[b].trim().split(/[\s,]+/)[i]}</strong>
                            <em>{n.rating}</em>
                          </span>
                          <span>{n.comment}</span>
                        </li>
                      ))}
                    </ol>
                  ))}
                </div>
              )}
            </form>
          )}
        </>
      )}
    </div>
  );
}
