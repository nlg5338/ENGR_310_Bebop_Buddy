import { auth } from "@/lib/auth";
import { completedLessons, getPlan } from "@/lib/db";

/** The Shed: which lessons this user has passed, and whether they have Pro. */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in." }, { status: 401 });
  const [completed, plan] = await Promise.all([completedLessons(session.user.id), getPlan(session.user.id)]);
  return Response.json({ completed, pro: plan.pro });
}
