// Rysunek „kto kogo miał”: gracze po obwodzie w kolejności z losowania,
// szare strzałki – kto na kogo polował, złote krzywe – zabójstwa z numerem kolejności.

const C = 500; // środek
const R = 360; // promień koła
const NODE = 11;

export default function Ring({ graph }) {
  const n = graph.nodes.length;
  if (n < 2) return null;
  const index = Object.fromEntries(graph.nodes.map((node, i) => [node.id, i]));
  const angle = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const point = (i, r = R) => [C + r * Math.cos(angle(i)), C + r * Math.sin(angle(i))];
  const consecutive = (a, b) => (index[a] + 1) % n === index[b];
  const nameOf = (id) => graph.nodes[index[id]]?.name || "?";

  return (
    <svg className="graph" viewBox="-130 50 1260 900" role="img" aria-label="Graf: kto kogo miał i kto kogo wyeliminował">
      <defs>
        <marker id="arrow-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#6b625a" />
        </marker>
        <marker id="arrow-gold" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#d4a64a" />
        </marker>
      </defs>

      {/* przypisania: łuk po obwodzie albo cięciwa, gdy cel nie stoi tuż obok */}
      {graph.assignments.map((a, i) => {
        if (index[a.from] === undefined || index[a.to] === undefined) return null;
        const d = consecutive(a.from, a.to) ? arc(index[a.from], index[a.to], n) : chord(point(index[a.from]), point(index[a.to]), 0.75);
        return (
          <path key={i} d={d} className={`edge ${a.late ? "late" : ""}`} markerEnd="url(#arrow-muted)">
            <title>
              {nameOf(a.from)} → {nameOf(a.to)}: {a.item}
            </title>
          </path>
        );
      })}

      {/* przedmioty z losowania przy łukach */}
      {graph.assignments
        .filter((a) => !a.late && index[a.from] !== undefined && consecutive(a.from, a.to))
        .map((a) => {
          const [x, y] = point(index[a.from] + 0.5, R - 34);
          return (
            <text key={`item-${a.from}`} x={x} y={y} className="edge-item" textAnchor="middle" dominantBaseline="middle">
              {short(a.item)}
            </text>
          );
        })}

      {/* zabójstwa */}
      {graph.kills.map((k) => {
        if (index[k.from] === undefined || index[k.to] === undefined) return null;
        const { d, mid } = killCurve(point(index[k.from]), point(index[k.to]));
        return (
          <g key={k.n}>
            <path d={d} className="edge kill" markerEnd="url(#arrow-gold)">
              <title>
                {k.n}. {nameOf(k.from)} eliminuje {nameOf(k.to)} ({k.item})
              </title>
            </path>
            <circle cx={mid[0]} cy={mid[1]} r="17" className="kill-badge" />
            <text x={mid[0]} y={mid[1]} className="kill-badge-n" textAnchor="middle" dominantBaseline="central">
              {k.n}
            </text>
          </g>
        );
      })}

      {/* gracze */}
      {graph.nodes.map((node, i) => {
        const [x, y] = point(i);
        const [lx, ly] = point(i, R + 30);
        const cos = Math.cos(angle(i));
        const sin = Math.sin(angle(i));
        const anchor = cos > 0.25 ? "start" : cos < -0.25 ? "end" : "middle";
        const dy = sin > 0.25 ? 14 : sin < -0.25 ? -6 : 5;
        return (
          <g key={node.id} className={`node ${node.winner ? "winner" : node.alive ? "alive" : "dead"}`}>
            <circle cx={x} cy={y} r={node.winner ? NODE + 4 : NODE} />
            <text x={lx} y={ly + dy} textAnchor={anchor} className="node-name">
              {node.name}
            </text>
            <text x={lx} y={ly + dy + 26} textAnchor={anchor} className="node-meta">
              {node.winner ? "zwycięzca · " : ""}
              {killsLabel(node.kills)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function killsLabel(k) {
  const last = k % 10;
  const teen = k % 100 >= 12 && k % 100 <= 14;
  if (k === 1) return "1 zabójstwo";
  if (last >= 2 && last <= 4 && !teen) return `${k} zabójstwa`;
  return `${k} zabójstw`;
}

const short = (s) => (s.length > 16 ? s.slice(0, 15) + "…" : s);
const fmt = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

// Łuk po obwodzie z i do j, skrócony o promień kółek, żeby strzałka nie wchodziła pod gracza.
function arc(i, j, n) {
  const pad = (NODE + 6) / R;
  const a1 = -Math.PI / 2 + (2 * Math.PI * i) / n + pad;
  let a2 = -Math.PI / 2 + (2 * Math.PI * j) / n - pad;
  if (a2 < a1) a2 += 2 * Math.PI;
  const p1 = [C + R * Math.cos(a1), C + R * Math.sin(a1)];
  const p2 = [C + R * Math.cos(a2), C + R * Math.sin(a2)];
  const large = a2 - a1 > Math.PI ? 1 : 0;
  return `M ${fmt(p1)} A ${R} ${R} 0 ${large} 1 ${fmt(p2)}`;
}

// Krzywa wygięta do środka koła: im bliżej środka punkt kontrolny, tym mocniej wygięta.
function bend(p1, p2, pull) {
  const mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  const ctrl = [C + (mid[0] - C) * pull, C + (mid[1] - C) * pull];
  const shorten = (from, to) => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const len = Math.hypot(dx, dy) || 1;
    return [to[0] - (dx / len) * (NODE + 6), to[1] - (dy / len) * (NODE + 6)];
  };
  return { a: shorten(ctrl, p1), b: shorten(ctrl, p2), ctrl };
}

function chord(p1, p2, pull) {
  const { a, b, ctrl } = bend(p1, p2, pull);
  return `M ${fmt(a)} Q ${fmt(ctrl)} ${fmt(b)}`;
}

function killCurve(p1, p2) {
  const { a, b, ctrl } = bend(p1, p2, 0.45);
  // środek krzywej Béziera (t = 0.5) – tam stoi numer zabójstwa
  const mid = [0.25 * a[0] + 0.5 * ctrl[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * ctrl[1] + 0.25 * b[1]];
  return { d: `M ${fmt(a)} Q ${fmt(ctrl)} ${fmt(b)}`, mid };
}
