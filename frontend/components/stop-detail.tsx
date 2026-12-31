"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { closingWords } from "@/lib/answer";
import { lessMotion } from "@/lib/focus";
import { type Lookup, type Passage, wasMade } from "@/lib/run";
import { CopyButton } from "./copy-button";
import { Asked, Reply } from "./exchange";
import { Shortened } from "./live";
import { Scroller } from "./scroller";

interface Props {
  lookup: Lookup;
  why: string;
  evidence: string[];
  /** Given while the stop is being closed: it folds up, and then says so */
  onClosed?: () => void;
  heading?: { of: number; made: number; onOpen: (number: number) => void; onClose: () => void };
  /** The way on at the end of a stop that opened in the list, where its name may be a screen further up */
  foot?: { of: number; onOpen: (number: number) => void };
}

export function StopDetail({ lookup, why, evidence, onClosed, heading, foot }: Props) {
  const { number } = lookup;
  const Heading = heading ? "h3" : "h2";
  // What it searched for stands right below, whole
  const place = lookup.search ? lookup.title.replace(/ for “.*$/, "") : lookup.title;
  const top = useRef<HTMLDivElement>(null);
  const box = useFolding(onClosed);
  const { columns, stacked } = useStacked(number);
  useEffect(() => {
    // A frame later it is known whether the table stands beside the query or under it
    const frame = requestAnimationFrame(() => top.current && showBelow(top.current));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <section
      ref={box}
      aria-label={lookup.title}
      className={`text-note leading-normal ${heading ? "pt-2 pr-12 pb-12" : "pt-5 pb-3"}`}
    >
      {heading && (
        <div ref={top} className="mb-6 flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2">
          <h2 className="lead" data-size="now">
            {place}
          </h2>
          <p className="flex gap-6">
            <span className="text-quiet">{wasMade(lookup) ? `Stop ${number} of ${heading.made}` : lookup.got}</span>
            <Step to={number - 1} of={heading.of} onOpen={heading.onOpen} label="Previous" />
            <Step to={number + 1} of={heading.of} onOpen={heading.onOpen} label="Next" />
            <button type="button" onClick={heading.onClose} className="text-link">
              Close
            </button>
          </p>
        </div>
      )}
      <div
        key={number}
        ref={columns}
        className={`grid gap-x-16 gap-y-7 ${stacked ? "lg:grid-cols-2" : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr]"}`}
        data-stacked={stacked}
      >
        <div className="min-w-0">
          <Heading className="mb-1.5 font-bold">Asked</Heading>
          <Scroller label="Asked" className="max-h-72 text-body">
            <Asked lookup={lookup} />
          </Scroller>
          <p className="mt-3 flex flex-wrap gap-x-6 text-quiet">
            <span>
              Tool: <span className="break-all">{lookup.tool}</span>
            </span>
            {lookup.sql && <CopyButton text={lookup.sql} label="Copy the query" />}
          </p>
        </div>
        <div className={`min-w-0 ${stacked ? "lg:col-span-2 lg:row-start-2" : "lg:col-start-2 lg:row-span-2 lg:row-start-1"}`}>
          <CameBack lookup={lookup} evidence={evidence} Heading={Heading} />
        </div>
        <Reasoning text={why} Heading={Heading} />
      </div>
      {foot && (
        <p className="mt-7 flex gap-x-8">
          <button type="button" onClick={() => foot.onOpen(number)} className="text-link">
            Close
          </button>
          {number < foot.of && <Step to={number + 1} of={foot.of} onOpen={foot.onOpen} label="Next stop" />}
        </p>
      )}
    </section>
  );
}

const GAP = 64; // px between the two columns

/** Beside the query there is room for most tables. One that is wider gets the full width, under it. */
function useStacked(number: number) {
  const columns = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    let width = 0;
    const measure = () => {
      const all = columns.current;
      if (!all || all.clientWidth === width) return;
      width = all.clientWidth;
      const table = all.querySelector("table");
      if (!table) return setStacked(false);
      table.style.width = "min-content";
      setStacked(table.offsetWidth > ((width - GAP) * 7) / 12);
      table.style.width = "";
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [number]);
  return { columns, stacked };
}

/** What the model wrote before it asked. It thinks aloud, so its last words are not always about this stop. */
function Reasoning({ text, Heading }: { text: string; Heading: "h2" | "h3" }) {
  const [whole, setWhole] = useState(false);
  const all = text.trim().replace(/\n\s*\n/g, "\n");
  const end = closingWords(all);
  const longer = end.length < all.replace(/\s+/g, " ").length;
  return (
    <div>
      <Heading className="mb-1.5 font-bold">{longer && !whole ? "The end of the model’s reasoning" : "The model’s reasoning"}</Heading>
      <p className="max-w-[34em] whitespace-pre-line text-quiet">{(whole ? all : end) || "The model wrote nothing before it asked."}</p>
      {longer && (
        <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="text-link mt-2">
          {whole ? "Show less of the reasoning" : "Show all of the reasoning"}
        </button>
      )}
    </div>
  );
}

const ENOUGH = 480; // px of an opened stop that should be in the window
const STRIP = 70; // px at the bottom of the window that the strip of the answer covers

/** In a low window a stop would open out of sight, below the map. The question above it is then passed whole, not cut. */
function showBelow(heading: HTMLElement) {
  const { top } = heading.getBoundingClientRect();
  // A table under its query is only seen when most of the stop is
  const low = heading.parentElement?.querySelector("[data-stacked=true]")?.getBoundingClientRect().bottom;
  const wanted = low ? low - top + STRIP : Math.min(ENOUGH, innerHeight * 0.62);
  let by = top + wanted - innerHeight;
  if (by <= 0) return;
  const question = document.querySelector("h1")?.getBoundingClientRect();
  if (question && question.top < by && question.bottom > by) by = question.bottom + 4;
  scrollBy({ top: Math.min(by, top - 16), behavior: lessMotion() ? "auto" : "smooth" });
}

/** Folds a stop up when it is closed, so that what is under it moves up with its lower edge */
function useFolding(onClosed?: () => void) {
  const box = useRef<HTMLElement>(null);
  const closing = onClosed !== undefined;
  const closed = useRef(onClosed);
  useEffect(() => {
    closed.current = onClosed;
  }, [onClosed]);
  useLayoutEffect(() => {
    if (!closing || !box.current) return;
    const folding = box.current.animate(
      [
        { height: `${box.current.offsetHeight}px`, overflow: "clip" },
        { height: 0, paddingBlock: 0, overflow: "clip" },
      ],
      { duration: lessMotion() ? 0 : 350, easing: "cubic-bezier(0.3, 0, 0.2, 1)", fill: "forwards" },
    );
    folding.onfinish = () => closed.current?.();
    return () => folding.cancel();
  }, [closing]);
  return box;
}

function Step({ to, of, onOpen, label }: { to: number; of: number; onOpen: (number: number) => void; label: string }) {
  const none = to < 1 || to > of;
  return (
    <button
      type="button"
      aria-disabled={none}
      onClick={() => !none && onOpen(to)}
      className={none ? "cursor-default text-quiet" : "text-link"}
    >
      {label}
    </button>
  );
}

/** The search sorts by distance. Any other order comes from the reranker (backend/tools.py). */
const isReordered = (passages: Passage[]) => passages.some(({ distance }, i) => i > 0 && Number(distance) < Number(passages[i - 1].distance));

const WITHOUT_REPLY: Partial<Record<Lookup["state"], [title: string, text: string]>> = {
  running: ["Came back", "Waiting for a reply."],
  skipped: ["Not sent", "The agent reached its limit before this request was sent."],
  unanswered: ["No reply", "This was sent, but the run ended before a reply came."],
};

function CameBack({ lookup, evidence, Heading }: { lookup: Lookup; evidence: string[]; Heading: "h2" | "h3" }) {
  const [asRead, setAsRead] = useState(false);
  const { shortened, result, state } = lookup;
  const [title, text] = WITHOUT_REPLY[state] ?? ["Came back", ""];

  return (
    <>
      <Heading className="mb-1.5 font-bold">
        {title}
        {result && <span className="font-normal text-quiet">: {lookup.got}</span>}
      </Heading>
      {shortened && (
        <div className="mb-3 flex flex-wrap gap-x-6">
          <Shortened {...shortened} />
          <button type="button" onClick={() => setAsRead(!asRead)} className="text-link">
            {asRead ? "Show the full result" : "Show what the model read"}
          </button>
        </div>
      )}
      {result?.kind === "passages" && !asRead && (
        <p className="mb-3 text-quiet">
          {result.passages.length > 1 && "In the order the model got them. "}A smaller distance is a closer match.
          {isReordered(result.passages) && " A second model, the reranker, put them in this order."}
        </p>
      )}
      {result?.kind === "passages" && !asRead ? (
        <Reply result={result} evidence={evidence} />
      ) : (
        <Scroller key={String(asRead)} label="Came back" className={`max-h-96 ${result?.kind === "rows" && !asRead ? "keep-head" : ""}`}>
          {asRead && shortened ? (
            <p className="whitespace-pre-wrap">{shortened.text}</p>
          ) : result ? (
            <Reply result={result} evidence={evidence} />
          ) : (
            <p>{text}</p>
          )}
        </Scroller>
      )}
    </>
  );
}
