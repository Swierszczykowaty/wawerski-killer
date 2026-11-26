import fs from "fs";
import path from "path";
import crypto from "crypto";

// Stan gry trzymany w pamięci serwera i zapisywany do data/game.json,
// więc restart serwera nic nie kasuje.
const FILE = path.join(process.cwd(), "data", "game.json");

const empty = () => ({ phase: "join", players: [] });

function state() {
  if (!globalThis.__killerState) {
    try {
      globalThis.__killerState = JSON.parse(fs.readFileSync(FILE, "utf8"));
    } catch {
      globalThis.__killerState = empty();
    }
  }
  return globalThis.__killerState;
}

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(globalThis.__killerState, null, 2));
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const byId = (id) => state().players.find((p) => p.id === id);
const byToken = (token) => token && state().players.find((p) => p.token === token);

export class GameError extends Error {}

// ---------- gracze ----------

export function join(nameRaw, itemRaw) {
  const s = state();
  const name = String(nameRaw || "").trim().slice(0, 30);
  const item = String(itemRaw || "").trim().slice(0, 60);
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
    approved: true, // automatyczna akceptacja
    alive: true,
    kills: 0,
    target: null,
    currentItem: null,
  };
  s.players.push(player);
  save();
  return player.token;
}

export function me(token) {
  const s = state();
  const p = byToken(token);
  if (!p) return null;
  const alive = s.players.filter((x) => x.alive && x.target);
  const showTarget = s.phase === "game" && p.alive && p.target;
  return {
    phase: s.phase,
    name: p.name,
    item: p.item,
    approved: p.approved,
    inGame: !!p.target,
    alive: p.alive,
    kills: p.kills,
    target: showTarget ? byId(p.target).name : null,
    currentItem: showTarget ? p.currentItem : null,
    aliveCount: alive.length,
    total: s.players.filter((x) => x.target).length,
    winner: s.phase === "over" ? s.winner : null,
  };
}

export function reportDeath(token) {
  const p = byToken(token);
  if (!p) throw new GameError("Nie ma takiego gracza.");
  kill(p.id);
}

// ---------- logika gry ----------

function kill(victimId) {
  const s = state();
  if (s.phase !== "game") throw new GameError("Gra nie trwa.");
  const victim = byId(victimId);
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
  save();
}

// Jedno koło: potasowani gracze, każdy celuje w następną osobę, ostatni w pierwszą.
// Przedmioty: każdy dostaje przedmiot wpisany przez kogoś innego.
function draw() {
  const s = state();
  const players = s.players;
  if (players.length < 3) throw new GameError("Potrzeba co najmniej 3 graczy.");
  const order = shuffle(players);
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
  save();
}

// ---------- admin ----------

export function checkPin(pin) {
  return String(pin || "") === String(process.env.ADMIN_PIN || "killer");
}

export function adminView() {
  const s = state();
  return {
    phase: s.phase,
    winner: s.winner || null,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      approved: p.approved,
      alive: p.alive,
      inGame: !!p.target,
      kills: p.kills,
    })),
  };
}

export function adminAction(action, id) {
  const s = state();
  const p = id ? byId(id) : null;
  switch (action) {
    case "approve":
      if (!p) throw new GameError("Nie ma takiego gracza.");
      p.approved = true;
      break;
    case "remove":
      if (s.phase !== "join") throw new GameError("W trakcie gry użyj „Odpadł(a)”.");
      s.players = s.players.filter((x) => x.id !== id);
      break;
    case "draw":
      draw();
      return;
    case "kill":
      kill(id);
      return;
    case "recoveryToken":
      if (!p) throw new GameError("Nie ma takiego gracza.");
      return p.token;
    case "newRound": // ci sami gracze, nowe losowanie
      s.phase = "join";
      s.winner = null;
      s.players.forEach((x) => Object.assign(x, { alive: true, kills: 0, target: null, currentItem: null }));
      break;
    case "clear":
      globalThis.__killerState = empty();
      break;
    default:
      throw new GameError("Nieznana akcja.");
  }
  save();
}
