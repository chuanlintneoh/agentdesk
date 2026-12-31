import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { lessMotion } from "@/lib/focus";
import { CLOCK, clockVars, endOf, endsUnsent, isNewest, stopsAt, tracksAt, wayOf } from "@/lib/route";
import type { Lookup, Round, Run } from "@/lib/run";
import styles from "./route-list.module.css";
import { StopDetail } from "./stop-detail";
import { StopLabel } from "./stop-label";

const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

const LANE = 32; // px from the agent's lane to the lane beside it
const TRACK = 22; // px between two tracks in the same lane
const ROW = 60; // px between two stops of the same round

interface Props {
  run: Run;
  opened: number | null;
  /** A stop that is being closed. Its content is there until `onClosed`. */
  closing: number | null;
  onToggle: (number: number) => void;
  onClosed: () => void;
  evidence: string[];
  arriving: boolean;
  onFold?: () => void;
}

/** px from the left edge to the agent's lane, where the route enters the sign */
export const trunkOf = (run: Run) => 14 + LANE + (tracksAt(run, "database") - 1) * TRACK;

/** The run as a map, top to bottom, for narrow screens. A stop opens in place. */
export function RouteList({ run, opened, closing, onToggle, onClosed, evidence, arriving, onFold }: Props) {
  const left = LANE + (tracksAt(run, "database") - 1) * TRACK;
  const right = LANE + (tracksAt(run, "documents") - 1) * TRACK;
  const trunk = trunkOf(run);
  const end = endOf(run);

  // The new piece of the route pushes what is under it down as the marker sets out, instead of all at once
  const newest = useRef<HTMLLIElement>(null);
  const rounds = run.rounds.length;
  useLayoutEffect(() => {
    const piece = newest.current;
    if (!piece || !rounds || lessMotion()) return;
    // It has its full height from the start, so that the marker and the lines in it keep their places
    const height = piece.offsetHeight;
    const growth = piece.animate(
      [
        { marginBottom: `${-height}px`, clipPath: `inset(-20px -100vw ${height}px)` },
        { marginBottom: 0, clipPath: "inset(-20px -100vw 0)" },
      ],
      CLOCK.go,
    );
    return () => growth.cancel();
  }, [rounds]);

  return (
    <div
      className="relative"
      style={vars({ ...clockVars, "--trunk": `${trunk}px`, "--gutter": `${trunk + right + 32}px`, "--widest": `${Math.max(left, right)}px` })}
    >
      {/* It stays at the top of the window, or left and right would mean nothing a few stops further down */}
      <p className={`${styles.sides} mb-3 flex justify-between gap-x-5 py-2 text-note text-quiet`}>
        Database left, documents right
        {onFold && (
          <button type="button" aria-expanded onClick={onFold} className="text-link text-ink">
            Hide the stops
          </button>
        )}
      </p>
      <div className="relative">
        {[-LANE, 0, LANE].map((side) => (
          <span key={side} className={styles.lane} style={{ left: trunk + side }} aria-hidden="true" />
        ))}
        <div className={styles.origin} aria-hidden="true" />
        <ol className={styles.list} aria-label="The stops of this run">
          {run.rounds.map((round, i) => {
            const extra = Math.max(...round.lookups.map((lookup) => track(lookup, round).fork));
            const here = isNewest(run, round);
            const passedBy = i === rounds - 1 && endsUnsent(run);
            return (
              <li key={i} ref={here ? newest : undefined} className={here ? "" : styles.still} style={vars({ "--extra": `${extra}px` })}>
                {passedBy && <span className={`${styles.line} ${styles.past}`} />}
                {round.lookups.map((lookup, nth) => {
                  const { reach, side, fork } = track(lookup, round);
                  const x = `${trunk - side * reach}px`;
                  const shut = closing === lookup.number;
                  const waiting = lookup.state === "running";
                  const from = `calc(60px + var(--extra) + ${nth * ROW}px)`;
                  return (
                    <div key={lookup.number} style={vars({ "--side": side, "--reach": `${reach}px`, "--fork": `${fork}px`, "--x": x, "--from": from })}>
                      <Leg lookup={lookup} leaving={here && !waiting} />
                      <div className={styles.row}>
                        {nth > 0 && lookup.state !== "skipped" && (
                          <span className={`${styles.line} ${styles.down}`} style={vars({ "--rows": `${nth * ROW}px` })} aria-hidden="true" />
                        )}
                        <span
                          className={styles.stop}
                          data-state={lookup.state}
                          data-open={opened === lookup.number}
                          onClick={() => onToggle(lookup.number)}
                          aria-hidden="true"
                        />
                        {here && waiting && <span className={styles.marker} data-lower={nth > 0} aria-hidden="true" />}
                        <StopLabel lookup={lookup} open={opened === lookup.number} working={run.phase === "running"} onToggle={onToggle} />
                        {(opened === lookup.number || shut) && (
                          <StopDetail lookup={lookup} why={round.why} evidence={evidence} onClosed={shut ? onClosed : undefined} foot={{ of: run.lookups.length, onOpen: onToggle }} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </li>
            );
          })}
        </ol>
        <div className={styles.end} aria-hidden="true">
          {end === "open" && !rounds && <span className={styles.marker} data-first="true" />}
          {end === "sign" && (
            <>
              <span className={styles.line} />
              {arriving && <span className={styles.marker} data-going="home" />}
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

function track(lookup: Lookup, round: Round) {
  const together = stopsAt(round, lookup.place);
  const index = together.indexOf(lookup);
  // The outer track forks off first, so that it does not run through the stop of the inner one
  const fork = (together.length - 1 - index) * TRACK;
  if (lookup.place === "agent") return { reach: 0, fork, side: 0 };
  return { reach: LANE + index * TRACK, fork, side: lookup.place === "database" ? 1 : -1 };
}

function Leg({ lookup, leaving }: { lookup: Lookup; leaving: boolean }) {
  const way = wayOf(lookup);
  return (
    <div className={styles.leg} aria-hidden="true">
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
      {leaving && <span className={styles.marker} />}
    </div>
  );
}
