import { me, reportDeath, GameError } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const data = await me(req.headers.get("x-token"));
    if (!data) return Response.json({ error: "unknown" }, { status: 404 });
    return Response.json(data);
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 500 });
    throw e;
  }
}

// Ofiara sama zgłasza, że odpadła.
export async function POST(req) {
  try {
    await reportDeath(req.headers.get("x-token"));
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
