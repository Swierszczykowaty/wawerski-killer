// Zasady gry – zmień tutaj, jeśli gracie inaczej.
const RULES = [
  "Po losowaniu dostajesz cel – jedną osobę – i przedmiot. Nikomu nie mów, kogo masz.",
  "Żeby wyeliminować cel, musisz sprawić, by ta osoba sama wzięła od ciebie przedmiot do ręki. Bez wciskania na siłę.",
  "Gdy cel trzyma przedmiot, mówisz po cichu: „Nie żyjesz”.",
  "Wyeliminowana osoba klika w aplikacji „Ktoś mnie dopadł” i nie zdradza, kto to był.",
  "Zabójca przejmuje cel i przedmiot ofiary – nowa karta pojawi się sama.",
  "Wygrywa osoba, która zostanie w grze jako ostatnia.",
];

// Rozwijana lista – domyślnie zwinięta.
export default function Rules() {
  return (
    <details className="panel rules">
      <summary>
        <h2>Jak grać</h2>
      </summary>
      <ol>
        {RULES.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
    </details>
  );
}
