"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "../toast";

const PIN_KEY = "killer-admin-pin";

const SUCCESS = {
  draw: () => "Cele wylosowane!",
  kill: (name) => `${name} odpada`,
  remove: (name) => `Usunięto: ${name}`,
  newRound: () => "Nowa runda – można losować",
  clear: () => "Wszystko wyczyszczone",
};

export default function Admin() {
  const toast = useToast();
  const [pin, setPin] = useState(null);
  const [pinInput, setPinInput] = useState("");
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [confirm, setConfirm] = useState(null); // "action:id" czekające na drugie kliknięcie
  const [recovery, setRecovery] = useState(null);

  useEffect(() => {
    try {
      setPin(localStorage.getItem(PIN_KEY) || "");
    } catch {
      setPin("");
    }
  }, []);

  const load = useCallback(async () => {
    if (!pin) return;
    try {
      const res = await fetch("/api/admin", { headers: { "x-admin-pin": pin }, cache: "no-store" });
      if (res.status === 401) {
        toast("Zły PIN", "error");
        setPin("");
        try {
          localStorage.removeItem(PIN_KEY);
        } catch {}
        return;
      }
      const json = await res.json();
      if (!res.ok) return setLoadError(json.error || "Błąd serwera");
      setLoadError("");
      setData(json);
    } catch {
      setLoadError("Brak połączenia z serwerem");
    }
  }, [pin, toast]);

  useEffect(() => {
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [load]);

  async function act(action, id, needsConfirm = false) {
    const k = `${action}:${id || ""}`;
    if (needsConfirm && confirm !== k) return setConfirm(k);
    setConfirm(null);
    const name = data?.players.find((p) => p.id === id)?.name;
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-pin": pin },
        body: JSON.stringify({ action, id, origin: data?.joinUrl }),
      });
      const json = await res.json();
      if (!res.ok) toast(json.error || "Błąd", "error");
      else if (action === "recoveryToken") setRecovery({ ...json, name });
      else if (SUCCESS[action]) toast(SUCCESS[action](name), "success");
    } catch {
      toast("Brak połączenia z serwerem", "error");
    }
    load();
  }

  const isConfirm = (action, id) => confirm === `${action}:${id || ""}`;

  if (pin === null) return null;

  if (!pin) {
    return (
      <main className="narrow">
        <h1>WAWERSKI KILLER</h1>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              localStorage.setItem(PIN_KEY, pinInput);
            } catch {}
            setPin(pinInput);
          }}
        >
          <h2>Panel organizatora</h2>
          <input type="password" value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="PIN" autoFocus />
          <button className="btn full" style={{ marginTop: 16 }}>
            Wejdź
          </button>
        </form>
      </main>
    );
  }

  if (!data)
    return (
      <main>
        <p className={loadError ? "error" : "sub"}>{loadError || "Ładowanie…"}</p>
      </main>
    );

  const ranking = [...data.players].sort((a, b) => b.alive - a.alive || b.kills - a.kills || a.name.localeCompare(b.name, "pl"));
  const aliveCount = data.players.filter((p) => p.alive).length;

  return (
    <main>
      <h1>WAWERSKI KILLER</h1>
      <p className="sub">Panel organizatora</p>

      {loadError && <p className="error">{loadError}</p>}

      {recovery && (
        <div className="panel center">
          <h2>Link odzyskania: {recovery.name}</h2>
          <p className="sub">Niech {recovery.name} zeskanuje kod swoim telefonem. Nie otwieraj go sam – zobaczyłbyś cel tej osoby.</p>
          <img src={recovery.qr} alt="QR" className="qr" />
          <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
            <button className="btn ghost" onClick={() => setRecovery(null)}>
              Zamknij
            </button>
          </div>
        </div>
      )}

      {data.phase === "join" && (
        <>
          <div className="panel join">
            <img src={data.qr} alt="QR do zapisów" className="qr" />
            <div>
              <h2>Zeskanuj i zapisz się</h2>
              <div className="url">{data.joinUrl}</div>
              {data.otherUrls.length > 0 && <p className="hint">Inne adresy laptopa: {data.otherUrls.join(", ")}</p>}
            </div>
          </div>

          <div className="panel">
            <h2>Zapisani ({data.players.length})</h2>
            {data.players.length === 0 && <p className="hint">Nikt się jeszcze nie zapisał.</p>}
            {data.players.map((p) => (
              <div className="prow" key={p.id}>
                <b>{p.name}</b>
                <button className="btn ghost small" onClick={() => act("remove", p.id, true)}>
                  {isConfirm("remove", p.id) ? "Na pewno?" : "Usuń"}
                </button>
              </div>
            ))}
            <div className="row" style={{ marginTop: 20 }}>
              <button className="btn" disabled={data.players.length < 3} onClick={() => act("draw", null, true)}>
                {isConfirm("draw") ? `Losuję dla ${data.players.length} osób – potwierdź` : "Losuj cele"}
              </button>
            </div>
          </div>
        </>
      )}

      {data.phase !== "join" && (
        <>
          {data.phase === "over" && <div className="panel winner">🏆 Wygrywa {data.winner}!</div>}
          <div className="panel">
            <h2>
              W grze: {aliveCount} / {data.players.length}
            </h2>
            <table className="score">
              <thead>
                <tr>
                  <th>Gracz</th>
                  <th>Status</th>
                  <th>Zabójstwa</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className={p.alive ? "alive" : "deadtxt"}>{p.alive ? "w grze" : "odpadł(a)"}</td>
                    <td>{p.kills}</td>
                    <td>
                      {p.alive && data.phase === "game" && (
                        <div className="actions">
                          <button className="btn ghost small" onClick={() => act("kill", p.id, true)}>
                            {isConfirm("kill", p.id) ? "Na pewno?" : "Odpadł(a)"}
                          </button>
                          <button className="btn ghost small" onClick={() => act("recoveryToken", p.id)}>
                            Link odzyskania
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="panel">
        <h2>Reset</h2>
        <div className="row">
          <button className="btn ghost" onClick={() => act("newRound", null, true)}>
            {isConfirm("newRound") ? "Na pewno? Kliknij jeszcze raz" : "Nowa runda (ci sami gracze)"}
          </button>
          <button className="btn danger" onClick={() => act("clear", null, true)}>
            {isConfirm("clear") ? "Na pewno? Kliknij jeszcze raz" : "Wyczyść wszystko"}
          </button>
        </div>
      </div>
    </main>
  );
}
