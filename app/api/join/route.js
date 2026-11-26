import { join, GameError } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { name, item } = await req.json();
    return Response.json({ token: await join(name, item) });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
