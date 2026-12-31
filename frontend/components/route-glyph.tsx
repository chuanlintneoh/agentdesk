import type { Dot, Leg } from "@/lib/route";

const WIDTH = 220;
const LANE = { database: 7, agent: 24, documents: 41 };
const START = 6;
const STEP = 44;

function Circle({ x, y, state }: { x: number; y: number; state: Dot["state"] }) {
  const look = {
    found: { fill: "var(--ink)", stroke: "var(--ink)", strokeWidth: 3 },
    nothing: { fill: "var(--surface)", stroke: "var(--ink)", strokeWidth: 3 },
    failed: { fill: "var(--surface)", stroke: "var(--ink)", strokeWidth: 2 },
    lost: { fill: "var(--surface)", stroke: "var(--ink)", strokeWidth: 3 },
    unsent: { fill: "var(--surface)", stroke: "var(--quiet)", strokeWidth: 1.5 },
  }[state];
  return (
    <>
      <circle cx={x} cy={y} r={4.5} {...look} />
      {state === "failed" && <path d={`M${x - 2.5} ${y - 2.5}l5 5m0 -5l-5 5`} stroke="var(--ink)" strokeWidth={2} />}
    </>
  );
}

export const Lanes = ({ width }: { width: number }) => (
  <path vectorEffect="non-scaling-stroke" d={Object.values(LANE).map((y) => `M0 ${y}H${width}`).join("")} stroke="var(--rail)" />
);

interface Props {
  route: Leg[];
  end?: "arrow" | "buffer" | "on" | "nowhere";
  className?: string;
}

/**
 * The route map, small enough to sit in a line of text. Same lanes and same circles as the large one.
 * With an arrow it is as long as the route: `--unit` is the size of one unit of the drawing.
 */
export function RouteGlyph({ route, end = "arrow", className = "" }: Props) {
  const mid = LANE.agent;
  const width = end === "arrow" ? START + 28 + Math.max(route.length, 2) * STEP : WIDTH;
  const tip = width - 4;
  const step = Math.min(STEP, (tip - 24 - START) / Math.max(route.length, 1));
  const slope = Math.min(LANE.agent - LANE.database, step / 2);
  const dots: { x: number; y: number; state: Dot["state"] }[] = [];
  let line = "";
  let dotted = "";
  let last = START;
  route.forEach((leg, i) => {
    const x = START + 4 + i * step;
    for (const { place, state } of leg) {
      dots.push({ x: x + slope, y: LANE[place], state });
      if (state === "unsent") dotted += `M${x} ${mid}L${x + slope} ${LANE[place]}`;
      else if (state === "lost") line += `M${x} ${mid}L${x + slope} ${LANE[place]}h14m0 -7v14`;
      else line += `M${x} ${mid}L${x + slope} ${LANE[place]}H${x + step - slope}L${x + step} ${mid}`;
    }
    if (leg.some(({ state }) => state !== "unsent" && state !== "lost")) last = x + step;
  });
  const finish = { arrow: `H${tip - 3}`, buffer: "h8", on: `H${width}`, nowhere: "" }[end];
  return (
    <svg
      viewBox={`0 0 ${width} 48`}
      aria-hidden="true"
      preserveAspectRatio={end === "arrow" ? undefined : "none"} // its height is rounded, and its lanes have to meet the corner
      className={`shrink-0 ${end === "arrow" ? "overflow-visible" : ""} ${className}`} // the tip of the arrow is wider than the drawing
      style={end === "arrow" ? { width: `calc(${width} * var(--unit))` } : undefined}
    >
      <Lanes width={width} />
      <g fill="none" stroke="var(--ink)" strokeWidth={4} strokeLinejoin="round">
        <path vectorEffect="non-scaling-stroke" strokeDasharray="0 5" strokeWidth={3} strokeLinecap="round" d={dotted} />
        <path vectorEffect="non-scaling-stroke" strokeLinecap="round" d={`M${START} ${mid}h4${line}`} />
        {finish && <path vectorEffect="non-scaling-stroke" d={`M${last - 1} ${mid}${finish}`} />}
        {end === "arrow" && <path vectorEffect="non-scaling-stroke" strokeLinejoin="miter" strokeWidth={5} d={`M${tip - 10} ${mid - 10}l10 10l-10 10`} />}
        {end === "buffer" && <path vectorEffect="non-scaling-stroke" d={`M${last + 7} ${mid - 9}v18`} />}
      </g>
      {dots.map((dot) => (
        <Circle key={`${dot.x} ${dot.y}`} {...dot} />
      ))}
    </svg>
  );
}

export function LaneNames({ className = "" }: { className?: string }) {
  return (
    <span className={`flex shrink-0 flex-col justify-between text-note leading-none ${className}`} aria-hidden="true">
      <span>Database</span>
      <span>Agent</span>
      <span>Documents</span>
    </span>
  );
}

export function CircleKey() {
  const kinds = [
    ["found", "Something came back"],
    ["nothing", "Nothing came back"],
    ["unsent", "Not sent"],
  ] as const;
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1 text-note text-quiet" aria-label="What the circles on a route mean">
      {kinds.map(([state, words]) => (
        <li key={state} className="flex items-center gap-2">
          <svg width={13} height={13} aria-hidden="true">
            <Circle x={6.5} y={6.5} state={state} />
          </svg>
          {words}
        </li>
      ))}
    </ul>
  );
}
