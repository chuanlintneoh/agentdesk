import { Fragment, type ReactNode, useState } from "react";
import { type Answer, type Section, isDoubt, tablesIn } from "@/lib/answer";
import { figuresIn, rowsFrom, sourceOf } from "@/lib/evidence";
import { type Run, limitNote, wasMade } from "@/lib/run";
import { CopyButton } from "./copy-button";
import { JumpLink } from "./jump-link";
import { Prose } from "./prose";
import { ReportNav } from "./report-nav";
import styles from "./answer-sign.module.css";

const sizeOf = (text: string, quoted: boolean) =>
  text.length <= 34 && !quoted ? "short" : text.length <= 80 ? "long" : text.length <= 170 ? "longer" : text.length <= 230 ? "full" : "longest";

/** The part of the sign that gets the focus when the run is over, if nothing else has it */
export const OUTCOME = "outcome";
/** The part that has to be in view when the run is over (run-page.tsx) */
export const HEADLINE = "headline";

interface Props {
  run: Run;
  answer: Answer;
  from: "right" | "above";
  /** How the route comes in: along the map, from the small map, or straight down from the list of stops (px from the left) */
  arrow: "large" | "small" | number;
  /** Whether the sign has room for all points of the answer. On a phone the first one fills it. */
  roomy: boolean;
  onOpen: (stop: number) => void;
  onAskAgain: () => void;
  onChange: () => void;
  onNext: () => void;
  onHome: () => void;
}

export function AnswerSign(props: Props) {
  const { problem } = props.run;
  return problem ? problem.canceled ? <Canceled {...props} /> : <Failure {...props} /> : <Answered {...props} />;
}

function Failure({ run, onAskAgain, onChange, onHome }: Props) {
  return (
    <div className="sign" data-failed data-framed>
      <div className="column pt-10 pb-14 text-sign">
        <div role="alert" id={HEADLINE}>
          <h2 className="lead" data-size="long">
            {run.problem?.title}
          </h2>
          {run.problem?.detail && <p className="mt-6 max-w-[34em]">{run.problem.detail}</p>}
        </div>
        <Again run={run} onAskAgain={onAskAgain} onChange={onChange} onHome={onHome} />
      </div>
    </div>
  );
}

/** Somebody wanted this, so it gets no sign: a line under the end of the route */
function Canceled({ run, onAskAgain, onChange, onHome }: Props) {
  return (
    <div className="column pt-6 pb-14">
      <h2 className="lead" data-size="now" id={HEADLINE}>
        {run.problem?.title}
      </h2>
      <Again run={run} onAskAgain={onAskAgain} onChange={onChange} onHome={onHome} />
    </div>
  );
}

function Again({ run, onAskAgain, onChange, onHome }: Pick<Props, "run" | "onAskAgain" | "onChange" | "onHome">) {
  const made = run.lookups.filter(wasMade).length;
  return (
    <>
      {made > 0 && <p className="mt-6 max-w-[34em]">You can still open {made === 1 ? "the one stop" : `the ${made} stops`} it made.</p>}
      <p className="mt-6 flex flex-wrap gap-x-8 gap-y-4 font-bold">
        <button type="button" id={OUTCOME} onClick={onAskAgain} className="text-link">
          Ask again
        </button>
        <button type="button" onClick={onChange} className="text-link">
          Change the question
        </button>
        <button type="button" onClick={onHome} className="text-link">
          All questions
        </button>
      </p>
    </>
  );
}

const LONG_POINT = 90; // characters

