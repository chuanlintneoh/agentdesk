"use client";

import { type ReactNode, useState } from "react";
import { findWords } from "@/lib/evidence";
import type { Passage } from "@/lib/run";

const SHORT = 200; // characters: about what fits in the lines that are always shown

/**
 * The passages a search brought back, in the order the model got them. The one that holds the words of the answer is
 * shown whole, and each of the others as one line that opens. Without such a passage, all of them show how they begin.
 */
export function Passages({ passages, evidence }: { passages: Passage[]; evidence: string[] }) {
  const found = passages.map(({ text }) => findWords(text, evidence) !== null);
  const quoted = found.includes(true);
  return passages.map((passage, i) => (
    <Shown key={i} passage={passage} nth={passages.length > 1 ? `${i + 1} of ${passages.length}` : ""} evidence={evidence} open={found[i]} lines={quoted ? 0 : 4} />
  ));
}

interface Props {
  passage: Passage;
  nth: string;
  evidence: string[];
  open: boolean;
  /** How much of a closed passage is shown */
  lines: 0 | 4;
}

function Shown({ passage: { title, chunk, distance, text }, nth, evidence, open, lines }: Props) {
  const [whole, setWhole] = useState(open);
  const all = text.replace(/\n\s*\n/g, "\n");
  const words = findWords(all, evidence);
  const longer = !lines || all.length > SHORT || all.split("\n").length > lines;
  let shown: ReactNode = all;
  if (words) shown = [all.slice(0, words[0]), <mark key="found">{all.slice(...words)}</mark>, all.slice(words[1])];
  return (
    <figure className="mb-5">
      <figcaption>
        {nth && <span className="text-quiet">{nth}, </span>}
        <b className="font-bold">{title}</b>
        <span className="text-quiet">
          , passage {chunk}, distance {distance}
        </span>
      </figcaption>
      {(whole || lines > 0) && <p className={`mt-1 max-w-[34em] whitespace-pre-line ${whole || !longer ? "" : "line-clamp-4"}`}>{shown}</p>}
      {longer && (
        <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="text-link mt-1.5">
          {whole ? "Show less of this passage" : "Show the whole passage"}
          {nth && <span className="sr-only">, {nth}</span>}
        </button>
      )}
    </figure>
  );
}
