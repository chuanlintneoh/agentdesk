import { useEffect, useRef } from "react";
import { moveFocus } from "@/lib/focus";
import { type Question, questions } from "@/lib/questions";
import { plural } from "@/lib/run";
import { unreachable } from "@/lib/stream";
import { QuestionBox } from "./question-box";
import { CircleKey, LaneNames, RouteGlyph } from "./route-glyph";
import { SiteHeader } from "./site-header";
import styles from "./first-page.module.css";

interface Props {
  connected: boolean | null;
  returned: boolean;
  onAsk: (prompt: string, from?: HTMLElement | null) => void;
}

const stopsMade = ({ route }: Question) => {
  const made = route.flat().filter(({ state }) => state !== "unsent").length;
  return made ? plural(made, "stop") : "No stops";
};

export function FirstPage({ connected, returned, onAsk }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!returned) return;
    scrollTo(0, 0);
    moveFocus(title.current);
  }, [returned]);

  return (
    <main className={`column ${styles.first}`}>
      <SiteHeader connected={connected} />
      <h1 ref={title} tabIndex={-1} className="lead" data-size="home">
        Ask a question and watch where the agent looks.
      </h1>
      {/* The line is there either way, so nothing moves when the message comes */}
      <p role="status" className={`mt-3 text-sign ${connected === false ? "font-bold" : "text-quiet"}`}>
        {connected === false
          ? unreachable().detail
          : "An AI agent answers from a SQL database and a library of documents. Every stop opens to the query and what came back."}
      </p>

      {/* All of it is the question box, also the line. The keyboard has the box itself. */}
      <div
        ref={box}
        className={styles.box}
        onClick={({ target }) => {
          if (!(target as Element).closest("form")) box.current?.querySelector("textarea")?.focus();
        }}
      >
        <QuestionBox large label="Ask a question about your data" onAsk={(prompt) => onAsk(prompt, box.current?.querySelector("textarea"))} />
        <span className={styles.along} />
        <span className={styles.ring} data-moves="marker" />
      </div>

      <section aria-labelledby="asked-before">
        <div className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-2 pt-12">
          <h2 id="asked-before" className="text-heading font-bold">
            Five questions, and the route each one took
          </h2>
          <CircleKey />
        </div>
        <ul className={styles.questions}>
          {questions.map((question, i) => (
            <li key={question.prompt}>
              <button
                type="button"
                onClick={(event) => onAsk(question.prompt, event.currentTarget.querySelector<HTMLElement>("[data-prompt]"))}
                className={styles.question}
              >
                <span>
                  <span data-prompt className={styles.prompt}>
                    {question.short ?? question.prompt}
                  </span>
                  {question.note && <span className="text-note text-quiet">{question.note}</span>}
                </span>
                <span className={styles.route}>
                  <LaneNames className={i ? styles.unnamed : styles.names} />
                  <RouteGlyph route={question.route} />
                  {question.sign && <span className={styles.sign}>{question.sign}</span>}
                  <span className="shrink-0 text-note whitespace-nowrap text-quiet">{stopsMade(question)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="max-w-[48em] text-note text-quiet">
          These questions use sample data: four on films, with their reviews and screenplays, and one on Apple’s accounts and annual report.
          The backend loads one set at a time.
        </p>
      </section>
    </main>
  );
}
