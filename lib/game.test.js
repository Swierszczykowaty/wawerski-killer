import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, draw, kill, undoKill, admitLate, finale, graph, byId, GameError } from "./game.js";

function setup(n) {
  const s = emptyState();
  for (let i = 0; i < n; i++)
    s.players.push({ id: `p${i}`, token: `t${i}`, name: `Gracz${i}`, item: `item${i}`, alive: true, kills: 0, target: null, currentItem: null });
  return s;
}

// Sprawdza, że żywi gracze tworzą jedno zamknięte koło.
function assertSingleCircle(s) {
  const alive = s.players.filter((p) => p.alive && p.target);
  let cur = alive[0];
  const seen = new Set();
  for (let i = 0; i < alive.length; i++) {
    assert.ok(!seen.has(cur.id), "koło zamyka się za wcześnie");
    seen.add(cur.id);
    cur = byId(s, cur.target);
    assert.ok(cur.alive, "cel jest martwy");
  }
  assert.equal(cur.id, alive[0].id, "koło się nie zamyka");
}

const hunterOf = (s, id) => s.players.find((p) => p.alive && p.target === id);
const snapshot = (s) => JSON.parse(JSON.stringify(s));

test("losowanie tworzy jedno koło", () => {
  for (let n = 3; n <= 20; n++) {
    const s = setup(n);
    draw(s);
    assert.equal(s.phase, "game");
    assertSingleCircle(s);
  }
});

// Nikt nie poluje przedmiotem wpisanym przez swój cel (cel by go rozpoznał).
function assertNoTargetsOwnItem(s) {
  for (const p of s.players.filter((x) => x.alive && x.target && x.target !== x.id))
    assert.notEqual(p.currentItem, byId(s, p.target).item, `${p.name} ma przedmiot swojego celu`);
}

test("nikt nie dostaje własnego przedmiotu ani przedmiotu swojego celu, każdy przedmiot użyty raz", () => {
  for (let round = 0; round < 500; round++) {
    const s = setup(3 + (round % 12));
    draw(s);
    for (const p of s.players) assert.notEqual(p.currentItem, p.item);
    assertNoTargetsOwnItem(s);
    assert.equal(new Set(s.players.map((p) => p.currentItem)).size, s.players.length);
  }
});

test("po zabójstwach nadal nikt nie ma przedmiotu swojego celu", () => {
  for (let round = 0; round < 200; round++) {
    const s = setup(3 + (round % 8));
    draw(s);
    while (s.phase === "game") {
      const alive = s.players.filter((p) => p.alive);
      kill(s, alive[round % alive.length].id);
      assertNoTargetsOwnItem(s);
    }
  }
});

test("losowanie wymaga 3 graczy", () => {
  assert.throws(() => draw(setup(2)), GameError);
});

test("zabójca przejmuje cel i przedmiot ofiary", () => {
  const s = setup(5);
  draw(s);
  const victim = s.players[2];
  const killer = hunterOf(s, victim.id);
  kill(s, victim.id, 1000);
  assert.equal(victim.alive, false);
  assert.equal(killer.target, victim.target);
  assert.equal(killer.currentItem, victim.currentItem);
  assert.equal(killer.kills, 1);
  assertSingleCircle(s);
});

test("ostatni żywy wygrywa", () => {
  const s = setup(4);
  draw(s);
  while (s.phase === "game") kill(s, s.players.find((p) => p.alive).id);
  assert.equal(s.phase, "over");
  assert.equal(s.players.filter((p) => p.alive).length, 1);
  assert.equal(s.winner, s.players.find((p) => p.alive).name);
});

test("nie da się zabić martwego ani poza grą", () => {
  const s = setup(4);
  assert.throws(() => kill(s, "p0"), GameError);
  draw(s);
  kill(s, "p0");
  assert.throws(() => kill(s, "p0"), GameError);
});

test("niespójny stan daje czytelny błąd zamiast awarii", () => {
  const s = setup(4);
  draw(s);
  const victim = s.players[0];
  hunterOf(s, victim.id).alive = false; // nikt żywy na niego nie poluje
  assert.throws(() => kill(s, victim.id), GameError);
});

