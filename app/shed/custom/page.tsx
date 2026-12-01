import { Suspense } from "react";
import Link from "next/link";
import { RequireLogin, ShedHeader } from "../shell";
import { CustomLessonView } from "./custom-lesson-view";

export default function CustomLessonPage() {
  return (
    <>
      <ShedHeader />
      <main className="dashboard container lesson-page">
        <p className="hint">
          <Link href="/shed">The Shed</Link> · Custom lesson
        </p>
        <h1>Custom lesson</h1>
        <p className="lead">
          Ask Buddy to teach you anything about jazz improvisation, or let Buddy surprise you with a topic. You&apos;ll
          get an explanation, an example to hear, and a goal to practice.
        </p>
        <Suspense fallback={<p>Loading…</p>}>
          <RequireLogin>
            <CustomLessonView />
          </RequireLogin>
        </Suspense>
      </main>
    </>
  );
}
