import { publicView, GameError } from "@/lib/store";
import { joinUrls, joinQr } from "@/lib/urls";

export const dynamic = "force-dynamic";

// Dane dla ekranu na telewizor – bez PIN-u, więc bez celów i przedmiotów w trakcie gry.
export async function GET(req) {
  try {
    const url = joinUrls(req)[0];
    return Response.json({ ...(await publicView()), joinUrl: url, qr: await joinQr(url) });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 500 });
    throw e;
  }
}
