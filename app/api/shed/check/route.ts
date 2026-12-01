import { auth } from "@/lib/auth";
import { completeLesson, getPlan } from "@/lib/db";
import { DEFAULT_INSTRUMENT, INSTRUMENTS, isInstrument, type InstrumentId } from "@/lib/instruments";
import { checkLesson, FREE_LESSONS, lessonIndex, LESSONS, PRACTICE_KEYS } from "@/lib/lessons";
import { MAX_NOTES_PER_BAR, parseNotes } from "@/lib/line-check";
import { analyzeProgression, transposeAnalysis } from "@/lib/music";

/**
 * The Shed: checks the student's line against a lesson's rule (in code, no AI, so it's
 * free and doesn't use daily AI uses) and records the lesson as passed.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const index = lessonIndex(String(body.lessonId));
  if (index < 0) return Response.json({ error: "Unknown lesson." }, { status: 404 });
  const lesson = LESSONS[index];

  if (index >= FREE_LESSONS && !(await getPlan(session.user.id)).pro) {
    return Response.json({ error: "This lesson is part of Pro. Upgrade on your dashboard to unlock the full path." }, { status: 403 });
  }

  const instrument: InstrumentId =
    isInstrument(body.instrument) && body.instrument !== "drums" ? body.instrument : DEFAULT_INSTRUMENT;
  const practice = PRACTICE_KEYS[Number(body.keyIndex)] ?? PRACTICE_KEYS[0];
  const result = analyzeProgression(practice.chords);
  if ("unknown" in result) return Response.json({ error: "Practice key not found." }, { status: 400 });
  // The student types notes as they read them, so check in their written key.
  const written = transposeAnalysis(result.analysis, INSTRUMENTS[instrument].transpose);
  const bars = written.bars.map((bar) => bar[0]);

  const rawBars: unknown[] = Array.isArray(body.notes) ? body.notes : [];
  const notes: string[][] = [];
  for (let b = 0; b < bars.length; b++) {
    const parsed = parseNotes(String(rawBars[b] ?? ""));
    if ("invalid" in parsed) {
      return Response.json({ error: `Bar ${b + 1} (${bars[b].symbol}): "${parsed.invalid.join('", "')}" isn't a note name. Use names like F, Bb, C#.` }, { status: 400 });
    }
    if (parsed.notes.length === 0) {
      return Response.json({ error: `Add at least one note for bar ${b + 1} (${bars[b].symbol}).` }, { status: 400 });
    }
    if (parsed.notes.length > MAX_NOTES_PER_BAR) {
      return Response.json({ error: `Use up to ${MAX_NOTES_PER_BAR} notes in bar ${b + 1}.` }, { status: 400 });
    }
    notes.push(parsed.notes);
  }

  const { passed, messages } = checkLesson(lesson.id, bars, notes);
  if (passed) await completeLesson(session.user.id, lesson.id);
  return Response.json({ passed, messages });
}
