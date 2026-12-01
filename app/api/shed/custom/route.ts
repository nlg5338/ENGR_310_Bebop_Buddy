import { auth } from "@/lib/auth";
import { generateCustomLesson, MAX_TOPIC_LENGTH } from "@/lib/custom-lesson-ai";
import { recordSolo, solosRemaining } from "@/lib/db";
import { LEVELS, type Level } from "@/lib/solo";

export const maxDuration = 120;

/**
 * The Shed: writes a custom lesson on the student's topic, or a surprise topic when none
 * is given. Counts as one AI use, like a solo.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "The AI isn't set up yet (missing ANTHROPIC_API_KEY)." }, { status: 503 });
  }

  const body = await request.json().catch(() => ({}));
  const level = (body.level in LEVELS ? body.level : "beginner") as Level;
  const topic = typeof body.topic === "string" && body.topic.trim() ? body.topic.trim().slice(0, MAX_TOPIC_LENGTH) : null;

  const remaining = await solosRemaining(session.user.id); // null = unlimited (Pro)
  if (remaining !== null && remaining <= 0) {
    return Response.json(
      { error: "You've used today's free AI uses. Come back tomorrow, or go Pro for unlimited." },
      { status: 429 },
    );
  }

  try {
    const lesson = await generateCustomLesson(topic, level);
    if ("offTopic" in lesson) {
      return Response.json({ error: "Buddy only teaches music and jazz improvisation. Try a topic like “the blues scale” or “tritone subs”." }, { status: 400 });
    }
    await recordSolo(session.user.id, `custom lesson: ${lesson.title}`);
    return Response.json({ lesson, remaining: remaining === null ? null : remaining - 1 });
  } catch (error) {
    console.error("Custom lesson failed:", error);
    const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    return Response.json({ error: message }, { status: 502 });
  }
}
