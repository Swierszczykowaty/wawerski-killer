import crypto from "crypto";

// Czysta logika gry: funkcje dostają stan i go zmieniają, bez zapisu do bazy.
// Dzięki temu da się je testować (lib/game.test.js).

export class GameError extends Error {}

export const emptyState = () => ({ phase: "join", players: [], log: [], start: null, startedAt: null, winner: null });

export const byId = (s, id) => s.players.find((p) => p.id === id);
export const inGame = (p) => !!p.target;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Kto (indeks w kole) dostaje czyj przedmiot. Gracz i poluje na i+1, więc nie może dostać
// ani swojego przedmiotu (i), ani przedmiotu wpisanego przez swój cel (i+1) – cel by go rozpoznał.
// Losujemy; gdyby się nie udało, przesunięcie o 2 zawsze spełnia oba warunki (dla n >= 3).
function itemAssignment(n) {
  const ok = (perm) => perm.every((x, i) => x !== i && x !== (i + 1) % n);
  for (let tries = 0; tries < 200; tries++) {
    const perm = shuffle([...Array(n).keys()]);
    if (ok(perm)) return perm;
  }
  return [...Array(n).keys()].map((i) => (i + 2) % n);
}

// Jedno koło: potasowani gracze, każdy celuje w następną osobę, ostatni w pierwszą.
// Przedmioty: zawsze wpisany przez kogoś innego niż ty i twój cel.
export function draw(s, now = Date.now()) {
  if (s.players.length < 3) throw new GameError("Potrzeba co najmniej 3 graczy.");
  const order = shuffle(s.players);
  const perm = itemAssignment(order.length);
  order.forEach((p, i) => {
    p.target = order[(i + 1) % order.length].id;
    p.currentItem = order[perm[i]].item;
    p.alive = true;
    p.kills = 0;
  });
  s.players = order;
  s.phase = "game";
  s.winner = null;
  s.startedAt = now;
  s.log = [];
  // układ z losowania – do grafu po grze
  s.start = order.map((p) => ({ id: p.id, target: p.target, item: p.currentItem }));
}

export function kill(s, victimId, now = Date.now()) {
  if (s.phase !== "game") throw new GameError("Gra nie trwa.");
  const victim = byId(s, victimId);
  if (!victim || !victim.alive || !inGame(victim)) throw new GameError("Ten gracz już odpadł.");
  const killer = s.players.find((p) => p.alive && p.target === victim.id);
  if (!killer || killer.id === victim.id)
    throw new GameError("Nie da się ustalić, kto poluje na tego gracza. Zacznij nową rundę.");

  s.log.push({ type: "kill", killerId: killer.id, victimId: victim.id, item: killer.currentItem, at: now });
  victim.alive = false;
  killer.target = victim.target;
  killer.currentItem = victim.currentItem;
  killer.kills += 1;
  if (killer.target === killer.id) {
    s.phase = "over";
    s.winner = killer.name;
  }
}

// Cofa ostatnie zabójstwo. Ofiara zachowuje swój cel i przedmiot, więc wystarczy oddać zabójcy poprzednie.
export function undoKill(s) {
  const last = s.log.at(-1);
  if (!last) throw new GameError("Nie ma czego cofać.");
  if (last.type !== "kill") throw new GameError("Ostatnie zdarzenie to dołączenie gracza, nie zabójstwo – nie da się go cofnąć.");
  const killer = byId(s, last.killerId);
  const victim = byId(s, last.victimId);
  if (!killer || !victim) throw new GameError("Gracz z ostatniego zabójstwa został usunięty.");

  killer.target = victim.id;
  killer.currentItem = last.item;
  killer.kills -= 1;
  victim.alive = true;
  s.log.pop();
  s.phase = "game";
  s.winner = null;
  return victim.name;
}