test("cofnięcie przywraca dokładnie poprzedni stan", () => {
  const s = setup(6);
  draw(s, 0);
  kill(s, s.players[1].id, 1000);
  const before = snapshot(s);
  kill(s, s.players[3].id, 2000);
  undoKill(s);
  assert.deepEqual(s, before);
});

test("cofnięcie zwycięskiego zabójstwa wznawia grę", () => {
  const s = setup(3);
  draw(s);
  kill(s, s.players[0].id);
  const before = snapshot(s);
  kill(s, s.players.find((p) => p.alive).id);
  assert.equal(s.phase, "over");
  undoKill(s);
  assert.deepEqual(s, before);
  assert.equal(s.phase, "game");
});

test("bez zabójstw nie ma czego cofać", () => {
  const s = setup(3);
  draw(s);
  assert.throws(() => undoKill(s), GameError);
});

test("spóźnialski trafia do koła", () => {
  const s = setup(5);
  draw(s);
  kill(s, s.players[0].id);
  s.players.push({ id: "late", token: "tl", name: "Spóźniony", item: "parasol", alive: true, kills: 0, target: null, currentItem: null });
  admitLate(s, "late");
  const late = byId(s, "late");
  assert.ok(late.target);
  assert.notEqual(late.currentItem, "parasol");
  assert.ok(hunterOf(s, "late"));
  assertSingleCircle(s);
  assertNoTargetsOwnItem(s);
  assert.throws(() => admitLate(s, "late"), GameError);
});

test("po dołączeniu gracza nie da się cofnąć wcześniejszego zabójstwa", () => {
  const s = setup(4);
  draw(s);
  kill(s, s.players[0].id);
  s.players.push({ id: "late", token: "tl", name: "Spóźniony", item: "x", alive: true, kills: 0, target: null, currentItem: null });
  admitLate(s, "late");
  assert.throws(() => undoKill(s), GameError);
});

test("podsumowanie: łańcuch i wyróżnienia", () => {
  const s = setup(4);
  draw(s, 0);
  let t = 0;
  while (s.phase === "game") kill(s, s.players.find((p) => p.alive).id, (t += 60000));
  const f = finale(s);
  assert.equal(f.chain.length, 3);
  assert.equal(f.winner, s.winner);
  const labels = f.titles.map((x) => x.label);
  assert.deepEqual(labels, ["Najwięcej zabójstw", "Pierwsza krew", "Najszybsze zabójstwo"]);
});

test("graf: koło z losowania i zabójstwa po kolei", () => {
  const s = setup(5);
  draw(s);
  const start = s.players.map((p) => ({ id: p.id, target: p.target, item: p.currentItem }));
  while (s.phase === "game") kill(s, s.players.find((p) => p.alive).id);
  const g = graph(s);
  assert.deepEqual(g.nodes.map((n) => n.id), start.map((e) => e.id));
  // każdy na starcie poluje na następną osobę w kole
  g.assignments.forEach((a, i) => {
    assert.equal(a.from, g.nodes[i].id);
    assert.equal(a.to, g.nodes[(i + 1) % g.nodes.length].id);
    assert.equal(a.item, start[i].item);
  });
  assert.equal(g.kills.length, 4);
  assert.deepEqual(g.kills.map((k) => k.n), [1, 2, 3, 4]);
  assert.equal(g.nodes.filter((n) => n.winner).length, 1);
});

test("graf: spóźnialski stoi w kole za swoim łowcą", () => {
  const s = setup(4);
  draw(s);
  s.players.push({ id: "late", token: "tl", name: "Spóźniony", item: "x", alive: true, kills: 0, target: null, currentItem: null });
  admitLate(s, "late");
  const hunter = hunterOf(s, "late");
  const ids = graph(s).nodes.map((n) => n.id);
  assert.equal(ids.length, 5);
  assert.equal(ids[(ids.indexOf(hunter.id) + 1) % ids.length], "late");
  const late = graph(s).assignments.filter((a) => a.late);
  assert.deepEqual(late.map((a) => [a.from, a.to]), [[hunter.id, "late"], ["late", byId(s, "late").target]]);
});
