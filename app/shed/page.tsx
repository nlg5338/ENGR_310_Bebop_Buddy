import { Suspense } from "react";
import { ShedPath } from "./shed-path";
import { RequireLogin, ShedHeader } from "./shell";

export default function ShedPage() {
  return (
    <>
      <ShedHeader />
      <main className="dashboard container">
        <h1>The Shed</h1>
        <p className="lead">
          Step-by-step improv lessons, from your first chord tones to real bebop lines. Read the idea, hear an
          example, then write your own line and pass the lesson.
        </p>
        <Suspense fallback={<p>Loading…</p>}>
          <RequireLogin>
            <ShedPath />
          </RequireLogin>
        </Suspense>
      </main>
    </>
  );
}
