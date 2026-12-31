// The shape of a run, for its three drawings: the map, the list, and the small map.

import type { Lookup, Place, Round, Run } from "./run";

/** How long the marker takes, in ms. The drawings get these as CSS variables, and the stream waits for them. */
export const CLOCK = { go: 350, wait: 120, back: 600, home: 450 };

export const clockVars = Object.fromEntries(Object.entries(CLOCK).map(([name, ms]) => [`--${name}`, `${ms}ms`]));

/**
 * What the line does at a stop: it goes there and `back`, is still `out`, is `lost` there because the run ended before a
 * reply came, or was `unsent`.
 */
export type Way = "back" | "out" | "lost" | "unsent";

const WAY: Partial<Record<Lookup["state"], Way>> = { running: "out", unanswered: "lost", skipped: "unsent" };
export const wayOf = (lookup: Lookup): Way => WAY[lookup.state] ?? "back";

export const stopsAt = (round: Round, place: Place) => round.lookups.filter((lookup) => lookup.place === place);

export const tracksAt = (run: Run, place: Place) => Math.max(1, ...run.rounds.map((round) => stopsAt(round, place).length));

/** Whether this is where the agent is now. Only that part of the route is still being drawn. */
export const isNewest = (run: Run, round: Round) => run.phase === "running" && round === run.rounds.at(-1);

/** Where the line leads once the run is over. `nowhere`: it broke off at its last stop. */
export function endOf(run: Run): "open" | "sign" | "buffer" | "nowhere" {
  if (run.phase === "running") return "open";
  if (run.phase === "answered") return "sign";
  return run.rounds.at(-1)?.lookups.every((lookup) => wayOf(lookup) === "lost") ? "nowhere" : "buffer";
}

/** The last round was never sent, so the line carries on past it */
export const endsUnsent = (run: Run) => run.rounds.at(-1)?.lookups.every((lookup) => wayOf(lookup) === "unsent") ?? false;

export interface Dot {
  place: Place;
  state: "found" | "nothing" | "failed" | "lost" | "unsent";
}

export type Leg = Dot[];

const DOT = { done: "found", empty: "nothing", failed: "failed", running: "unsent", skipped: "unsent", unanswered: "lost" } as const;

export const legsOf = (run: Run): Leg[] => run.rounds.map((round) => round.lookups.map(({ place, state }) => ({ place, state: DOT[state] })));
