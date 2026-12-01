"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FREE_LESSONS, LESSONS } from "@/lib/lessons";

/** The lesson path with each lesson's status: passed, open, or locked (Pro). */
export function ShedPath() {
  const [progress, setProgress] = useState<{ completed: string[]; pro: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/shed")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setProgress(data))
      .catch(() => {});
  }, []);

  const completed = progress?.completed ?? [];
  const done = LESSONS.filter((l) => completed.includes(l.id)).length;
  const nextId = LESSONS.find((l) => !completed.includes(l.id))?.id;

  return (
    <>
      <div className="shed-progress" aria-label={`${done} of ${LESSONS.length} lessons passed`}>
        <div className="shed-progress-bar" style={{ width: `${(done / LESSONS.length) * 100}%` }} />
      </div>
      <p className="hint">{done} of {LESSONS.length} lessons passed</p>

      <ol className="lesson-list">
        {LESSONS.map((lesson, i) => {
          const passed = completed.includes(lesson.id);
          const locked = i >= FREE_LESSONS && progress !== null && !progress.pro;
          return (
            <li key={lesson.id}>
              <Link href={`/shed/${lesson.id}`} className={`card lesson-card${lesson.id === nextId ? " lesson-next" : ""}`}>
                <span className="step-num">{i + 1}</span>
                <span className="lesson-text">
                  <h3>{lesson.title}</h3>
                  <p>{lesson.summary}</p>
                </span>
                <span className={`lesson-status${passed ? " is-passed" : locked ? " is-locked" : ""}`}>
                  {passed ? "✓ Passed" : locked ? "🔒 Pro" : lesson.id === nextId ? "Start →" : "Open"}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      <Link href="/shed/custom" className="card lesson-card custom-lesson-card">
        <span className="step-num">✨</span>
        <span className="lesson-text">
          <h3>Custom lesson</h3>
          <p>Ask Buddy to teach you any topic, or get a surprise lesson.</p>
        </span>
        <span className="lesson-status">Create →</span>
      </Link>
    </>
  );
}
