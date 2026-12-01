import { auth } from "@/lib/auth";
import { recordSolo, solosRemaining } from "@/lib/db";
import { DEFAULT_INSTRUMENT, INSTRUMENTS, isInstrument, type InstrumentId } from "@/lib/instruments";
import { lineFacts, MAX_NOTES_PER_BAR, parseNotes } from "@/lib/line-check";
import { CHECK_BARS, reviewLine } from "@/lib/line-check-ai";
import { analyzeProgression, progressionText, transposeAnalysis } from "@/lib/music";

export const maxDuration = 90;

const MAX_GOAL_LENGTH = 300;

/**
 * Line Coach, step 2: the student sends the notes they'd play over each bar (in their
 * instrument's key); code works out the theory, then the AI gives feedback on each note.
 * Counts toward the free daily limit, like a solo.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "The AI isn't set up yet (missing ANTHROPIC_API_KEY)." }, { status: 503 });
  }

  const body = await request.json().catch(() => ({}));
  const instrument: InstrumentId =
    isInstrument(body.instrument) && body.instrument !== "drums" ? body.instrument : DEFAULT_INSTRUMENT;

  // The progression arrives in concert pitch (as the AI suggested it).
  const result = analyzeProgression(String(body.progression ?? ""));
  if ("unknown" in result || result.analysis.bars.length !== CHECK_BARS || result.analysis.bars.some((b) => b.length !== 1)) {
    return Response.json({ error: "Get a new progression and try again." }, { status: 400 });
  }
  // Everything below is in the player's written key, matching what they see and type.
  const written = transposeAnalysis(result.analysis, INSTRUMENTS[instrument].transpose);

  const rawBars: unknown[] = Array.isArray(body.notes) ? body.notes : [];
  const notes: string[][] = [];
  for (let b = 0; b < CHECK_BARS; b++) {
    const parsed = parseNotes(String(rawBars[b] ?? ""));
    const chord = written.bars[b][0].symbol;
    if ("invalid" in parsed) {
      return Response.json({ error: `Bar ${b + 1} (${chord}): "${parsed.invalid.join('", "')}" isn't a note name. Use names like F, Bb, C#.` }, { status: 400 });
    }
    if (parsed.notes.length === 0) {
      return Response.json({ error: `Add at least one note for bar ${b + 1} (${chord}).` }, { status: 400 });
    }
    if (parsed.notes.length > MAX_NOTES_PER_BAR) {
      return Response.json({ error: `Use up to ${MAX_NOTES_PER_BAR} notes in bar ${b + 1}.` }, { status: 400 });
    }
    notes.push(parsed.notes);
  }

  const remaining = await solosRemaining(session.user.id); // null = unlimited (Pro)
  if (remaining !== null && remaining <= 0) {
    return Response.json(
      { error: "You've used today's free AI uses. Come back tomorrow, or go Pro for unlimited." },
      { status: 429 },
    );
  }

  try {
    const facts = lineFacts(written.bars.map((bar) => ({ symbol: bar[0].symbol, scale: bar[0].scale })), notes);
    // A custom Shed lesson passes its goal so Buddy can say whether the line meets it.
    const goal = typeof body.goal === "string" ? body.goal.slice(0, MAX_GOAL_LENGTH) : undefined;
    const review = await reviewLine(written, INSTRUMENTS[instrument].label, facts, goal);
    await recordSolo(session.user.id, `line coach: ${progressionText(result.analysis)}`);
    return Response.json({ review, facts, remaining: remaining === null ? null : remaining - 1 });
  } catch (error) {
    console.error("Line Coach failed:", error);
    const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    return Response.json({ error: message }, { status: 502 });
  }
}
