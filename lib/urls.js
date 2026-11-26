import os from "os";
import QRCode from "qrcode";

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
export function joinUrls(req) {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const hostname = host.split(":")[0];
  if (hostname !== "localhost" && hostname !== "127.0.0.1") return [`${proto}://${host}`];
  const port = host.split(":")[1] || "3000";
  const urls = lanIps().map((ip) => `http://${ip}:${port}`);
  return urls.length ? urls : [`http://${host}`];
}

// Kod QR do zapisów odpytywany jest co kilka sekund, a adres się nie zmienia – trzymamy go w pamięci.
const cache = new Map();
export async function joinQr(url) {
  if (!cache.has(url)) cache.set(url, await QRCode.toDataURL(url, { margin: 1, width: 360 }));
  return cache.get(url);
}

export const qr = (url) => QRCode.toDataURL(url, { margin: 1, width: 300 });
