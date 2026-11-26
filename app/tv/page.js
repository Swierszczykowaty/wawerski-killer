"use client";

import { useEffect, useRef, useState } from "react";
import Finale from "../finale";

const clock = (ts) => new Date(ts).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });

const EVENT_TEXT = { kill: "Ktoś odpada", join: "Ktoś dołącza do gry" };

// Ekran na telewizor lub rzutnik. Nic nie zdradza: same liczby i anonimowe zdarzenia.
export default function Tv() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState(null); // null | "in" (widoczny) | "out" (znika)
  const kills = useRef(null);

  useEffect(() => {
    let timer;
    let pending = false; // zabójstwo zauważone, gdy karta była w tle

    // Przeglądarka nie odtwarza animacji w karcie w tle – wtedy napis czeka, aż TV będzie widoczne.
    function showFlash() {
      if (document.hidden) {
        pending = true;
        return;
      }
      pending = false;
      setFlash("in");
      clearTimeout(timer);
      // po kilku sekundach rusza animacja wyjścia, a po niej napis znika (onAnimationEnd)
      timer = setTimeout(() => setFlash("out"), 5500);
    }
    function onVisible() {
      if (!document.hidden && pending) showFlash();
    }

    async function load() {
      try {
        const res = await fetch("/api/tv", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) return setError(json.error || "Błąd serwera");
        setError("");
        setData(json);

        const count = json.events.filter((e) => e.type === "kill").length;
        if (kills.current !== null && count > kills.current && json.phase === "game") showFlash();
        kills.current = count;
      } catch {
        setError("Brak połączenia z serwerem");
      }
    }
    load();
    const id = setInterval(load, 3000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!data) return <main className="tv">{error && <p className="error">{error}</p>}</main>;

  return (
    <main className="tv">
      <h1>WAWERSKI KILLER</h1>

      {data.phase === "join" && (
        <div className="tv-join">
          <img src={data.qr} alt="Kod QR do zapisów" className="qr" />
          <div>
            <div className="label">Zeskanuj i zapisz się</div>
            <div className="url">{data.joinUrl}</div>
            <div className="tv-count">{data.joined.length}</div>
            <div className="label">zapisanych</div>
            <ol className="roster">
              {data.joined.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {data.phase === "game" && (
        <div className="tv-game">
          <div>
            <div className="tv-count">
              {data.aliveCount}
              <span> / {data.total}</span>
            </div>
            <div className="label">zostało w grze</div>
            <ol className="feed">
              {/* klucz = pozycja w dzienniku, więc nowy wpis montuje się od zera i odpala animację wejścia */}
              {data.events
                .map((e, n) => ({ ...e, n }))
                .reverse()
                .slice(0, 8)
                .map((e) => (
                  <li key={e.n}>
                    <span className="time">{clock(e.at)}</span>
                    {EVENT_TEXT[e.type]}
                  </li>
                ))}
            </ol>
          </div>
          <div className="tv-late">
            <img src={data.qr} alt="Kod QR do zapisów" className="qr small" />
            <div className="hint">QR dla spóźnialskich</div>
          </div>
        </div>
      )}

      {data.phase === "over" && (
        <>
          <div className="panel winner">Wygrywa {data.finale?.winner}</div>
          <Finale finale={data.finale} />
        </>
      )}

      {flash && (
        <div
          className={`tv-flash ${flash}`}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && flash === "out") setFlash(null);
          }}
        >
          <div>Ktoś właśnie odpadł</div>
        </div>
      )}
    </main>
  );
}
