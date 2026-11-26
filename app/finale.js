import Ring from "./graph";

const clock = (ts) => new Date(ts).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });

// Podsumowanie po grze: wyróżnienia, graf „kto kogo miał” (tylko gdy przyszedł w danych – na TV)
// i cały łańcuch zabójstw po kolei.
export default function Finale({ finale }) {
  if (!finale) return null;
  return (
    <>
      {finale.titles.length > 0 && (
        <div className="panel">
          <h2>Wyróżnienia</h2>
          <div className="titles">
            {finale.titles.map((t) => (
              <div className="title" key={t.label}>
                <div className="label">{t.label}</div>
                <div className="mid">{t.who}</div>
                <div className="hint">{t.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {finale.graph?.nodes.length > 1 && (
        <div className="panel">
          <h2>Kto kogo miał</h2>
          <p className="hint">Po obwodzie kolejność z losowania. Złote linie to zabójstwa, numery jak w przebiegu gry.</p>
          <Ring graph={finale.graph} />
        </div>
      )}

      {finale.chain.length > 0 && (
        <div className="panel">
          <h2>Przebieg gry</h2>
          <ol className="chain">
            {finale.chain.map((k, i) => (
              <li key={i}>
                <span className="kill-n">{i + 1}</span>
                <span>
                  <b>{k.killer}</b> eliminuje <b>{k.victim}</b>
                  <span className="hint">
                    {" "}
                    · {k.item} · {clock(k.at)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
