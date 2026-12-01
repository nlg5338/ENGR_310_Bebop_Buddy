import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { lessonIndex, LESSONS } from "@/lib/lessons";
import { RequireLogin, ShedHeader } from "../shell";
import { LessonView } from "./lesson-view";

// Every lesson page is known ahead of time.
export function generateStaticParams() {
  return LESSONS.map((lesson) => ({ lesson: lesson.id }));
}

export default function LessonPage({ params }: PageProps<"/shed/[lesson]">) {
  return (
    <>
      <ShedHeader />
      <main className="dashboard container lesson-page">
        {/* Reading the lesson id from the URL happens inside the boundary, so the page shell shows instantly. */}
        <Suspense fallback={<p>Loading…</p>}>
          <Lesson params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function Lesson({ params }: { params: PageProps<"/shed/[lesson]">["params"] }) {
  const { lesson: id } = await params;
  const index = lessonIndex(id);
  if (index < 0) notFound();
  const lesson = LESSONS[index];

  return (
    <>
      <p className="hint">
        <Link href="/shed">The Shed</Link> · Lesson {index + 1} of {LESSONS.length}
      </p>
      <h1>{lesson.title}</h1>
      <p className="lead">{lesson.summary}</p>
      <RequireLogin>
        <LessonView lessonId={lesson.id} />
      </RequireLogin>
    </>
  );
}
