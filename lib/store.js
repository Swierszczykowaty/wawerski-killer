import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Redis } from "@upstash/redis";
import { GameError, emptyState, byId, inGame, draw, kill, undoKill, admitLate, finale, graph } from "./game";

export { GameError };

// ---------- przechowywanie stanu ----------
// Vercel (lub ustawione zmienne Upstash): stan w Redisie.
// Lokalnie (npm run party): stan w pamięci + plik data/game.json.

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = REDIS_URL && REDIS_TOKEN ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN }) : null;

const KEY = "killer:state";
const LOCK = "killer:lock";
// KILLER_DATA_FILE pozwala trzymać stan w innym pliku (np. przy testach obok działającej gry).
const FILE = process.env.KILLER_DATA_FILE || path.join(process.cwd(), "data", "game.json");

function noStorageOnVercel() {
  if (!redis && process.env.VERCEL)
    throw new GameError("Brak bazy – dodaj Upstash Redis w zakładce Storage na Vercelu i zrób Redeploy.");
}

// Uzupełnia pola, których nie było w stanie zapisanym przez starszą wersję
// (z Redisa, z pliku albo z pamięci dev serwera, który działał przed aktualizacją).
function normalize(s) {
  if (!s || typeof s !== "object") return emptyState();
  for (const [k, v] of Object.entries(emptyState())) if (s[k] === undefined) s[k] = v;
  if (!Array.isArray(s.log)) s.log = [];
  if (!Array.isArray(s.players)) s.players = [];
  return s;
}

async function read() {
  noStorageOnVercel();
  if (redis) return normalize(await redis.get(KEY));
  if (!globalThis.__killerState) {
    try {
      globalThis.__killerState = JSON.parse(fs.readFileSync(FILE, "utf8"));
    } catch {
      globalThis.__killerState = emptyState();
    }
  }
  return normalize(globalThis.__killerState);
}

async function write(s) {
  if (redis) return redis.set(KEY, s);
  globalThis.__killerState = s;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2));
}

// Zmiana stanu pod blokadą, żeby jednoczesne zapisy z telefonów się nie nadpisały.
async function mutate(fn) {
  noStorageOnVercel();
  if (!redis) {
    const s = await read();
    const result = fn(s);
    await write(s);
    return result;
  }
  const id = crypto.randomUUID();
  for (let i = 0; i < 100; i++) {
    if (await redis.set(LOCK, id, { nx: true, px: 5000 })) {
      try {
        const s = await read();
        const result = fn(s);
        await write(s);
        return result;
      } finally {
        if ((await redis.get(LOCK)) === id) await redis.del(LOCK);
      }
    }
    await new Promise((r) => setTimeout(r, 50 + Math.random() * 100));
  }
  throw new GameError("Serwer jest zajęty – spróbuj jeszcze raz.");
}

const byToken = (s, token) => token && s.players.find((p) => p.token === token);
const inGameCount = (s) => s.players.filter(inGame).length;
const aliveCount = (s) => s.players.filter((p) => p.alive && inGame(p)).length;

// ---------- gracze ----------

export function join(nameRaw, itemRaw) {
  const name = String(nameRaw || "").trim().slice(0, 30);
  const item = String(itemRaw || "").trim().slice(0, 60);
  return mutate((s) => {
    if (s.phase === "over") throw new GameError("Gra się skończyła – poczekaj na nową rundę.");
    if (!name) throw new GameError("Wpisz swoje imię.");
    if (!item) throw new GameError("Wpisz przedmiot.");
    if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      throw new GameError("Ktoś już zapisał się pod tym imieniem – dodaj np. inicjał nazwiska.");
    const player = {
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      name,
      item,
      alive: true,
      kills: 0,
      target: null,
      currentItem: null,
    };
    s.players.push(player);
    return player.token;
  });
}

export async function me(token) {
  const s = await read();
  const p = byToken(s, token);
  if (!p) return null;
  const showTarget = s.phase === "game" && p.alive && p.target;
  return {
    phase: s.phase,
    name: p.name,
    inGame: inGame(p),
    alive: p.alive,
    kills: p.kills,
    target: showTarget ? byId(s, p.target).name : null,
    currentItem: showTarget ? p.currentItem : null,
    aliveCount: aliveCount(s),
    total: inGameCount(s),
    winner: s.phase === "over" ? s.winner : null,
    finale: s.phase === "over" ? finale(s) : null,
  };
}

export function reportDeath(token) {
  return mutate((s) => {
    const p = byToken(s, token);
    if (!p) throw new GameError("Nie ma takiego gracza.");
    kill(s, p.id);
  });
}

// ---------- widok publiczny (telewizor) ----------
// Bez celów i przedmiotów w trakcie gry, zdarzenia anonimowe.

export async function publicView() {
  const s = await read();
  return {
    phase: s.phase,
    joined: s.players.map((p) => p.name),
    aliveCount: aliveCount(s),
    total: inGameCount(s),
    events: s.log.map((e) => ({ type: e.type, at: e.at })),
    // graf „kto kogo miał” tylko na TV i tylko po grze
    finale: s.phase === "over" ? { ...finale(s), graph: graph(s) } : null,
  };
}

// ---------- admin ----------

export function checkPin(pin) {
  return String(pin || "") === String(process.env.ADMIN_PIN || "killer");
}

export async function adminView() {
  const s = await read();
  const last = s.log.at(-1);
  return {
    phase: s.phase,
    winner: s.winner || null,
    // bez przedmiotów i celów – organizator też gra
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      inGame: inGame(p),
      kills: p.kills,
    })),
    lastKill: last?.type === "kill" ? { victim: byId(s, last.victimId)?.name, at: last.at } : null,
    finale: s.phase === "over" ? finale(s) : null,
  };
}

export function adminAction(action, id) {
  return mutate((s) => {
    const p = id ? byId(s, id) : null;
    switch (action) {
      case "remove":
        if (!p) throw new GameError("Nie ma takiego gracza.");
        if (s.phase !== "join" && inGame(p)) throw new GameError("W trakcie gry użyj „Odpadł(a)”.");
        s.players = s.players.filter((x) => x.id !== id);
        return;
      case "draw":
        return draw(s);
      case "kill":
        return kill(s, id);
      case "undo":
        return undoKill(s);
      case "admit":
        return admitLate(s, id);
      case "recoveryToken":
        if (!p) throw new GameError("Nie ma takiego gracza.");
        return p.token;
      case "newRound": // ci sami gracze, nowe losowanie
        Object.assign(s, { phase: "join", winner: null, log: [], start: null, startedAt: null });
        s.players.forEach((x) => Object.assign(x, { alive: true, kills: 0, target: null, currentItem: null }));
        return;
      case "clear":
        Object.assign(s, emptyState());
        return;
      default:
        throw new GameError("Nieznana akcja.");
    }
  });
}
