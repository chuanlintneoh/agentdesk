import { useLayoutEffect, useRef } from "react";
import type { Lookup, Run } from "@/lib/run";
import { Asked, Glimpse } from "./exchange";
import styles from "./live.module.css";

export const doingNow = (run: Run) =>
  run.rounds.at(-1)?.lookups.map((l) => (l.state === "running" ? l.doing : `${l.did}: ${l.got}`)).join(". ") ??
  "Working out where to look";

/**
 * What the agent is doing now: the question it asks on the left, the reply on the right. The question stays put when the
 * reply comes, and both stay until the next question goes out. Lookups made together stand side by side.
 * `beside` is next to the route instead of under it: the reply then stands under the question.
 */
export function Live({ run, brief, beside }: { run: Run; brief: boolean; beside: boolean }) {
  const lookups = run.rounds.at(-1)?.lookups ?? [];
  const waiting = (lookup: Lookup) => lookup.state === "running";
  const together = lookups.length > 1;
  // On a phone, lookups made together would fill several screens. Their two lines are enough there.
  const more = together ? "hidden map:block" : "";

  // As tall as its tallest reply so far. If it shrank with the next one, the page would drop under the reader on a phone.
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (panel.current && !beside && !brief) panel.current.style.minHeight = `${Math.min(panel.current.offsetHeight, innerHeight - 200)}px`;
  }, [run.events, beside, brief]);

  return (
    <section ref={panel} aria-label="Now" className={beside ? "pb-6" : `column pt-2 pb-6 ${brief ? "" : styles.live}`}>
      {/* As far from the right edge as an opened stop, so that both have the same columns */}
      <div className={`${beside ? "" : "wide:pr-12"} ${together ? "grid gap-x-16 gap-y-10 map:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]" : ""}`}>
        {!lookups.length && <Line>{doingNow(run)}</Line>}
        {lookups.map((lookup) => (
          <div
            key={lookup.number}
            className={`min-w-0 ${together ? "space-y-2 map:space-y-7" : `grid gap-x-16 gap-y-7 ${beside ? "" : "map:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"}`}`}
          >
            <div className="min-w-0">
              <Line>{waiting(lookup) ? lookup.doing : lookup.did}</Line>
              {!brief && (
                <div className={`mt-3 ${more}`}>
                  <Sent lookup={lookup} />
                </div>
              )}
            </div>
            {!waiting(lookup) && <CameBack lookup={lookup} brief={brief} more={more} />}
          </div>
        ))}
      </div>
    </section>
  );
}

/** The query, or the words of a search. The line above says the rest. The opened stop has every argument, by its own name. */
function Sent({ lookup }: { lookup: Lookup }) {
  if (lookup.search) return <p className="line-clamp-4 max-w-[34em]">“{lookup.search}”</p>;
  const { args, sql, place } = lookup;
  const told = args.filter(([, value]) => value !== '""');
  if (!told.length || (place !== "agent" && !sql)) return null;
  return (
    <div className={sql ? "line-clamp-7" : "max-h-44 overflow-hidden"}>
      <Asked lookup={{ ...lookup, args: told }} />
    </div>
  );
}

function Line({ children }: { children: string }) {
  return (
    <p className="lead" data-size="now">
      {children}
    </p>
  );
}

function CameBack({ lookup, brief, more }: { lookup: Lookup; brief: boolean; more: string }) {
  return (
    <div className={`min-w-0 ${styles.reply}`}>
      <Line>{lookup.got}</Line>
      {!brief && lookup.result && lookup.state !== "empty" && (
        <div className={`mt-3 text-note ${more}`}>
          <Glimpse result={lookup.result} />
          {lookup.shortened && <Shortened {...lookup.shortened} />}
        </div>
      )}
    </div>
  );
}

export function Shortened({ how, before, after }: NonNullable<Lookup["shortened"]>) {
  const [from, to] = [before, after].map((n) => n.toLocaleString("en"));
  return (
    <p className="text-quiet">
      {how === "cut" ? "Cut short" : "Summarized"} before the model read it
      {after < before ? `: ${from} characters became ${to}.` : `, which saved nothing: ${from} characters became ${to}.`}
    </p>
  );
}
