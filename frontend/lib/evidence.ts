// Finds words of the answer in what a stop brought back. Only letters and digits count: a screenplay writes
// "I -- don't think he's guilty.", and the model quotes it without the pause.

import { type Answer, tablesIn } from "./answer.ts";
import type { Lookup, Result, Row } from "./run";

const SHORTEST = 8; // letters: anything shorter turns up by chance
const IN_WORD = /[\p{L}\p{N}]/u;

function lettersOf(text: string): { letters: string; at: number[] } {
  let letters = "";
  const at: number[] = [];
  for (const { index, 0: letter } of text.matchAll(/[\p{L}\p{N}]/gu)) {
    const lower = letter.toLowerCase();
    letters += lower;
    for (let i = 0; i < lower.length; i++) at.push(index);
  }
  return { letters, at };
}

export const sameWords = (a: string, b: string) => lettersOf(a).letters === lettersOf(b).letters;

export function findWords(text: string, phrases: string[]): [from: number, to: number] | null {
  const { letters, at } = lettersOf(text);
  for (const phrase of phrases) {
    const wanted = lettersOf(phrase).letters;
    const start = wanted.length < SHORTEST ? -1 : letters.indexOf(wanted);
    if (start < 0) continue;
    const end = at[start + wanted.length - 1] + 1;
    if (IN_WORD.test(text.slice(0, at[start]).slice(-1)) || IN_WORD.test(text.charAt(end))) continue; // "he said" is not in "she said"
    return [at[start], end + (text.slice(end).match(/^[.!?…]+/)?.[0].length ?? 0)]; // the full stop belongs to it
  }
  return null;
}

function textsIn(result: Result | null): string[] {
  switch (result?.kind) {
    case "passages":
      return result.passages.map((passage) => passage.text);
    case "rows":
      return result.rows.flatMap((row) => Object.values(row).map(String));
    case "names":
      return result.names;
    case "text":
      return [result.text];
    default:
      return [];
  }
}

/**
 * The stop that brought back the words of the answer as they stand there: its quote, or all the names in its table.
 * `none` is a quote that no stop brought back, and null means that there is nothing to compare: the words are the model's.
 */
export function sourceOf({ star, evidence }: Answer, lookups: Lookup[]): Lookup | "none" | null {
  if (!evidence.length || (star === "quote" && lettersOf(evidence[0]).letters.length < SHORTEST)) return null;
  const holds = ({ state, result }: Lookup) => {
    if (state !== "done") return false;
    const texts = textsIn(result);
    return star === "quote" ? texts.some((text) => findWords(text, evidence)) : evidence.every((name) => texts.some((text) => sameWords(text, name)));
  };
  return lookups.find(holds) ?? (star === "quote" ? "none" : null);
}

// ---- figures ----------------------------------------------------------------------------------------

const FIGURE = /^[~≈$€£\s]*([-−–]?[\d.,]*\d)\s*(%|k|m|b|bn|t|x|pp)?$/i;
const SCALE: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, bn: 1e9, t: 1e12 };

/** Whether this value, rounded as the cell is, gives the cell: 394328000000 is "$394.3 B", and 0.162 is "16.2 %" */
function isRounded(cell: string, value: unknown): boolean {
  const raw = typeof value === "string" && value.trim() ? Number(value) : value;
  const [, digits, unit = ""] = cell.match(FIGURE) ?? [];
  if (typeof raw !== "number" || !Number.isFinite(raw) || !digits) return false;
  const shown = digits.replace(/,/g, "").replace(/[−–]/, "-");
  const scale = SCALE[unit.toLowerCase()] ?? 1;
  const half = (0.5 * scale) / 10 ** (shown.split(".")[1]?.length ?? 0);
  const near = (n: number) => Math.abs(n - Number(shown) * scale) <= half * 1.000001;
  return near(raw) || (unit === "%" && near(raw * 100));
}

const isIn = (row: Row, cell: string) => Object.values(row).some((value) => isRounded(cell, value) || (value !== null && sameWords(String(value), cell)));
const rowsAt = ({ state, result }: Lookup) => (state === "done" && result?.kind === "rows" ? result.rows : []);
/** 1, 2, 3 down the first column is the model's own count */
const isRanked = (rows: string[][]) => rows.length > 1 && rows.every(([cell], i) => cell === String(i + 1));

/** How many rows of the table that is the answer came back as they stand there, at the stop where most of them did */
export function rowsFrom({ rows }: Answer, lookups: Lookup[]): { stop: number; same: number; of: number } | null {
  const wanted = isRanked(rows) ? rows.map((row) => row.slice(1)) : rows;
  let best: ReturnType<typeof rowsFrom> = null;
  for (const lookup of lookups) {
    const came = rowsAt(lookup);
    const same = wanted.filter((cells) => came.some((row) => cells.every((cell) => isIn(row, cell)))).length;
    if (same > (best?.same ?? 0)) best = { stop: lookup.number, same, of: rows.length };
  }
  return best;
}

const FEWEST = 4; // figures: fewer say little about a report

/**
 * How many figures in the tables of the report came back at a stop, and at which ones. The others are the model's own
 * arithmetic. The first column names the rows, so it does not count.
 */
export function figuresIn({ report }: Answer, lookups: Lookup[]): { all: number; back: number; stops: number[] } | null {
  const figures = tablesIn(report).flatMap((rows) => rows.flatMap((row) => row.slice(1).filter((cell) => FIGURE.test(cell))));
  if (figures.length < FEWEST) return null;
  const sources = figures.flatMap((cell) => lookups.find((lookup) => rowsAt(lookup).some((row) => Object.values(row).some((value) => isRounded(cell, value))))?.number ?? []);
  return { all: figures.length, back: sources.length, stops: [...new Set(sources)].sort((a, b) => a - b) };
}
