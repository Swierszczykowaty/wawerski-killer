import os from "os";
import QRCode from "qrcode";
import { adminView, adminAction, checkPin, GameError } from "@/lib/store";

export const dynamic = "force-dynamic";

// Adresy IP laptopa w sieci lokalnej (Wi-Fi najpierw).
function lanIps() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === "IPv4" && !a.internal) ips.push(a.address);
  }
  const rank = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  return ips.sort((a, b) => rank(a) - rank(b));
}

function unauthorized(req) {
  return !checkPin(req.headers.get("x-admin-pin"));
}

export async function GET(req) {
  if (unauthorized(req)) return Response.json({ error: "Zły PIN" }, { status: 401 });
  const port = new URL(req.url).port || "3000";
  const urls = lanIps().map((ip) => `http://${ip}:${port}`);
  const joinUrl = urls[0] || `http://localhost:${port}`;
  const qr = await QRCode.toDataURL(joinUrl, { margin: 1, width: 360 });
  return Response.json({ ...adminView(), joinUrl, otherUrls: urls.slice(1), qr });
}

export async function POST(req) {
  if (unauthorized(req)) return Response.json({ error: "Zły PIN" }, { status: 401 });
  try {
    const { action, id, origin } = await req.json();
    const result = adminAction(action, id);
    if (action === "recoveryToken") {
      const url = `${origin}/?t=${result}`;
      return Response.json({ url, qr: await QRCode.toDataURL(url, { margin: 1, width: 300 }) });
    }
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
