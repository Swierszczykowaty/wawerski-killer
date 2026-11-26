"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "./toast";
import Rules from "./rules";
import Finale from "./finale";

const TOKEN_KEY = "killer-token";
const LAST_TARGET_KEY = "killer-last-target";

function getLS(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function setLS(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}

export default function Player() {
  const toast = useToast();
  const [token, setToken] = useState(undefined); // undefined = jeszcze nie wczytano
  const [data, setData] = useState(null);

  useEffect(() => {
    // link odzyskania od organizatora: /?t=TOKEN
    const url = new URL(window.location.href);
    const t = url.searchParams.get("t");
    if (t) {
      setLS(TOKEN_KEY, t);
      window.history.replaceState(null, "", "/");
    }
    setToken(getLS(TOKEN_KEY));
  }, []);

  const refresh = useCallback(async () => {
    if (!token || document.hidden) return; // nie odpytuj, gdy ekran telefonu jest wygaszony
    try {
      const res = await fetch("/api/me", { headers: { "x-token": token }, cache: "no-store" });
      if (res.status === 404) {
        setLS(TOKEN_KEY, null);
        setLS(LAST_TARGET_KEY, null);
        setToken(null);
        setData(null);
        toast("Organizator usunął twój zapis albo zresetował grę. Zapisz się ponownie.", "error", 6000);
        return;
      }
      if (res.ok) setData(await res.json());
    } catch {}
  }, [token, toast]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 4000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refresh]);

  if (token === undefined) return null;

  return (
    <main className="narrow player">
      <h1>WAWERSKI KILLER</h1>
      {!token && (
        <>
          <JoinForm
            onJoined={(t) => {
              setLS(TOKEN_KEY, t);
              setLS(LAST_TARGET_KEY, null);
              setToken(t);
            }}
          />
          <Rules />
        </>
      )}
      {token && !data && <p className="sub">Łączenie…</p>}
      {token && data && <Status data={data} token={token} refresh={refresh} />}
    </main>
  );
}

function JoinForm({ onJoined }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [item, setItem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, item }),
      });
      const json = await res.json();
      if (!res.ok) toast(json.error || "Coś poszło nie tak.", "error");
      else {
        onJoined(json.token);
        toast("Zapisano", "success");
      }
    } catch {
      toast("Brak połączenia z serwerem.", "error");
    }
    setBusy(false);
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Zapisz się do gry</h2>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Podaj imię" maxLength={30} autoComplete="off" />
      <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Podaj przedmiot" maxLength={60} autoComplete="off" style={{ marginTop: 12 }} />
      <button className="btn full" style={{ marginTop: 20 }} disabled={busy}>
        Zapisz mnie
      </button>
    </form>
  );
}

function Status({ data, token, refresh }) {
  if (data.phase === "over" && data.inGame) {
    const iWon = data.winner === data.name;
    return (
      <>
        <div className="panel center">
          <div className="big">{iWon ? "Wygrywasz!" : `Wygrywa ${data.winner}`}</div>
          <p className="sub">Twoje zabójstwa: {data.kills}</p>
        </div>
        <Finale finale={data.finale} />
      </>
    );
  }

  if (data.phase === "over") {
    return (
      <div className="panel center">
        <div className="mid">Ta runda już się skończyła</div>
        <p className="sub">Wygrywa {data.winner}. Zagrasz w następnej.</p>
      </div>
    );
  }

  if (data.phase === "join" || !data.inGame) {
    const late = data.phase === "game";
    return (
      <>
        <div className="panel center">
          <p className="sub serif">Cześć, {data.name}</p>
          <div className="mid">{late ? "Gra już trwa" : "Zapis przyjęty"}</div>
          <p className="sub serif">
            {late ? "Organizator zaraz wpuści cię do gry. Cel pojawi się tutaj sam." : "Czekaj na losowanie. Cel pojawi się tutaj sam."}
          </p>
        </div>
        <Rules />
      </>
    );
  }

  if (!data.alive) {
    return (
      <div className="panel center">
        <div className="big">Odpadasz</div>
        <p className="sub">Twoje zabójstwa: {data.kills}</p>
        <p className="sub">W grze zostało: {data.aliveCount} z {data.total}</p>
      </div>
    );
  }

  return <Alive data={data} token={token} refresh={refresh} />;
}

function Alive({ data, token, refresh }) {
  const toast = useToast();
  const [reveal, setReveal] = useState(false);
  const [confirmDead, setConfirmDead] = useState(false);
  const [isNew, setIsNew] = useState(false);

  const key = `${data.target}|${data.currentItem}`;

  // Nowy cel (po zabójstwie): powiadomienie + oznaczenie karty, dopóki jej nie odwrócisz.
  useEffect(() => {
    const last = getLS(LAST_TARGET_KEY);
    if (last === null) setLS(LAST_TARGET_KEY, key); // pierwszy cel – nie oznaczamy jako nowy
    const fresh = last !== null && last !== key;
    setIsNew(fresh);
    if (fresh) {
      toast("Masz nowy cel! Przytrzymaj kartę.", "success", 5000);
      try {
        navigator.vibrate?.([80, 60, 80]);
      } catch {}
    }
  }, [key, toast]);

  function show(e) {
    e.preventDefault();
    setReveal(true);
    setLS(LAST_TARGET_KEY, key);
    setIsNew(false);
    try {
      navigator.vibrate?.(20);
    } catch {}
  }
  const hide = () => setReveal(false);

  async function dead() {
    try {
      const res = await fetch("/api/me", { method: "POST", headers: { "x-token": token } });
      if (!res.ok) toast((await res.json()).error || "Błąd", "error");
    } catch {
      toast("Brak połączenia z serwerem.", "error");
    }
    setConfirmDead(false);
    refresh();
  }

  return (
    <>
      <div
        className={`flip ${reveal ? "shown" : ""}`}
        onPointerDown={show}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flip-inner">
          <div className="face front">
            <div className="emblem">?</div>
            <div className="mid">{isNew ? "Masz nowy cel!" : "Twój cel"}</div>
            <p className="hint">Przytrzymaj, żeby odwrócić kartę</p>
          </div>
          <div className="face back">
            <div className="label">Twój cel</div>
            <div className="big">{data.target}</div>
            <div className="label">Przedmiot</div>
            <div className="big">{data.currentItem}</div>
          </div>
        </div>
      </div>

      <div className="panel center">
        <p className="sub" style={{ marginTop: 0 }}>
          {data.name} · zabójstwa: {data.kills} · w grze: {data.aliveCount}/{data.total}
        </p>
        {!confirmDead ? (
          <button className="btn ghost full" onClick={() => setConfirmDead(true)}>
            Ktoś mnie dopadł
          </button>
        ) : (
          <div className="row" style={{ justifyContent: "center" }}>
            <button className="btn danger" onClick={dead}>
              Tak, odpadam
            </button>
            <button className="btn ghost" onClick={() => setConfirmDead(false)}>
              Anuluj
            </button>
          </div>
        )}
      </div>
      <Rules />
    </>
  );
}
