"use client";

import { useEffect, useState } from "react";
import { INSTRUMENTS, isInstrument, MELODIC_INSTRUMENTS, type InstrumentId } from "@/lib/instruments";
import { analyzeProgression, transposeAnalysis } from "@/lib/music";
import { SHED_INSTRUMENT_KEY } from "../storage-keys";
import { partShift } from "../part-shift";
import { SheetMusic } from "../sheet-music";

type Level = "beginner" | "intermediate" | "advanced";
type Rating = "strong" | "good" | "tension" | "avoid";
type Lesson = {
  title: string;
  summary: string;
  explanation: string[];
  goal: string;
  example_note: string;
  abc: string;
  progression: string;
};
type Review = {
  bars: { notes: { rating: Rating; comment: string }[] }[];
  overall: string;
  goal_met: boolean;
  goal_feedback: string;
};

const LEVEL_NAMES: Record<Level, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const LEVEL_KEY = "bebop-buddy-level"; // shared with the Solo studio
const LESSON_KEY = "bebop-buddy-custom-lesson"; // the last custom lesson, so a reload keeps it
const TOPIC_IDEAS = ["The blues scale", "Tritone substitution", "Using the 9th", "Call and response", "Pentatonic patterns"];

export function CustomLessonView() {
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState<Level>("beginner");
  const [instrument, setInstrument] = useState<InstrumentId>("alto-sax");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [creating, setCreating] = useState<"topic" | "surprise" | null>(null);
  const [notes, setNotes] = useState(["", "", "", ""]);
  const [review, setReview] = useState<Review | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    try {
      const savedLevel = localStorage.getItem(LEVEL_KEY);
      // Reading saved settings after the first render keeps server and browser HTML the same.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (savedLevel === "beginner" || savedLevel === "intermediate" || savedLevel === "advanced") setLevel(savedLevel);
      const savedInstrument = localStorage.getItem(SHED_INSTRUMENT_KEY);
      if (isInstrument(savedInstrument) && savedInstrument !== "drums") setInstrument(savedInstrument);
      const savedLesson = localStorage.getItem(LESSON_KEY);
      if (savedLesson) setLesson(JSON.parse(savedLesson));
    } catch {
      // Storage unavailable or old data: start fresh.
    }
    fetch("/api/solo")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setRemaining(data.remaining ?? null))
      .catch(() => {});
  }, []);

  const inst = INSTRUMENTS[instrument];
  const concert = lesson ? analyzeProgression(lesson.progression) : null;
  const written = concert && !("unknown" in concert) ? transposeAnalysis(concert.analysis, inst.transpose) : null;
  // The AI writes the example in treble clef; bass-clef players get it in their clef.
  const exampleAbc = lesson ? lesson.abc.replace(/^K:C$/m, inst.clef === "bass" ? "K:C clef=bass" : "K:C") : "";

  async function createLesson(surprise: boolean) {
    setCreating(surprise ? "surprise" : "topic");
    setError("");
    setReview(null);
    try {
      const res = await fetch("/api/shed/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: surprise ? null : topic, level }),
      });
      const data = await res.json();
      if ("remaining" in data) setRemaining(data.remaining);
      if (!res.ok) {
        if (res.status === 429) setRemaining(0);
        throw new Error(data.error ?? "Something went wrong.");
      }
      setLesson(data.lesson);
      setNotes(["", "", "", ""]);
      try {
        localStorage.setItem(LESSON_KEY, JSON.stringify(data.lesson));
      } catch {
        // Storage unavailable: the lesson still shows for this visit.
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setCreating(null);
    }
  }

  async function checkLine(event: React.FormEvent) {
    event.preventDefault();
    if (!lesson) return;
    setChecking(true);
    setError("");
    setReview(null);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progression: lesson.progression, instrument, notes, goal: lesson.goal }),
      });
      const data = await res.json();
      if ("remaining" in data) setRemaining(data.remaining);
      if (!res.ok) {
        if (res.status === 429) setRemaining(0);
        throw new Error(data.error ?? "Something went wrong.");
      }
      setReview(data.review);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setChecking(false);
    }
  }

  function changeInstrument(id: string) {
    if (!isInstrument(id) || id === "drums") return;
    setInstrument(id);
    setReview(null);
    try {
      localStorage.setItem(SHED_INSTRUMENT_KEY, id);
    } catch {
      // Storage unavailable.
    }
  }

  const usesNote =
    remaining === null ? "⭐ Pro: unlimited." : typeof remaining === "number" ? `${remaining} free AI use${remaining === 1 ? "" : "s"} left today.` : "";

  return (
    <div className="studio">
      <section className="card studio-form">
        <label className="field">
          <span>What do you want to learn?</span>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            maxLength={120}
            placeholder="e.g. How do I use the blues scale over a ii–V?"
          />
        </label>
        <div className="presets">
          {TOPIC_IDEAS.map((idea) => (
            <button key={idea} type="button" className="chip" onClick={() => setTopic(idea)}>
              {idea}
            </button>
          ))}
        </div>
        <div className="studio-options check-options">
          <label className="field">
            <span>Level</span>
            <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              {(Object.keys(LEVEL_NAMES) as Level[]).map((id) => (
                <option key={id} value={id}>{LEVEL_NAMES[id]}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Instrument</span>
            <select value={instrument} onChange={(e) => changeInstrument(e.target.value)}>
              {MELODIC_INSTRUMENTS.map((id) => (
                <option key={id} value={id}>{INSTRUMENTS[id].label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="hero-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => createLesson(false)}
            disabled={creating !== null || !topic.trim() || remaining === 0}
          >
            {creating === "topic" ? "Buddy is writing your lesson…" : "Create my lesson"}
          </button>
          <button
            type="button"
            className="btn btn-ghost surprise-btn"
            onClick={() => createLesson(true)}
            disabled={creating !== null || remaining === 0}
          >
            {creating === "surprise" ? "Picking a topic…" : "🎲 Surprise me"}
          </button>
        </div>
        <p className="hint">Each new lesson and each check uses 1 AI use. {usesNote}</p>
        {error && !lesson && <div className="form-error">{error}</div>}
      </section>

      {lesson && (
        <>
          <section className="card">
            <span className="plan-pill">Custom lesson</span>
            <h2 className="studio-heading">{lesson.title}</h2>
            <p className="lead">{lesson.summary}</p>
            {lesson.explanation.map((p) => (
              <p key={p} className="lesson-paragraph">{p}</p>
            ))}
            <div className="lesson-rule">
              <strong>Your goal</strong>
              <p>{lesson.goal}</p>
            </div>
          </section>

          <section className="card">
            <h2 className="studio-heading">Hear it</h2>
            <SheetMusic abc={exampleAbc} transpose={partShift(instrument)} program={inst.program} />
            <p className="hint">{lesson.example_note} (Written for {inst.label}.)</p>
          </section>

          {written && (
            <form className="card" onSubmit={checkLine}>
              <h2 className="studio-heading">Your turn</h2>
              <div className="check-bars">
                {written.bars.map((bar, b) => (
                  <label key={b} className="check-bar">
                    <span className="check-bar-num">Bar {b + 1}</span>
                    <strong className="check-chord">{bar[0].symbol}</strong>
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
                Write the notes you&apos;d play to meet the goal, in order.
                {inst.transpose % 12 !== 0 && ` Chords are shown in ${inst.key} for ${inst.label}; type notes as you'd read them.`}
              </p>
              <button type="submit" className="btn btn-primary" disabled={checking || remaining === 0}>
                {checking ? "Buddy is listening…" : "Check my line"}
              </button>
              {error && <div className="form-error">{error}</div>}

              {review && (
                <>
                  <div className={`lesson-result${review.goal_met ? " is-passed" : ""}`}>
                    <strong>{review.goal_met ? "✓ Goal met!" : "Not quite yet"}</strong>
                    <p>{review.goal_feedback}</p>
                  </div>
                  <div className="lesson-feedback">
                    <p>{review.overall}</p>
                    {review.bars.map((bar, b) => (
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
                </>
              )}
            </form>
          )}
        </>
      )}
    </div>
  );
}
