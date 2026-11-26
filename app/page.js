"use client";

import { useCallback, useEffect, useState } from "react";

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
  const [token, setToken] = useState(undefined); // undefined = jeszcze nie wczytano
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState("");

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
        setToken(null);
        setData(null);
        setNotice("Organizator usunął twój zapis albo zresetował grę. Zapisz się ponownie.");
        return;
      }
      setData(await res.json());
    } catch {}
  }, [token]);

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
    <main className="narrow">
      <h1>WAWERSKI KILLER</h1>
      {!token && (
        <JoinForm
          notice={notice}
          onJoined={(t) => {
            setLS(TOKEN_KEY, t);
            setToken(t);
            setNotice("");
          }}
        />
      )}
      {token && !data && <p className="sub">Łączenie…</p>}
      {token && data && <Status data={data} token={token} refresh={refresh} />}
    </main>
  );
}

function JoinForm({ onJoined, notice }) {
  const [name, setName] = useState("");
  const [item, setItem] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, item }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Coś poszło nie tak.");
      else onJoined(json.token);
    } catch {
      setError("Brak połączenia z serwerem.");
    }
    setBusy(false);
  }

  return (
    <form className="panel" onSubmit={submit}>
      {notice && <p className="error" style={{ marginTop: 0 }}>{notice}</p>}
      <h2>Zapisz się do gry</h2>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Podaj imię" maxLength={30} autoComplete="off" />
      <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Podaj przedmiot" maxLength={60} autoComplete="off" style={{ marginTop: 12 }} />
      <button className="btn full" style={{ marginTop: 20 }} disabled={busy}>
        Zapisz mnie
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}

function Status({ data, token, refresh }) {
  if (data.phase === "over" && data.inGame) {
    const iWon = data.winner === data.name;
    return (
      <div className="panel center">
        <div className="big">{iWon ? "Wygrałeś! 🏆" : `Wygrywa ${data.winner}`}</div>
        <p className="sub">Twoje zabójstwa: {data.kills}</p>
      </div>
    );
  }

  if (data.phase === "join" || !data.inGame) {
    return (
      <div className="panel center">
        <p className="sub">Cześć {data.name}!</p>
        <div className="mid">Jesteś w grze ✓</div>
        <p className="sub">Czekaj na losowanie. Cel pojawi się tutaj sam.</p>
      </div>
    );
  }

  if (!data.alive) {
    return (
      <div className="panel center">
        <div className="big">Odpadłeś 💀</div>
        <p className="sub">Twoje zabójstwa: {data.kills}</p>
        <p className="sub">W grze zostało: {data.aliveCount} z {data.total}</p>
      </div>
    );
  }

  return <Alive data={data} token={token} refresh={refresh} />;
}

function Alive({ data, token, refresh }) {
  const [reveal, setReveal] = useState(false);
  const [confirmDead, setConfirmDead] = useState(false);
  const [isNew, setIsNew] = useState(false);

  const key = `${data.target}|${data.currentItem}`;
  useEffect(() => {
    const last = getLS(LAST_TARGET_KEY);
    setIsNew(last !== null && last !== key);
  }, [key]);

  function acknowledge() {
    setLS(LAST_TARGET_KEY, key);
    setIsNew(false);
  }

  async function dead() {
    await fetch("/api/me", { method: "POST", headers: { "x-token": token } });
    setConfirmDead(false);
    refresh();
  }

  const show = () => {
    setReveal(true);
    if (getLS(LAST_TARGET_KEY) === null) setLS(LAST_TARGET_KEY, key);
  };

  return (
    <>
      {isNew && (
        <div className="panel banner" onClick={acknowledge}>
          Masz nowy cel! Przytrzymaj kartę, żeby go zobaczyć. <u>OK</u>
        </div>
      )}

      <div
        className={`panel card ${reveal ? "shown" : ""}`}
        onPointerDown={show}
        onPointerUp={() => setReveal(false)}
        onPointerLeave={() => setReveal(false)}
        onPointerCancel={() => setReveal(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {reveal ? (
          <>
            <div className="label">Twój cel</div>
            <div className="big">{data.target}</div>
            <div className="label">Przedmiot</div>
            <div className="big">{data.currentItem}</div>
          </>
        ) : (
          <>
            <div className="mid">Przytrzymaj, żeby zobaczyć cel</div>
            <p className="hint">Puść, a karta się zakryje.</p>
          </>
        )}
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
    </>
  );
}