function Answered({ run, answer, from, arrow, roomy, onOpen, onNext, onHome }: Props) {
  const { title, label, lead, more, star, points, head, body, report } = answer;
  // Turning a tablet changes the direction of the route, and the answer must not arrive a second time
  const [arrival] = useState(from === "right" ? styles.fromRight : styles.fromAbove);
  const named = report.filter((section) => section.title && !section.isLabel);
  const looked = run.lookups.some(wasMade);
  const large = arrow === "large";
  // The arrow points at a table by its name, so that no row of it looks like the winner
  const headline = lead || (star === "table" ? title : "");
  const size = lead ? sizeOf(lead, star === "quote") : "table";
  // Two small lines in front of the news are one too many. The line at the foot of the sign has the title then.
  const above = headline === title || (label && looked) ? "" : title;
  const Words = star === "quote" ? "blockquote" : above || label ? "p" : "h2";
  const [note, ...others] = body;
  // "All five share the highest score" is about the table as a whole, so it stands between its name and its rows
  const remark = star === "table" && !others.length && note && isRemark(note) ? note : null;
  // On a phone only what the reader must not miss stands beside the news
  const onSign = roomy || points.length === 1 || !lead ? points : points.filter(({ text }) => isDoubt(text));
  const limits = limitNote(run.limit, run.lookups);

  return (
    <>
      <section id={OUTCOME} tabIndex={-1} aria-label="Answer" className={`relative flex flex-col ${arrival}`}>
        {arrow === "small" && !headline && <SmallArrow />}
        {typeof arrow === "number" && <DownArrow x={arrow} />}
        <div className="sign" data-framed>
          <div
            className={`column text-sign ${typeof arrow === "number" ? "pt-15" : arrow === "small" && !headline ? "pt-20" : "pt-8 map:pt-11 wide:[@media(max-height:779px)]:pt-9"} pb-9 wide:[@media(max-height:779px)]:pb-7`}
          >
            <div id={HEADLINE}>
              <div className={large ? styles.clear : arrow === "small" ? "pr-10" : ""}>
                {above && <h2 className="mb-1.5 max-w-[40em] font-bold text-balance">{above}</h2>}
                {label && <p className={`mb-1.5 max-w-[40em] ${above ? "" : "font-bold"}`}>{label}</p>}
                {star === "quote" && head.map((section) => <Part key={section.id} section={section} />)}
              </div>
              {headline && (
                <div className="flex">
                  <Words className={`lead ${arrow === "small" ? "max-w-none flex-1" : ""}`} data-size={size}>
                    {arrow === "small" && <TurningArrow />}
                    {headline}
                  </Words>
                  {large && <LargeArrow size={size} />}
                </div>
              )}
              {remark && (
                <div className={large ? "mt-4 mb-5" : "mt-2 mb-5"}>
                  <Part section={remark} />
                </div>
              )}
              {!lead && <Whole answer={answer} large={large && !headline} />}
            </div>
            {more && (
              <div className="mt-3 map:mt-4">
                <Prose>{more}</Prose>
              </div>
            )}
            {limits && <p className="mt-3 max-w-[48em] text-pretty map:mt-4">{limits}</p>}
            {lead && <Points points={onSign} large={points.length === 1} />}
            <Source run={run} answer={answer} under={above === title || headline === title ? "" : title} onOpen={onOpen} />
          </div>
        </div>
        <div className={`column pt-7 text-sign ${report.length ? "" : "pb-12"}`}>
          <Points points={points.filter((point) => !onSign.includes(point))} />
          {!remark && body.map((section) => <Part key={section.id} section={section} />)}
          <p className="mt-6 text-note first:mt-0">
            <CopyButton text={run.answer} label="Copy answer" />
          </p>
        </div>
      </section>

      {report.length > 0 && (
        <section
          aria-label="Full report"
          className={`column gap-x-16 pt-8 pb-20 ${named.length > 2 ? "lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]" : ""}`}
        >
          {named.length > 2 && <ReportNav answer={OUTCOME} parts={named} />}
          <div className="min-w-0">
            {report.map((section) => (
              <Part key={section.id} section={section} />
            ))}
            <p className="mt-14 flex flex-wrap gap-x-8 gap-y-5 font-bold">
              <JumpLink to={OUTCOME} className="text-link">
                Back to the answer
              </JumpLink>
              <button type="button" onClick={onNext} className="text-link">
                Ask another question
              </button>
              <button type="button" onClick={onHome} className="text-link">
                All questions
              </button>
            </p>
          </div>
        </section>
      )}
    </>
  );
}

