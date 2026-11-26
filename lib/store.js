import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Redis } from "@upstash/redis";

// ---------- przechowywanie stanu ----------
// Vercel (lub ustawione zmienne Upstash): stan w Redisie.
// Lokalnie (npm run party): stan w pamięci + plik data/game.json.

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = REDIS_URL && REDIS_TOKEN ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN }) : null;

const KEY = "killer:state";
const LOCK = "killer:lock";
const FILE = path.join(process.cwd(), "data", "game.json");

const empty = () => ({ phase: "join", players: [] });

export class GameError extends Error {}

function noStorageOnVercel() {
  if (!redis && process.env.VERCEL)
    throw new GameError("Brak bazy – dodaj Upstash Redis w zakładce Storage na Vercelu i zrób Redeploy.");
}

async function read() {
  noStorageOnVercel();
  if (redis) return (await redis.get(KEY)) || empty();
  if (!globalThis.__killerState) {
    try {
      globalThis.__killerState = JSON.parse(fs.readFileSync(FILE, "utf8"));
    } catch {
      globalThis.__killerState = empty();
    }
  }
  return globalThis.__killerState;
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

// ---------- pomocnicze ----------

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const byId = (s, id) => s.players.find((p) => p.id === id);
const byToken = (s, token) => token && s.players.find((p) => p.token === token);

// ---------- gracze ----------

export function join(nameRaw, itemRaw) {
  const name = String(nameRaw || "").trim().slice(0, 30);
  const item = String(itemRaw || "").trim().slice(0, 60);
  return mutate((s) => {
    if (s.phase !== "join") throw new GameError("Gra już trwa – zapisy są zamknięte.");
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
    inGame: !!p.target,
    alive: p.alive,
    kills: p.kills,
    target: showTarget ? byId(s, p.target).name : null,
    currentItem: showTarget ? p.currentItem : null,
    aliveCount: s.players.filter((x) => x.alive && x.target).length,
    total: s.players.filter((x) => x.target).length,
    winner: s.phase === "over" ? s.winner : null,
  };
}

export function reportDeath(token) {
  return mutate((s) => {
    const p = byToken(s, token);
    if (!p) throw new GameError("Nie ma takiego gracza.");
    kill(s, p.id);
  });
}

// ---------- logika gry ----------

function kill(s, victimId) {
  if (s.phase !== "game") throw new GameError("Gra nie trwa.");
  const victim = byId(s, victimId);
  if (!victim || !victim.alive || !victim.target) throw new GameError("Ten gracz już odpadł.");
  const killer = s.players.find((p) => p.alive && p.target === victim.id);
  victim.alive = false;
  killer.target = victim.target;
  killer.currentItem = victim.currentItem;
  killer.kills += 1;
  if (killer.target === killer.id) {
    s.phase = "over";
    s.winner = killer.name;
  }
}

// Jedno koło: potasowani gracze, każdy celuje w następną osobę, ostatni w pierwszą.
// Przedmioty: każdy dostaje przedmiot wpisany przez kogoś innego.
function draw(s) {
  if (s.players.length < 3) throw new GameError("Potrzeba co najmniej 3 graczy.");
  const order = shuffle(s.players);
  let items;
  for (let tries = 0; tries < 2000; tries++) {
    items = shuffle(order.map((p) => ({ by: p.id, item: p.item })));
    if (items.every((it, i) => it.by !== order[i].id)) break;
  }
  order.forEach((p, i) => {
    p.target = order[(i + 1) % order.length].id;
    p.currentItem = items[i].item;
    p.alive = true;
    p.kills = 0;
  });
  s.players = order;
  s.phase = "game";
  s.winner = null;
}

// ---------- admin ----------

export function checkPin(pin) {
  return String(pin || "") === String(process.env.ADMIN_PIN || "killer");
}

export async function adminView() {
  const s = await read();
  return {
    phase: s.phase,
    winner: s.winner || null,
    // bez przedmiotów i celów – organizator też gra
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      inGame: !!p.target,
      kills: p.kills,
    })),
  };
}

export function adminAction(action, id) {
  return mutate((s) => {
    const p = id ? byId(s, id) : null;
    switch (action) {
      case "remove":
        if (s.phase !== "join") throw new GameError("W trakcie gry użyj „Odpadł(a)”.");
        s.players = s.players.filter((x) => x.id !== id);
        return;
      case "draw":
        return draw(s);
      case "kill":
        return kill(s, id);
      case "recoveryToken":
        if (!p) throw new GameError("Nie ma takiego gracza.");
        return p.token;
      case "newRound": // ci sami gracze, nowe losowanie
        s.phase = "join";
        s.winner = null;
        s.players.forEach((x) => Object.assign(x, { alive: true, kills: 0, target: null, currentItem: null }));
        return;
      case "clear":
        s.phase = "join";
        s.winner = null;
        s.players = [];
        return;
      default:
        throw new GameError("Nieznana akcja.");
    }
  });
}