// Spóźnialski trafia do koła za losowym żywym graczem A:
// A poluje teraz na nowego (swoim dotychczasowym przedmiotem), nowy przejmuje dawny cel A.
export function admitLate(s, playerId, now = Date.now()) {
  if (s.phase !== "game") throw new GameError("Gra nie trwa.");
  const p = byId(s, playerId);
  if (!p) throw new GameError("Nie ma takiego gracza.");
  if (inGame(p)) throw new GameError("Ten gracz już jest w grze.");
  const alive = s.players.filter((x) => x.alive && inGame(x));
  if (alive.length < 2) throw new GameError("Za mało żywych graczy.");

  const a = alive[crypto.randomInt(alive.length)];
  p.target = a.target;
  p.currentItem = itemForLate(s, p, byId(s, p.target));
  p.alive = true;
  p.kills = 0;
  a.target = p.id;
  s.log.push({ type: "join", playerId: p.id, hunterId: a.id, hunterItem: a.currentItem, targetId: p.target, item: p.currentItem, at: now });
}

// Przedmiot wpisany przez kogoś innego niż nowy gracz i jego cel, najlepiej taki, którego nikt teraz nie używa.
function itemForLate(s, p, target) {
  const used = new Set(s.players.filter((x) => x.alive && inGame(x)).map((x) => x.currentItem));
  const others = s.players.filter((x) => x.id !== p.id && x.id !== target.id).map((x) => x.item);
  const free = others.filter((it) => !used.has(it));
  const pool = free.length ? free : others;
  return pool[crypto.randomInt(pool.length)];
}

// Podsumowanie po grze: łańcuch zabójstw i wyróżnienia.
export function finale(s) {
  const name = (id) => byId(s, id)?.name || "?";
  const kills = s.log.filter((e) => e.type === "kill");
  const chain = kills.map((e) => ({ killer: name(e.killerId), victim: name(e.victimId), item: e.item, at: e.at }));

  const titles = [];
  const ranked = s.players.filter(inGame).sort((a, b) => b.kills - a.kills);
  if (ranked[0]?.kills > 0) {
    const best = ranked.filter((p) => p.kills === ranked[0].kills).map((p) => p.name);
    titles.push({ label: "Najwięcej zabójstw", who: best.join(", "), detail: String(ranked[0].kills) });
  }
  if (kills.length) titles.push({ label: "Pierwsza krew", who: name(kills[0].killerId), detail: clock(kills[0].at) });

  // Najszybsze zabójstwo: czas od chwili, gdy zabójca dostał ten cel.
  const since = {};
  let fastest = null;
  for (const e of s.log) {
    if (e.type === "join") {
      since[e.playerId] = e.at;
      since[e.hunterId] = e.at;
      continue;
    }
    const took = e.at - (since[e.killerId] ?? s.startedAt ?? e.at);
    if (!fastest || took < fastest.took) fastest = { who: name(e.killerId), took };
    since[e.killerId] = e.at;
  }
  if (fastest) titles.push({ label: "Najszybsze zabójstwo", who: fastest.who, detail: duration(fastest.took) });

  return { winner: s.winner, chain, titles };
}

// Graf „kto kogo miał”: gracze po kolei w kole z losowania, przypisania na starcie
// (i przy wpuszczaniu spóźnialskich) oraz zabójstwa w kolejności.
export function graph(s) {
  const ring = (s.start || []).map((e) => e.id);
  const assignments = (s.start || []).map((e) => ({ from: e.id, to: e.target, item: e.item, late: false }));

  for (const e of s.log) {
    if (e.type !== "join") continue;
    // spóźnialski stoi w kole tuż za graczem, który zaczął na niego polować
    ring.splice(ring.indexOf(e.hunterId) + 1, 0, e.playerId);
    assignments.push(
      { from: e.hunterId, to: e.playerId, item: e.hunterItem, late: true },
      { from: e.playerId, to: e.targetId, item: e.item, late: true }
    );
  }
  // gra wylosowana starszą wersją (bez zapisanego układu): kolejność graczy to kolejność koła
  if (!ring.length) ring.push(...s.players.filter(inGame).map((p) => p.id));

  const nodes = ring
    .map((id) => byId(s, id))
    .filter(Boolean)
    .map((p) => ({ id: p.id, name: p.name, alive: p.alive, kills: p.kills, winner: s.phase === "over" && p.name === s.winner }));

  const kills = s.log
    .filter((e) => e.type === "kill")
    .map((e, i) => ({ n: i + 1, from: e.killerId, to: e.victimId, item: e.item, at: e.at }));

  return { nodes, assignments, kills };
}

export function clock(ts) {
  return new Date(ts).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" });
}

function duration(ms) {
  const min = Math.round(ms / 60000);
  return min < 1 ? "poniżej minuty" : `${min} min`;
}
