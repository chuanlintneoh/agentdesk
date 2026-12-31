import { type CSSProperties, useEffect, useRef, useState } from "react";
import { clockVars, endOf, endsUnsent, isNewest, stopsAt, tracksAt, wayOf } from "@/lib/route";
import type { Lookup, Place, Round, Run } from "@/lib/run";
import styles from "./route-map.module.css";
import { StopLabel } from "./stop-label";

const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

interface Props {
  run: Run;
  opened: number | null;
  onToggle: (number: number) => void;
  low: boolean;
  /** Drawn at once: the marker had arrived before this map was shown, as when a tablet is turned */
  still: boolean;
}

/** How many columns the name of a stop may take: up to the next stop in the same lane */
function free(run: Run, i: number, place: Place): number {
  const next = run.rounds.findIndex((round, n) => n > i && stopsAt(round, place).length > 0);
  return (next < 0 ? run.rounds.length : next) - i;
}

// Unused columns stay in the grid at zero width: a browser can only animate between lists of the same length.
const COLUMNS = 12;
const MOST = 8; // stops that fit the narrowest window this map is used in

export function RouteMap({ run, opened, onToggle, low, still: over }: Props) {
  const [still] = useState(over);
  const [hot, setHot] = useState<number | null>(null);
  const rounds = run.rounds.length;
  const tight = low || rounds > 5;
  const spare = Math.max(0, COLUMNS - rounds);
  const tailFrom = rounds + (endsUnsent(run) ? 1 : 2);
  // Names on the agent's own lane need room between it and the Documents lane
  const own = run.lookups.some((lookup) => lookup.place === "agent") ? tracksAt(run, "agent") : 0;
  const end = endOf(run);

  const map = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (map.current) map.current.scrollLeft = map.current.scrollWidth;
  }, [rounds, end]);

  const grid = vars({
    ...clockVars,
    "--slots": Math.max(3, rounds),
    "--gap": own ? `${28 + own * 50}px` : low ? "38px" : tight ? "44px" : "62px",
    "--above": tracksAt(run, "database") - 1,
    "--below": tracksAt(run, "documents") - 1,
    "--room": run.lookups.some((lookup) => lookup.place === "documents") ? "70px" : "20px",
    gridTemplateColumns: ["var(--names)", ...Array(rounds).fill("var(--col)"), ...Array(spare).fill("0px"), "1fr"].join(" "),
  } as Record<`--${string}`, string | number>);

  return (
    <div ref={map} className={styles.map} data-long={rounds > MOST}>
      <div className={styles.grid} style={grid} data-tight={tight}>
        <div className={styles.names} aria-hidden="true">
          <span style={{ top: "calc(var(--mid) - var(--gap))" }}>Database</span>
          <span style={{ top: "var(--mid)" }}>Agent</span>
          <span style={{ top: "calc(var(--mid) + var(--gap))" }}>Documents</span>
        </div>
        <div className={styles.rails} aria-hidden="true">
          <span style={{ top: "calc(var(--mid) - var(--gap))" }} />
          <span style={{ top: "var(--mid)" }} />
          <span style={{ top: "calc(var(--mid) + var(--gap))" }} />
        </div>

        <ol className={styles.rounds} aria-label="The stops of this run">
          {run.rounds.map((round, i) => {
            const column = { gridColumn: i + 2 };
            return (
              <li key={i}>
                <div className={`${styles.round} ${isNewest(run, round) ? "" : styles.still}`} style={column} aria-hidden="true">
                  {round.lookups.map((lookup) => (
                    <Leg
                      key={lookup.number}
                      lookup={lookup}
                      round={round}
                      here={isNewest(run, round)}
                      open={opened === lookup.number}
                      hot={hot === lookup.number}
                      onHot={setHot}
                      onToggle={onToggle}
                    />
                  ))}
                </div>
                {(["database", "agent", "documents"] as const).map((place) => {
                  const lookups = stopsAt(round, place);
                  return lookups.length ? (
                    <div
                      key={place}
                      className={`${styles.labels} ${isNewest(run, round) ? styles.arriving : ""}`}
                      data-place={place}
                      style={{ ...column, ...vars({ "--tracks": place === "agent" ? 1 : lookups.length, "--free": free(run, i, place) }) }}
                    >
                      {lookups.map((lookup) => (
                        <StopLabel
                          key={lookup.number}
                          lookup={lookup}
                          open={opened === lookup.number}
                          hot={hot === lookup.number}
                          working={run.phase === "running"}
                          onHot={setHot}
                          onToggle={onToggle}
                        />
                      ))}
                    </div>
                  ) : null;
                })}
              </li>
            );
          })}
        </ol>

        <div className={`${styles.tail} ${still ? styles.still : ""}`} style={{ gridColumn: `${tailFrom} / -1` }}>
          {end === "open" && !rounds && <span className={styles.marker} data-first="true" />}
          {end === "sign" && (
            <>
              {!still && <span className={styles.marker} data-going="home" />}
              <span className={`${styles.line} ${styles.on}`} />
              <span className={`${styles.line} ${styles.bend}`} />
              <span className={`${styles.line} ${styles.turn}`} />
              {!rounds && <p className={`${styles.straight} text-note text-quiet`}>Answered without looking anything up</p>}
            </>
          )}
          {end === "buffer" && (
            <>
              <span className={`${styles.line} ${styles.short}`} />
              <span className={`${styles.line} ${styles.buffer}`} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface LegProps {
  lookup: Lookup;
  round: Round;
  here: boolean;
  open: boolean;
  hot: boolean;
  onHot: (number: number | null) => void;
  onToggle: (number: number) => void;
}

function Leg({ lookup, round, here, open, hot, onHot, onToggle }: LegProps) {
  const together = stopsAt(round, lookup.place);
  const index = together.indexOf(lookup);
  const out = lookup.place === "database" ? together.length - 1 - index : index;
  const way = wayOf(lookup);
  const side = { database: -1, agent: 0, documents: 1 }[lookup.place];
  return (
    <div className={styles.leg} data-place={lookup.place} style={vars({ "--side": side, "--out": out, "--late": together.length - 1 - out })}>
      <span className={`${styles.line} ${styles.into}`} />
      <span className={`${styles.line} ${styles.leave} ${way === "unsent" ? styles.dotted : ""}`} />
      {way === "lost" && (
        <>
          <span className={`${styles.line} ${styles.lost}`} />
          <span className={`${styles.line} ${styles.lostEnd}`} />
        </>
      )}
      {way === "back" && (
        <>
          <span className={`${styles.line} ${styles.along}`} />
          <span className={`${styles.line} ${styles.back}`} />
          <span className={`${styles.line} ${styles.joined}`} />
        </>
      )}
      {/* A larger target for the mouse. The label is the button for everyone else. */}
      <span
        className={styles.stop}
        data-state={lookup.state}
        data-open={open || hot}
        onClick={() => onToggle(lookup.number)}
        onPointerEnter={() => onHot(lookup.number)}
        onPointerLeave={() => onHot(null)}
      />
      {here && <span className={styles.marker} data-going={way === "out" ? "out" : "back"} />}
    </div>
  );
}