const REMARK = 160; // characters
const isRemark = ({ title, body }: Section) => !title && body.trim().length <= REMARK && !/\n|^\s*[|>#*+-]\s/.test(body.trim());

/** A table, a list, a text or equal points that are the answer as a whole */
function Whole({ answer: { star, head, points, evidence }, large }: { answer: Answer; large: boolean }) {
  const items = star === "list" ? head[0].body.split(/\n(?=[-*+\d])/) : [];
  const long = items.length > 1 && head[0].body.length / items.length > LONG_POINT;
  const rows = star === "table" ? evidence.length : 0;
  const equal = star === "points";
  if (!head.length && !equal) return null;
  return (
    <div data-star={star} data-long={long} data-rows={rows > 10 ? "many" : rows > 5 ? "some" : undefined} className="flex">
      <div className="min-w-0 max-map:flex-1">
        {head.map((section) => (
          <Part key={section.id} section={section} />
        ))}
        {equal && <Points points={points} large first />}
      </div>
      {large && <LargeArrow />}
    </div>
  );
}

/** Named points, as the rows of a table. `first`: they are the answer, with nothing over them */
function Points({ points, large = false, first = false }: { points: Answer["points"]; large?: boolean; first?: boolean }) {
  if (!points.length) return null;
  return (
    <dl className={`${large ? "text-sign" : "text-body"} ${first ? "[&>:first-child]:border-0 [&>:first-child]:pt-0" : "mt-5"}`}>
      {points.map(({ name, text }) => (
        <div key={name} className="grid gap-x-16 border-t border-rule py-3 wide:[@media(max-height:779px)]:py-2 map:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] lg:grid-cols-[17rem_minmax(0,1fr)]">
          <dt className="font-bold">{name}</dt>
          <dd className="[&_p]:max-w-[44em]">
            <Prose>{text}</Prose>
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface SourceProps {
  run: Run;
  answer: Answer;
  /** What the model called this part of its answer, when that is not on the sign already */
  under: string;
  onOpen: (stop: number) => void;
}

const allOf = (n: number, one: string) => (n === 1 ? `The ${one}` : `${n === 2 ? "Both" : `All ${n}`} ${one}s`);

/** Which stop brought back the words on the sign, or that they are the model's own, and which figures nothing brought back */
function Source({ run, answer, under, onOpen }: SourceProps) {
  if (!run.lookups.some(wasMade)) return null;
  const { star, moved, report } = answer;
  const stop = (number: number, words = `stop ${number}`) => (
    <button key={number} type="button" onClick={() => onOpen(number)} className="text-link font-bold text-ink">
      {words}
    </button>
  );
  const rows = rowsFrom(answer, run.lookups);
  const source = sourceOf(answer, run.lookups);
  const figures = figuresIn(answer, run.lookups);
  const from = moved ? (under ? `, from “${under}” at the end of its report` : ", from the end of its report") : under ? `, under “${under}”` : "";
  let words: ReactNode = `In the model’s own words${from}.`;
  if (rows && rows.same === rows.of) words = <>{allOf(rows.of, "row")} {rows.of === 1 ? "matches" : "match"} {stop(rows.stop)}.</>;
  else if (source === "none") words = "These exact words are in nothing that came back.";
  else if (source) {
    const { number } = source;
    words =
      star === "quote" ? (
        <>Found word for word at {stop(number)}.</>
      ) : (
        <>
          {allOf(answer.evidence.length, "name")} came back at {stop(number)}, but {rows ? `only ${rows.same} of the ${rows.of} rows ${rows.same === 1 ? "matches" : "match"} it` : "no row matches it"} in full.
        </>
      );
  }
  return (
    <div className="mt-4 max-w-[48em] text-body text-pretty text-quiet wide:[@media(max-height:779px)]:mt-3">
      <p>{words}</p>
      {figures && <Figures {...figures} tables={tablesIn(report).length} link={stop} />}
    </div>
  );
}

interface FiguresProps extends NonNullable<ReturnType<typeof figuresIn>> {
  tables: number;
  link: (stop: number, words: string) => ReactNode;
}

/** A model that works out a margin by itself may be wrong, so the page says which figures those are */
function Figures({ all, back, stops, tables, link }: FiguresProps) {
  const inTables = `figures in the ${tables > 1 ? "tables" : "table"} below`;
  if (!back) return <p>None of the {all} {inTables} came back at a stop.</p>;
  return (
    <p>
      {back === all ? `All ${all}` : `${back} of the ${all}`} {inTables} came back at{" "}
      {stops.map((stop, i) => (
        <Fragment key={stop}>
          {i > 0 && (i === stops.length - 1 ? " and " : ", ")}
          {link(stop, i ? `${stop}` : `${stops.length > 1 ? "stops" : "stop"} ${stop}`)}
        </Fragment>
      ))}
      .{back < all && ` The other ${all - back} are in no stop: the model worked them out itself.`}
    </p>
  );
}

function Part({ section }: { section: Section }) {
  if (!section.title && !section.body.trim()) return null;
  return (
    <div className="[&:first-child>h3]:mt-0 [&:first-child>p]:mt-0">
      {section.title &&
        (section.isLabel ? (
          <p className="mt-6 mb-2 font-bold">{section.title}</p>
        ) : (
          <h3 className="mt-11 mb-3 max-w-[32em] scroll-mt-8 text-heading font-bold text-balance" id={section.id}>
            {section.title}
          </h3>
        ))}
      <Prose>{section.body}</Prose>
    </div>
  );
}

/** The end of the route: down the right side of the sign, and across to the first line of its largest words */
function LargeArrow({ size }: { size?: string }) {
  return (
    <span className={`${styles.across} ${size ? "lead" : ""}`} data-size={size} aria-hidden="true">
      <span />
      <svg width={40} height={600} className={styles.corner}>
        <path d="M36 0V582L22 596H0" />
      </svg>
      <svg width={48} height={80} className={styles.head}>
        <path d="M46 4L10 40L46 76" />
      </svg>
    </span>
  );
}

/** The same on a narrow screen. The first line of the words leaves room for it, and the others run on under it. */
function TurningArrow() {
  return (
    <span className={styles.turning} aria-hidden="true">
      <svg width={44} height={400}>
        <path d="M42 0V374L32 384H8" />
        <path d="M22 368L6 384L22 400" className={styles.tip} />
      </svg>
    </span>
  );
}

function SmallArrow() {
  return (
    <div className="column pointer-events-none absolute inset-x-0 top-0 z-1" aria-hidden="true">
      <svg className={styles.straight} width={36} height={60}>
        <path d="M34 0V45" />
        <path d="M24 37L34 47L44 37" className={styles.tip} />
      </svg>
    </div>
  );
}

function DownArrow({ x }: { x: number }) {
  return (
    <div className="column pointer-events-none absolute inset-x-0 top-0 z-1" aria-hidden="true">
      <svg className={styles.down} width={56} height={44} viewBox="-28 0 56 44" style={{ marginLeft: x - 28 }}>
        <path d="M0 0V34" />
        <path d="M-20 16L0 36L20 16" className={styles.tip} />
      </svg>
    </div>
  );
}
