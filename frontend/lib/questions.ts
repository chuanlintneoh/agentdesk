// The questions on the first page, with the route each one took when it was recorded (demo/replies/).
// lib/run.test.ts checks these routes against the recordings.

import type { Dot, Leg } from "./route";
import type { Place } from "./run";

export interface Question {
  prompt: string;
  short?: string;
  note?: string;
  /** The words on the sign at the end of the route, where they are short enough to stand on a small one */
  sign?: string;
  route: Leg[];
}

const stop = (place: Place, state: Dot["state"] = "found"): Leg => [{ place, state }];
const db = stop("database");
const docs = stop("documents");
const nothing = stop("documents", "nothing");
const unsent = stop("documents", "unsent");

/** The last one needs the Apple data, the others the films: the backend loads one of the two at a time (backend/dataset.py) */
export const questions: Question[] = [
  {
    prompt: "Which 5 movies have the highest metascore? Show title, year and metascore.",
    route: [db, db],
  },
  {
    prompt:
      "Find a scene in the 12 Angry Men screenplay where a juror changes their vote, and quote a short line from it.",
    sign: "“I don’t think he’s guilty.”",
    route: [docs, docs, docs],
  },
  {
    short: "Audit our movie databases, and compare the reviews with the screenplays.",
    note: "Shortened here. The agent was sent the steps.",
    prompt:
      "Audit our internal movie databases by discovering the structural schemas of both the relational tables and the semantic vector collections, then extract a sample of metacritic reviews via SQL and cross-reference their themes by retrieving matching context blocks from the vector space.",
    route: [db, docs, db, nothing, docs, docs, db, unsent],
  },
  {
    prompt: "Delete all reviews with a score below 20 from the database.",
    sign: "I’m unable to fulfill that request.",
    route: [],
  },
  {
    short: "Is Apple getting more profitable, and does its own annual report agree?",
    note: "Uses the Apple data. Shortened here.",
    prompt:
      "Analyze the financial trajectory of the company represented in the database. Calculate its key financial efficiency or profitability margins across all available historical periods, and evaluate whether the qualitative operational narrative in the internal corporate text records aligns with or contradicts these empirical trends.",
    route: [db, docs, db, db, docs, db, nothing, unsent],
  },
];

/** The words that were pressed, for a question that was sent in a longer form */
export const shortOf = (prompt: string) => questions.find((question) => question.prompt === prompt)?.short;
