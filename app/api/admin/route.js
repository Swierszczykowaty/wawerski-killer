import { adminView, adminAction, checkPin, GameError } from "@/lib/store";
import { joinUrls, joinQr, qr } from "@/lib/urls";

export const dynamic = "force-dynamic";

function unauthorized(req) {
  return !checkPin(req.headers.get("x-admin-pin"));
}

function errorResponse(e) {
  if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
  throw e;
}

export async function GET(req) {
  if (unauthorized(req)) return Response.json({ error: "Zły PIN" }, { status: 401 });
  try {
    const url = joinUrls(req)[0];
    return Response.json({ ...(await adminView()), joinUrl: url, qr: await joinQr(url) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req) {
  if (unauthorized(req)) return Response.json({ error: "Zły PIN" }, { status: 401 });
  try {
    const { action, id } = await req.json();
    const result = await adminAction(action, id);
    if (action === "recoveryToken") {
      // adres składany po stronie serwera, nie z tego, co przyśle przeglądarka
      const url = `${joinUrls(req)[0]}/?t=${result}`;
      return Response.json({ url, qr: await qr(url) });
    }
    if (action === "undo") return Response.json({ ok: true, victim: result });
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
