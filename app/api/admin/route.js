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

// Adres do zapisów: na Vercelu domena strony, lokalnie IP laptopa w Wi-Fi.
function joinUrls(req) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const hostname = host.split(":")[0];
  if (hostname !== "localhost" && hostname !== "127.0.0.1") return [`${proto}://${host}`];
  const port = host.split(":")[1] || "3000";
  const urls = lanIps().map((ip) => `http://${ip}:${port}`);
  return urls.length ? urls : [`http://${host}`];
}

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
    const urls = joinUrls(req);
    const qr = await QRCode.toDataURL(urls[0], { margin: 1, width: 360 });
    return Response.json({ ...(await adminView()), joinUrl: urls[0], otherUrls: urls.slice(1), qr });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req) {
  if (unauthorized(req)) return Response.json({ error: "Zły PIN" }, { status: 401 });
  try {
    const { action, id, origin } = await req.json();
    const result = await adminAction(action, id);
    if (action === "recoveryToken") {
      const url = `${origin}/?t=${result}`;
      return Response.json({ url, qr: await QRCode.toDataURL(url, { margin: 1, width: 300 }) });
    }
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
