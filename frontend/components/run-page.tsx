"use client";

import { type Ref, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { splitAnswer } from "@/lib/answer";
import { isIdle, lessMotion, moveFocus } from "@/lib/focus";
import { CLOCK } from "@/lib/route";
import { shortOf } from "@/lib/questions";
import { type Run, plural, wasMade } from "@/lib/run";
import { AnswerSign, OUTCOME } from "./answer-sign";
import { AnswerStrip } from "./answer-strip";
import { FoldedRoute } from "./folded-route";
import { JumpLink } from "./jump-link";
import { Live, doingNow } from "./live";
import { QuestionBox } from "./question-box";
import { RouteList, trunkOf } from "./route-list";
import { RouteMap } from "./route-map";
import foldStyles from "./folded-route.module.css";
import mapStyles from "./route-map.module.css";
import { showStop, useEscape, useFold, useFollow, useHeldStop, useMedia } from "./run-motion";
import { SiteHeader } from "./site-header";
import { StopDetail } from "./stop-detail";

interface Props {
  prompt: string;
  run: Run;
  connected: boolean | null;
  onAsk: (prompt: string) => void;
  onCancel: () => void;
  onHome: () => void;
}

export function RunPage({ prompt, run, connected, onAsk, onCancel, onHome }: Props) {
  const [opened, setOpened] = useState<number | null>(null);
  const [closing, setClosing] = useState<number | null>(null);
  const [arrived, setArrived] = useState(false);
  const [draft, setDraft] = useState({ key: 0, text: "" });
  const running = run.phase === "running";
  const answered = run.phase === "answered";
  const asked = shortOf(prompt);
  const answer = useMemo(() => splitAnswer(run.answer, prompt), [run.answer, prompt]);

  // The route keeps one direction while it is drawn, whatever its length
  const wide = useMedia("(min-width: 1180px)");
  const roomy = useMedia("(min-width: 760px)");
  const low = useMedia("(max-height: 779px)"); // such as a browser on a laptop
  const veryLow = useMedia("(max-height: 599px)"); // such as a phone on its side
  const docked = running && (!wide || veryLow);

  const { route, sign, folded, folding, fold, unfold, glideFrom } = useFold();
  const isFolded = !wide && (folded || (!running && !run.lookups.length));
  // Once the run is over, its length is known. A tablet can then show the map with its names, if there is room for them.
  const fits = useMedia(`(min-width: ${Math.max(760, 282 + 108 * run.rounds.length)}px)`);
  const sideways = wide || (isFolded && fits);

  const holdStop = useHeldStop(opened, sideways);
  const open = (number: number) => {
    glideFrom();
    if (!sideways) holdStop(number);
    setClosing(null);
    setOpened(number);
  };
  const close = useCallback(() => {
    // The Close button goes away with the stop, so the focus returns to where the stop was opened
    document.querySelector<HTMLElement>(`[data-stop="${opened}"]`)?.focus({ preventScroll: true });
    setClosing(opened);
    setOpened(null);
  }, [opened]);
  const onClosed = useCallback(() => setClosing(null), []);
  const toggle = (number: number) => (opened === number ? close() : open(number));
  useEscape(close, opened !== null);

  /** From the sign to the stop its words came from, wherever the route is on this screen */
  const openSource = (number: number) => {
    flushSync(() => {
      if (isFolded && !fits) unfold();
      else glideFrom();
      setClosing(null);
      setOpened(number);
    });
    showStop(number, sideways);
  };

  // On a phone the list stays: its line runs into the sign, and a map drawn the other way would have to be learned again
  const folds = !wide && roomy;
  const { end, following } = useFollow(run, wide, folds, opened !== null);

  // On a tablet the route folds as the marker reaches the sign, so that the answer lands once, in its place
  const reading = useRef(false);
  useEffect(() => {
    reading.current = opened !== null;
  }, [opened]);
  const stops = run.lookups.length;
  useEffect(() => {
    if (running) return;
    const timer = setTimeout(
      () => {
        setArrived(true);
        if (stops && folds && !reading.current) fold(following.current ? "headline" : "sign");
      },
      lessMotion() ? 0 : CLOCK.home,
    );
    return () => clearTimeout(timer);
  }, [running, stops, folds, fold, following]);

  // The question box or the list that held the focus is gone, and so is Cancel once the run is over
  const question = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!isIdle()) return;
    moveFocus(running ? question.current : document.getElementById(OUTCOME));
  }, [running]);

  // Several runs in the history are told apart by their questions
  useEffect(() => {
    document.title = `${asked ?? prompt} | AgentDesk`;
    return () => {
      document.title = "AgentDesk";
    };
  }, [asked, prompt]);

  const shown = opened ?? closing;
  const lookup = run.lookups.find((l) => l.number === shown);
  const round = run.rounds.find((r) => lookup && r.lookups.includes(lookup));
  const box = (
    <QuestionBox key={draft.key} label="Ask another question" onAsk={onAsk} initial={draft.text} focused={draft.key > 0} />
  );
  const live = running && <Live run={run} brief={opened !== null} beside={!wide && roomy} />;

  return (
    <main className={`flex flex-1 flex-col ${docked ? "pb-14" : ""}`}>
      {answered && (
        <JumpLink
          to={OUTCOME}
          className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-0 focus-visible:left-0 focus-visible:z-10 focus-visible:bg-ink focus-visible:p-4 focus-visible:font-bold focus-visible:text-page"
        >
          Skip to the answer
        </JumpLink>
      )}
      <p className="sr-only" role="status">
        {running ? doingNow(run) : answered ? "The answer is ready" : ""}
      </p>
      <div className="column">
        <SiteHeader connected={connected} onHome={onHome} />
        <div className="grid items-end gap-x-16 gap-y-6 pt-7 map:grid-cols-[minmax(0,1fr)_clamp(220px,25vw,340px)] map:pt-9 wide:[@media(max-height:779px)]:pt-4">
          <Question ref={question} text={asked ?? prompt} sent={asked && prompt} />
          {/* The room for two lines is always there, so that the map stays put when the answer comes */}
          <div className="flex flex-col justify-end map:min-h-[62px]">
            {running ? (
              <p
                className={`flex justify-between gap-5 border-ink ${docked ? "fixed inset-x-0 bottom-0 z-10 border-t-2 bg-page px-5 py-3 map:px-10" : "border-b-2 pb-2"}`}
              >
                <Progress key={run.events} stops={run.lookups.filter((l) => l.state !== "running").length} />
                <button type="button" onClick={onCancel} className="text-link font-bold">
                  Cancel
                </button>
              </p>
            ) : (
              roomy && box
            )}
          </div>
        </div>

        <div className="pt-7 wide:[@media(max-height:779px)]:pt-4">
          {wide ? (
            <RouteMap run={run} opened={opened} onToggle={toggle} low={low} still={arrived} />
          ) : (
            <div ref={route} className={folding ? foldStyles.folding : ""}>
              {(!isFolded || folding) && (
                <div
                  key="list"
                  inert={folding}
                  className={folding ? foldStyles.unlisted : running && roomy ? "grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-x-10" : ""}
                >
                  <RouteList
                    run={run}
                    opened={opened}
                    closing={closing}
                    onToggle={toggle}
                    onClosed={onClosed}
                    evidence={answer.evidence}
                    arriving={!arrived}
                    onFold={
                      !running && arrived
                        ? () => {
                            setOpened(null);
                            setClosing(null);
                            fold(null);
                          }
                        : undefined
                    }
                  />
                  {roomy && live && <div className="sticky top-8 self-start">{live}</div>}
                </div>
              )}
              {isFolded && (
                <div key="map" className={foldStyles.folded}>
                  {fits ? <RouteMap run={run} opened={opened} onToggle={toggle} low={low} still /> : <FoldedRoute run={run} onUnfold={unfold} />}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {sideways && lookup && (
        <div className={`column relative ${answered ? mapStyles.passing : ""}`}>
          <StopDetail
            lookup={lookup}
            why={round?.why ?? ""}
            evidence={answer.evidence}
            onClosed={opened === null ? onClosed : undefined}
            heading={{ of: run.lookups.length, made: run.lookups.filter(wasMade).length, onOpen: open, onClose: close }}
          />
        </div>
      )}

      {(wide || !roomy) && live}
      {!running && (
        <div ref={sign} className="flex flex-col bg-page">
          <AnswerSign
            run={run}
            answer={answer}
            from={wide ? "right" : "above"}
            arrow={sideways ? "large" : isFolded ? "small" : trunkOf(run)}
            roomy={roomy}
            onOpen={openSource}
            onAskAgain={() => onAsk(prompt)}
            onChange={() => setDraft({ key: draft.key + 1, text: prompt })}
            onNext={() => setDraft({ key: draft.key + 1, text: "" })}
            onHome={onHome}
          />
        </div>
      )}
      {/* On a phone the reader wants the answer first, and then the way on */}
      {!running && !roomy && <div className={`column pb-16 ${answer.report.length ? "" : "pt-4"}`}>{box}</div>}
      {answered && (opened !== null || (!roomy && arrived && !isFolded)) && <AnswerStrip claim={answer.claim} />}
      <div ref={end} aria-hidden="true" className={docked ? "scroll-mb-14" : ""} />
    </main>
  );
}

const LONG_QUESTION = 400; // characters

function Question({ ref, text, sent }: { ref: Ref<HTMLHeadingElement>; text: string; sent?: string }) {
  const [whole, setWhole] = useState(false);
  const long = text.length > LONG_QUESTION;
  const [more, less] = sent
    ? ["Show the question as it was sent", "Hide the question as it was sent"]
    : ["Show the whole question", "Show less of the question"];
  return (
    <div className="min-w-0">
      <h1
        ref={ref}
        tabIndex={-1}
        data-moves="question"
        className={`break-words ${
          text.length > 140
            ? "max-w-[54em] text-[1.0625rem] leading-[1.42] font-medium map:text-[calc(19*var(--u))]"
            : "max-w-[46em] text-question font-medium text-pretty"
        } ${long && !whole ? "line-clamp-4" : ""}`}
      >
        {text}
      </h1>
      {sent && whole && <p className="mt-2 max-w-[54em]">{sent}</p>}
      {(sent || long) && (
        <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="text-link mt-1.5 text-note">
          {whole ? less : more}
        </button>
      )}
    </div>
  );
}

const SILENT = 15; // seconds

/** How far the run is. Keyed by the number of events, so the silence is counted from the last one. */
function Progress({ stops }: { stops: number }) {
  const [silence, setSilence] = useState(0);
  useEffect(() => {
    const since = Date.now();
    const timer = setInterval(() => setSilence(Math.round((Date.now() - since) / 1000)), 5000);
    return () => clearInterval(timer);
  }, []);
  const lasted = silence < 60 ? `${silence} seconds` : plural(Math.floor(silence / 60), "minute");
  return (
    <span className="text-quiet">
      {silence >= SILENT ? `No news for ${lasted}` : stops ? `${plural(stops, "stop")} so far` : "Starting"}
    </span>
  );
}
