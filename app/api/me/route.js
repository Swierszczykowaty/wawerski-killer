import { me, reportDeath, GameError } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const data = me(req.headers.get("x-token"));
  if (!data) return Response.json({ error: "unknown" }, { status: 404 });
  return Response.json(data);
}

// Ofiara sama zgłasza, że odpadła.
export async function POST(req) {
  try {
    reportDeath(req.headers.get("x-token"));
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
