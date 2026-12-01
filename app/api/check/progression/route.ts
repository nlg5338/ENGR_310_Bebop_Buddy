import { auth } from "@/lib/auth";
import { generateProgression } from "@/lib/line-check-ai";
import { LEVELS, type Level } from "@/lib/solo";

export const maxDuration = 60;

/** Note Check, step 1: the AI suggests a 4-bar progression for the student's level. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "The AI isn't set up yet (missing ANTHROPIC_API_KEY)." }, { status: 503 });
  }

  const body = await request.json().catch(() => ({}));
  const level = (body.level in LEVELS ? body.level : "beginner") as Level;

  try {
    return Response.json(await generateProgression(level));
  } catch (error) {
    console.error("Progression generation failed:", error);
    return Response.json({ error: "Couldn't get a progression right now. Please try again." }, { status: 502 });
  }
}
